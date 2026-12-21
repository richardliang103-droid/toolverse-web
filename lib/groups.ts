import { detectDelimiter, parseDelimited, type CsvDelimiter } from "./csv.ts";

export type GroupingMode = "byCount" | "bySize";

export type LockedGroup<T> = {
  /** 這個鎖定組在結果中的位置（0 起算）。 */
  index: number;
  members: T[];
  /** 這一組凍結時的組長 key；沒有組長就留空。 */
  leaderKey?: string;
};

export type GroupingOptions<T> = {
  /** 指定組長：每位各帶一組，彼此不會在同一組。 */
  leaders?: T[];
  /** 已鎖定的組：成員（與組長）原封不動，重新分組時只重排其他組。 */
  lockedGroups?: LockedGroup<T>[];
  /** 沒有組長的組，自動從組員隨機選一位擔任。 */
  autoLeaders?: boolean;
  /** 每組盡量平均分配這個標籤（例如部門）；沒給就只依人數平均。 */
  balanceByKey?: (member: T) => string;
  /** 錯誤訊息裡顯示的名字；預設 String(member)。 */
  labelOf?: (member: T) => string;
};

export type GroupingResult<T> = {
  groups: T[][];
  groupCount: number;
  /** 實際擔任組長的成員 key（指定＋鎖定保留＋自動選出）。 */
  leaderKeys: string[];
};

export type PersonnelMember = {
  id: string;
  name: string;
  department: string;
  fields: string[];
};

export type PersonnelRoster = {
  members: PersonnelMember[];
  headers: string[];
  delimiter: CsvDelimiter;
  hasHeader: boolean;
};

// 這個模組刻意零依賴（不 import 其他 lib）：node --test 可直接載入，
// 也避免跨檔 .ts 副檔名 import 需要動 tsconfig。洗牌邏輯與 lib/lottery 相同。
function cryptoRandomIndex(maxExclusive: number) {
  const range = 0x1_0000_0000;
  const limit = range - (range % maxExclusive);
  const values = new Uint32Array(1);
  do { crypto.getRandomValues(values); } while (values[0] >= limit);
  return values[0] % maxExclusive;
}

/** Fisher–Yates 洗牌，使用 Web Crypto 的安全隨機來源。 */
function cryptoShuffle<T>(items: T[]) {
  const pool = [...items];
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const randomIndex = cryptoRandomIndex(index + 1);
    [pool[index], pool[randomIndex]] = [pool[randomIndex], pool[index]];
  }
  return pool;
}

export function normalizeParticipants(rawText: string, removeDuplicates = true) {
  const participants = rawText.split(/\r?\n/).map((name) => name.trim()).filter(Boolean);
  return removeDuplicates ? [...new Set(participants)] : participants;
}

function isNameHeader(value: string) {
  return /^(姓名|名稱|名字|name|full[ _-]?name|employee[ _-]?name)$/i.test(value.trim());
}

function isDepartmentHeader(value: string) {
  return /^(部門|部门|department|dept|team|單位|单位)$/i.test(value.trim());
}

function defaultHeader(index: number) {
  if (index === 0) return "姓名";
  if (index === 1) return "部門";
  return `欄位${index + 1}`;
}

function createPersonnelMember(fields: string[], index: number, nameColumn: number, departmentColumn: number): PersonnelMember | null {
  const normalized = fields.map((field) => field.trim());
  const name = normalized[nameColumn]?.trim() ?? "";
  if (!name) return null;
  return {
    id: `member-${index}-${normalized.join("\u001f")}`,
    name,
    department: normalized[departmentColumn]?.trim() ?? "",
    fields: normalized,
  };
}

/**
 * 將純文字姓名或人員 CSV／TSV 正規化成可分組且可保留欄位的資料列。
 * 沒有部門欄時仍補上一個空的「部門」欄，確保下載再上傳不會遺失欄位。
 */
