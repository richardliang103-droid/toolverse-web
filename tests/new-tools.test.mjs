import assert from "node:assert/strict";
import test from "node:test";
import {
  BINGO_COLUMN_LETTERS,
  BINGO_FREE_LABEL,
  BINGO_WORD_PRESETS,
  bingoLetterForNumber,
  bingoWordPool,
  buildBingoCallPool,
  drawBingoCall,
  generateBingoCards,
  isBingoFreeCell,
  paginateBingoCards,
  parseBingoWords,
  remainingBingoCalls,
  resolveDrawnCalls,
} from "../lib/bingo.ts";
import {
  buildGiftLink,
  buildSantaLinkEntries,
  buildSecretSantaAssignments,
  decodeGiftPayload,
  encodeGiftPayload,
  ensureSantaNames,
  parseSantaNames,
  readGiftTokenFromHash,
} from "../lib/secret-santa.ts";
import {
  buildEliminationBracket,
  buildRoundRobinSchedule,
  eliminationPlayedMatchCount,
  ensureTournamentTeams,
  layoutEliminationBracket,
  parseTournamentTeams,
  shuffleTeamOrder,
} from "../lib/tournament.ts";
import {
  buildRaffleTickets,
  paginateRaffleTickets,
  raffleFieldLabels,
} from "../lib/raffle.ts";

// ───────────────────────── 賓果 ─────────────────────────

test("bingo：字詞解析去空白、去重複，支援換行與逗號、頓號", () => {
  assert.deepEqual(parseBingoWords("紅包\n 春聯 \n紅包、年糕, 水餃\n\n"), ["紅包", "春聯", "年糕", "水餃"]);
  assert.deepEqual(parseBingoWords(""), []);
});

test("bingo：預設題庫都有至少 24 個不重複的詞", () => {
  for (const preset of BINGO_WORD_PRESETS) {
    assert.ok(preset.words.length >= 24, `${preset.label} 少於 24 個`);
    assert.equal(new Set(preset.words).size, preset.words.length, `${preset.label} 有重複詞`);
    assert.deepEqual(bingoWordPool(preset.id, ""), [...preset.words]);
  }
  assert.deepEqual(bingoWordPool("custom", "甲、乙、甲\n丙"), ["甲", "乙", "丙"]);
});

test("bingo：數字叫號池 1–75 與 B/I/N/G/O 欄位對應", () => {
  const pool = buildBingoCallPool("numbers", []);
  assert.equal(pool.length, 75);
  assert.equal(pool[0].label, "B 1");
  assert.equal(pool[15].label, "I 16");
  assert.equal(pool[30].label, "N 31");
  assert.equal(pool[45].label, "G 46");
  assert.equal(pool[74].label, "O 75");
  assert.equal(bingoLetterForNumber(15), "B");
  assert.equal(bingoLetterForNumber(75), "O");
  assert.equal(bingoLetterForNumber(0), "");
  assert.equal(bingoLetterForNumber(76), "");
  assert.deepEqual(BINGO_COLUMN_LETTERS, ["B", "I", "N", "G", "O"]);
});

test("bingo：數字卡符合欄位範圍、每欄不重複、中心是免費", () => {
  const cards = generateBingoCards("numbers", [], 30);
  assert.equal(cards.length, 30);
  assert.equal(new Set(cards.map((card) => card.cells.join("\u0001"))).size, 30, "30 張卡要彼此不同");
  const ranges = [[1, 15], [16, 30], [31, 45], [46, 60], [61, 75]];
  for (const card of cards) {
    assert.equal(card.cells.length, 25);
    assert.equal(card.cells[12], BINGO_FREE_LABEL);
    assert.equal(isBingoFreeCell(card.cells[12]), true);
    for (let column = 0; column < 5; column += 1) {
      const values = [];
      for (let row = 0; row < 5; row += 1) {
        const cell = card.cells[row * 5 + column];
        if (row === 2 && column === 2) continue;
        const value = Number(cell);
        assert.ok(Number.isInteger(value), `${cell} 不是整數`);
        assert.ok(value >= ranges[column][0] && value <= ranges[column][1], `${value} 不在第 ${column + 1} 欄範圍`);
        values.push(value);
      }
      assert.equal(new Set(values).size, values.length, "同一欄不可重複");
      assert.equal(values.length, column === 2 ? 4 : 5);
    }
  }
});

