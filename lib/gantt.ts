export type GanttColor = "hanada" | "toki" | "matsuba";
export type GanttPhaseColor = "indigo" | "teal" | "amber" | "rose" | "violet" | "slate";
export type GanttView = "day" | "week" | "month";
export type GanttStatus = "on-track" | "at-risk" | "off-track" | "none";

export type GanttTask = {
  id: string;
  name: string;
  /** YYYY-MM-DD；空字串表示尚未排程（會顯示於未排程任務欄）。 */
  start: string;
  durationDays: number;
  progress: number;
  color: GanttColor;
  assignee?: string;
  groupId?: string;
  milestone?: boolean;
  dependsOn: string[];
  status?: GanttStatus;
};

export type GanttGroup = {
  id: string;
  name: string;
  color?: GanttPhaseColor;
  status?: GanttStatus;
  collapsed?: boolean;
};

export type GanttProject = {
  version: 1;
  title: string;
  view: GanttView;
  status?: GanttStatus;
  groups: GanttGroup[];
  tasks: GanttTask[];
};

export type GroupSummary = {
  startDay: number;
  endDay: number;
  startIso: string;
  endIso: string;
  progress: number;
  hasOverdue: boolean;
  taskCount: number;
  scheduledCount: number;
};

export type ProjectSummary = {
  inProgress: GanttTask[];
  overdue: GanttTask[];
  waiting: GanttTask[];
  nextMilestone: GanttTask | null;
  unscheduledCount: number;
  completedCount: number;
  totalCount: number;
};

// 保留舊版和色常數供既有引用相容；實際渲染改由階段色 CSS variables 驅動。
export const GANTT_COLORS: Record<GanttColor, { name: string; soft: string; strong: string }> = {
  hanada: { name: "縹", soft: "#e4ecf3", strong: "#5f83a8" },
  toki: { name: "鴇", soft: "#f9e9ec", strong: "#cf7f8d" },
  matsuba: { name: "松葉", soft: "#ebf1e2", strong: "#7d9a63" },
};
export const GANTT_MILESTONE_COLOR = { soft: "#ece7f5", strong: "#9b8bbf" };

// 階段色票（≤ 6 色）：只用來編碼階段／群組，實際色值定義在 CSS variables 中以同時支援淺／深色模式。
export const GANTT_PHASE_ORDER: GanttPhaseColor[] = ["indigo", "teal", "amber", "rose", "violet", "slate"];

export const GANTT_PHASE_COLORS: Record<GanttPhaseColor, { name: string; cssVar: string }> = {
  indigo: { name: "靛藍", cssVar: "--gantt-phase-indigo" },
  teal: { name: "青綠", cssVar: "--gantt-phase-teal" },
  amber: { name: "琥珀", cssVar: "--gantt-phase-amber" },
  rose: { name: "玫瑰", cssVar: "--gantt-phase-rose" },
  violet: { name: "紫羅蘭", cssVar: "--gantt-phase-violet" },
  slate: { name: "石板灰", cssVar: "--gantt-phase-slate" },
};

export const GANTT_STATUS_META: Record<GanttStatus, { label: string; en: string; cssVar: string }> = {
  "on-track": { label: "進度正常", en: "On track", cssVar: "--gantt-status-on-track" },
  "at-risk": { label: "有風險", en: "At risk", cssVar: "--gantt-status-at-risk" },
  "off-track": { label: "已偏離", en: "Off track", cssVar: "--gantt-status-off-track" },
  none: { label: "未更新", en: "No update", cssVar: "--gantt-status-none" },
};

const STATUS_CYCLE: GanttStatus[] = ["on-track", "at-risk", "off-track", "none"];

export function nextStatus(current?: GanttStatus): GanttStatus {
  const index = STATUS_CYCLE.indexOf(current ?? "none");
  return STATUS_CYCLE[(index + 1) % STATUS_CYCLE.length];
}

export function isValidStatus(value: unknown): value is GanttStatus {
  return value === "on-track" || value === "at-risk" || value === "off-track" || value === "none";
}

export function isValidPhaseColor(value: unknown): value is GanttPhaseColor {
  return typeof value === "string" && value in GANTT_PHASE_COLORS;
}

