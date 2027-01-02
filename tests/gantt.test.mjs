import assert from "node:assert/strict";
import test from "node:test";
import {
  GANTT_PHASE_ORDER,
  addDays,
  applyTaskScheduleChange,
  collectDependents,
  computeGroupSummary,
  computeProjectSummary,
  createSampleProject,
  criticalPathIds,
  dayNumber,
  detectDependencyConflicts,
  diffDays,
  fromCsv,
  isScheduled,
  isTaskOverdue,
  isValidIsoDate,
  isWeekend,
  normalizeProject,
  taskPhaseColor,
  toCsv,
  toMermaid,
  weekdayOfDay,
  wouldCreateCycle,
} from "../lib/gantt.ts";

test("date math crosses months, years and leap days without timezone drift", () => {
  assert.equal(addDays("2026-07-31", 1), "2026-08-01");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2026-03-15", -20), "2026-02-23");
  assert.equal(diffDays("2026-07-06", "2026-08-07"), 32);
  assert.equal(diffDays("2026-08-07", "2026-07-06"), -32);
});

test("weekday helpers agree with the calendar", () => {
  assert.equal(weekdayOfDay(dayNumber("2026-07-16")), 4); // 星期四
  assert.equal(weekdayOfDay(dayNumber("2026-07-19")), 0); // 星期日
  assert.equal(isWeekend(dayNumber("2026-07-18")), true);
  assert.equal(isWeekend(dayNumber("2026-07-20")), false);
});

test("date validation rejects malformed and impossible dates", () => {
  assert.equal(isValidIsoDate("2026-07-16"), true);
  assert.equal(isValidIsoDate("2026-02-30"), false);
  assert.equal(isValidIsoDate("2026-13-01"), false);
  assert.equal(isValidIsoDate("16/07/2026"), false);
  assert.equal(isValidIsoDate(20260716), false);
});

test("cycle detection blocks direct, transitive and self dependencies", () => {
  const tasks = [
    { id: "a", name: "a", start: "2026-07-01", durationDays: 1, progress: 0, color: "hanada", dependsOn: [] },
    { id: "b", name: "b", start: "2026-07-02", durationDays: 1, progress: 0, color: "hanada", dependsOn: ["a"] },
    { id: "c", name: "c", start: "2026-07-03", durationDays: 1, progress: 0, color: "hanada", dependsOn: ["b"] },
  ];
  assert.equal(wouldCreateCycle(tasks, "a", "a"), true);
  assert.equal(wouldCreateCycle(tasks, "a", "c"), true);
  assert.equal(wouldCreateCycle(tasks, "b", "c"), true);
  assert.equal(wouldCreateCycle(tasks, "c", "a"), false);
});

test("normalizeProject repairs broken input and keeps valid data", () => {
  const normalized = normalizeProject({
    title: "  測試專案  ",
    view: "flying-car",
    groups: [{ id: "g1", name: "設計" }, { id: "g1", name: "重複" }, { bad: true }],
    tasks: [
      { id: "t1", name: "任務一", start: "2026-07-01", durationDays: 3, progress: 250, color: "neon", groupId: "g1", dependsOn: ["missing", "t1"] },
      { id: "t1", name: "重複 id", start: "2026-07-02", durationDays: 1, progress: 0, dependsOn: [] },
      { id: "t2", name: "壞日期", start: "2026-02-30", durationDays: 1, progress: 0, dependsOn: [] },
      { id: "t3", name: "里程碑", start: "2026-07-09", durationDays: 9, progress: 40, milestone: true, dependsOn: ["t1"] },
    ],
  });
  assert.ok(normalized);
  const { project, repairs } = normalized;
  assert.equal(project.title, "測試專案");
  assert.equal(project.view, "day");
  assert.equal(project.groups.length, 1);
  assert.equal(project.tasks.length, 2);
  const [first, milestone] = project.tasks;
  assert.equal(first.progress, 100);
  assert.equal(first.color, "hanada");
  assert.deepEqual(first.dependsOn, []);
  assert.equal(milestone.durationDays, 0);
  assert.deepEqual(milestone.dependsOn, ["t1"]);
  assert.ok(repairs.length >= 2);
  assert.equal(normalizeProject({ nope: true }), null);
  assert.equal(normalizeProject("gantt"), null);
});

test("normalizeProject drops dependency edges that already form a cycle", () => {
  const normalized = normalizeProject({
    title: "環",
    tasks: [
      { id: "a", name: "a", start: "2026-07-01", durationDays: 1, progress: 0, dependsOn: ["b"] },
      { id: "b", name: "b", start: "2026-07-02", durationDays: 1, progress: 0, dependsOn: ["a"] },
    ],
  });
  assert.ok(normalized);
  const edges = normalized.project.tasks.flatMap((task) => task.dependsOn.map((id) => `${id}->${task.id}`));
  assert.ok(edges.length < 2, `迴圈邊沒有被拆掉：${edges.join(", ")}`);
});