test("bingo：字詞卡使用 24 個不同字詞且中心是免費", () => {
  const words = Array.from({ length: 26 }, (_, index) => `詞${index + 1}`);
  const cards = generateBingoCards("words", words, 10);
  assert.equal(cards.length, 10);
  assert.equal(new Set(cards.map((card) => card.cells.join("\u0001"))).size, 10);
  for (const card of cards) {
    assert.equal(card.cells[12], BINGO_FREE_LABEL);
    const values = card.cells.filter((cell) => cell !== BINGO_FREE_LABEL);
    assert.equal(values.length, 24);
    assert.equal(new Set(values).size, 24);
    for (const value of values) assert.ok(words.includes(value));
  }
});

test("bingo：張數與字詞數的錯誤訊息", () => {
  assert.throws(() => generateBingoCards("numbers", [], 0), /卡片張數需為 1–30/);
  assert.throws(() => generateBingoCards("numbers", [], 31), /卡片張數需為 1–30/);
  assert.throws(() => generateBingoCards("words", Array.from({ length: 23 }, (_, i) => `詞${i}`), 1), /至少需要 24 個不同字詞/);
  assert.throws(() => generateBingoCards("words", Array.from({ length: 24 }, (_, i) => `詞${i % 20}`), 1), /至少需要 24 個不同字詞/);
});

test("bingo：叫號抽完一輪不重複，池子空了回傳 null", () => {
  const pool = buildBingoCallPool("words", ["甲", "乙", "丙", "丁"]);
  const drawn = [];
  for (let index = 0; index < pool.length; index += 1) {
    const item = drawBingoCall(pool, drawn);
    assert.ok(item);
    assert.ok(!drawn.includes(item.key));
    drawn.push(item.key);
  }
  assert.equal(new Set(drawn).size, pool.length);
  assert.equal(drawBingoCall(pool, drawn), null);
  assert.equal(remainingBingoCalls(pool, []), 4);
  assert.equal(remainingBingoCalls(pool, drawn), 0);
});

test("bingo：叫號紀錄順序保留、略過不在目前池子的舊項目", () => {
  const pool = buildBingoCallPool("words", ["甲", "乙", "丙"]);
  const resolved = resolveDrawnCalls(pool, ["丙", "舊的", "甲"]);
  assert.deepEqual(resolved.map((item) => item.label), ["丙", "甲"]);
});

test("bingo：每頁兩張卡分頁", () => {
  const cards = generateBingoCards("numbers", [], 5);
  const pages = paginateBingoCards(cards);
  assert.deepEqual(pages.map((page) => page.length), [2, 2, 1]);
  assert.equal(pages.flat().length, 5);
});

// ───────────────────────── 交換禮物 ─────────────────────────

test("santa：名單驗證（至少 3 人、不可重複、去空白）", () => {
  assert.deepEqual(parseSantaNames(" 小明 \n\n小美\r\n阿華\n"), ["小明", "小美", "阿華"]);
  assert.throws(() => ensureSantaNames(["小明", "小美"]), /至少需要 3 位/);
  assert.throws(() => ensureSantaNames(["小明", "小美", "小明"]), /重複的名字「小明」/);
  assert.deepEqual(ensureSantaNames(["小明", "小美", "阿華"]), ["小明", "小美", "阿華"]);
});

test("santa：單圈配對不漏人、不抽自己、不互送", () => {
  const names = ["甲", "乙", "丙", "丁", "戊"];
  for (let round = 0; round < 20; round += 1) {
    const assignments = buildSecretSantaAssignments(names);
    assert.equal(assignments.length, names.length);
    assert.deepEqual(assignments.map((a) => a.giver).sort(), [...names].sort());
    assert.deepEqual(assignments.map((a) => a.recipient).sort(), [...names].sort());
    const recipientOf = new Map(assignments.map((a) => [a.giver, a.recipient]));
    for (const { giver, recipient } of assignments) {
      assert.notEqual(giver, recipient, "不能抽到自己");
      assert.notEqual(recipientOf.get(recipient), giver, "不能兩人互送");
    }
    // 單一圈：從甲走 5 步會剛好走完所有人。
    const visited = new Set();
    let cursor = names[0];
    for (let step = 0; step < names.length; step += 1) {
      visited.add(cursor);
      cursor = recipientOf.get(cursor);
    }
    assert.equal(visited.size, names.length);
    assert.equal(cursor, names[0]);
  }
});