export function resolveGroupColor(group: GanttGroup | undefined, groupIndex: number): GanttPhaseColor {
  if (group?.color && isValidPhaseColor(group.color)) return group.color;
  return GANTT_PHASE_ORDER[((groupIndex % GANTT_PHASE_ORDER.length) + GANTT_PHASE_ORDER.length) % GANTT_PHASE_ORDER.length];
}

export function taskPhaseColor(task: Pick<GanttTask, "groupId">, groups: GanttGroup[]): GanttPhaseColor {
  if (!task.groupId) return "slate";
  const index = groups.findIndex((group) => group.id === task.groupId);
  if (index === -1) return "slate";
  return resolveGroupColor(groups[index], index);
}

const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// 日期一律以 "YYYY-MM-DD" 字串儲存、以 UTC 正午運算，避免時區與日光節約造成位移。
export function dayNumber(iso: string) {
  return Math.floor(Date.parse(`${iso}T12:00:00Z`) / DAY_MS);
}

export function isoFromDay(day: number) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number) {
  return isoFromDay(dayNumber(iso) + days);
}

export function diffDays(from: string, to: string) {
  return dayNumber(to) - dayNumber(from);
}

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const time = Date.parse(`${value}T12:00:00Z`);
  return Number.isFinite(time) && isoFromDay(Math.floor(time / DAY_MS)) === value;
}

export function isScheduled(task: Pick<GanttTask, "start">): boolean {
  return isValidIsoDate(task.start);
}

/** 0 = Sunday … 6 = Saturday（1970-01-01 是星期四）。 */
export function weekdayOfDay(day: number) {
  return (((day + 4) % 7) + 7) % 7;
}

export function isWeekend(day: number) {
  const weekday = weekdayOfDay(day);
  return weekday === 0 || weekday === 6;
}

export function todayIso() {
  const now = new Date();
  return isoFromDay(Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12) / DAY_MS));
}

export function taskEndDay(task: Pick<GanttTask, "start" | "durationDays" | "milestone">) {
  return dayNumber(task.start) + (task.milestone ? 0 : Math.max(task.durationDays, 1));
}

/** 任務的含端點結束日（YYYY-MM-DD）；未排程回傳空字串。 */
export function taskEndIso(task: Pick<GanttTask, "start" | "durationDays" | "milestone">) {
  if (!isScheduled(task)) return "";
  return task.milestone ? task.start : addDays(task.start, Math.max(task.durationDays, 1) - 1);
}

/** 條結束在今天線左邊且未完成 = 遲延。 */
export function isTaskOverdue(task: Pick<GanttTask, "start" | "durationDays" | "milestone" | "progress">, today = todayIso()) {
  if (!isScheduled(task) || task.progress >= 100) return false;
  const todayDay = dayNumber(today);
  if (task.milestone) return dayNumber(task.start) < todayDay;
  return taskEndDay(task) <= todayDay;
}

export function projectRangeDays(tasks: GanttTask[]) {
  const scheduled = tasks.filter(isScheduled);
  if (scheduled.length === 0) {
    const today = dayNumber(todayIso());
    return { startDay: today - 7, endDay: today + 21 };
  }
  let startDay = Infinity;
  let endDay = -Infinity;
  for (const task of scheduled) {
    startDay = Math.min(startDay, dayNumber(task.start));
    endDay = Math.max(endDay, taskEndDay(task));
  }
  return { startDay, endDay };
}

export function computeGroupSummary(groupId: string, tasks: GanttTask[], today = todayIso()): GroupSummary | null {
  const groupTasks = tasks.filter((task) => task.groupId === groupId);
  const scheduled = groupTasks.filter(isScheduled);
  if (scheduled.length === 0) return null;
  let startDay = Infinity;
  let endDay = -Infinity;
  let weightedDone = 0;
  let totalWeight = 0;
  let hasOverdue = false;
  for (const task of scheduled) {
    startDay = Math.min(startDay, dayNumber(task.start));
    endDay = Math.max(endDay, taskEndDay(task));
    const weight = task.milestone ? 1 : Math.max(task.durationDays, 1);
    weightedDone += task.progress * weight;
    totalWeight += weight;
    if (isTaskOverdue(task, today)) hasOverdue = true;
  }
  const inclusiveEndDay = Math.max(startDay, endDay - 1);
  return {
    startDay,
    endDay: Math.max(startDay + 1, endDay),
    startIso: isoFromDay(startDay),
    endIso: isoFromDay(inclusiveEndDay),
    progress: totalWeight > 0 ? Math.round(weightedDone / totalWeight) : 0,
    hasOverdue,
    taskCount: groupTasks.length,
    scheduledCount: scheduled.length,
  };
}

