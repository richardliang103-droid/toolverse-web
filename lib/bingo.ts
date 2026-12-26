/**
 * 賓果卡與叫號機的純邏輯（零依賴，可用 node --test 直接測）。
 *
 * 數字模式依標準 Bingo 欄位 B／I／N／G／O 各取 1–15、16–30、31–45、46–60、61–75；
 * 字詞模式從 24 個以上不同的詞取 24 個。兩種模式正中央都是「免費」。
 */

export type BingoMode = "numbers" | "words";
export type BingoPresetId = "weiya" | "guonian" | "custom";
export type RandomInt = (maxExclusive: number) => number;

export type BingoCallItem = { key: string; label: string };
export type BingoCard = { id: string; cells: string[] };

export const BINGO_FREE_LABEL = "免費";
export const BINGO_MAX_CARDS = 30;
export const BINGO_MIN_WORDS = 24;
export const BINGO_MAX_WORDS = 100;
export const BINGO_COLUMN_LETTERS = ["B", "I", "N", "G", "O"] as const;
export const BINGO_FREE_INDEX = 12;

const CARD_CELL_COUNT = 25;

export const BINGO_WORD_PRESETS = [
  {
    id: "weiya",
    label: "尾牙",
    words: [
      "尾牙", "年終獎金", "抽獎", "紅包", "加碼", "主持人", "舞台", "敬酒",
      "乾杯", "尾牙宴", "摸彩", "雞湯", "年菜", "表演", "合照", "主管",
      "禮券", "獎盃", "現金", "手機", "電視", "機票", "春酒", "大獎",
    ],
  },
  {
    id: "guonian",
    label: "過年",
    words: [
      "年夜飯", "紅包", "春聯", "鞭炮", "守歲", "拜年", "年糕", "水餃",
      "團圓", "燈籠", "走春", "廟會", "舞龍", "舞獅", "發財", "橘子",
      "糖果", "新衣", "除舊佈新", "壓歲錢", "初一", "初二", "回娘家", "元宵",
    ],
  },
] as const;

/** 真正的安全亂數：用拒絕取樣避開取模偏差。 */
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

/** 一行一個詞，也接受逗號、頓號分隔；去空白、去重複，最多 100 個。 */
export function parseBingoWords(rawText: string): string[] {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const piece of rawText.split(/[\n,，、]+/)) {
    const word = piece.trim().replace(/\s+/g, " ");
    if (!word || seen.has(word)) continue;
    seen.add(word);
    words.push(word);
    if (words.length >= BINGO_MAX_WORDS) break;
  }
  return words;
}

/** 依題庫來源取得字詞池（預設題庫或自訂）。 */
export function bingoWordPool(preset: BingoPresetId, rawText: string): string[] {
  if (preset === "custom") return parseBingoWords(rawText);
  const found = BINGO_WORD_PRESETS.find((item) => item.id === preset);
  return found ? [...found.words] : [];
}

export function bingoWordSourceLabel(preset: BingoPresetId): string {
  if (preset === "custom") return "自訂字詞";
  return BINGO_WORD_PRESETS.find((item) => item.id === preset)?.label ?? "字詞";
}

/** 叫號時的池子：數字 1–75 顯示成「B 7」，字詞直接顯示詞。 */
export function buildBingoCallPool(mode: BingoMode, words: string[]): BingoCallItem[] {
  if (mode === "numbers") {
    return Array.from({ length: 75 }, (_, index) => index + 1).map((value) => ({
      key: String(value),
      label: `${BINGO_COLUMN_LETTERS[Math.floor((value - 1) / 15)]} ${value}`,
    }));
  }
  const unique = [...new Set(words.map((word) => word.trim()).filter(Boolean))];
  return unique.map((word) => ({ key: word, label: word }));
}

function buildNumberCells(randomInt: RandomInt): string[] {
  const cells = Array.from({ length: CARD_CELL_COUNT }, () => "");
  for (let column = 0; column < 5; column += 1) {
    const values = Array.from({ length: 15 }, (_, offset) => String(column * 15 + offset + 1));
    const picked = shuffleWith(values, randomInt).slice(0, column === 2 ? 4 : 5);
    let cursor = 0;
    for (let row = 0; row < 5; row += 1) {
      if (column === 2 && row === 2) cells[row * 5 + column] = BINGO_FREE_LABEL;
      else cells[row * 5 + column] = picked[cursor++];
    }
  }
  return cells;
}