test("santa：配對 payload 可用 URL-safe token 往返，中文不變形", () => {
  const payload = { giver: "王小明", recipient: "林雅婷", budget: "500 元", date: "12/24 晚間", title: "聖誕交換禮物" };
  const token = encodeGiftPayload(payload);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeGiftPayload(token), payload);
});

test("santa：壞掉的 token 各種情況都回 null", () => {
  assert.equal(decodeGiftPayload(""), null);
  assert.equal(decodeGiftPayload("!!!!"), null);
  assert.equal(decodeGiftPayload("a".repeat(5000)), null);
  assert.equal(decodeGiftPayload("bm90LWpzb24"), null); // "not-json"
  const wrongVersion = Buffer.from(JSON.stringify({ v: 2, f: "甲", t: "乙" })).toString("base64url");
  assert.equal(decodeGiftPayload(wrongVersion), null);
  const missingRecipient = Buffer.from(JSON.stringify({ v: 1, f: "甲" })).toString("base64url");
  assert.equal(decodeGiftPayload(missingRecipient), null);
});

test("santa：hash 讀 token 與組連結會清掉舊 hash", () => {
  assert.equal(readGiftTokenFromHash("#gift=abc_123-XYZ"), "abc_123-XYZ");
  assert.equal(readGiftTokenFromHash("#other=1"), null);
  assert.equal(readGiftTokenFromHash(""), null);
  const payload = { giver: "甲", recipient: "乙", budget: "", date: "", title: "" };
  const link = buildGiftLink("https://toolverse-web.vercel.app/tools/secret-santa#old", payload);
  assert.ok(link.startsWith("https://toolverse-web.vercel.app/tools/secret-santa#gift="));
  const token = readGiftTokenFromHash(new URL(link).hash);
  assert.deepEqual(decodeGiftPayload(token), payload);
});

test("santa：整批連結各自解出正確收禮者，共同欄位都帶著", () => {
  const assignments = buildSecretSantaAssignments(["甲", "乙", "丙", "丁"]);
  const entries = buildSantaLinkEntries(assignments, { budget: "300", date: "週五", title: "尾牙" });
  assert.equal(entries.length, 4);
  for (const entry of entries) {
    const payload = decodeGiftPayload(entry.token);
    assert.ok(payload);
    assert.equal(payload.giver, entry.giver);
    assert.equal(payload.budget, "300");
    assert.equal(payload.date, "週五");
    assert.equal(payload.title, "尾牙");
  }
  assert.deepEqual(entries.map((entry) => decodeGiftPayload(entry.token).recipient).sort(), ["丁", "丙", "乙", "甲"].sort());
});

// ───────────────────────── 賽程表 ─────────────────────────

test("tournament：隊名驗證（2–32 隊、不可重複、長度上限）", () => {
  assert.deepEqual(parseTournamentTeams("紅隊\n\n 藍隊 \r\n黃隊"), ["紅隊", "藍隊", "黃隊"]);
  assert.throws(() => ensureTournamentTeams(["紅隊"]), /至少需要 2 隊/);
  assert.throws(() => ensureTournamentTeams(Array.from({ length: 33 }, (_, i) => `隊${i}`)), /最多 32 隊/);
  assert.throws(() => ensureTournamentTeams(["紅隊", "紅隊"]), /隊名重複/);
  assert.throws(() => ensureTournamentTeams(["一".repeat(25), "藍隊"]), /太長/);
});

function entrantsOf(match) {
  return [match.home, match.away];
}