export function computeProjectSummary(project: GanttProject, today = todayIso()): ProjectSummary {
  const todayDay = dayNumber(today);
  const byId = new Map(project.tasks.map((task) => [task.id, task]));
  const inProgress: GanttTask[] = [];
  const overdue: GanttTask[] = [];
  const waiting: GanttTask[] = [];
  let nextMilestone: GanttTask | null = null;
  let unscheduledCount = 0;
  let completedCount = 0;

  for (const task of project.tasks) {
    if (task.progress >= 100) completedCount += 1;
    if (!isScheduled(task)) {
      unscheduledCount += 1;
      continue;
    }
    const taskOverdue = isTaskOverdue(task, today);
    if (taskOverdue) overdue.push(task);

    if (task.milestone) {
      if (task.progress < 100) {
        if (
          !nextMilestone ||
          (dayNumber(task.start) >= todayDay && (dayNumber(nextMilestone.start) < todayDay || dayNumber(task.start) < dayNumber(nextMilestone.start))) ||
          (dayNumber(task.start) < todayDay && dayNumber(nextMilestone.start) < todayDay && dayNumber(task.start) < dayNumber(nextMilestone.start))
        ) {
          nextMilestone = task;
        }
      }
      continue;
    }

    const startDay = dayNumber(task.start);
    const endDay = taskEndDay(task);
    if (task.progress < 100 && !taskOverdue && ((startDay <= todayDay && endDay > todayDay) || task.progress > 0)) {
      inProgress.push(task);
    }

    if (task.progress < 100 && task.dependsOn.some((depId) => {
      const pred = byId.get(depId);
      return Boolean(pred && pred.progress < 100);
    })) {
      waiting.push(task);
    }
  }

  return {
    inProgress,
    overdue,
    waiting,
    nextMilestone,
    unscheduledCount,
    completedCount,
    totalCount: project.tasks.length,
  };
}

/** task 若（直接或間接）依賴 dependencyId 之外，dependencyId 也依賴 task，就會成環。 */
export function wouldCreateCycle(tasks: GanttTask[], taskId: string, dependencyId: string) {
  if (taskId === dependencyId) return true;
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const seen = new Set<string>();
  const stack = [dependencyId];
  while (stack.length > 0) {
    const currentId = stack.pop()!;
    if (currentId === taskId) return true;
    if (seen.has(currentId)) continue;
    seen.add(currentId);
    for (const nextId of byId.get(currentId)?.dependsOn ?? []) stack.push(nextId);
  }
  return false;
}

/** 偵測違反 Finish-to-Start 的相依邊（後續任務開始日早於前置任務結束日），回傳 "${fromId}->${toId}" 集合。 */
export function detectDependencyConflicts(tasks: GanttTask[]): Set<string> {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const conflicts = new Set<string>();
  for (const task of tasks) {
    if (!isScheduled(task)) continue;
    const taskStart = dayNumber(task.start);
    for (const depId of task.dependsOn) {
      const pred = byId.get(depId);
      if (!pred || !isScheduled(pred)) continue;
      if (taskStart < taskEndDay(pred)) conflicts.add(`${depId}->${task.id}`);
    }
  }
  return conflicts;
}

/**
 * 計算單一任務日期／工期異動後的新任務列表（支援 Finish-to-Start 連動與衝突回報）。
 * 衝突時不靜默刪除依賴，而是回傳明確提示訊息。
 */
