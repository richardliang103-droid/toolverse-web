import assert from "node:assert/strict";
import test from "node:test";
import { groupsToCsv, groupsToText, parseLeaderNames, parsePersonnelRoster, parseSeparationRules, personnelGroupsToCsv, personnelGroupsToText, resolveGroupCount, splitIntoGroups } from "../lib/groups.ts";

const NAMES = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

test("resolveGroupCount handles both modes and edge cases", () => {
  assert.equal(resolveGroupCount(10, "byCount", 3), 3);
  assert.equal(resolveGroupCount(10, "byCount", 99), 10); // 組數不會超過人數
  assert.equal(resolveGroupCount(10, "bySize", 4), 3);    // 每組 4 人 → 3 組
  assert.equal(resolveGroupCount(10, "bySize", 10), 1);
  assert.equal(resolveGroupCount(10, "bySize", 1), 10);
  assert.equal(resolveGroupCount(0, "byCount", 3), 0);
  assert.equal(resolveGroupCount(10, "byCount", 0), 0);
  assert.equal(resolveGroupCount(10, "bySize", -2), 0);
  assert.equal(resolveGroupCount(10, "byCount", 2.5), 0);
});

test("splitIntoGroups keeps every member exactly once", () => {
  const { groups } = splitIntoGroups(NAMES, "byCount", 3);
  const flattened = groups.flat().sort();
  assert.deepEqual(flattened, [...NAMES].sort());
});

test("splitIntoGroups balances sizes within one member", () => {
  const { groups, groupCount } = splitIntoGroups(NAMES, "byCount", 3);
  assert.equal(groupCount, 3);
  const sizes = groups.map((group) => group.length);
  assert.deepEqual(sizes, [4, 3, 3]); // 多的往前面組放
});

test("splitIntoGroups bySize computes the right number of groups", () => {
  const { groups } = splitIntoGroups(NAMES, "bySize", 4);
  assert.equal(groups.length, 3);
  for (const group of groups) assert.ok(group.length >= 3 && group.length <= 4);
});

test("splitIntoGroups throws on empty or invalid input", () => {
  assert.throws(() => splitIntoGroups([], "byCount", 3));
  assert.throws(() => splitIntoGroups(NAMES, "byCount", 0));
});

test("splitIntoGroups actually shuffles", () => {
  // 20 人分 1 組，重複 12 次至少要出現一次與原順序不同的排列。
  const many = Array.from({ length: 20 }, (_, index) => `p${index}`);
  const different = Array.from({ length: 12 }, () => splitIntoGroups(many, "byCount", 1).groups[0].join(","))
    .some((order) => order !== many.join(","));
  assert.ok(different, "洗牌 12 次全部保持原順序，機率上幾乎不可能");
});

test("text and csv exports include every group and member", () => {
  const groups = [["小明", "小美"], ["Alex"]];
  const text = groupsToText(groups);
  assert.match(text, /第 1 組（2 人）：小明、小美/);
  assert.match(text, /第 2 組（1 人）：Alex/);
  const csv = groupsToCsv(groups);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /第 1 組,小明/);
  assert.match(csv, /第 2 組,Alex/);
  assert.equal(csv.split("\r\n").length, 4); // 表頭 + 3 位成員
});

test("personnel roster keeps department columns through grouping export", () => {
  const roster = parsePersonnelRoster("\uFEFF姓名,部門,員編\r\n小明,行銷,A001\r\n小美,工程,A002");
  assert.deepEqual(roster.headers, ["姓名", "部門", "員編"]);
  assert.deepEqual(roster.members.map((member) => [member.name, member.department, member.fields[2]]), [
    ["小明", "行銷", "A001"],
    ["小美", "工程", "A002"],
  ]);
  const csv = personnelGroupsToCsv([roster.members], roster.headers);
  assert.match(csv, /組別,姓名,部門,員編/);
  assert.match(csv, /第 1 組,小明,行銷,A001/);
});

test("plain name lists export an empty department column for future re-upload", () => {
  const roster = parsePersonnelRoster("小明\n小美");
  const csv = personnelGroupsToCsv([roster.members], roster.headers);
  assert.match(csv, /組別,姓名,部門/);
  assert.match(csv, /第 1 組,小明,/);
});

test("separation rules keep listed members in different groups", () => {
  const groupOf = (groups, name) => groups.findIndex((group) => group.includes(name));
  for (let round = 0; round < 12; round += 1) {
    const { groups } = splitIntoGroups(NAMES, "byCount", 3, [["甲", "乙"], ["甲", "丙"]]);
    assert.notEqual(groupOf(groups, "甲"), groupOf(groups, "乙"));
    assert.notEqual(groupOf(groups, "甲"), groupOf(groups, "丙"));
    assert.deepEqual(groups.flat().sort(), [...NAMES].sort());
    const sizes = groups.map((group) => group.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `組距超過 1：${sizes}`);
  }
});