export function parsePersonnelRoster(rawText: string, removeDuplicates = true): PersonnelRoster {
  const source = rawText.trim();
  if (!source) return { members: [], headers: ["姓名", "部門"], delimiter: ",", hasHeader: false };

  const delimiter = detectDelimiter(source);
  const parsed = parseDelimited(source, delimiter);
  const isDelimited = parsed.some((row) => row.length > 1);
  if (!isDelimited) {
    const members = source.split(/\r?\n/).map((name, index) => createPersonnelMember([name, ""], index, 0, 1)).filter((member): member is PersonnelMember => Boolean(member));
    return { members: removeDuplicates ? dedupePersonnelMembers(members) : members, headers: ["姓名", "部門"], delimiter: ",", hasHeader: false };
  }

  const firstRow = parsed[0].map((field) => field.trim());
  const hasHeader = firstRow.some((field) => isNameHeader(field) || isDepartmentHeader(field));
  const width = Math.max(2, ...parsed.map((row) => row.length));
  const headers = (hasHeader ? firstRow : firstRow.map((_, index) => defaultHeader(index))).slice(0, width);
  while (headers.length < width) headers.push(defaultHeader(headers.length));
  let nameColumn = headers.findIndex(isNameHeader);
  if (nameColumn < 0) nameColumn = 0;
  let departmentColumn = headers.findIndex(isDepartmentHeader);
  if (departmentColumn < 0) {
    departmentColumn = headers.length;
    headers.push("部門");
  }

  const dataRows = hasHeader ? parsed.slice(1) : parsed;
  const members = dataRows
    .map((row, index) => {
      const fields = [...row, ...Array.from({ length: Math.max(0, headers.length - row.length) }, () => "")];
      return createPersonnelMember(fields, index, nameColumn, departmentColumn);
    })
    .filter((member): member is PersonnelMember => Boolean(member));
  return { members: removeDuplicates ? dedupePersonnelMembers(members) : members, headers, delimiter, hasHeader };
}