export function applyTaskScheduleChange(
  tasks: GanttTask[],
  taskId: string,
  patch: Partial<GanttTask>,
  options: { autoShift: boolean },
): { tasks: GanttTask[]; shiftedCount: number; conflicts: string[] } {
  const original = tasks.find((item) => item.id === taskId);
  if (!original) return { tasks, shiftedCount: 0, conflicts: [] };

  const updated: GanttTask = { ...original, ...patch };
  let nextTasks = tasks.map((item) => (item.id === taskId ? updated : item));
  let shiftedCount = 0;

  const wasScheduled = isScheduled(original);
  const nowScheduled = isScheduled(updated);
  const shiftedIds = new Set<string>();

  if (options.autoShift && wasScheduled && nowScheduled) {
    const startDelta = diffDays(original.start, updated.start);
    const endDelta = taskEndDay(updated) - taskEndDay(original);
    const dependents = collectDependents(nextTasks, taskId);

    if (startDelta !== 0 && endDelta === startDelta) {
      // 整條平移：同步平移所有已排程的後續相依任務
      nextTasks = nextTasks.map((item) => {
        if (!dependents.has(item.id) || !isScheduled(item)) return item;
        shiftedIds.add(item.id);
        return { ...item, start: addDays(item.start, startDelta) };
      });
      shiftedCount = shiftedIds.size;
    } else if (endDelta > 0) {
      // 工期拉長（或左縮右延導致結束日延後）：推擠撞期的後續任務以維持 Finish-to-Start
      const byId = new Map(nextTasks.map((item) => [item.id, { ...item }]));
      let changed = true;
      let guard = 0;
      while (changed && guard < nextTasks.length + 2) {
        changed = false;
        guard += 1;
        for (const item of byId.values()) {
          if (!dependents.has(item.id) || !isScheduled(item)) continue;
          let requiredStart = dayNumber(item.start);
          for (const depId of item.dependsOn) {
            const pred = byId.get(depId);
            if (!pred || !isScheduled(pred)) continue;
            requiredStart = Math.max(requiredStart, taskEndDay(pred));
          }
          if (requiredStart > dayNumber(item.start)) {
            item.start = isoFromDay(requiredStart);
            shiftedIds.add(item.id);
            changed = true;
          }
        }
      }
      shiftedCount = shiftedIds.size;
      nextTasks = nextTasks.map((item) => byId.get(item.id) ?? item);
    }
  }

  // 檢查本次移動（含所有連動平移的後續任務）是否與任一前置／後續任務產生 FS 衝突
  const conflicts: string[] = [];
  if (nowScheduled) {
    const affectedIds = new Set<string>([taskId, ...shiftedIds]);
    const byId = new Map(nextTasks.map((item) => [item.id, item]));
    const seenEdges = new Set<string>();
    for (const item of nextTasks) {
      if (!isScheduled(item)) continue;
      const itemStart = dayNumber(item.start);
      for (const depId of item.dependsOn) {
        if (!affectedIds.has(item.id) && !affectedIds.has(depId)) continue;
        const pred = byId.get(depId);
        if (!pred || !isScheduled(pred)) continue;
        if (itemStart < taskEndDay(pred)) {
          const edgeKey = `${depId}->${item.id}`;
          if (!seenEdges.has(edgeKey)) {
            seenEdges.add(edgeKey);
            conflicts.push(`「${item.name}」早於前置任務「${pred.name}」完成日`);
          }
        }
      }
    }
  }

  return { tasks: nextTasks, shiftedCount, conflicts };
}