test("separation rules reject impossible constraints", () => {
  assert.throws(() => splitIntoGroups(NAMES, "byCount", 2, [["甲", "乙", "丙"]]), /請增加組數/);
});

test("parseSeparationRules filters unknown names and short rules", () => {
  const rules = parseSeparationRules("甲, 乙\n路人, 甲\n丙、丁\n甲", ["甲", "乙", "丙", "丁"]);
  assert.deepEqual(rules, [["甲", "乙"], ["丙", "丁"]]);
});

test("parseLeaderNames trims, drops blanks and dedupes", () => {
  assert.deepEqual(parseLeaderNames(" 甲 \n\n乙\r\n甲\n"), ["甲", "乙"]);
  assert.deepEqual(parseLeaderNames("  \n "), []);
});

test("designated leaders each lead a different group and sit first", () => {
  for (let round = 0; round < 12; round += 1) {
    const { groups, leaderKeys } = splitIntoGroups(NAMES, "byCount", 4, [], undefined, { leaders: ["甲", "乙", "丙"] });
    assert.deepEqual([...leaderKeys].sort(), ["甲", "乙", "丙"].sort());
    const leaderGroups = ["甲", "乙", "丙"].map((name) => groups.findIndex((group) => group.includes(name)));
    assert.equal(new Set(leaderGroups).size, 3, "每位組長要帶不同的組");
    for (const leader of ["甲", "乙", "丙"]) {
      const index = groups.findIndex((group) => group.includes(leader));
      assert.equal(groups[index][0], leader, "組長要排在該組第一位");
    }
    const sizes = groups.map((group) => group.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `組距超過 1：${sizes}`);
    assert.deepEqual(groups.flat().sort(), [...NAMES].sort());
  }
});

test("more designated leaders than groups is rejected with a clear message", () => {
  assert.throws(
    () => splitIntoGroups(NAMES, "byCount", 2, [], undefined, { leaders: ["甲", "乙", "丙"] }),
    /指定了 3 位組長，但只有 2 個可分配的組/,
  );
});

test("autoLeaders gives every group exactly one leader and puts them first", () => {
  for (let round = 0; round < 8; round += 1) {
    const { groups, leaderKeys } = splitIntoGroups(NAMES, "byCount", 3, [], undefined, { autoLeaders: true });
    assert.equal(leaderKeys.length, 3);
    assert.equal(new Set(leaderKeys).size, 3);
    for (const group of groups) {
      assert.ok(leaderKeys.includes(group[0]), "自動選出的組長要排第一位");
      assert.equal(group.filter((member) => leaderKeys.includes(member)).length, 1);
    }
  }
});

test("autoLeaders keeps designated leaders and fills only the remaining groups", () => {
  const { groups, leaderKeys } = splitIntoGroups(NAMES, "byCount", 3, [], undefined, { leaders: ["甲"], autoLeaders: true });
  assert.equal(leaderKeys.length, 3);
  assert.ok(leaderKeys.includes("甲"));
  assert.equal(groups.findIndex((group) => group.includes("甲")) >= 0, true);
  assert.equal(groups.find((group) => group.includes("甲"))[0], "甲");
});

test("locked groups keep their members and slot while the rest reshuffle", () => {
  const first = splitIntoGroups(NAMES, "byCount", 3).groups;
  const locked = first[1];
  const signatures = new Set([first.map((group) => group.join(",")).join("|")]);
  for (let round = 0; round < 10; round += 1) {
    const { groups } = splitIntoGroups(NAMES, "byCount", 3, [], undefined, { lockedGroups: [{ index: 1, members: locked }] });
    assert.deepEqual(groups[1], locked);
    assert.deepEqual(groups.flat().sort(), [...NAMES].sort());
    const sizes = groups.map((group) => group.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `組距超過 1：${sizes}`);
    signatures.add(groups.map((group) => group.join(",")).join("|"));
  }
  assert.ok(signatures.size > 1, "未鎖定的組應該會被重排");
});

test("locked group index beyond the new group count is rejected", () => {
  assert.throws(
    () => splitIntoGroups(NAMES, "byCount", 2, [], undefined, { lockedGroups: [{ index: 2, members: ["甲", "乙"] }] }),
    /第 3 組已鎖定，但新的分組設定只有 2 組/,
  );
});

test("locked group conflicting with a separation rule explains the conflict", () => {
  assert.throws(
    () => splitIntoGroups(NAMES, "byCount", 3, [["甲", "乙"]], undefined, { lockedGroups: [{ index: 0, members: ["甲", "乙"] }] }),
    /無法同時分開/,
  );
});

test("locking every group while members remain unplaced is rejected", () => {
  assert.throws(
    () => splitIntoGroups(NAMES, "byCount", 2, [], undefined, { lockedGroups: [{ index: 0, members: ["甲", "乙"] }, { index: 1, members: ["丙"] }] }),
    /所有組都已鎖定，還有 7 位成員沒有位置/,
  );
});