test("tournament：各種隊數的淘汰賽補輪空、晉級與場數", () => {
  const sizes = [2, 3, 5, 8, 9, 15, 16, 17, 31, 32];
  for (const count of sizes) {
    const teams = Array.from({ length: count }, (_, index) => `隊${index + 1}`);
    const bracket = buildEliminationBracket(teams);
    const size = 2 ** Math.ceil(Math.log2(count));
    assert.equal(bracket.size, size);
    assert.equal(bracket.byeCount, size - count);
    assert.equal(bracket.rounds.length, Math.log2(size));
    assert.equal(eliminationPlayedMatchCount(bracket), count - 1);

    const firstRound = bracket.rounds[0];
    assert.equal(firstRound.matches.length, size / 2);
    const firstTeams = [];
    let byes = 0;
    for (const match of firstRound.matches) {
      const kinds = entrantsOf(match).map((entrant) => entrant.kind);
      assert.ok(!(kinds[0] === "bye" && kinds[1] === "bye"), "同一場不能兩邊都輪空");
      for (const entrant of entrantsOf(match)) {
        if (entrant.kind === "team") firstTeams.push(entrant.name);
        if (entrant.kind === "bye") byes += 1;
        assert.notEqual(entrant.kind, "pending");
      }
    }
    assert.equal(byes, size - count);
    assert.deepEqual([...firstTeams].sort(), [...teams].sort(), "第一輪要剛好放進所有隊伍一次");

    // 每個輪空隊伍都要出現在第二輪（若有）的座位上。
    if (bracket.rounds.length > 1) {
      const secondEntrants = bracket.rounds[1].matches.flatMap(entrantsOf).filter((e) => e.kind === "team").map((e) => e.name).sort();
      const byeTeams = firstRound.matches
        .filter((match) => match.away.kind === "bye")
        .map((match) => (match.home.kind === "team" ? match.home.name : ""))
        .sort();
      assert.deepEqual(secondEntrants, byeTeams, `隊數 ${count} 的輪空晉級不對`);
    }
    // 決賽標籤與前面各輪
    assert.equal(bracket.rounds.at(-1).label, "決賽");
    if (bracket.rounds.length > 2) assert.equal(bracket.rounds[0].label, `${size} 強`);
  }
});

test("tournament：5 隊淘汰賽的具體結構（8 強 → 4 強 → 決賽）", () => {
  const bracket = buildEliminationBracket(["A", "B", "C", "D", "E"]);
  assert.equal(bracket.size, 8);
  assert.equal(bracket.byeCount, 3);
  assert.deepEqual(bracket.rounds.map((round) => round.label), ["8 強", "4 強", "決賽"]);
  assert.deepEqual(bracket.rounds.map((round) => round.matches.length), [4, 2, 1]);
  assert.equal(eliminationPlayedMatchCount(bracket), 4);
});

test("tournament：淘汰賽版面框數、連接線與座標都在範圍內", () => {
  for (const count of [2, 5, 8, 16, 32]) {
    const bracket = buildEliminationBracket(Array.from({ length: count }, (_, i) => `隊${i + 1}`));
    const layout = layoutEliminationBracket(bracket);
    const totalMatches = bracket.rounds.reduce((total, round) => total + round.matches.length, 0);
    assert.equal(layout.boxes.length, totalMatches);
    assert.equal(layout.columns.length, bracket.rounds.length);
    assert.equal(layout.connectors.length, Math.max(0, (bracket.size - 2)));
    assert.equal(layout.compact, count > 16);
    for (const box of layout.boxes) {
      assert.ok(box.x >= 0 && box.x + box.w <= layout.width, `x 超出範圍（${count} 隊）`);
      assert.ok(box.y >= 0 && box.y + box.h <= layout.height, `y 超出範圍（${count} 隊）`);
    }
    for (let index = 1; index < layout.columns.length; index += 1) {
      assert.ok(layout.columns[index].x > layout.columns[index - 1].x);
    }
  }
});

