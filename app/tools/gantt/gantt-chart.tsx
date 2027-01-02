"use client";

import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  GANTT_PHASE_COLORS,
  GANTT_STATUS_META,
  addDays,
  applyTaskScheduleChange,
  computeGroupSummary,
  dayNumber,
  detectDependencyConflicts,
  estimateLabelWidth,
  isScheduled,
  isTaskOverdue,
  isWeekend,
  isoFromDay,
  nextStatus,
  projectRangeDays,
  resolveGroupColor,
  taskEndDay,
  taskEndIso,
  taskPhaseColor,
  weekdayOfDay,
} from "@/lib/gantt";
import type { GanttGroup, GanttProject, GanttStatus, GanttTask, GanttView } from "@/lib/gantt";

export const GANTT_ROW_HEIGHT = 38;
export const GANTT_HEADER_HEIGHT = 52;
const PX_PER_DAY: Record<GanttView, number> = { day: 36, week: 14, month: 4.5 };

export type GanttRow =
  | { kind: "group"; group: GanttGroup; groupIndex: number }
  | { kind: "task"; task: GanttTask };

export function buildRows(project: GanttProject, options?: { summaryOnly?: boolean }): GanttRow[] {
  const scheduled = project.tasks.filter(isScheduled);
  const validGroupIds = new Set(project.groups.map((group) => group.id));
  const summaryOnly = options?.summaryOnly === true;
  const rows: GanttRow[] = [];

  for (const task of scheduled) {
    const isUngrouped = !task.groupId || !validGroupIds.has(task.groupId);
    if (isUngrouped && (!summaryOnly || task.milestone)) {
      rows.push({ kind: "task", task });
    }
  }

  project.groups.forEach((group, groupIndex) => {
    rows.push({ kind: "group", group, groupIndex });
    if (group.collapsed && !summaryOnly) return;
    for (const task of scheduled) {
      if (task.groupId !== group.id) continue;
      if (summaryOnly && !task.milestone) continue;
      rows.push({ kind: "task", task });
    }
  });

  return rows;
}

type DragState =
  | {
      kind: "move" | "resize-start" | "resize-end";
      taskId: string;
      pointerId: number;
      captured: boolean;
      startX: number;
      originStart: string;
      originDuration: number;
      moved: boolean;
      clientX: number;
      clientY: number;
    }
  | { kind: "link"; taskId: string; x: number; y: number }
  | { kind: "pan"; pointerId: number; captured: boolean; startX: number; startScrollLeft: number };

type HoverState = {
  task: GanttTask;
  clientX: number;
  clientY: number;
};

type DropPreview = {
  day: number;
  iso: string;
  clientX: number;
  clientY: number;
};

export type GanttChartHandle = {
  scrollToToday: () => void;
  scrollToDate: (iso: string) => void;
  fitAll: () => void;
  exportSvg: () => string | null;
};

type GanttChartProps = {
  project: GanttProject;
  todayIso: string;
  selectedId: string | null;
  activePhaseId: string | null;
  highlightIds?: Set<string> | null;
  autoShift: boolean;
  summaryOnly: boolean;
  onSelect: (id: string) => void;
  onBarClick?: (id: string) => void;
  onClearFilter?: () => void;
  onOpenEditor: (id: string) => void;
  onCommitTask: (id: string, patch: Partial<GanttTask>) => void;
  onAddDependency: (taskId: string, dependencyId: string) => void;
  onRemoveDependency: (taskId: string, dependencyId: string) => void;
  onDeleteTask: (id: string) => void;
  onRenameGroup: (id: string, name: string) => void;
  onFocusGroupName: () => void;
  onToggleGroupCollapse: (id: string) => void;
  onCycleGroupStatus: (id: string, status: GanttStatus) => void;
  onDeleteGroup: (id: string) => void;
  onQuickAddTask: (name: string) => void;
  onScheduleTaskOnDate: (taskId: string, iso: string) => void;
  onCancelDragNotice?: (message: string) => void;
};