function buildWordCells(pool: string[], randomInt: RandomInt): string[] {
  const picked = shuffleWith(pool, randomInt).slice(0, 24);
  let cursor = 0;
  return Array.from({ length: CARD_CELL_COUNT }, (_, index) => {
    if (index === BINGO_FREE_INDEX) return BINGO_FREE_LABEL;
    return picked[cursor++];
  });
}

/**
 * 產生 count 張彼此不同的賓果卡（最多 30 張）。
 * words 只在 words 模式使用，需要至少 24 個不同的詞。
 */
export function generateBingoCards(
  mode: BingoMode,
  words: string[],
  count: number,
  randomInt: RandomInt = secureRandomInt,
): BingoCard[] {
  if (!Number.isInteger(count) || count < 1 || count > BINGO_MAX_CARDS) {
    throw new Error(`卡片張數需為 1–${BINGO_MAX_CARDS} 的整數`);
  }
  let pool: string[] = [];
  if (mode === "words") {
    pool = [...new Set(words.map((word) => word.trim()).filter(Boolean))];
    if (pool.length < BINGO_MIN_WORDS) {
      throw new Error(`字詞賓果至少需要 ${BINGO_MIN_WORDS} 個不同字詞（目前 ${pool.length} 個）`);
    }
  }
  const seen = new Set<string>();
  const cards: BingoCard[] = [];
  const maxAttempts = count * 80;
  for (let attempt = 0; attempt < maxAttempts && cards.length < count; attempt += 1) {
    const cells = mode === "numbers" ? buildNumberCells(randomInt) : buildWordCells(pool, randomInt);
    const fingerprint = cells.join("\u0001");
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    cards.push({ id: `bingo-card-${cards.length + 1}`, cells });
  }
  if (cards.length < count) {
    throw new Error(`無法產生 ${count} 張不同的賓果卡 — 請增加字詞數量或減少張數`);
  }
  return cards;
}

/** 目前卡片的樣式簽章：換了模式或字詞就不該沿用舊卡。 */
export function bingoPoolSignature(mode: BingoMode, pool: string[]): string {
  return `${mode}:${pool.join("\u0001")}`;
}

export function remainingBingoCalls(pool: BingoCallItem[], drawnKeys: string[]): number {
  const drawn = new Set(drawnKeys);
  return pool.reduce((total, item) => total + (drawn.has(item.key) ? 0 : 1), 0);
}

/** 從尚未叫過的項目中隨機抽下一個；都抽完回傳 null。 */
export function drawBingoCall(
  pool: BingoCallItem[],
  drawnKeys: string[],
  randomInt: RandomInt = secureRandomInt,
): BingoCallItem | null {
  const drawn = new Set(drawnKeys);
  const remaining = pool.filter((item) => !drawn.has(item.key));
  if (remaining.length === 0) return null;
  return remaining[randomInt(remaining.length)];
}

/** 叫號紀錄保留的項目（只留還在目前池子裡的，順序照抽出的先後）。 */
export function resolveDrawnCalls(pool: BingoCallItem[], drawnKeys: string[]): BingoCallItem[] {
  const byKey = new Map(pool.map((item) => [item.key, item]));
  return drawnKeys.flatMap((key) => {
    const item = byKey.get(key);
    return item ? [item] : [];
  });
}

export function isBingoFreeCell(cell: string): boolean {
  return cell === BINGO_FREE_LABEL;
}

/** 數字欄位字母，給卡片表頭與測試用。 */
export function bingoLetterForNumber(value: number): string {
  if (!Number.isInteger(value) || value < 1 || value > 75) return "";
  return BINGO_COLUMN_LETTERS[Math.floor((value - 1) / 15)];
}

/** 一張 A4 排兩張卡：先每兩張一頁。 */
export function paginateBingoCards(cards: BingoCard[], perPage = 2): BingoCard[][] {
  const pages: BingoCard[][] = [];
  for (let index = 0; index < cards.length; index += perPage) {
    pages.push(cards.slice(index, index + perPage));
  }
  return pages;
}