/** 估算中英混排標籤寬度（px），避免截斷或重疊。 */
export function estimateLabelWidth(text: string, fontSize = 13): number {
  let width = 0;
  for (const char of text) {
    width += char.charCodeAt(0) > 0x2e80 ? fontSize * 0.96 : fontSize * 0.58;
  }
  return Math.ceil(width);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function cleanText(value: unknown, fallback: string, maxLength: number) {
  if (typeof value !== "string") return fallback;
  const text = value.trim().slice(0, maxLength);
  return text || fallback;
}

/** 驗證並修復來自 localStorage 或匯入 JSON 的資料（同時支援本工具格式與規格 JSON 格式）；完全無法修復時回傳 null。 */
export function normalizeProject(raw: unknown): { project: GanttProject; repairs: string[] } | null {
  if (!isRecord(raw) || (!Array.isArray(raw.tasks) && !Array.isArray(raw.milestones))) return null;
  const repairs: string[] = [];

  const groups: GanttGroup[] = [];
  const groupIds = new Set<string>();
  const groupIdByName = new Map<string, string>();
  for (const item of Array.isArray(raw.groups) ? raw.groups : []) {
    if (!isRecord(item) || typeof item.id !== "string" || groupIds.has(item.id)) continue;
    groupIds.add(item.id);
    const name = cleanText(item.name, "未命名群組", 60);
    groupIdByName.set(name, item.id);
    const group: GanttGroup = { id: item.id, name };
    if (isValidPhaseColor(item.color)) group.color = item.color;
    if (isValidStatus(item.status)) group.status = item.status;
    if (item.collapsed === true) group.collapsed = true;
    groups.push(group);
  }

  function ensurePhaseGroup(phaseName: string): string {
    const cleanName = cleanText(phaseName, "未命名群組", 60);
    const existing = groupIdByName.get(cleanName);
    if (existing) return existing;
    const id = `g-${groups.length + 1}-${newId().slice(0, 4)}`;
    groupIds.add(id);
    groupIdByName.set(cleanName, id);
    groups.push({ id, name: cleanName, color: GANTT_PHASE_ORDER[groups.length % GANTT_PHASE_ORDER.length] });
    return id;
  }

  const originalRawTasks: unknown[] = Array.isArray(raw.tasks) ? raw.tasks : [];
  const rawTasks: unknown[] = [...originalRawTasks];
  if (Array.isArray(raw.milestones)) {
    for (const ms of raw.milestones) {
      if (!isRecord(ms)) continue;
      rawTasks.push({
        id: ms.id,
        name: ms.title ?? ms.name,
        start: typeof ms.date === "string" ? ms.date : "",
        durationDays: 0,
        progress: ms.done === true ? 100 : typeof ms.progress === "number" ? ms.progress : 0,
        milestone: true,
        phase: ms.phase,
        groupId: ms.groupId,
        assignee: ms.owner ?? ms.assignee,
        dependsOn: ms.dependsOn,
        status: ms.status,
      });
    }
  }

  const tasks: GanttTask[] = [];
  const taskIds = new Set<string>();
  const isSpecFormat =
    Array.isArray(raw.milestones) ||
    originalRawTasks.some((t) => isRecord(t) && ("title" in t || "end" in t || "phase" in t));
  const usesUnitProgress =
    isSpecFormat &&
    originalRawTasks.every((t) => !isRecord(t) || typeof t.progress !== "number" || t.progress <= 1);

  for (const item of rawTasks) {
    if (!isRecord(item) || typeof item.id !== "string" || item.id === "") continue;
    const rawName = item.name ?? item.title;
    if (taskIds.has(item.id)) { repairs.push(`移除重複的任務 id「${item.id}」`); continue; }

    // 支援未排程任務（start === "" 或 null），但明確格式錯誤的非空日期仍視為壞資料並移除。
    const isExplicitlyUnscheduled = item.start === "" || item.start === null || (item.start === undefined && isSpecFormat);
    if (!isExplicitlyUnscheduled && !isValidIsoDate(item.start)) {
      repairs.push(`移除日期無效的任務「${cleanText(rawName, item.id, 60)}」`);
      continue;
    }

    taskIds.add(item.id);
    const milestone = item.milestone === true;
    const start = isExplicitlyUnscheduled ? "" : (item.start as string);

    let duration = typeof item.durationDays === "number" && Number.isFinite(item.durationDays) ? Math.round(item.durationDays) : NaN;
    if (!Number.isFinite(duration)) {
      if (!milestone && start && isValidIsoDate(item.end)) {
        duration = Math.max(1, diffDays(start, item.end) + 1);
      } else {
        duration = milestone ? 0 : 1;
      }
    }

    let rawProgress = typeof item.progress === "number" && Number.isFinite(item.progress) ? item.progress : 0;
    if (rawProgress > 0 && rawProgress < 1) {
      rawProgress = Math.round(rawProgress * 100);
    } else if (usesUnitProgress && rawProgress === 1) {
      rawProgress = 100;
    } else {
      rawProgress = Math.round(rawProgress);
    }

    const color = typeof item.color === "string" && item.color in GANTT_COLORS ? (item.color as GanttColor) : "hanada";
    const rawOwner = item.assignee ?? item.owner;
    const assignee = typeof rawOwner === "string" && rawOwner.trim() ? rawOwner.trim().slice(0, 40) : undefined;
    let groupId = typeof item.groupId === "string" && groupIds.has(item.groupId) ? item.groupId : undefined;
    if (!groupId && typeof item.phase === "string" && item.phase.trim()) {
      groupId = ensurePhaseGroup(item.phase);
    }
    const status = isValidStatus(item.status) ? item.status : undefined;

    tasks.push({
      id: item.id,
      name: cleanText(rawName, "未命名任務", 80),
      start,
      durationDays: milestone ? 0 : Math.min(Math.max(duration, 1), 3650),
      progress: Math.min(Math.max(rawProgress, 0), 100),
      color,
      ...(assignee ? { assignee } : {}),
      ...(groupId ? { groupId } : {}),
      ...(milestone ? { milestone: true } : {}),
      ...(status ? { status } : {}),
      dependsOn: Array.isArray(item.dependsOn) ? item.dependsOn.filter((id): id is string => typeof id === "string") : [],
    });
  }

  for (const task of tasks) {
    const valid = task.dependsOn.filter((id) => taskIds.has(id) && id !== task.id && !wouldCreateCycle(tasks.map((t) => (t === task ? { ...t, dependsOn: [] } : t)), task.id, id));
    if (valid.length !== task.dependsOn.length) repairs.push(`整理「${task.name}」的無效前置任務`);
    task.dependsOn = valid;
  }

  const project: GanttProject = {
    version: 1,
    title: cleanText(raw.title, "未命名專案", 80),
    view: raw.view === "week" || raw.view === "month" ? raw.view : "day",
    groups,
    tasks,
  };
  if (isValidStatus(raw.status)) project.status = raw.status;

  return { project, repairs };
}

/** 解析 CSV 文字為列陣列；支援引號欄位、欄內逗號與換行、"" 跳脫與 BOM。 */
export function parseCsvRows(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') { field += '"'; i += 1; } else inQuotes = false;
      } else field += char;
      continue;
    }
    if (char === '"') { inQuotes = true; continue; }
    if (char === ",") { row.push(field); field = ""; continue; }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(field); field = "";
      if (row.some((item) => item !== "")) rows.push(row);
      row = [];
      continue;
    }
    field += char;
  }
  row.push(field);
  if (row.some((item) => item !== "")) rows.push(row);
  return rows;
}