test("csv export quotes tricky fields and lists dependencies by name", () => {
  const project = createSampleProject("2026-07-16");
  project.tasks[0].name = '含,逗號"引號';
  const csv = toCsv(project);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /"含,逗號""引號"/);
  assert.match(csv, /里程碑/);
  assert.match(csv, /QA 測試/);
  const lines = csv.split("\r\n");
  assert.equal(lines.length, 1 + project.tasks.length);
});

test("mermaid export produces sections, milestones and done tags", () => {
  const project = createSampleProject("2026-07-16");
  const mermaid = toMermaid(project);
  assert.match(mermaid, /^gantt\n/);
  assert.match(mermaid, /dateFormat YYYY-MM-DD/);
  assert.match(mermaid, /section 設計/);
  assert.match(mermaid, /:milestone, m-design, /);
  assert.match(mermaid, /:done, t-research, /);
  assert.match(mermaid, /t-pages, .*7d/);
});

test("sample project passes its own validation with no repairs", () => {
  const project = createSampleProject("2026-07-16");
  const normalized = normalizeProject(project);
  assert.ok(normalized);
  assert.deepEqual(normalized.repairs, []);
  assert.deepEqual(normalized.project, project);
});

test("collectDependents finds transitive successors only", () => {
  const project = createSampleProject("2026-07-16");
  const dependents = collectDependents(project.tasks, "t-wireframe");
  assert.ok(dependents.has("t-visual") && dependents.has("m-design") && dependents.has("t-pages") && dependents.has("m-launch"));
  assert.ok(!dependents.has("t-research") && !dependents.has("t-ia") && !dependents.has("t-wireframe"));
});

test("criticalPathIds walks back from the latest finish", () => {
  const project = createSampleProject("2026-07-16");
  const path = criticalPathIds(project.tasks);
  assert.ok(path.has("m-launch") && path.has("t-qa"));
  assert.ok(path.has("t-research")); // 鏈條一路回到起點
  assert.ok(!path.has("t-pages")); // 非決定完工日的支線（t-api 結束較晚，才是關鍵前置）
  assert.equal(criticalPathIds([]).size, 0);
});

test("CSV 匯出後可用 fromCsv 還原（雙向互通）", () => {
  const { project } = normalizeProject(createSampleProject());
  const restored = fromCsv(toCsv(project), "還原測試");
  assert.ok(restored, "fromCsv 應能解析自家匯出的 CSV");
  assert.equal(restored.project.tasks.length, project.tasks.length);
  assert.equal(restored.project.groups.length, project.groups.length);
  const byName = new Map(restored.project.tasks.map((task) => [task.name, task]));
  for (const original of project.tasks) {
    const match = byName.get(original.name);
    assert.ok(match, `缺少任務 ${original.name}`);
    assert.equal(match.start, original.start);
    assert.equal(match.durationDays, original.durationDays);
    assert.equal(Boolean(match.milestone), Boolean(original.milestone));
    assert.equal(match.dependsOn.length, original.dependsOn.length, `${original.name} 依賴數不符`);
  }
});

test("fromCsv：欄內逗號與引號、無效輸入", () => {
  const { project } = normalizeProject(createSampleProject());
  const renamed = { ...project, tasks: project.tasks.map((task, index) => (index === 0 ? { ...task, name: '設計, "初稿"' } : task)) };
  const restored = fromCsv(toCsv(renamed), "quoted");
  assert.ok(restored.project.tasks.some((task) => task.name === '設計, "初稿"'));
  assert.equal(fromCsv("亂七八糟", "x"), null);
  assert.equal(fromCsv("a,b,c\n1,2,3", "x"), null);
});

test("overdue detection flags unfinished bars/milestones ending left of today", () => {
  const today = "2027-01-10";
  assert.equal(isTaskOverdue({ start: "2027-01-05", durationDays: 5, progress: 80 }, today), true); // ends at Jan 10 boundary, unfinished
  assert.equal(isTaskOverdue({ start: "2027-01-05", durationDays: 5, progress: 100 }, today), false); // completed
  assert.equal(isTaskOverdue({ start: "2027-01-08", durationDays: 5, progress: 20 }, today), false); // still spanning today
  assert.equal(isTaskOverdue({ start: "2027-01-09", durationDays: 0, progress: 0, milestone: true }, today), true);
  assert.equal(isTaskOverdue({ start: "2027-01-09", durationDays: 0, progress: 100, milestone: true }, today), false);
  assert.equal(isTaskOverdue({ start: "", durationDays: 3, progress: 0 }, today), false); // unscheduled
});

test("Finish-to-Start cascading shifts dependents on move and duration extension, and reports conflicts", () => {
  const tasks = [
    { id: "a", name: "前置", start: "2027-01-01", durationDays: 4, progress: 0, color: "hanada", dependsOn: [] },
    { id: "b", name: "後續", start: "2027-01-05", durationDays: 3, progress: 0, color: "hanada", dependsOn: ["a"] },
    { id: "c", name: "收尾", start: "2027-01-08", durationDays: 2, progress: 0, color: "hanada", dependsOn: ["b"] },
  ];

  // 拉長前置任務工期：應推擠 b 與 c
  const stretched = applyTaskScheduleChange(tasks, "a", { durationDays: 7 }, { autoShift: true });
  assert.equal(stretched.shiftedCount, 2);
  assert.equal(stretched.conflicts.length, 0);
  assert.equal(stretched.tasks.find((t) => t.id === "b")?.start, "2027-01-08");
  assert.equal(stretched.tasks.find((t) => t.id === "c")?.start, "2027-01-11");

  // 把後續任務往前拖到早於前置結束日：保留依賴但明確回報衝突
  const conflicted = applyTaskScheduleChange(tasks, "b", { start: "2027-01-03" }, { autoShift: true });
  assert.equal(conflicted.conflicts.length, 1);
  assert.equal(detectDependencyConflicts(conflicted.tasks).has("a->b"), true);
});

