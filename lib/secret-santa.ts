/**
 * 交換禮物配對的純邏輯（零依賴，可用 node --test 直接測）。
 *
 * 配對方式：把名單洗牌成一個圓圈，每人送給圈裡的下一位。只要人數 ≥ 3，
 * 就保證每人剛好送出一份、收到一份、不會抽到自己，也不會兩人互送。
 * 每人的結果只編碼進自己的專屬連結（放在網址 # 後面，不會送到伺服器）。
 */

export type RandomInt = (maxExclusive: number) => number;

export type SantaAssignment = { giver: string; recipient: string };
export type GiftRevealPayload = { giver: string; recipient: string; budget: string; date: string; title: string };
export type SantaLinkEntry = { giver: string; token: string };

export const SECRET_SANTA_MIN_PARTICIPANTS = 3;
export const SECRET_SANTA_MAX_PARTICIPANTS = 200;
export const SECRET_SANTA_TOKEN_LIMIT = 2400;
const FIELD_LIMIT = 80;

export function secureRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) throw new Error("亂數範圍必須大於 0");
  const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
  const buffer = new Uint32Array(1);
  do {
    crypto.getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return buffer[0] % maxExclusive;
}

function shuffleWith<T>(items: T[], randomInt: RandomInt): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = randomInt(index + 1);
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

/** 名單一行一人；去空白行、去頭尾空格。 */
export function parseSantaNames(rawText: string): string[] {
  return rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

/** 驗證名單並回傳清理後的名字；有問題直接丟出中文訊息。 */
export function ensureSantaNames(names: string[]): string[] {
  const cleaned = names.map((name) => name.trim()).filter(Boolean);
  if (cleaned.length < SECRET_SANTA_MIN_PARTICIPANTS) {
    throw new Error(`至少需要 ${SECRET_SANTA_MIN_PARTICIPANTS} 位參加者（目前 ${cleaned.length} 位）`);
  }
  if (cleaned.length > SECRET_SANTA_MAX_PARTICIPANTS) {
    throw new Error(`最多 ${SECRET_SANTA_MAX_PARTICIPANTS} 位參加者（目前 ${cleaned.length} 位）`);
  }
  const seen = new Set<string>();
  for (const name of cleaned) {
    if (name.length > FIELD_LIMIT) throw new Error(`名字「${name.slice(0, 12)}…」太長（上限 ${FIELD_LIMIT} 字）`);
    if (seen.has(name)) throw new Error(`名單有重複的名字「${name}」— 同名的人請加註區分（例如「小明 A」）`);
    seen.add(name);
  }
  return cleaned;
}

/** 用安全亂數排出單圈配對：回傳順序照原始名單，recipient 是圈裡的下一位。 */
export function buildSecretSantaAssignments(
  names: string[],
  randomInt: RandomInt = secureRandomInt,
): SantaAssignment[] {
  const cleaned = ensureSantaNames(names);
  const circle = shuffleWith(cleaned, randomInt);
  const recipientOf = new Map<string, string>();
  circle.forEach((giver, index) => recipientOf.set(giver, circle[(index + 1) % circle.length]));
  return cleaned.map((giver) => ({ giver, recipient: recipientOf.get(giver)! }));
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(token: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  const padded = token.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (token.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

function readText(value: unknown, maxLength = FIELD_LIMIT): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

/** 把一位參加者的配對結果編成短 token（UTF-8 JSON → base64url）。 */
export function encodeGiftPayload(payload: GiftRevealPayload): string {
  const data = {
    v: 1,
    f: readText(payload.giver),
    t: readText(payload.recipient),
    b: readText(payload.budget),
    d: readText(payload.date),
    m: readText(payload.title),
  };
  if (!data.f || !data.t) throw new Error("配對資料缺少人名，無法產生連結");
  return toBase64Url(new TextEncoder().encode(JSON.stringify(data)));
}

/** 解回配對資料；格式不對、版本不合或超過長度就回傳 null（不丟例外）。 */
export function decodeGiftPayload(token: string): GiftRevealPayload | null {
  if (typeof token !== "string" || token.length === 0 || token.length > SECRET_SANTA_TOKEN_LIMIT) return null;
  const bytes = fromBase64Url(token);
  if (!bytes) return null;
  try {
    const raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
    const data = raw as Record<string, unknown>;
    if (data.v !== 1) return null;
    const giver = readText(data.f);
    const recipient = readText(data.t);
    if (!giver || !recipient) return null;
    return {
      giver,
      recipient,
      budget: readText(data.b),
      date: readText(data.d),
      title: readText(data.m),
    };
  } catch {
    return null;
  }
}

/** 從網址的 hash 讀出 token（#gift=…）。 */
export function readGiftTokenFromHash(hash: string): string | null {
  const cleaned = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!cleaned) return null;
  const token = new URLSearchParams(cleaned).get("gift");
  return token && token.length > 0 ? token : null;
}

/** 組成每人專屬連結；配對資料只放在 # 後面，不會隨請求送到伺服器。 */
export function buildGiftLink(baseUrl: string, payload: GiftRevealPayload): string {
  const [withoutHash] = baseUrl.split("#");
  return `${withoutHash}#gift=${encodeGiftPayload(payload)}`;
}

/** 產生整批參加者的連結資料（只留名字與 token，不把收禮者放在畫面上）。 */
export function buildSantaLinkEntries(
  assignments: SantaAssignment[],
  options: { budget: string; date: string; title: string },
): SantaLinkEntry[] {
  const shared = { budget: options.budget.trim(), date: options.date.trim(), title: options.title.trim() };
  return assignments.map((assignment) => ({
    giver: assignment.giver,
    token: encodeGiftPayload({ giver: assignment.giver, recipient: assignment.recipient, ...shared }),
  }));
}