const CSV_HEADER = ["群組", "任務", "類型", "開始", "結束", "工期(天)", "進度(%)", "負責人", "前置任務"];

/**
 * 從本工具匯出的 CSV 還原專案（與 toCsv 雙向互通）。
 * 支援未排程任務（開始欄為空）與選填的「狀態」欄；前置任務以名稱比對。
 */
export function fromCsv(text: string, title: string): { project: GanttProject; repairs: string[] } | null {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return null;
  const header = rows[0].map((cell) => cell.trim());
  if (CSV_HEADER.some((expected, index) => header[index] !== expected)) return null;

  const groups: GanttGroup[] = [];
  const groupIdByName = new Map<string, string>();
  const drafts: Array<Record<string, unknown> & { dependsOnNames: string[] }> = [];
  const colorKeys = Object.keys(GANTT_COLORS) as GanttColor[];

  for (const row of rows.slice(1)) {
    const [groupName = "", name = "", kind = "", start = "", end = "", durationText = "", progressText = "", assignee = "", dependsText = "", statusText = ""] = row.map((cell) => cell.trim());
    if (!name && !start) continue;
    if (start !== "" && !isValidIsoDate(start)) continue;
    let groupId: string | undefined;
    if (groupName) {
      groupId = groupIdByName.get(groupName);
      if (!groupId) {
        groupId = newId();
        groupIdByName.set(groupName, groupId);
        groups.push({ id: groupId, name: groupName, color: GANTT_PHASE_ORDER[groups.length % GANTT_PHASE_ORDER.length] });
      }
    }
    const milestone = kind === "里程碑";
    let durationDays = Number(durationText);
    if (!Number.isFinite(durationDays) || durationDays < 1) {
      durationDays = start && isValidIsoDate(end) ? Math.max(1, diffDays(start, end) + 1) : 3;
    }
    drafts.push({
      id: newId(),
      name,
      start,
      durationDays: milestone ? 0 : durationDays,
      progress: Number(progressText) || 0,
      color: colorKeys[drafts.length % colorKeys.length],
      assignee: assignee || undefined,
      groupId,
      milestone,
      status: isValidStatus(statusText) ? statusText : undefined,
      dependsOn: [],
      dependsOnNames: dependsText ? dependsText.split(/[；;]/).map((part) => part.trim()).filter(Boolean) : [],
    });
  }
  if (drafts.length === 0) return null;

  const idByName = new Map<string, string>();
  for (const draft of drafts) {
    const name = draft.name as string;
    if (!idByName.has(name)) idByName.set(name, draft.id as string);
  }
  for (const draft of drafts) {
    draft.dependsOn = draft.dependsOnNames.map((name) => idByName.get(name)).filter((id): id is string => typeof id === "string");
  }

  return normalizeProject({ version: 1, title, view: "day", groups, tasks: drafts });
}