function dedupePersonnelMembers(members: PersonnelMember[]) {
  const seen = new Set<string>();
  return members.filter((member) => {
    const key = member.fields.join("\u001f");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** 依模式換算實際組數；名單為空回傳 0。 */
export function resolveGroupCount(memberTotal: number, mode: GroupingMode, value: number) {
  if (memberTotal <= 0 || !Number.isInteger(value) || value < 1) return 0;
  if (mode === "byCount") return Math.min(value, memberTotal);
  return Math.ceil(memberTotal / value);
}

/** 解析「不同組」約束：一行一條，成員用逗號分隔；只保留名單裡實際存在的人。 */
export function parseSeparationRules(rawText: string, members: string[]) {
  const memberSet = new Set(members);
  return rawText
    .split(/\r?\n/)
    .map((line) => [...new Set(line.split(/[,，、]/).map((name) => name.trim()).filter((name) => memberSet.has(name)))])
    .filter((rule) => rule.length >= 2);
}

function dedupeByKey<T>(items: T[], keyOf: (member: T) => string) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * 公平隨機分組：先用 Web Crypto 洗牌，再輪流發牌（round-robin），
 * 各組人數最多差 1，人數多的組排在前面。
 * separationRules（選填）：每條規則裡的人保證被放進不同組。
 * options（選填）：指定組長、鎖定組別、每組自動選組長、依標籤（部門）平均分配。
 */
export function splitIntoGroups<T>(
  members: T[],
  mode: GroupingMode,
  value: number,
  separationRules: T[][] = [],
  keyOf: (member: T) => string = (member) => String(member),
  options: GroupingOptions<T> = {},
): GroupingResult<T> {
  const groupCount = resolveGroupCount(members.length, mode, value);
  if (groupCount === 0) throw new Error("請先輸入名單並設定有效的分組數字");
  const labelOf = options.labelOf ?? ((member: T) => String(member));
  for (const rule of separationRules) {
    if (rule.length > groupCount) throw new Error(`「${rule.map(labelOf).join("、")}」有 ${rule.length} 人要分開，但只有 ${groupCount} 組 — 請增加組數`);
  }

  const groups: T[][] = Array.from({ length: groupCount }, () => []);
  const memberKeys = new Set(members.map(keyOf));
  const lockedByIndex = new Map<number, T[]>();
  const leaderKeySet = new Set<string>();
  /** 不能再被搬動的成員：鎖定組、組長、被「不同組」規則點名的人。 */
  const settled = new Set<string>();

  // 1) 鎖定的組先原封不動放回原位（名單已改動、不在名單裡的成員會被略過）。
  for (const entry of [...(options.lockedGroups ?? [])].sort((a, b) => a.index - b.index)) {
    const kept = entry.members.filter((member) => memberKeys.has(keyOf(member)));
    if (kept.length === 0) continue;
    if (!Number.isInteger(entry.index) || entry.index < 0 || entry.index >= groupCount) {
      throw new Error(`第 ${entry.index + 1} 組已鎖定，但新的分組設定只有 ${groupCount} 組 — 請先解除鎖定或調整組數`);
    }
    if (lockedByIndex.has(entry.index)) throw new Error(`第 ${entry.index + 1} 組的鎖定資料重複 — 請解除鎖定後重新分組`);
    for (const member of kept) {
      const key = keyOf(member);
      if (settled.has(key)) throw new Error(`「${labelOf(member)}」同時出現在多個鎖定組 — 請解除鎖定後重新分組`);
      settled.add(key);
    }
    const leader = entry.leaderKey ? kept.find((member) => keyOf(member) === entry.leaderKey) : undefined;
    if (leader) {
      leaderKeySet.add(keyOf(leader));
      groups[entry.index] = [leader, ...kept.filter((member) => member !== leader)];
    } else {
      groups[entry.index] = [...kept];
    }
    lockedByIndex.set(entry.index, kept);
  }

  // 只有未鎖定的組會進人；鎖定組維持原成員。
  const openIndices = Array.from({ length: groupCount }, (_, index) => index).filter((index) => !lockedByIndex.has(index));
  const leaderAtGroup = new Map<number, string>();
  for (const [index, kept] of lockedByIndex) {
    const existing = kept.find((member) => leaderKeySet.has(keyOf(member)));
    if (existing) leaderAtGroup.set(index, keyOf(existing));
  }

  // 2) 指定組長：已在鎖定組裡的就是該組組長；其餘每位各占一個未鎖定的組。
  const freeLeaders: T[] = [];
  for (const leader of dedupeByKey(options.leaders ?? [], keyOf)) {
    const key = keyOf(leader);
    if (!memberKeys.has(key)) continue; // 名單已改動，忽略不存在的組長
    const lockedIndex = [...lockedByIndex.entries()].find(([, kept]) => kept.some((member) => keyOf(member) === key))?.[0];
    if (lockedIndex === undefined) {
      freeLeaders.push(leader);
      continue;
    }
    const existing = leaderAtGroup.get(lockedIndex);
    if (existing !== undefined && existing !== key) {
      const existingMember = groups[lockedIndex].find((member) => keyOf(member) === existing);
      throw new Error(`第 ${lockedIndex + 1} 組已鎖定並由「${existingMember ? labelOf(existingMember) : existing}」擔任組長 — 請先解除鎖定或調整組長名單`);
    }
    leaderAtGroup.set(lockedIndex, key);
    leaderKeySet.add(key);
    const picked = groups[lockedIndex].find((member) => keyOf(member) === key)!;
    groups[lockedIndex] = [picked, ...groups[lockedIndex].filter((member) => member !== picked)];
  }
  const lockedNote = lockedByIndex.size > 0 ? `（另有 ${lockedByIndex.size} 組已鎖定）` : "";
  if (freeLeaders.length > openIndices.length) {
    throw new Error(`指定了 ${freeLeaders.length} 位組長，但只有 ${openIndices.length} 個可分配的組${lockedNote} — 請增加組數或減少組長`);
  }

  const tagOf = options.balanceByKey;
  const tagCount = (group: T[], tag: string) => {
    let count = 0;
    for (const member of group) if (tagOf?.(member) === tag) count += 1;
    return count;
  };
  /** 在多個候選組中依序比較：同標籤人數少者優先，其次總人數少者；平手維持 candidates 的順序（呼叫端先洗牌）。 */
  const pickBestGroup = (candidates: number[], member: T) => {
    const tag = tagOf ? tagOf(member) : "";
    let best = candidates[0];
    for (const index of candidates) {
      if (tag) {
        const candidateCount = tagCount(groups[index], tag);
        const bestCount = tagCount(groups[best], tag);
        if (candidateCount !== bestCount) {
          if (candidateCount < bestCount) best = index;
          continue;
        }
      }
      if (groups[index].length < groups[best].length) best = index;
    }
    return best;
  };

  for (const leader of cryptoShuffle(freeLeaders)) {
    const candidates = cryptoShuffle(openIndices.filter((index) => !leaderAtGroup.has(index)));
    if (candidates.length === 0) {
      throw new Error(`指定了 ${freeLeaders.length} 位組長，但只有 ${openIndices.length} 個可分配的組${lockedNote} — 請增加組數或減少組長`);
    }
    const pick = pickBestGroup(candidates, leader);
    groups[pick].push(leader);
    leaderAtGroup.set(pick, keyOf(leader));
    leaderKeySet.add(keyOf(leader));
    settled.add(keyOf(leader));
  }

  // 3) 「不同組」規則：每條規則先標記已被前面規則／組長／鎖定組安置的成員占用的組，
  //    剩下的人洗牌後放進該規則尚未占用、同標籤最少、總人數最少的未鎖定組。
  for (const rule of separationRules) {
    const labels = rule.map(labelOf).join("、");
    const usedGroups = new Set<number>();
    const unplaced: T[] = [];
    for (const member of rule) {
      const key = keyOf(member);
      if (settled.has(key)) {
        const at = groups.findIndex((group) => group.some((item) => keyOf(item) === key));
        if (usedGroups.has(at)) throw new Error(`「${labels}」無法同時分開：其中成員被鎖在同一組或重複規則占用同一組 — 請調整規則或解除鎖定`);
        usedGroups.add(at);
      } else {
        unplaced.push(member);
      }
    }
    for (const member of cryptoShuffle(unplaced)) {
      const candidates = openIndices.filter((index) => !usedGroups.has(index));
      if (candidates.length === 0) throw new Error(`「${labels}」與其他規則衝突，無法排出不同組 — 請增加組數或調整規則`);
      const pick = pickBestGroup(candidates, member);
      groups[pick].push(member);
      usedGroups.add(pick);
      settled.add(keyOf(member));
    }
  }

  // 4) 其餘的人洗牌後依「該標籤最少、再依目前最缺人」的未鎖定組填入。
  const rest = cryptoShuffle(members.filter((member) => !settled.has(keyOf(member))));
  if (rest.length > 0 && openIndices.length === 0) {
    throw new Error(`所有組都已鎖定，還有 ${rest.length} 位成員沒有位置 — 請先解除鎖定或增加組數`);
  }
  for (const member of rest) {
    const pick = pickBestGroup(openIndices, member);
    groups[pick].push(member);
  }

  // 5) 讓未鎖定組人數最多差 1：把可自由移動的成員（非組長、非規則成員、非鎖定）從最大組搬到最小組。
  //    規則／組長／鎖定組造成的失衡不在保證內；鎖定組一律不動。
  for (let guard = 0; guard < members.length && openIndices.length > 1; guard += 1) {
    let from = openIndices[0];
    for (const index of openIndices) if (groups[index].length > groups[from].length) from = index;
    let to = openIndices.find((index) => index !== from)!;
    for (const index of openIndices) {
      if (index !== from && groups[index].length < groups[to].length) to = index;
    }
    if (groups[from].length - groups[to].length <= 1) break;
    let moveIndex = -1;
    let moveTo = to;
    let moveScore = -Infinity;
    for (let position = 0; position < groups[from].length; position += 1) {
      const member = groups[from][position];
      if (settled.has(keyOf(member))) continue;
      const tag = tagOf ? tagOf(member) : "";
      if (!tag) {
        if (moveScore < 0) { moveIndex = position; moveTo = to; moveScore = 0; }
        continue;
      }
      let target = to;
      for (const index of openIndices) {
        if (index === from || groups[index].length !== groups[to].length) continue;
        if (tagCount(groups[index], tag) < tagCount(groups[target], tag)) target = index;
      }
      const score = tagCount(groups[from], tag) - tagCount(groups[target], tag);
      if (score > moveScore) { moveIndex = position; moveTo = target; moveScore = score; }
    }
    if (moveIndex < 0) break; // 剩下的人都不能動（都是組長或規則成員）
    const [moved] = groups[from].splice(moveIndex, 1);
    groups[moveTo].push(moved);
  }

  // 6) 每組自動選一位組長：已有組長的組不動，其他人隨機選一位並排到最前面。
  if (options.autoLeaders) {
    for (let index = 0; index < groupCount; index += 1) {
      const group = groups[index];
      if (group.length === 0) continue;
      if (group.some((member) => leaderKeySet.has(keyOf(member)))) continue;
      const leader = group[cryptoRandomIndex(group.length)];
      leaderKeySet.add(keyOf(leader));
      groups[index] = [leader, ...group.filter((member) => member !== leader)];
    }
  }

  return { groups, groupCount, leaderKeys: [...leaderKeySet] };
}

export function groupsToText(groups: string[][]) {
  return groups.map((members, index) => `第 ${index + 1} 組（${members.length} 人）：${members.join("、")}`).join("\n");
}

export function groupsToCsv(groups: string[][]) {
  const rows = [["組別", "成員"]];
  groups.forEach((members, index) => {
    for (const member of members) rows.push([`第 ${index + 1} 組`, member]);
  });
  const field = (value: string) => (/[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
  // 前置 BOM 讓 Excel 以 UTF-8 開啟中文欄位。
  return `\uFEFF${rows.map((row) => row.map(field).join(",")).join("\r\n")}`;
}

/** 解析「指定組長」：一行一個名字，去空白、去重複。 */
export function parseLeaderNames(rawText: string) {
  return [...new Set(rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))];
}

export function personnelGroupsToText(groups: PersonnelMember[][], leaderIds: string[] = []) {
  const leaders = new Set(leaderIds);
  return groups
    .map((members, index) => {
      const leader = members.find((member) => leaders.has(member.id));
      const head = leader
        ? `第 ${index + 1} 組（${members.length} 人｜組長：${leader.name}）`
        : `第 ${index + 1} 組（${members.length} 人）`;
      return `${head}：${members.map((member) => member.department ? `${member.name}（${member.department}）` : member.name).join("、")}`;
    })
    .join("\n");
}

/** 匯出時固定使用 UTF-8 BOM；即使輸入沒有部門欄，也會保留空的部門欄。有組長時多一欄「角色」。 */
export function personnelGroupsToCsv(groups: PersonnelMember[][], sourceHeaders: string[] = ["姓名", "部門"], leaderIds: string[] = []) {
  const leaders = new Set(leaderIds);
  const withRole = leaders.size > 0;
  const headers = [...sourceHeaders];
  if (!headers.some(isDepartmentHeader)) headers.push("部門");
  const rows = [withRole ? ["組別", "角色", ...headers] : ["組別", ...headers]];
  groups.forEach((members, index) => {
    for (const member of members) {
      const fields = [...member.fields, ...Array.from({ length: Math.max(0, headers.length - member.fields.length) }, () => "")].slice(0, headers.length);
      rows.push(withRole
        ? [`第 ${index + 1} 組`, leaders.has(member.id) ? "組長" : "組員", ...fields]
        : [`第 ${index + 1} 組`, ...fields]);
    }
  });
  const field = (value: string) => /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
  return `\uFEFF${rows.map((row) => row.map(field).join(",")).join("\r\n")}`;
}