function formatShortDate(iso: string) {
  if (!iso) return "—";
  return `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
}

function phaseCssVar(task: GanttTask, groups: GanttGroup[]) {
  return `var(${GANTT_PHASE_COLORS[taskPhaseColor(task, groups)].cssVar})`;
}

export const GanttChart = forwardRef<GanttChartHandle, GanttChartProps>(function GanttChart(
  {
    project,
    todayIso,
    selectedId,
    activePhaseId,
    highlightIds,
    autoShift,
    summaryOnly,
    onSelect,
    onBarClick,
    onClearFilter,
    onOpenEditor,
    onCommitTask,
    onAddDependency,
    onRemoveDependency,
    onDeleteTask,
    onRenameGroup,
    onFocusGroupName,
    onToggleGroupCollapse,
    onCycleGroupStatus,
    onDeleteGroup,
    onQuickAddTask,
    onScheduleTaskOnDate,
    onCancelDragNotice,
  },
  ref,
) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const headSvgRef = useRef<SVGSVGElement>(null);
  const bodySvgRef = useRef<SVGSVGElement>(null);
  const didInitialScrollRef = useRef(false);
  const suppressScrollRecordRef = useRef(false);
  const prevViewRef = useRef<{ view: GanttView; centerDay: number } | null>(null);

  const [drag, setDrag] = useState<DragState | null>(null);
  const [previewPatch, setPreviewPatch] = useState<{ taskId: string; start: string; durationDays: number } | null>(null);
  const [hover, setHover] = useState<HoverState | null>(null);
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);
  const [hoveredLinkTargetId, setHoveredLinkTargetId] = useState<string | null>(null);
  const [dropPreview, setDropPreview] = useState<DropPreview | null>(null);
  const [quickName, setQuickName] = useState("");
  const [isPrintMedia, setIsPrintMedia] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia("print");
    const syncMedia = (event: MediaQueryListEvent) => setIsPrintMedia(event.matches);
    const onBeforePrint = () => setIsPrintMedia(true);
    const onAfterPrint = () => setIsPrintMedia(false);
    mql.addEventListener("change", syncMedia);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      mql.removeEventListener("change", syncMedia);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, []);

  const view = project.view;

  // 拖拉中即時計算相依連動預覽，讓今天線遲延判斷與後續任務同步更新。
  const displayTasks = useMemo(() => {
    if (!previewPatch) return project.tasks;
    const result = applyTaskScheduleChange(
      project.tasks,
      previewPatch.taskId,
      { start: previewPatch.start, durationDays: previewPatch.durationDays },
      { autoShift },
    );
    return result.tasks;
  }, [project.tasks, previewPatch, autoShift]);

  const displayProject = useMemo(
    () => (previewPatch ? { ...project, tasks: displayTasks } : project),
    [project, displayTasks, previewPatch],
  );

  const rows = useMemo(() => buildRows(displayProject, { summaryOnly }), [displayProject, summaryOnly]);

  // 時間軸邊界以已提交的 project.tasks 計算（拖拉過程鎖定原點；列印時自動預留右側標籤寬度並縮放至 A4 寬度內避免裁切）。
  const { startDay, endDay, width, pxPerDay, activeRange } = useMemo(() => {
    const range = projectRangeDays(project.tasks);
    const todayNum = dayNumber(todayIso);

    // 預估最右側任務／里程碑／摘要條標籤所需的額外像素寬度，避免文字超出 SVG 右緣
    let maxRightLabelPx = 110;
    for (const task of project.tasks) {
      if (!isScheduled(task)) continue;
      if (task.milestone) {
        const label = `${task.name}  ${formatShortDate(task.start)}`;
        maxRightLabelPx = Math.max(maxRightLabelPx, 28 + estimateLabelWidth(label, 12.5) + 16);
      } else {
        maxRightLabelPx = Math.max(maxRightLabelPx, 12 + estimateLabelWidth(task.name, 12.5) + 16);
      }
    }
    const rightReservePx = Math.min(Math.max(maxRightLabelPx, 110), 210);

    if (isPrintMedia) {
      const s = Math.min(range.startDay, todayNum) - 2;
      const rawEnd = Math.max(range.endDay, todayNum) + 2;
      const spanDays = Math.max(rawEnd - s, 14);
      const targetPrintWidth = 780; // A4 橫式可印寬度約 1047px，扣除左側欄 184px 與邊距後仍留餘裕
      const dateAreaPx = Math.max(360, targetPrintWidth - rightReservePx);
      // 不設 1.5px 下限：跨多年度時仍維持總寬 <= 780px，避免 CSS max-width 等比縮小造成 SVG 與左欄垂直錯位
      const printPxPerDay = Math.min(PX_PER_DAY[view], Math.max(0.1, dateAreaPx / spanDays));
      const extraRightDays = Math.ceil(rightReservePx / printPxPerDay);
      const totalDays = spanDays + extraRightDays;
      return {
        startDay: s,
        endDay: s + totalDays,
        width: Math.min(targetPrintWidth + 16, Math.ceil(totalDays * printPxPerDay)),
        pxPerDay: printPxPerDay,
        activeRange: { minDay: Math.min(range.startDay, todayNum), maxDay: Math.max(range.endDay, todayNum) },
      };
    }

    const basePx = PX_PER_DAY[view];
    let s = Math.min(range.startDay, todayNum) - 14;
    s -= (weekdayOfDay(s) + 6) % 7; // 對齊週一
    const extraRightDays = Math.max(28, Math.ceil(rightReservePx / basePx) + 4);
    const e = Math.max(range.endDay + extraRightDays, todayNum + 28);
    const minDays = Math.ceil(920 / basePx);
    const totalDays = Math.max(e - s, minDays);
    return {
      startDay: s,
      endDay: s + totalDays,
      width: Math.ceil(totalDays * basePx),
      pxPerDay: basePx,
      activeRange: {
        minDay: Math.min(range.startDay, todayNum),
        maxDay: Math.max(range.endDay, todayNum),
      },
    };
  }, [project.tasks, todayIso, view, isPrintMedia]);

  const bodyHeight = Math.max(rows.length * GANTT_ROW_HEIGHT + (summaryOnly ? 8 : 36), GANTT_ROW_HEIGHT * 4);
  const xOf = (day: number) => (day - startDay) * pxPerDay;

  const rowY = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((row, index) => {
      if (row.kind === "task") map.set(row.task.id, index * GANTT_ROW_HEIGHT);
    });
    return map;
  }, [rows]);

  const conflicts = useMemo(() => detectDependencyConflicts(displayTasks), [displayTasks]);
  const taskById = useMemo(() => new Map(displayTasks.map((t) => [t.id, t])), [displayTasks]);
  const groupById = useMemo(() => new Map(project.groups.map((g) => [g.id, g])), [project.groups]);

  // Esc 取消進行中的拖拉 + 全域 pointerup/pointercancel/blur 清理（防止在表頭或畫布外放開造成拖曳狀態殘留）
  useEffect(() => {
    if (!drag) return;
    function clearDragState() {
      setDrag(null);
      setPreviewPatch(null);
      setHoveredLinkTargetId(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        clearDragState();
        onCancelDragNotice?.("已取消拖曳");
      }
    }
    function onWindowPointerUp(event: PointerEvent) {
      if (bodySvgRef.current && bodySvgRef.current.contains(event.target as Node)) return;
      clearDragState();
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerup", onWindowPointerUp, true);
    window.addEventListener("pointercancel", clearDragState, true);
    window.addEventListener("blur", clearDragState);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerup", onWindowPointerUp, true);
      window.removeEventListener("pointercancel", clearDragState, true);
      window.removeEventListener("blur", clearDragState);
    };
  }, [drag, onCancelDragNotice]);

  // 初次載入捲到今天；切換日／週／月檢視時維持視窗中央日期不動
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const sidebarWidth = viewport.querySelector<HTMLElement>(".gantt-table-head")?.offsetWidth ?? 332;
    const timelineViewportWidth = Math.max(200, viewport.clientWidth - sidebarWidth);

    suppressScrollRecordRef.current = true;
    if (!didInitialScrollRef.current) {
      didInitialScrollRef.current = true;
      viewport.scrollLeft = Math.max(0, xOf(dayNumber(todayIso)) - timelineViewportWidth * 0.35);
      prevViewRef.current = { view, centerDay: dayNumber(todayIso) };
    } else if (prevViewRef.current && prevViewRef.current.view !== view) {
      const targetCenter = prevViewRef.current.centerDay;
      viewport.scrollLeft = Math.max(0, xOf(targetCenter) - timelineViewportWidth / 2);
      prevViewRef.current = { view, centerDay: targetCenter };
    }
    requestAnimationFrame(() => {
      suppressScrollRecordRef.current = false;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  function recordViewportCenter() {
    if (suppressScrollRecordRef.current) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const sidebarWidth = viewport.querySelector<HTMLElement>(".gantt-table-head")?.offsetWidth ?? 332;
    const timelineViewportWidth = Math.max(200, viewport.clientWidth - sidebarWidth);
    if (width <= timelineViewportWidth + 24) {
      prevViewRef.current = { view, centerDay: dayNumber(todayIso) };
      return;
    }
    const rawCenter = startDay + (viewport.scrollLeft + timelineViewportWidth / 2) / pxPerDay;
    const clamped = Math.min(Math.max(rawCenter, activeRange.minDay), activeRange.maxDay);
    prevViewRef.current = { view, centerDay: clamped };
  }

  useImperativeHandle(ref, () => ({
    scrollToToday() {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const sidebarWidth = viewport.querySelector<HTMLElement>(".gantt-table-head")?.offsetWidth ?? 332;
      const timelineViewportWidth = Math.max(200, viewport.clientWidth - sidebarWidth);
      viewport.scrollTo({ left: Math.max(0, xOf(dayNumber(todayIso)) - timelineViewportWidth * 0.38), behavior: "smooth" });
    },
    scrollToDate(iso: string) {
      const viewport = viewportRef.current;
      if (!viewport || !isScheduled({ start: iso })) return;
      const sidebarWidth = viewport.querySelector<HTMLElement>(".gantt-table-head")?.offsetWidth ?? 332;
      const timelineViewportWidth = Math.max(200, viewport.clientWidth - sidebarWidth);
      const targetLeft = Math.max(0, xOf(dayNumber(iso)) - timelineViewportWidth * 0.32);
      viewport.scrollTo({ left: targetLeft, behavior: "smooth" });
    },
    fitAll() {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const range = projectRangeDays(project.tasks);
      viewport.scrollTo({ left: Math.max(0, xOf(range.startDay - 2)), behavior: "smooth" });
    },
    exportSvg() {
      const headSvg = headSvgRef.current;
      const bodySvg = bodySvgRef.current;
      if (!headSvg || !bodySvg) return null;
      const workspace = viewportRef.current?.closest(".gantt-workspace") as HTMLElement | null;
      const styles = workspace ? getComputedStyle(workspace) : null;
      const cssVar = (name: string, fallback: string) => styles?.getPropertyValue(name).trim() || fallback;
      const resolveVars = (markup: string) =>
        styles
          ? markup.replace(/var\((--gantt-[a-z0-9-]+)\)/gi, (_, name: string) => styles.getPropertyValue(name).trim() || "#64748b")
          : markup;
      const esc = (text: string) =>
        text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

      const sidebarW = 224;
      const totalWidth = sidebarW + width;
      const totalHeight = GANTT_HEADER_HEIGHT + bodyHeight;
      const bg = cssVar("--gantt-bg", "#ffffff");
      const surface = cssVar("--gantt-surface", "#fafafa");
      const bandBg = cssVar("--gantt-band-bg", "#f5f5f7");
      const borderStrong = cssVar("--gantt-border-strong", "#d4d4d8");
      const gridLine = cssVar("--gantt-grid-line", "#ededf0");
      const ink = cssVar("--gantt-ink", "#18181b");
      const muted = cssVar("--gantt-muted", "#71717a");

      const sidebarRows = rows
        .map((row, index) => {
          const y = GANTT_HEADER_HEIGHT + index * GANTT_ROW_HEIGHT;
          const midY = y + GANTT_ROW_HEIGHT / 2 + 4;
          if (row.kind === "group") {
            const pColor = cssVar(GANTT_PHASE_COLORS[resolveGroupColor(row.group, row.groupIndex)].cssVar, "#64748b");
            const sColor = cssVar(GANTT_STATUS_META[row.group.status ?? "none"].cssVar, "#a1a1aa");
            return `<g><rect x="0" y="${y}" width="${sidebarW}" height="${GANTT_ROW_HEIGHT}" fill="${bandBg}"/><rect x="12" y="${y + 15}" width="8" height="8" rx="2" fill="${pColor}"/><text x="26" y="${midY}" font-size="12.5" font-weight="650" fill="${ink}">${esc(row.group.name)}</text><circle cx="${sidebarW - 16}" cy="${y + GANTT_ROW_HEIGHT / 2}" r="4" fill="${sColor}"/><line x1="0" y1="${y + GANTT_ROW_HEIGHT}" x2="${sidebarW}" y2="${y + GANTT_ROW_HEIGHT}" stroke="${gridLine}"/></g>`;
          }
          const prefix = row.task.milestone ? (row.task.progress >= 100 ? "◆ " : "◇ ") : "";
          const meta = row.task.milestone ? formatShortDate(row.task.start) : `${row.task.progress}%`;
          return `<g><rect x="0" y="${y}" width="${sidebarW}" height="${GANTT_ROW_HEIGHT}" fill="${bg}"/><text x="14" y="${midY}" font-size="12" font-weight="500" fill="${ink}">${esc(prefix + row.task.name)}</text><text x="${sidebarW - 10}" y="${midY}" text-anchor="end" font-size="11" fill="${muted}">${esc(meta)}</text><line x1="0" y1="${y + GANTT_ROW_HEIGHT}" x2="${sidebarW}" y2="${y + GANTT_ROW_HEIGHT}" stroke="${gridLine}"/></g>`;
        })
        .join("");

      const sidebarMarkup = `<g><rect x="0" y="0" width="${sidebarW}" height="${GANTT_HEADER_HEIGHT}" fill="${surface}"/><text x="12" y="31" font-size="11.5" font-weight="650" fill="${muted}">任務／階段</text><line x1="0" y1="${GANTT_HEADER_HEIGHT}" x2="${sidebarW}" y2="${GANTT_HEADER_HEIGHT}" stroke="${borderStrong}"/>${sidebarRows}<line x1="${sidebarW}" y1="0" x2="${sidebarW}" y2="${totalHeight}" stroke="${borderStrong}"/></g>`;

      const headInner = resolveVars(headSvg.innerHTML);
      const bodyInner = resolveVars(bodySvg.innerHTML);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}" font-family='-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Noto Sans TC", sans-serif'><rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="${bg}"/>${sidebarMarkup}<g transform="translate(${sidebarW} 0)">${headInner}</g><g transform="translate(${sidebarW} ${GANTT_HEADER_HEIGHT})">${bodyInner}</g></svg>`;
    },
  }));

  function daysFromDrag(clientX: number, startX: number) {
    return Math.round((clientX - startX) / pxPerDay);
  }

  function handlePointerDown(event: React.PointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return;
    setHover(null);
    setPreviewPatch(null);
    setHoveredLinkTargetId(null);
    const el = event.target as Element;
    // 點擊相依折線時交給 path 自己的 onClick，不攔截成拖動畫布或捕捉指標
    if (el.closest("[data-dep-edge]")) {
      setDrag(null);
      return;
    }

    const target = el.closest<SVGElement>("[data-drag]");
    if (!target) {
      if (event.pointerType === "touch" || !viewportRef.current) return;
      setDrag({
        kind: "pan",
        pointerId: event.pointerId,
        captured: false,
        startX: event.clientX,
        startScrollLeft: viewportRef.current.scrollLeft,
      });
      return;
    }
    const taskId = target.dataset.taskId!;
    const task = project.tasks.find((item) => item.id === taskId);
    if (!task || !isScheduled(task)) return;
    onSelect(taskId);
    const kind = target.dataset.drag as "move" | "resize-start" | "resize-end" | "link";
    if (kind === "link") {
      event.currentTarget.setPointerCapture(event.pointerId);
      const bounds = event.currentTarget.getBoundingClientRect();
      setDrag({ kind: "link", taskId, x: event.clientX - bounds.left, y: event.clientY - bounds.top });
    } else {
      // 延後至實際移動 ≥ 3px 再 setPointerCapture，避免截斷雙擊（dblclick）事件
      setDrag({
        kind,
        taskId,
        pointerId: event.pointerId,
        captured: false,
        startX: event.clientX,
        originStart: task.start,
        originDuration: task.durationDays,
        moved: false,
        clientX: event.clientX,
        clientY: event.clientY,
      });
    }
  }

  function handlePointerMove(event: React.PointerEvent<SVGSVGElement>) {
    if (!drag) return;
    // 若主按鍵已放開（例如游標移到視窗外才放開），立即清除殘留拖曳狀態
    if (event.pointerType === "mouse" && (event.buttons & 1) === 0) {
      setDrag(null);
      setPreviewPatch(null);
      setHoveredLinkTargetId(null);
      return;
    }
    if (drag.kind === "pan") {
      const dx = event.clientX - drag.startX;
      if (!drag.captured && Math.abs(dx) < 3) return;
      if (!drag.captured) {
        try { event.currentTarget.setPointerCapture(drag.pointerId); } catch { /* ignore */ }
        setDrag({ ...drag, captured: true });
      }
      if (viewportRef.current) {
        viewportRef.current.scrollLeft = drag.startScrollLeft - dx;
        recordViewportCenter();
      }
      return;
    }
    if (drag.kind === "link") {
      const bounds = event.currentTarget.getBoundingClientRect();
      setDrag({ ...drag, x: event.clientX - bounds.left, y: event.clientY - bounds.top });
      const el = document.elementFromPoint(event.clientX, event.clientY);
      const targetId = el?.closest<SVGElement>("[data-task-id]")?.dataset.taskId ?? null;
      setHoveredLinkTargetId(targetId && targetId !== drag.taskId ? targetId : null);
      return;
    }

    const dx = Math.abs(event.clientX - drag.startX);
    const days = daysFromDrag(event.clientX, drag.startX);
    if (!drag.captured && dx >= 3) {
      try { event.currentTarget.setPointerCapture(drag.pointerId); } catch { /* ignore */ }
    }
    if (days === 0 && !drag.moved) {
      if (!drag.captured && dx >= 3) setDrag({ ...drag, captured: true });
      return;
    }

    setDrag({ ...drag, captured: true, moved: true, clientX: event.clientX, clientY: event.clientY });

    if (drag.kind === "move") {
      setPreviewPatch({
        taskId: drag.taskId,
        start: addDays(drag.originStart, days),
        durationDays: drag.originDuration,
      });
    } else if (drag.kind === "resize-end") {
      setPreviewPatch({
        taskId: drag.taskId,
        start: drag.originStart,
        durationDays: Math.max(1, drag.originDuration + days),
      });
    } else {
      // resize-start：調整開始日並保持結束日不變
      const clampedDelta = Math.min(days, drag.originDuration - 1);
      setPreviewPatch({
        taskId: drag.taskId,
        start: addDays(drag.originStart, clampedDelta),
        durationDays: Math.max(1, drag.originDuration - clampedDelta),
      });
    }
  }

  function handlePointerUp(event: React.PointerEvent<SVGSVGElement>) {
    if (!drag) return;
    if (drag.kind === "pan") {
      if (Math.abs(event.clientX - drag.startX) < 4) onClearFilter?.();
      setDrag(null);
      setPreviewPatch(null);
      return;
    }
    if (drag.kind === "link") {
      const element = document.elementFromPoint(event.clientX, event.clientY);
      const targetId = element?.closest<SVGElement>("[data-task-id]")?.dataset.taskId;
      if (targetId && targetId !== drag.taskId) onAddDependency(targetId, drag.taskId);
      setHoveredLinkTargetId(null);
    } else if (!drag.moved && drag.kind === "move") {
      onBarClick?.(drag.taskId);
    } else if (drag.moved && previewPatch && previewPatch.taskId === drag.taskId) {
      const original = project.tasks.find((t) => t.id === drag.taskId);
      if (original && (previewPatch.start !== original.start || previewPatch.durationDays !== original.durationDays)) {
        onCommitTask(drag.taskId, {
          start: previewPatch.start,
          durationDays: original.milestone ? 0 : previewPatch.durationDays,
        });
      }
    }
    setDrag(null);
    setPreviewPatch(null);
  }

  function handleTaskKeyDown(event: React.KeyboardEvent, task: GanttTask) {
    if (event.key === "Enter") {
      event.preventDefault();
      onOpenEditor(task.id);
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onDeleteTask(task.id);
      return;
    }
    const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (direction !== 0 && isScheduled(task)) {
      event.preventDefault();
      if (event.shiftKey && !task.milestone) {
        onCommitTask(task.id, { durationDays: Math.max(1, task.durationDays + direction) });
      } else {
        onCommitTask(task.id, { start: addDays(task.start, direction) });
      }
    }
  }

  // 未排程任務拖入時間軸排程（HTML5 Drag & Drop）
  function computeDropDate(clientX: number) {
    const svg = bodySvgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const localX = Math.max(0, clientX - rect.left);
    const day = startDay + Math.floor(localX / pxPerDay);
    return { day, iso: isoFromDay(day) };
  }

  function handleTimelineDragOver(event: React.DragEvent<HTMLDivElement>) {
    if (!event.dataTransfer.types.includes("application/x-toolverse-gantt-task")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const computed = computeDropDate(event.clientX);
    if (computed) setDropPreview({ ...computed, clientX: event.clientX, clientY: event.clientY });
  }

  function handleTimelineDrop(event: React.DragEvent<HTMLDivElement>) {
    const taskId = event.dataTransfer.getData("application/x-toolverse-gantt-task");
    setDropPreview(null);
    if (!taskId) return;
    event.preventDefault();
    const computed = computeDropDate(event.clientX);
    if (computed) onScheduleTaskOnDate(taskId, computed.iso);
  }

  // 構建時間軸雙層標頭與背景格線（依實際 pxPerDay 自動切換刻度密度，且每格 < 5px 不畫週末底紋，避免長跨度列印刻度重疊）
  const headerScale: GanttView = pxPerDay >= 20 ? "day" : pxPerDay >= 7 ? "week" : "month";
  const showWeekendShading = pxPerDay >= 5 && headerScale !== "month";
  const todayX = xOf(dayNumber(todayIso));
  const headerTopLabels: React.ReactNode[] = [];
  const headerBottomLabels: React.ReactNode[] = [];
  const weekendRects: React.ReactNode[] = [];
  const gridLines: React.ReactNode[] = [];
  let lastBottomLabelRight = -Infinity;

  for (let day = startDay; day <= endDay; day += 1) {
    const x = xOf(day);
    const weekday = weekdayOfDay(day);
    const date = new Date(day * 86_400_000);
    const isUnitStart = headerScale === "day" ? true : headerScale === "week" ? weekday === 1 : date.getUTCDate() === 1;

    if (showWeekendShading && day < endDay && isWeekend(day)) {
      weekendRects.push(
        <rect key={`we-${day}`} x={x} y={0} width={pxPerDay} height={bodyHeight} fill="var(--gantt-weekend)" />,
      );
    }

    if (!isUnitStart) continue;
    gridLines.push(
      <line
        key={`v-${day}`}
        x1={x}
        y1={0}
        x2={x}
        y2={bodyHeight}
        stroke="var(--gantt-grid-line)"
        strokeWidth={1}
      />,
    );
    if (day >= endDay) continue;

    if (headerScale === "day") {
      const text = String(date.getUTCDate());
      const labelW = estimateLabelWidth(text, 11);
      const labelX = x + pxPerDay / 2;
      const labelLeft = labelX - labelW / 2;
      if (Math.abs(labelX - todayX) < 25) continue;
      if (labelLeft < lastBottomLabelRight + 6) continue;
      lastBottomLabelRight = labelLeft + labelW;
      const weekend = isWeekend(day);
      headerBottomLabels.push(
        <text
          key={`u-${day}`}
          x={labelX}
          y={GANTT_HEADER_HEIGHT - 10}
          textAnchor="middle"
          fontSize={11}
          fontWeight={weekend ? 500 : 550}
          fill={weekend ? "var(--gantt-muted)" : "var(--gantt-ink-secondary)"}
        >
          {text}
        </text>,
      );
    } else if (headerScale === "week") {
      const text = `${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
      const labelW = estimateLabelWidth(text, 11);
      const labelX = x + 6;
      if (labelX + labelW > todayX - 24 && labelX < todayX + 24) continue;
      if (labelX < lastBottomLabelRight + 8) continue;
      lastBottomLabelRight = labelX + labelW;
      headerBottomLabels.push(
        <text
          key={`u-${day}`}
          x={labelX}
          y={GANTT_HEADER_HEIGHT - 10}
          textAnchor="start"
          fontSize={11}
          fontWeight={550}
          fill="var(--gantt-muted)"
        >
          {text}
        </text>,
      );
    } else {
      const text = `${date.getUTCMonth() + 1}月`;
      const labelW = estimateLabelWidth(text, 11);
      const labelX = x + 6;
      if (labelX + labelW > todayX - 24 && labelX < todayX + 24) continue;
      if (labelX < lastBottomLabelRight + 8) continue;
      lastBottomLabelRight = labelX + labelW;
      headerBottomLabels.push(
        <text
          key={`u-${day}`}
          x={labelX}
          y={GANTT_HEADER_HEIGHT - 10}
          textAnchor="start"
          fontSize={11}
          fontWeight={550}
          fill="var(--gantt-muted)"
        >
          {text}
        </text>,
      );
    }
  }

  // 上層標頭：日／週刻度顯示「YYYY年M月」，月刻度顯示「YYYY Q1..Q4」，超長跨多年度顯示「YYYY年」
  {
    const first = new Date(startDay * 86_400_000);
    let lastTopLabelRight = -Infinity;
    if (headerScale === "month" && pxPerDay < 1.2) {
      let year = first.getUTCFullYear();
      for (;;) {
        const yStart = Math.floor(Date.UTC(year, 0, 1, 12) / 86_400_000);
        if (yStart >= endDay) break;
        const yEnd = Math.floor(Date.UTC(year + 1, 0, 1, 12) / 86_400_000);
        const spanStart = Math.max(yStart, startDay);
        const spanEnd = Math.min(yEnd, endDay);
        const text = `${year}年`;
        const labelW = estimateLabelWidth(text, 11.5);
        const labelX = xOf(spanStart) + 6;
        if ((spanEnd - spanStart) * pxPerDay > labelW + 8 && labelX >= lastTopLabelRight + 10) {
          lastTopLabelRight = labelX + labelW;
          headerTopLabels.push(
            <text
              key={`y-${year}`}
              x={labelX}
              y={18}
              textAnchor="start"
              fontSize={11.5}
              fontWeight={650}
              fill="var(--gantt-ink-secondary)"
            >
              {text}
            </text>,
          );
        }
        year += 1;
      }
    } else if (headerScale === "month") {
      let year = first.getUTCFullYear();
      let quarter = Math.floor(first.getUTCMonth() / 3);
      for (;;) {
        const qStart = Math.floor(Date.UTC(year, quarter * 3, 1, 12) / 86_400_000);
        if (qStart >= endDay) break;
        const nextQuarter = quarter === 3 ? 0 : quarter + 1;
        const nextYear = quarter === 3 ? year + 1 : year;
        const qEnd = Math.floor(Date.UTC(nextYear, nextQuarter * 3, 1, 12) / 86_400_000);
        const spanStart = Math.max(qStart, startDay);
        const spanEnd = Math.min(qEnd, endDay);
        const text = `${year} Q${quarter + 1}`;
        const labelW = estimateLabelWidth(text, 11.5);
        const labelX = xOf(spanStart) + 6;
        if ((spanEnd - spanStart) * pxPerDay > labelW + 10 && labelX >= lastTopLabelRight + 10) {
          lastTopLabelRight = labelX + labelW;
          headerTopLabels.push(
            <text
              key={`q-${year}-${quarter}`}
              x={labelX}
              y={18}
              textAnchor="start"
              fontSize={11.5}
              fontWeight={650}
              fill="var(--gantt-ink-secondary)"
            >
              {text}
            </text>,
          );
        }
        year = nextYear;
        quarter = nextQuarter;
      }
    } else {
      let cursor = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1, 12);
      while (Math.floor(cursor / 86_400_000) < endDay) {
        const monthStart = new Date(cursor);
        const nextMonth = Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1, 12);
        const spanStart = Math.max(Math.floor(cursor / 86_400_000), startDay);
        const spanEnd = Math.min(Math.floor(nextMonth / 86_400_000), endDay);
        const spanPx = (spanEnd - spanStart) * pxPerDay;
        const monthText = `${monthStart.getUTCFullYear()}年${monthStart.getUTCMonth() + 1}月`;
        const labelW = estimateLabelWidth(monthText, 11.5);
        if (spanPx > labelW + 10) {
          const stepPx = 460;
          const repeats = spanPx > 560 ? Math.floor((spanPx - 120) / stepPx) + 1 : 1;
          for (let r = 0; r < repeats; r += 1) {
            const labelX = xOf(spanStart) + 6 + r * stepPx;
            if (labelX < lastTopLabelRight + 10) continue;
            lastTopLabelRight = labelX + labelW;
            headerTopLabels.push(
              <text
                key={`m-${cursor}-${r}`}
                x={labelX}
                y={18}
                textAnchor="start"
                fontSize={11.5}
                fontWeight={650}
                fill="var(--gantt-ink-secondary)"
              >
                {monthText}
              </text>,
            );
          }
        }
        cursor = nextMonth;
      }
    }
  }

  // 階段／選取高亮判斷（點圖例 highlight 該階段、dim 其他）
  const activeTaskPhase = selectedId ? taskById.get(selectedId)?.groupId ?? null : null;
  const effectivePhaseFilter = activePhaseId;

  function isTaskDimmed(task: GanttTask) {
    if (effectivePhaseFilter !== null) {
      if (effectivePhaseFilter === "__ungrouped__") return Boolean(task.groupId);
      return task.groupId !== effectivePhaseFilter;
    }
    if (highlightIds) return !highlightIds.has(task.id);
    return false;
  }

  // 折線相依箭頭（嚴格 90° elbow connector，不用斜線）
  const dependencyPaths: React.ReactNode[] = [];
  for (const task of displayTasks) {
    const toY = rowY.get(task.id);
    if (toY === undefined || !isScheduled(task)) continue;
    for (const dependencyId of task.dependsOn) {
      const from = taskById.get(dependencyId);
      const fromY = from ? rowY.get(from.id) : undefined;
      if (!from || fromY === undefined || !isScheduled(from)) continue;

      const edgeKey = `${dependencyId}->${task.id}`;
      const isConflict = conflicts.has(edgeKey);
      const isCriticalEdge = Boolean(highlightIds && highlightIds.has(dependencyId) && highlightIds.has(task.id));
      const dimmed = isTaskDimmed(task) && isTaskDimmed(from);

      const fromX = from.milestone ? xOf(dayNumber(from.start)) + pxPerDay / 2 + 8 : xOf(taskEndDay(from));
      const toX = (task.milestone ? xOf(dayNumber(task.start)) + pxPerDay / 2 - 8 : xOf(dayNumber(task.start))) - 2;
      const fromMid = fromY + GANTT_ROW_HEIGHT / 2;
      const toMid = toY + GANTT_ROW_HEIGHT / 2;
      const elbow = fromX + 10;
      const detourY = fromMid < toMid ? toY + 3 : toY + GANTT_ROW_HEIGHT - 3;

      const d =
        toX - 8 >= elbow
          ? `M${fromX} ${fromMid} H${elbow} V${toMid} H${toX}`
          : `M${fromX} ${fromMid} H${elbow} V${detourY} H${toX - 10} V${toMid} H${toX}`;

      const stroke = isConflict
        ? "var(--gantt-arrow-conflict)"
        : isCriticalEdge
          ? "var(--gantt-critical)"
          : "var(--gantt-arrow)";
      const marker = isConflict
        ? "url(#gantt-arrow-conflict)"
        : isCriticalEdge
          ? "url(#gantt-arrow-critical)"
          : "url(#gantt-arrow)";

      dependencyPaths.push(
        <g key={edgeKey} opacity={dimmed ? 0.16 : 1}>
          <path
            d={d}
            fill="none"
            stroke={stroke}
            strokeWidth={isCriticalEdge ? 2 : isConflict ? 1.7 : 1.25}
            strokeDasharray={isConflict ? "4 2" : undefined}
            markerEnd={marker}
          />
          <path
            d={d}
            data-dep-edge={edgeKey}
            fill="none"
            stroke="transparent"
            strokeWidth={10}
            style={{ cursor: "pointer" }}
            onClick={(event) => {
              event.stopPropagation();
              onRemoveDependency(task.id, dependencyId);
            }}
          >
            <title>{`${from.name} → ${task.name}${isConflict ? "（時程衝突）" : ""}（點擊移除相依）`}</title>
          </path>
        </g>,
      );
    }
  }

  // 拖曳中的即時日期提示文字
  const dragPillText = useMemo(() => {
    if (!drag || drag.kind === "pan" || drag.kind === "link" || !previewPatch) return null;
    const task = taskById.get(drag.taskId);
    if (!task) return null;
    const delta = previewPatch.start !== drag.originStart
      ? dayNumber(previewPatch.start) - dayNumber(drag.originStart)
      : previewPatch.durationDays - drag.originDuration;
    const sign = delta > 0 ? `+${delta}天` : delta < 0 ? `${delta}天` : "0天";
    if (task.milestone) return `◆ ${previewPatch.start} (${sign})`;
    const endIso = addDays(previewPatch.start, Math.max(previewPatch.durationDays, 1) - 1);
    return `${formatShortDate(previewPatch.start)} – ${formatShortDate(endIso)} · ${previewPatch.durationDays}天 (${sign})`;
  }, [drag, previewPatch, taskById]);

  const groupTaskCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const task of displayTasks) {
      if (task.groupId) map.set(task.groupId, (map.get(task.groupId) ?? 0) + 1);
    }
    return map;
  }, [displayTasks]);

  function handleQuickAddSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = quickName.trim();
    if (!trimmed) return;
    onQuickAddTask(trimmed);
    setQuickName("");
  }

  return (
    <div className="gantt-main-shell">
      <div className="gantt-viewport" ref={viewportRef} onScroll={recordViewportCenter}>
        <div className="gantt-sheet">
          {/* 固定頂部列：左側表頭 + 右側時間軸雙層標頭 */}
          <div className="gantt-sticky-head">
            <div className="gantt-table-head" role="row">
              <span role="columnheader">任務／階段</span>
              <span role="columnheader" style={{ textAlign: "right" }}>開始</span>
              <span role="columnheader" style={{ textAlign: "right" }}>工期</span>
              <span role="columnheader" style={{ textAlign: "right" }}>進度</span>
            </div>
            <div className="gantt-timeline-head">
              <svg
                ref={headSvgRef}
                xmlns="http://www.w3.org/2000/svg"
                width={width}
                height={GANTT_HEADER_HEIGHT}
                viewBox={`0 0 ${width} ${GANTT_HEADER_HEIGHT}`}
              >
                <rect x={0} y={0} width={width} height={GANTT_HEADER_HEIGHT} fill="var(--gantt-surface)" />
                <line x1={0} y1={26} x2={width} y2={26} stroke="var(--gantt-grid-line)" />
                {headerTopLabels}
                {headerBottomLabels}
                {/* Today 標籤置於下層軸線，避免遮住上層月／季標題 */}
                <line
                  x1={todayX}
                  y1={46}
                  x2={todayX}
                  y2={GANTT_HEADER_HEIGHT}
                  stroke="var(--gantt-today)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
                <rect x={todayX - 21} y={29} width={42} height={17} rx={4} fill="var(--gantt-today)" />
                <text x={todayX} y={41} textAnchor="middle" fontSize={10} fontWeight={700} fill="#ffffff">
                  Today
                </text>
              </svg>
            </div>
          </div>

          {/* 內容列：左側固定任務表 + 右側時間軸畫布 */}
          <div className="gantt-grid-body">
            <div className="gantt-table-col" role="grid" aria-label="任務列表">
              {rows.map((row) => {
                if (row.kind === "group") {
                  const phaseColor = resolveGroupColor(row.group, row.groupIndex);
                  const status = row.group.status ?? "none";
                  const summary = computeGroupSummary(row.group.id, displayTasks, todayIso);
                  const dimmed = effectivePhaseFilter !== null && effectivePhaseFilter !== row.group.id;
                  return (
                    <div
                      className={`gantt-row gantt-row-group${dimmed ? " gantt-row-dimmed" : ""}`}
                      role="row"
                      key={row.group.id}
                    >
                      <span className="gantt-group-cell" role="gridcell">
                        {!summaryOnly && (
                          <button
                            className="gantt-collapse-btn"
                            type="button"
                            aria-label={row.group.collapsed ? `展開群組 ${row.group.name}` : `收合群組 ${row.group.name}`}
                            aria-expanded={!row.group.collapsed}
                            onClick={() => onToggleGroupCollapse(row.group.id)}
                          >
                            {row.group.collapsed ? "▸" : "▾"}
                          </button>
                        )}
                        <span
                          className="gantt-phase-dot"
                          style={{ background: `var(${GANTT_PHASE_COLORS[phaseColor].cssVar})` }}
                          aria-hidden="true"
                        />
                        <input
                          className="gantt-group-name"
                          aria-label="群組名稱"
                          value={row.group.name}
                          maxLength={60}
                          onFocus={onFocusGroupName}
                          onChange={(event) => onRenameGroup(row.group.id, event.target.value)}
                        />
                      </span>
                      <span className="gantt-cell-dim" role="gridcell">
                        {summary ? `${groupTaskCount.get(row.group.id) ?? 0}項` : "0項"}
                      </span>
                      <span role="gridcell" style={{ display: "flex", justifyContent: "flex-end" }}>
                        <button
                          className="gantt-group-status-btn"
                          type="button"
                          title={`階段狀態：${GANTT_STATUS_META[status].label}（點擊切換）`}
                          aria-label={`${row.group.name} 狀態：${GANTT_STATUS_META[status].label}`}
                          onClick={() => onCycleGroupStatus(row.group.id, nextStatus(status))}
                        >
                          <span
                            className="gantt-status-dot"
                            style={{ background: `var(${GANTT_STATUS_META[status].cssVar})` }}
                          />
                        </button>
                      </span>
                      <span role="gridcell" style={{ display: "flex", justifyContent: "flex-end" }}>
                        <button
                          className="gantt-row-delete"
                          type="button"
                          aria-label={`刪除群組 ${row.group.name}`}
                          title="刪除群組（任務會保留）"
                          onClick={() => onDeleteGroup(row.group.id)}
                        >
                          ✕
                        </button>
                      </span>
                    </div>
                  );
                }

                const { task } = row;
                const overdue = isTaskOverdue(task, todayIso);
                const isCritical = Boolean(highlightIds?.has(task.id));
                const dimmed = isTaskDimmed(task);
                const isHovered = hoveredRowId === task.id;
                const phaseColor = taskPhaseColor(task, project.groups);

                return (
                  <div
                    className={`gantt-row${task.id === selectedId ? " gantt-row-selected" : ""}${overdue ? " gantt-row-overdue" : ""}${dimmed ? " gantt-row-dimmed" : ""}`}
                    style={isHovered && task.id !== selectedId ? { background: "var(--gantt-surface-hover)" } : undefined}
                    role="row"
                    key={task.id}
                    tabIndex={0}
                    onMouseEnter={() => setHoveredRowId(task.id)}
                    onMouseLeave={() => setHoveredRowId((cur) => (cur === task.id ? null : cur))}
                    onClick={() => {
                      onSelect(task.id);
                      const viewport = viewportRef.current;
                      if (viewport) {
                        const sidebarWidth = viewport.querySelector<HTMLElement>(".gantt-table-head")?.offsetWidth ?? 332;
                        const viewW = viewport.clientWidth - sidebarWidth;
                        const taskX = xOf(dayNumber(task.start));
                        if (taskX < viewport.scrollLeft + 24 || taskX > viewport.scrollLeft + viewW - 60) {
                          viewport.scrollTo({ left: Math.max(0, taskX - viewW * 0.25), behavior: "smooth" });
                        }
                      }
                    }}
                    onDoubleClick={() => onOpenEditor(task.id)}
                    onKeyDown={(event) => handleTaskKeyDown(event, task)}
                  >
                    <span className="gantt-task-cell" role="gridcell">
                      {overdue && <span className="gantt-overdue-badge" title="已延遲（結束日早於今天且未完成）" />}
                      {isCritical && <span className="gantt-critical-mark" title="關鍵路徑">★</span>}
                      <span className="gantt-cell-name">
                        {task.milestone ? (
                          <span style={{ color: `var(${GANTT_PHASE_COLORS[phaseColor].cssVar})`, marginRight: 4 }}>
                            {task.progress >= 100 ? "◆" : "◇"}
                          </span>
                        ) : null}
                        {task.name}
                      </span>
                      {task.assignee && <span className="gantt-owner-tag" title={`負責人：${task.assignee}`}>{task.assignee}</span>}
                    </span>
                    <span className="gantt-cell-dim" role="gridcell">{formatShortDate(task.start)}</span>
                    <span className="gantt-cell-dim" role="gridcell">{task.milestone ? "里程碑" : `${task.durationDays}d`}</span>
                    <span className="gantt-cell-dim" role="gridcell">
                      {task.milestone ? (task.progress >= 100 ? "完成" : "待達") : `${task.progress}%`}
                    </span>
                  </div>
                );
              })}

              {!summaryOnly && (
                <form className="gantt-quick-add-row" onSubmit={handleQuickAddSubmit}>
                  <input
                    className="gantt-quick-add-input"
                    aria-label="快速新增任務"
                    placeholder="＋ 輸入任務名稱後按 Enter 快速排入…"
                    value={quickName}
                    maxLength={80}
                    onChange={(event) => setQuickName(event.target.value)}
                  />
                </form>
              )}

              {rows.length === 0 && (
                <p className="gantt-empty" role="row">
                  <span role="gridcell">尚未有已排程任務，按「＋ 新增任務」或從右側拖入未排程任務。</span>
                </p>
              )}
            </div>

            {/* 右側 SVG 時間軸畫布 */}
            <div
              className={`gantt-timeline-body${dropPreview ? " gantt-drop-active" : ""}`}
              onDragOver={handleTimelineDragOver}
              onDragLeave={() => setDropPreview(null)}
              onDrop={handleTimelineDrop}
            >
              <svg
                ref={bodySvgRef}
                xmlns="http://www.w3.org/2000/svg"
                width={width}
                height={bodyHeight}
                viewBox={`0 0 ${width} ${bodyHeight}`}
                style={{ touchAction: "pan-x pan-y", cursor: drag?.kind === "pan" ? "grabbing" : "grab" }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => {
                  setDrag(null);
                  setPreviewPatch(null);
                  setHoveredLinkTargetId(null);
                }}
              >
                <defs>
                  <marker id="gantt-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0 0 L8 4 L0 8 z" fill="var(--gantt-arrow)" />
                  </marker>
                  <marker id="gantt-arrow-critical" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0 0 L8 4 L0 8 z" fill="var(--gantt-critical)" />
                  </marker>
                  <marker id="gantt-arrow-conflict" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0 0 L8 4 L0 8 z" fill="var(--gantt-arrow-conflict)" />
                  </marker>
                  {/* 關鍵路徑斜紋（色盲與黑白列印皆可清楚辨識） */}
                  <pattern id="gantt-critical-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2="6" stroke="var(--gantt-critical)" strokeOpacity="0.22" strokeWidth="1.5" />
                  </pattern>
                </defs>

                <rect x={0} y={0} width={width} height={bodyHeight} fill="var(--gantt-bg)" />

                {/* 階段列底色與 Hover 列底色 */}
                {rows.map((row, index) => {
                  const y = index * GANTT_ROW_HEIGHT;
                  if (row.kind === "group") {
                    return <rect key={`bg-${row.group.id}`} x={0} y={y} width={width} height={GANTT_ROW_HEIGHT} fill="var(--gantt-band-bg)" />;
                  }
                  if (hoveredRowId === row.task.id || selectedId === row.task.id) {
                    return (
                      <rect
                        key={`hl-${row.task.id}`}
                        x={0}
                        y={y}
                        width={width}
                        height={GANTT_ROW_HEIGHT}
                        fill={selectedId === row.task.id ? "var(--gantt-surface-selected)" : "var(--gantt-surface-hover)"}
                      />
                    );
                  }
                  return null;
                })}

                {weekendRects}
                {gridLines}

                {/* 水平列隔線 */}
                {rows.map((row, index) => (
                  <line
                    key={`h-${row.kind === "group" ? row.group.id : row.task.id}`}
                    x1={0}
                    y1={(index + 1) * GANTT_ROW_HEIGHT}
                    x2={width}
                    y2={(index + 1) * GANTT_ROW_HEIGHT}
                    stroke="var(--gantt-grid-line)"
                  />
                ))}

                {/* 階段摘要條（Summary Bar：顯示子任務起訖範圍與平均完成比例） */}
                {rows.map((row, index) => {
                  if (row.kind !== "group") return null;
                  const summary = computeGroupSummary(row.group.id, displayTasks, todayIso);
                  if (!summary) return null;
                  const y = index * GANTT_ROW_HEIGHT;
                  const x = xOf(summary.startDay);
                  const w = Math.max((summary.endDay - summary.startDay) * pxPerDay, 8);
                  const colorVar = `var(${GANTT_PHASE_COLORS[resolveGroupColor(row.group, row.groupIndex)].cssVar})`;
                  const dimmed = effectivePhaseFilter !== null && effectivePhaseFilter !== row.group.id;
                  const barY = y + 14;
                  const barH = 7;
                  return (
                    <g key={`sum-${row.group.id}`} opacity={dimmed ? 0.22 : 1}>
                      <rect x={x} y={barY} width={w} height={barH} rx={2} fill={colorVar} fillOpacity={0.28} />
                      {summary.progress > 0 && (
                        <rect x={x} y={barY} width={(w * summary.progress) / 100} height={barH} rx={2} fill={colorVar} fillOpacity={0.95} />
                      )}
                      {/* 摘要兩端小括號腳 */}
                      <path
                        d={`M${x} ${barY + barH} L${x} ${barY + barH + 4} L${x + 4} ${barY + barH} Z M${x + w} ${barY + barH} L${x + w} ${barY + barH + 4} L${x + w - 4} ${barY + barH} Z`}
                        fill={summary.hasOverdue ? "var(--gantt-overdue)" : colorVar}
                      />
                      {(() => {
                        const sumText = `${summaryOnly ? `${row.group.name} · ` : ""}${summary.progress}%${summary.hasOverdue ? " · 有遲延" : ""}`;
                        const sumW = Math.ceil(estimateLabelWidth(sumText, 10.5) * 1.15) + 10;
                        const flipLeft = x + w + 7 + sumW > width - 6 && x > width * 0.45;
                        return (
                          <text
                            x={flipLeft ? x - 7 : x + w + 7}
                            y={barY + 7}
                            textAnchor={flipLeft ? "end" : "start"}
                            fontSize={10.5}
                            fontWeight={600}
                            fill="var(--gantt-muted)"
                          >
                            {sumText}
                          </text>
                        );
                      })()}
                    </g>
                  );
                })}

                {/* 相依折線 */}
                {dependencyPaths}

                {/* 任務條與里程碑菱形 */}
                {rows.map((row) => {
                  if (row.kind !== "task") return null;
                  const { task } = row;
                  const y = rowY.get(task.id);
                  if (y === undefined) return null;

                  const selected = task.id === selectedId;
                  const isCritical = Boolean(highlightIds?.has(task.id));
                  const overdue = isTaskOverdue(task, todayIso);
                  const dimmed = isTaskDimmed(task);
                  const isLinkTarget = hoveredLinkTargetId === task.id;
                  const colorVar = phaseCssVar(task, project.groups);

                  if (task.milestone) {
                    const cx = xOf(dayNumber(task.start)) + pxPerDay / 2;
                    const cy = y + GANTT_ROW_HEIGHT / 2;
                    const done = task.progress >= 100;
                    const strokeColor = isCritical
                      ? "var(--gantt-critical)"
                      : overdue
                        ? "var(--gantt-overdue)"
                        : colorVar;
                    const msDateText = formatShortDate(task.start);
                    const msLabelW = Math.ceil(estimateLabelWidth(`${task.name}  ${msDateText}`, 12.5) * 1.18) + 14;
                    const msFlipLeft = cx + 22 + msLabelW > width - 6 && cx > width * 0.35;
                    return (
                      <g
                        key={task.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`里程碑 ${task.name}，${task.start}，${done ? "已完成" : "未完成"}`}
                        data-task-id={task.id}
                        opacity={dimmed ? 0.22 : 1}
                        style={{ outline: "none" }}
                        onMouseEnter={(event) => {
                          setHoveredRowId(task.id);
                          if (!drag) setHover({ task, clientX: event.clientX, clientY: event.clientY });
                        }}
                        onMouseMove={(event) => {
                          if (!drag) setHover({ task, clientX: event.clientX, clientY: event.clientY });
                        }}
                        onMouseLeave={() => {
                          setHoveredRowId((cur) => (cur === task.id ? null : cur));
                          setHover(null);
                        }}
                        onKeyDown={(event) => handleTaskKeyDown(event, task)}
                        onDoubleClick={() => onOpenEditor(task.id)}
                      >
                        <rect
                          data-drag="move"
                          data-task-id={task.id}
                          x={cx - 7}
                          y={cy - 7}
                          width={14}
                          height={14}
                          rx={1.5}
                          transform={`rotate(45 ${cx} ${cy})`}
                          className={isCritical ? "gantt-bar-critical" : undefined}
                          fill={done ? colorVar : "var(--gantt-bg)"}
                          stroke={strokeColor}
                          strokeWidth={isCritical ? 2.6 : selected || isLinkTarget ? 2.4 : 2}
                          style={{ cursor: "grab" }}
                        />
                        <circle
                          data-drag="link"
                          data-task-id={task.id}
                          cx={cx + 14}
                          cy={cy}
                          r={4.5}
                          fill={selected || hoveredRowId === task.id ? colorVar : "transparent"}
                          stroke={selected || hoveredRowId === task.id ? "var(--gantt-bg)" : "transparent"}
                          strokeWidth={1.2}
                          style={{ cursor: "crosshair" }}
                        />
                        <text
                          x={msFlipLeft ? cx - 14 : cx + 22}
                          y={cy + 4}
                          textAnchor={msFlipLeft ? "end" : "start"}
                          fontSize={12.5}
                          fontWeight={600}
                          fill={overdue ? "var(--gantt-overdue)" : "var(--gantt-ink)"}
                          pointerEvents="none"
                        >
                          {task.name}
                          <tspan fill="var(--gantt-muted)" fontSize={11} fontWeight={500}>{`  ${msDateText}`}</tspan>
                        </text>
                      </g>
                    );
                  }

                  const x = xOf(dayNumber(task.start));
                  const barWidth = Math.max(task.durationDays * pxPerDay, 6);
                  const barY = y + 9;
                  const barHeight = 20;
                  const progressWidth = (barWidth * task.progress) / 100;
                  const estWidth = estimateLabelWidth(task.name, 12.5);
                  const labelInside = barWidth >= estWidth + 18;
                  const taskFlipLeft = !labelInside && x + barWidth + 8 + Math.ceil(estWidth * 1.18) + 10 > width - 6 && x > width * 0.35;
                  const linkCx = x + barWidth + (labelInside || taskFlipLeft ? 9 : estWidth + 18);
                  const showHandle = selected || hoveredRowId === task.id;
                  const borderStroke = isCritical
                    ? "var(--gantt-critical)"
                    : overdue
                      ? "var(--gantt-overdue)"
                      : selected || isLinkTarget
                        ? "var(--gantt-ink)"
                        : colorVar;
                  const borderWidth = isCritical ? 2.4 : selected || isLinkTarget ? 1.8 : overdue ? 1.6 : 1;

                  return (
                    <g
                      key={task.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`任務 ${task.name}，${task.start} 起 ${task.durationDays} 天，進度 ${task.progress}%`}
                      data-task-id={task.id}
                      opacity={dimmed ? 0.22 : 1}
                      style={{ outline: "none" }}
                      onMouseEnter={(event) => {
                        setHoveredRowId(task.id);
                        if (!drag) setHover({ task, clientX: event.clientX, clientY: event.clientY });
                      }}
                      onMouseMove={(event) => {
                        if (!drag) setHover({ task, clientX: event.clientX, clientY: event.clientY });
                      }}
                      onMouseLeave={() => {
                        setHoveredRowId((cur) => (cur === task.id ? null : cur));
                        setHover(null);
                      }}
                      onKeyDown={(event) => handleTaskKeyDown(event, task)}
                      onDoubleClick={() => onOpenEditor(task.id)}
                    >
                      <clipPath id={`gantt-clip-${task.id}`}>
                        <rect x={x} y={barY} width={barWidth} height={barHeight} rx={3} />
                      </clipPath>
                      <clipPath id={`gantt-clip-done-${task.id}`}>
                        <rect x={x} y={barY} width={progressWidth} height={barHeight} rx={3} />
                      </clipPath>
                      <clipPath id={`gantt-clip-rem-${task.id}`}>
                        <rect x={x + progressWidth} y={barY} width={Math.max(0, barWidth - progressWidth)} height={barHeight} />
                      </clipPath>

                      {/* 未完成部分（0.28 不透明度） */}
                      <rect
                        data-drag="move"
                        data-task-id={task.id}
                        x={x}
                        y={barY}
                        width={barWidth}
                        height={barHeight}
                        rx={3}
                        fill={colorVar}
                        fillOpacity={0.28}
                        style={{ cursor: "grab" }}
                      />

                      {/* 完成部分（1.0 不透明度） */}
                      {progressWidth > 0 && (
                        <rect
                          x={x}
                          y={barY}
                          width={progressWidth}
                          height={barHeight}
                          clipPath={`url(#gantt-clip-${task.id})`}
                          fill={colorVar}
                          fillOpacity={1}
                          pointerEvents="none"
                        />
                      )}

                      {/* 關鍵路徑斜紋疊層（非僅靠顏色區分） */}
                      {isCritical && (
                        <rect
                          x={x}
                          y={barY}
                          width={barWidth}
                          height={barHeight}
                          rx={3}
                          fill="url(#gantt-critical-hatch)"
                          pointerEvents="none"
                        />
                      )}

                      {/* 外框（含關鍵路徑加粗／遲延紅框） */}
                      <rect
                        x={x}
                        y={barY}
                        width={barWidth}
                        height={barHeight}
                        rx={3}
                        className={isCritical ? "gantt-bar-critical" : undefined}
                        fill="none"
                        stroke={borderStroke}
                        strokeOpacity={isCritical || overdue || selected || isLinkTarget ? 1 : 0.45}
                        strokeWidth={borderWidth}
                        pointerEvents="none"
                      />

                      {/* 遲延右側警示條 */}
                      {overdue && (
                        <rect
                          x={x + barWidth - 3}
                          y={barY}
                          width={3}
                          height={barHeight}
                          clipPath={`url(#gantt-clip-${task.id})`}
                          fill="var(--gantt-overdue)"
                          pointerEvents="none"
                        />
                      )}

                      {/* 任務標籤：放得下放條內（雙 clipPath 保持高對比），放不下放右側（超界則自動翻至左側） */}
                      {labelInside ? (
                        <>
                          <text
                            x={x + 8}
                            y={barY + barHeight / 2 + 4}
                            fontSize={12.5}
                            fontWeight={550}
                            fill="var(--gantt-ink)"
                            clipPath={`url(#gantt-clip-rem-${task.id})`}
                            pointerEvents="none"
                          >
                            {task.name}
                          </text>
                          <text
                            x={x + 8}
                            y={barY + barHeight / 2 + 4}
                            fontSize={12.5}
                            fontWeight={550}
                            fill="#ffffff"
                            clipPath={`url(#gantt-clip-done-${task.id})`}
                            pointerEvents="none"
                          >
                            {task.name}
                          </text>
                        </>
                      ) : (
                        <text
                          x={taskFlipLeft ? x - 8 : x + barWidth + 8}
                          y={barY + barHeight / 2 + 4}
                          textAnchor={taskFlipLeft ? "end" : "start"}
                          fontSize={12.5}
                          fontWeight={550}
                          fill={overdue ? "var(--gantt-overdue)" : "var(--gantt-ink)"}
                          pointerEvents="none"
                        >
                          {task.name}
                        </text>
                      )}

                      {/* 左緣與右緣拖曳改工期把手（短條 < 24px 保留完整條身可移動，右緣把手移至條外側） */}
                      {barWidth >= 24 && (
                        <rect
                          data-drag="resize-start"
                          data-task-id={task.id}
                          x={x - 3}
                          y={barY}
                          width={6}
                          height={barHeight}
                          fill="transparent"
                          style={{ cursor: "ew-resize" }}
                        />
                      )}
                      <rect
                        data-drag="resize-end"
                        data-task-id={task.id}
                        x={barWidth >= 24 ? x + barWidth - 3 : x + barWidth + 1}
                        y={barY}
                        width={barWidth >= 24 ? 7 : 5}
                        height={barHeight}
                        fill="transparent"
                        style={{ cursor: "ew-resize" }}
                      />

                      {/* 尾端相依連線點（Hover 或選取即浮現） */}
                      <circle
                        data-drag="link"
                        data-task-id={task.id}
                        cx={linkCx}
                        cy={barY + barHeight / 2}
                        r={4.5}
                        fill={showHandle ? colorVar : "transparent"}
                        stroke={showHandle ? "var(--gantt-bg)" : "transparent"}
                        strokeWidth={1.2}
                        style={{ cursor: "crosshair" }}
                      />
                    </g>
                  );
                })}

                {/* 拖曳建立相依預覽線 */}
                {drag?.kind === "link" && (() => {
                  const from = taskById.get(drag.taskId);
                  const fromY = from ? rowY.get(from.id) : undefined;
                  if (!from || fromY === undefined || !isScheduled(from)) return null;
                  const fromX = from.milestone ? xOf(dayNumber(from.start)) + pxPerDay / 2 + 12 : xOf(taskEndDay(from));
                  const fromMid = fromY + GANTT_ROW_HEIGHT / 2;
                  const midX = (fromX + drag.x) / 2;
                  return (
                    <path
                      d={`M${fromX} ${fromMid} H${midX} V${drag.y} H${drag.x}`}
                      fill="none"
                      stroke="var(--gantt-ink)"
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                      pointerEvents="none"
                    />
                  );
                })()}

                {/* 拖入未排程任務的落點參考線 */}
                {dropPreview && (
                  <line
                    x1={xOf(dropPreview.day)}
                    y1={0}
                    x2={xOf(dropPreview.day)}
                    y2={bodyHeight}
                    stroke="var(--gantt-ink)"
                    strokeWidth={2}
                    strokeDasharray="5 3"
                    pointerEvents="none"
                  />
                )}

                {/* 今天線：紅色虛線垂直線貫穿所有列 */}
                <line
                  x1={todayX}
                  y1={0}
                  x2={todayX}
                  y2={bodyHeight}
                  stroke="var(--gantt-today)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  pointerEvents="none"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Hover 資訊卡 */}
      {hover && !drag && !dropPreview && (() => {
        const t = hover.task;
        const overdue = isTaskOverdue(t, todayIso);
        const phase = t.groupId ? groupById.get(t.groupId) : undefined;
        const phaseColor = taskPhaseColor(t, project.groups);
        const depNames = t.dependsOn.map((id) => taskById.get(id)?.name).filter(Boolean);
        const left = Math.min(hover.clientX + 14, (typeof window !== "undefined" ? window.innerWidth : 1200) - 290);
        const top = Math.min(hover.clientY + 14, (typeof window !== "undefined" ? window.innerHeight : 800) - 180);
        return (
          <div className="gantt-tooltip" style={{ left, top }} role="tooltip">
            <div className="gantt-tooltip-title">
              <span className="gantt-phase-dot" style={{ background: `var(${GANTT_PHASE_COLORS[phaseColor].cssVar})` }} />
              <span>{t.milestone ? `◆ ${t.name}` : t.name}</span>
            </div>
            <div className="gantt-tooltip-grid">
              <span>階段</span><strong>{phase?.name ?? "未分組"}</strong>
              <span>{t.milestone ? "日期" : "起訖"}</span>
              <strong>{t.milestone ? t.start : `${t.start} – ${taskEndIso(t)}`}</strong>
              <span>工期</span><strong>{t.milestone ? "里程碑（0 天）" : `${t.durationDays} 天`}</strong>
              <span>完成度</span><strong>{t.milestone ? (t.progress >= 100 ? "已完成" : "未完成") : `${t.progress}%`}</strong>
              <span>負責人</span><strong>{t.assignee || "未指派"}</strong>
              {depNames.length > 0 && (
                <>
                  <span>前置</span><strong>{depNames.join("、")}</strong>
                </>
              )}
            </div>
            {overdue && <div className="gantt-tooltip-overdue">⚠ 已延遲：結束日早於今天且尚未完成</div>}
          </div>
        );
      })()}

      {/* 拖拉即時日期 Tooltip */}
      {drag && drag.kind !== "pan" && drag.kind !== "link" && dragPillText && (
        <div
          className="gantt-drag-pill"
          style={{ left: drag.clientX + 12, top: Math.max(12, drag.clientY - 34) }}
        >
          {dragPillText}
        </div>
      )}

      {/* 未排程任務拖入落點日期提示 */}
      {dropPreview && (
        <div
          className="gantt-drag-pill"
          style={{ left: dropPreview.clientX + 12, top: Math.max(12, dropPreview.clientY - 34) }}
        >
          {`排程於 ${dropPreview.iso}`}
        </div>
      )}

      {/* 隱藏的輔助屬性（讓 activeTaskPhase 不報未使用） */}
      <span className="visually-hidden" data-active-phase={activeTaskPhase ?? ""} />
    </div>
  );
});