function csvField(value: string) {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function toCsv(project: GanttProject) {
  const groupName = new Map(project.groups.map((group) => [group.id, group.name]));
  const nameById = new Map(project.tasks.map((task) => [task.id, task.name]));
  const rows = [["群組", "任務", "類型", "開始", "結束", "工期(天)", "進度(%)", "負責人", "前置任務", "狀態"]];
  for (const task of project.tasks) {
    const scheduled = isScheduled(task);
    rows.push([
      task.groupId ? groupName.get(task.groupId) ?? "" : "",
      task.name,
      task.milestone ? "里程碑" : "任務",
      scheduled ? task.start : "",
      scheduled ? taskEndIso(task) : "",
      task.milestone ? "0" : String(task.durationDays),
      String(task.progress),
      task.assignee ?? "",
      task.dependsOn.map((id) => nameById.get(id) ?? id).join("；"),
      task.status ?? "",
    ]);
  }
  // 前置 BOM 讓 Excel 以 UTF-8 開啟中文欄位。
  return `\uFEFF${rows.map((row) => row.map(csvField).join(",")).join("\r\n")}`;
}

function mermaidText(value: string) {
  return value.replaceAll(/[:;#\n]/g, " ").trim() || "未命名";
}

export function toMermaid(project: GanttProject) {
  const lines = ["gantt", `  title ${mermaidText(project.title)}`, "  dateFormat YYYY-MM-DD"];
  const scheduled = project.tasks.filter(isScheduled);
  const sections: Array<{ name: string | null; tasks: GanttTask[] }> = [
    { name: null, tasks: scheduled.filter((task) => !task.groupId) },
    ...project.groups.map((group) => ({ name: group.name, tasks: scheduled.filter((task) => task.groupId === group.id) })),
  ];
  for (const section of sections) {
    if (section.tasks.length === 0) continue;
    if (section.name !== null) lines.push(`  section ${mermaidText(section.name)}`);
    for (const task of section.tasks) {
      const tags = task.milestone ? "milestone, " : task.progress >= 100 ? "done, " : "";
      const duration = task.milestone ? "0d" : `${Math.max(task.durationDays, 1)}d`;
      lines.push(`  ${mermaidText(task.name)} :${tags}${task.id}, ${task.start}, ${duration}`);
    }
  }
  return lines.join("\n");
}

export function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID().slice(0, 8);
  return Math.random().toString(36).slice(2, 10);
}

export function createSampleProject(today = todayIso()): GanttProject {
  const anchor = addDays(today, -10);
  const at = (offset: number) => addDays(anchor, offset);
  return {
    version: 1,
    title: "產品上線計畫",
    view: "day",
    status: "on-track",
    groups: [
      { id: "g-plan", name: "規劃", color: "indigo", status: "on-track" },
      { id: "g-design", name: "設計", color: "teal", status: "at-risk" },
      { id: "g-build", name: "開發", color: "amber", status: "on-track" },
      { id: "g-launch", name: "上線", color: "violet", status: "none" },
    ],
    tasks: [
      { id: "t-research", name: "需求盤點", start: at(0), durationDays: 3, progress: 100, color: "hanada", assignee: "Jui", groupId: "g-plan", dependsOn: [] },
      { id: "t-ia", name: "資訊架構", start: at(3), durationDays: 3, progress: 100, color: "hanada", assignee: "Jui", groupId: "g-plan", dependsOn: ["t-research"] },
      { id: "t-wireframe", name: "線稿 Wireframe", start: at(6), durationDays: 4, progress: 80, color: "matsuba", assignee: "Mina", groupId: "g-design", dependsOn: ["t-ia"] },
      { id: "t-visual", name: "視覺設計", start: at(10), durationDays: 5, progress: 45, color: "matsuba", assignee: "Mina", groupId: "g-design", dependsOn: ["t-wireframe"] },
      { id: "m-design", name: "設計評審", start: at(17), durationDays: 0, progress: 0, color: "matsuba", assignee: "Mina", groupId: "g-design", milestone: true, dependsOn: ["t-visual"] },
      { id: "t-components", name: "元件庫", start: at(11), durationDays: 6, progress: 30, color: "toki", assignee: "Ken", groupId: "g-build", dependsOn: ["t-wireframe"] },
      { id: "t-pages", name: "頁面實作", start: at(18), durationDays: 7, progress: 0, color: "toki", assignee: "Ken", groupId: "g-build", dependsOn: ["m-design", "t-components"] },
      { id: "t-api", name: "API 整合", start: at(22), durationDays: 4, progress: 0, color: "toki", assignee: "Ray", groupId: "g-build", dependsOn: ["t-components"] },
      { id: "t-qa", name: "QA 測試", start: at(28), durationDays: 4, progress: 0, color: "hanada", assignee: "Lin", groupId: "g-launch", dependsOn: ["t-pages", "t-api"] },
      { id: "m-launch", name: "正式上線", start: at(32), durationDays: 0, progress: 0, color: "hanada", assignee: "Jui", groupId: "g-launch", milestone: true, dependsOn: ["t-qa"] },
      { id: "t-backlog-1", name: "上線後數據儀表板", start: "", durationDays: 4, progress: 0, color: "hanada", assignee: "Ray", groupId: "g-launch", dependsOn: [] },
    ],
  };
}

/** 收集 id 的所有（直接與間接）後續任務。 */
export function collectDependents(tasks: GanttTask[], id: string) {
  const dependents = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const task of tasks) {
      if (dependents.has(task.id)) continue;
      if (task.dependsOn.some((dependencyId) => dependencyId === id || dependents.has(dependencyId))) {
        dependents.add(task.id);
        changed = true;
      }
    }
  }
  return dependents;
}

/**
 * 關鍵路徑（簡化版）：從結束最晚的已排程任務出發，往回沿「結束日最晚的前置任務」
 * 走到沒有前置為止。手動排程下這條鏈就是決定專案完工日的那條線。
 */
export function criticalPathIds(tasks: GanttTask[]) {
  const scheduled = tasks.filter(isScheduled);
  if (scheduled.length === 0) return new Set<string>();
  const byId = new Map(scheduled.map((task) => [task.id, task]));
  let current = scheduled.reduce((latest, task) => (taskEndDay(task) >= taskEndDay(latest) ? task : latest));
  const path = new Set<string>([current.id]);
  for (;;) {
    const predecessors = current.dependsOn.map((id) => byId.get(id)).filter((task): task is GanttTask => Boolean(task) && !path.has(task!.id));
    if (predecessors.length === 0) break;
    current = predecessors.reduce((latest, task) => (taskEndDay(task) > taskEndDay(latest) ? task : latest));
    path.add(current.id);
  }
  return path;
}