test("leaders inside locked groups keep that group and free leaders use open groups", () => {
  const first = splitIntoGroups(NAMES, "byCount", 3).groups;
  const lockedGroup = first[0];
  const lockedLeader = lockedGroup[0];
  const otherLeader = NAMES.find((name) => !lockedGroup.includes(name));
  const { groups, leaderKeys } = splitIntoGroups(NAMES, "byCount", 3, [], undefined, {
    leaders: [lockedLeader, otherLeader],
    lockedGroups: [{ index: 0, members: lockedGroup }],
  });
  assert.equal(groups[0][0], lockedLeader);
  assert.deepEqual([...groups[0]].sort(), [...lockedGroup].sort());
  assert.ok(leaderKeys.includes(lockedLeader));
  assert.ok(leaderKeys.includes(otherLeader));
  const otherGroup = groups.findIndex((group) => group.includes(otherLeader));
  assert.notEqual(otherGroup, 0);
  assert.equal(groups[otherGroup][0], otherLeader);
});

test("a locked group keeps its recorded leader without re-designating it", () => {
  const first = splitIntoGroups(NAMES, "byCount", 3, [], undefined, { autoLeaders: true });
  const lockedGroup = first.groups[1];
  const leaderKey = lockedGroup[0];
  const { groups, leaderKeys } = splitIntoGroups(NAMES, "byCount", 3, [], undefined, {
    lockedGroups: [{ index: 1, members: lockedGroup, leaderKey }],
  });
  assert.deepEqual(groups[1], lockedGroup);
  assert.ok(leaderKeys.includes(leaderKey));
});

test("balanceByKey spreads each department evenly across groups", () => {
  const members = [
    ...["a1", "a2", "a3", "a4"].map((name) => ({ name, team: "A" })),
    ...["b1", "b2", "b3", "b4"].map((name) => ({ name, team: "B" })),
    ...["c1", "c2"].map((name) => ({ name, team: "C" })),
  ];
  for (let round = 0; round < 8; round += 1) {
    const { groups } = splitIntoGroups(members, "byCount", 2, [], (member) => member.name, { balanceByKey: (member) => member.team });
    assert.deepEqual(groups.map((group) => group.length).sort(), [5, 5]);
    for (const group of groups) {
      assert.equal(group.filter((member) => member.team === "A").length, 2);
      assert.equal(group.filter((member) => member.team === "B").length, 2);
      assert.equal(group.filter((member) => member.team === "C").length, 1);
    }
  }
});

test("balanceByKey still respects leaders and separation rules", () => {
  const members = [
    ...["a1", "a2", "a3", "a4"].map((name) => ({ name, team: "A" })),
    ...["b1", "b2", "b3", "b4"].map((name) => ({ name, team: "B" })),
  ];
  const byName = (name) => members.find((member) => member.name === name);
  const { groups } = splitIntoGroups(members, "byCount", 2, [[byName("a1"), byName("b1")]], (member) => member.name, {
    balanceByKey: (member) => member.team,
    leaders: [byName("a2"), byName("b2")],
  });
  assert.equal(groups.flat().length, members.length);
  const groupOf = (name) => groups.findIndex((group) => group.some((member) => member.name === name));
  assert.notEqual(groupOf("a1"), groupOf("b1"));
  for (const group of groups) {
    assert.equal(group.length, 4);
    assert.equal(group.filter((member) => member.team === "A").length, 2);
    assert.equal(group.filter((member) => member.team === "B").length, 2);
  }
});

test("separation errors name people instead of object placeholders", () => {
  const roster = parsePersonnelRoster("小明\n小美\n阿華");
  assert.throws(
    () => splitIntoGroups(roster.members, "byCount", 2, [roster.members], (member) => member.id, { labelOf: (member) => member.name }),
    /小明、小美、阿華/,
  );
});

test("exports mark group leaders in text and csv", () => {
  const roster = parsePersonnelRoster("姓名,部門\n小明,行銷\n小美,工程\n阿華,設計");
  const { groups, leaderKeys } = splitIntoGroups(roster.members, "byCount", 2, [], (member) => member.id, {
    leaders: [roster.members[0]],
    labelOf: (member) => member.name,
  });
  assert.equal(leaderKeys.length, 1);
  const text = personnelGroupsToText(groups, leaderKeys);
  assert.match(text, /第 \d 組（\d 人｜組長：小明）/);
  assert.match(text, /小明（行銷）/);
  const csv = personnelGroupsToCsv(groups, roster.headers, leaderKeys);
  assert.match(csv, /組別,角色,姓名,部門/);
  assert.match(csv, /第 \d 組,組長,小明,行銷/);
  assert.match(csv, /組員,小美,工程/);
  assert.match(csv, /組員,阿華,設計/);
});