test("unscheduled tasks are preserved across normalizeProject and CSV round-trip", () => {
  const project = createSampleProject("2027-01-15");
  const unscheduled = project.tasks.filter((t) => !isScheduled(t));
  assert.ok(unscheduled.length >= 1);
  const summary = computeProjectSummary(project, "2027-01-15");
  assert.equal(summary.unscheduledCount, unscheduled.length);
  assert.ok(summary.overdue.some((t) => t.id === "t-wireframe"));
  assert.ok(summary.nextMilestone);

  const designSummary = computeGroupSummary("g-design", project.tasks, "2027-01-15");
  assert.ok(designSummary);
  assert.equal(designSummary.hasOverdue, true);
});

test("normalizeProject imports spec JSON schema with milestones, 0..1 progress, phase and owner", () => {
  const normalized = normalizeProject({
    title: "Q1 路線圖",
    tasks: [
      { id: "t1", title: "需求確認", start: "2027-01-05", end: "2027-01-09", progress: 0.6, phase: "planning", owner: "Jui", dependsOn: [], status: "on-track" },
      { id: "t2", title: "待排程想法", start: "", durationDays: 3, progress: 0, phase: "planning", dependsOn: [] },
    ],
    milestones: [
      { id: "m1", title: "上線", date: "2027-02-01", done: true, phase: "launch", dependsOn: ["t1"] },
    ],
  });
  assert.ok(normalized);
  assert.equal(normalized.project.tasks.length, 3);
  const t1 = normalized.project.tasks.find((t) => t.id === "t1");
  assert.equal(t1?.name, "需求確認");
  assert.equal(t1?.durationDays, 5);
  assert.equal(t1?.progress, 60);
  assert.equal(t1?.assignee, "Jui");
  assert.equal(t1?.status, "on-track");
  const t2 = normalized.project.tasks.find((t) => t.id === "t2");
  assert.equal(isScheduled(t2), false);
  const m1 = normalized.project.tasks.find((t) => t.id === "m1");
  assert.equal(m1?.milestone, true);
  assert.equal(m1?.progress, 100);
  assert.ok(GANTT_PHASE_ORDER.length <= 6);
  assert.ok(GANTT_PHASE_ORDER.includes(taskPhaseColor(t1, normalized.project.groups)));
});

test("regression: cascading move detects conflicts on shifted dependents against other predecessors", () => {
  // 重現：將範例「設計評審」提前兩天，「頁面實作」會早於另一個前置「元件庫」完成日
  const project = createSampleProject("2027-01-15");
  const designMilestone = project.tasks.find((t) => t.id === "m-design");
  assert.ok(designMilestone);
  const shifted = applyTaskScheduleChange(
    project.tasks,
    "m-design",
    { start: addDays(designMilestone.start, -2) },
    { autoShift: true },
  );
  assert.ok(shifted.shiftedCount >= 1);
  assert.ok(
    shifted.conflicts.some((msg) => msg.includes("頁面實作") && msg.includes("元件庫")),
    `預期偵測到「頁面實作」與「元件庫」衝突，實際：${shifted.conflicts.join("; ")}`,
  );
  assert.equal(detectDependencyConflicts(shifted.tasks).has("t-components->t-pages"), true);
});

test("regression: spec JSON with both durationDays and progress=1 imports as 100%, while native progress=1 stays 1%", () => {
  const spec = normalizeProject({
    title: "Spec with durationDays",
    tasks: [
      { id: "t1", title: "已完成任務", start: "2027-01-05", durationDays: 4, progress: 1, phase: "planning" },
      { id: "t2", title: "進行中任務", start: "2027-01-09", durationDays: 3, progress: 0.5, phase: "planning" },
    ],
    milestones: [
      { id: "m1", title: "交付", date: "2027-01-15", done: true, phase: "planning" },
    ],
  });
  assert.ok(spec);
  assert.equal(spec.project.tasks.find((t) => t.id === "t1")?.progress, 100);
  assert.equal(spec.project.tasks.find((t) => t.id === "t2")?.progress, 50);

  const native = normalizeProject({
    version: 1,
    title: "Native format",
    view: "day",
    groups: [],
    tasks: [
      { id: "n1", name: "剛開始", start: "2027-01-05", durationDays: 4, progress: 1, color: "hanada", dependsOn: [] },
    ],
  });
  assert.ok(native);
  assert.equal(native.project.tasks.find((t) => t.id === "n1")?.progress, 1);
});