test("tournament：循環賽每對只打一次、奇數隊每輪剛好一隊輪空", () => {
  for (const count of [2, 3, 4, 5, 6, 8]) {
    const teams = Array.from({ length: count }, (_, index) => `隊${index + 1}`);
    const rounds = buildRoundRobinSchedule(teams);
    assert.equal(rounds.length, count % 2 === 0 ? count - 1 : count);
    const pairs = new Set();
    const byeCounts = new Map(teams.map((team) => [team, 0]));
    for (const round of rounds) {
      const expectedMatches = Math.floor(count / 2);
      assert.equal(round.matches.length, expectedMatches, `${count} 隊第 ${round.round} 輪場數`);
      assert.equal(round.byes.length, count % 2 === 0 ? 0 : 1);
      for (const bye of round.byes) byeCounts.set(bye, (byeCounts.get(bye) ?? 0) + 1);
      for (const match of round.matches) {
        const key = [match.home, match.away].sort().join("|");
        assert.ok(!pairs.has(key), `重複對戰：${key}`);
        pairs.add(key);
      }
    }
    assert.equal(pairs.size, (count * (count - 1)) / 2);
    if (count % 2 === 1) {
      for (const team of teams) assert.equal(byeCounts.get(team), 1, `${team} 應輪空一次`);
    }
    // 主客場盡量平均：偶數隊每人場次是奇數，差距最多 1；奇數隊差距最多 2。
    const homeCount = new Map(teams.map((team) => [team, 0]));
    const awayCount = new Map(teams.map((team) => [team, 0]));
    for (const round of rounds) {
      for (const match of round.matches) {
        homeCount.set(match.home, (homeCount.get(match.home) ?? 0) + 1);
        awayCount.set(match.away, (awayCount.get(match.away) ?? 0) + 1);
      }
    }
    for (const team of teams) {
      const diff = Math.abs((homeCount.get(team) ?? 0) - (awayCount.get(team) ?? 0));
      assert.ok(diff <= (count % 2 === 0 ? 1 : 2), `${count} 隊 ${team} 主客場差 ${diff}`);
    }
  }
});

test("tournament：循環賽 32 隊的完整對戰數，以及抽籤是排列", () => {
  const teams = Array.from({ length: 32 }, (_, i) => `隊${i + 1}`);
  const rounds = buildRoundRobinSchedule(teams);
  assert.equal(rounds.length, 31);
  assert.equal(rounds.reduce((total, round) => total + round.matches.length, 0), (32 * 31) / 2);
  const shuffled = shuffleTeamOrder(teams);
  assert.deepEqual([...shuffled].sort(), [...teams].sort());
});

// ───────────────────────── 抽獎券 ─────────────────────────

test("raffle：連號與補零寬度跟著最大號走", () => {
  const simple = buildRaffleTickets(1, 12);
  assert.equal(simple.length, 12);
  assert.deepEqual(simple.map((ticket) => ticket.label), ["001", "002", "003", "004", "005", "006", "007", "008", "009", "010", "011", "012"]);
  assert.deepEqual(simple.map((ticket) => ticket.number), Array.from({ length: 12 }, (_, i) => i + 1));

  const crossing = buildRaffleTickets(98, 5);
  assert.deepEqual(crossing.map((ticket) => ticket.label), ["098", "099", "100", "101", "102"]);

  const big = buildRaffleTickets(9998, 5);
  assert.deepEqual(big.map((ticket) => ticket.label), ["09998", "09999", "10000", "10001", "10002"]);
});

test("raffle：起始、張數與上限錯誤", () => {
  assert.throws(() => buildRaffleTickets(0, 10), /起始號碼/);
  assert.throws(() => buildRaffleTickets(1, 0), /張數/);
  assert.throws(() => buildRaffleTickets(1, 501), /張數/);
  assert.throws(() => buildRaffleTickets(1.5, 3), /起始號碼/);
  assert.throws(() => buildRaffleTickets(1, 2.5), /張數/);
  assert.throws(() => buildRaffleTickets(99998, 5), /最多到 99999/);
  assert.equal(buildRaffleTickets(1, 500).length, 500);
});

test("raffle：每頁 8 張分頁與欄位選項", () => {
  const pages = paginateRaffleTickets(buildRaffleTickets(1, 20));
  assert.deepEqual(pages.map((page) => page.length), [8, 8, 4]);
  assert.deepEqual(pages.flat().map((ticket) => ticket.number), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.throws(() => paginateRaffleTickets([], 0), /每頁張數/);
  assert.deepEqual(raffleFieldLabels({ showName: true, showPhone: false }), ["姓名"]);
  assert.deepEqual(raffleFieldLabels({ showName: true, showPhone: true }), ["姓名", "電話"]);
  assert.deepEqual(raffleFieldLabels({ showName: false, showPhone: false }), []);
});
