"use client";

import "./gantt.css";
import { draftStorage } from "@/components/draft-storage";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  GANTT_PHASE_COLORS,
  GANTT_PHASE_ORDER,
  GANTT_STATUS_META,
  addDays,
  applyTaskScheduleChange,
  computeProjectSummary,
  createSampleProject,
  criticalPathIds,
  diffDays,
  fromCsv,
  isScheduled,
  isValidIsoDate,
  newId,
  nextStatus,
  normalizeProject,
  resolveGroupColor,
  taskEndIso,
  taskPhaseColor,
  toCsv,
  toMermaid,
  todayIso,
  wouldCreateCycle,
} from "@/lib/gantt";
import type { GanttPhaseColor, GanttProject, GanttStatus, GanttTask, GanttView } from "@/lib/gantt";
import { GanttChart } from "./gantt-chart";
import type { GanttChartHandle } from "./gantt-chart";

const STORAGE_KEY = "toolverse:gantt:v1";
const VIEW_LABELS: Record<GanttView, string> = { day: "日", week: "週", month: "月" };

function safeFilename(title: string) {
  return title.replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, "-").slice(0, 48) || "toolverse-gantt";
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatShortDate(iso: string) {
  if (!iso) return "—";
  return `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
}

export function GanttTool() {
  const [project, setProject] = useState<GanttProject | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activePhaseId, setActivePhaseId] = useState<string | null>(null);
  const [editorId, setEditorId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: "info" | "error" } | null>(null);
  const [historyDepth, setHistoryDepth] = useState({ undo: 0, redo: 0 });
  const [autoShift, setAutoShift] = useState(true);
  const [showCritical, setShowCritical] = useState(false);
  const [summaryOnly, setSummaryOnly] = useState(false);
  const [showBacklog, setShowBacklog] = useState(true);
  const [backlogInput, setBacklogInput] = useState("");
  const [sharedProject, setSharedProject] = useState<GanttProject | null>(null);
  const [copied, setCopied] = useState(false);
  const [today] = useState(() => todayIso());

  const chartRef = useRef<GanttChartHandle>(null);
  const editorDialogRef = useRef<HTMLDialogElement>(null);
  const editorSnapshotPushedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const undoRef = useRef<GanttProject[]>([]);
  const redoRef = useRef<GanttProject[]>([]);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let restored: GanttProject | null = null;
    try {
      const saved = draftStorage.getItem(STORAGE_KEY);
      if (saved) restored = normalizeProject(JSON.parse(saved))?.project ?? null;
    } catch {
      draftStorage.removeItem(STORAGE_KEY);
    }
    // 還原此裝置的專案需要一次性的 client hydration。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProject(restored ?? createSampleProject());
  }, []);

  useEffect(() => {
    if (project) draftStorage.setItem(STORAGE_KEY, JSON.stringify(project));
  }, [project]);

  useEffect(() => () => { if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current); }, []);

  // 分享連結：專案 JSON 壓縮後放進 URL fragment，零後端。
  useEffect(() => {
    if (!project) return;
    const hash = window.location.hash;
    if (!hash.startsWith("#share=")) return;
    void (async () => {
      try {
        const decoded = await decodeShare(hash.slice("#share=".length));
        const normalized = normalizeProject(decoded);
        if (normalized) setSharedProject(normalized.project);
        else showNotice("分享連結的內容無效", "error");
      } catch {
        showNotice("分享連結解析失敗，可能已損壞", "error");
      }
      window.history.replaceState(null, "", window.location.pathname);
    })();
    // 只在專案第一次就緒時檢查一次 hash。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project === null]);

  async function shareLink() {
    if (!project) return;
    try {
      const encoded = await encodeShare(project);
      const url = `${window.location.origin}${window.location.pathname}#share=${encoded}`;
      if (url.length > 8000) {
        showNotice("專案太大，連結超過長度上限 — 請改用「下載備份 JSON」分享", "error");
        return;
      }
      await navigator.clipboard.writeText(url);
      showNotice("唯讀分享連結已複製 — 開啟的人可選擇載入這份專案");
    } catch {
      showNotice("無法產生或複製分享連結", "error");
    }
  }

  function showNotice(message: string, tone: "info" | "error" = "info") {
    setNotice({ message, tone });
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(null), 3600);
  }

  function syncHistoryDepth() {
    setHistoryDepth({ undo: undoRef.current.length, redo: redoRef.current.length });
  }

  function pushSnapshot(snapshot: GanttProject) {
    undoRef.current = [...undoRef.current.slice(-49), snapshot];
    redoRef.current = [];
    syncHistoryDepth();
  }

  function commit(updater: (previous: GanttProject) => GanttProject) {
    if (!project) return;
    pushSnapshot(project);
    setProject(updater(project));
  }

  function updateDirect(updater: (previous: GanttProject) => GanttProject) {
    setProject((previous) => (previous ? updater(previous) : previous));
  }

  function reconcileUiState(snapshot: GanttProject) {
    if (activePhaseId && activePhaseId !== "__ungrouped__" && !snapshot.groups.some((g) => g.id === activePhaseId)) {
      setActivePhaseId(null);
    }
    if (selectedId && !snapshot.tasks.some((t) => t.id === selectedId)) {
      setSelectedId(null);
    }
    if (editorId && !snapshot.tasks.some((t) => t.id === editorId)) {
      setEditorId(null);
    }
  }

  function undo() {
    const snapshot = undoRef.current.at(-1);
    if (!project || !snapshot) return;
    undoRef.current = undoRef.current.slice(0, -1);
    redoRef.current = [...redoRef.current, project];
    setProject(snapshot);
    reconcileUiState(snapshot);
    syncHistoryDepth();
  }

  function redo() {
    const snapshot = redoRef.current.at(-1);
    if (!project || !snapshot) return;
    redoRef.current = redoRef.current.slice(0, -1);
    undoRef.current = [...undoRef.current, project];
    setProject(snapshot);
    reconcileUiState(snapshot);
    syncHistoryDepth();
  }

  const keyboardActionsRef = useRef({ undo, redo, clearPhase: () => setActivePhaseId(null) });
  useEffect(() => {
    keyboardActionsRef.current = { undo, redo, clearPhase: () => setActivePhaseId(null) };
  });

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.key === "Escape" && !editorDialogRef.current?.open) {
        keyboardActionsRef.current.clearPhase();
        return;
      }
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      if (event.shiftKey) keyboardActionsRef.current.redo();
      else keyboardActionsRef.current.undo();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  useEffect(() => {
    const dialog = editorDialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const syncClosed = () => {
      editorSnapshotPushedRef.current = false;
      setEditorId(null);
    };
    dialog.addEventListener("close", syncClosed);
    dialog.addEventListener("cancel", syncClosed);
    return () => {
      dialog.removeEventListener("close", syncClosed);
      dialog.removeEventListener("cancel", syncClosed);
    };
  }, [editorId]);

  function ensureEditorSnapshot() {
    if (!editorSnapshotPushedRef.current && project) {
      pushSnapshot(project);
      editorSnapshotPushedRef.current = true;
    }
  }

  function patchTask(id: string, patch: Partial<GanttTask>, options: { snapshot: boolean } = { snapshot: true }) {
    const apply = (previous: GanttProject) => ({
      ...previous,
      tasks: previous.tasks.map((task) => (task.id === id ? { ...task, ...patch } : task)),
    });
    if (options.snapshot) commit(apply);
    else {
      ensureEditorSnapshot();
      updateDirect(apply);
    }
  }

  function patchTaskScheduleInEditor(id: string, patch: Partial<GanttTask>) {
    if (!project) return;
    ensureEditorSnapshot();
    const result = applyTaskScheduleChange(project.tasks, id, patch, { autoShift });
    updateDirect((previous) => ({ ...previous, tasks: result.tasks }));
    if (result.conflicts.length > 0) {
      showNotice(`排程衝突：${result.conflicts[0]}`, "error");
    } else if (result.shiftedCount > 0) {
      showNotice(`已連動順延 ${result.shiftedCount} 個後續任務`);
    }
  }

  function openEditor(id: string) {
    editorSnapshotPushedRef.current = false;
    setSelectedId(id);
    setEditorId(id);
  }

  function handleSelectTask(id: string) {
    setSelectedId(id);
    if (!project) return;
    const task = project.tasks.find((item) => item.id === id);
    if (task && activePhaseId !== null) {
      setActivePhaseId(task.groupId ?? "__ungrouped__");
    }
  }

  function handleTogglePhaseFilter(phaseId: string) {
    setActivePhaseId((current) => (current === phaseId ? null : phaseId));
  }

  function handleBarClick(taskId: string) {
    if (!project) return;
    const task = project.tasks.find((item) => item.id === taskId);
    if (!task) return;
    const targetPhase = task.groupId ?? "__ungrouped__";
    setActivePhaseId((current) => (current === targetPhase && selectedId === taskId ? null : targetPhase));
  }

  function resolveValidGroupId(candidate: string | null | undefined, currentProject: GanttProject): string | undefined {
    if (candidate && candidate !== "__ungrouped__" && currentProject.groups.some((group) => group.id === candidate)) {
      return candidate;
    }
    return currentProject.groups.at(-1)?.id;
  }

  function focusTask(task: GanttTask) {
    if (!project) return;
    if (task.groupId) {
      const group = project.groups.find((item) => item.id === task.groupId);
      if (group?.collapsed) {
        updateDirect((previous) => ({
          ...previous,
          groups: previous.groups.map((item) => (item.id === task.groupId ? { ...item, collapsed: false } : item)),
        }));
      }
    }
    if (activePhaseId !== null && activePhaseId !== (task.groupId ?? "__ungrouped__")) {
      setActivePhaseId(null);
    }
    setSelectedId(task.id);
    if (isScheduled(task)) chartRef.current?.scrollToDate(task.start);
  }

  function addTask(milestone: boolean) {
    if (!project) return;
    const id = newId();
    const selectedGroupId = project.tasks.find((task) => task.id === selectedId)?.groupId;
    const groupId = resolveValidGroupId(selectedGroupId, project);
    const task: GanttTask = {
      id,
      name: milestone ? "新里程碑" : "新任務",
      start: today,
      durationDays: milestone ? 0 : 3,
      progress: 0,
      color: "hanada",
      groupId,
      milestone: milestone || undefined,
      dependsOn: [],
    };
    commit((previous) => ({ ...previous, tasks: [...previous.tasks, task] }));
    setSelectedId(id);
    editorSnapshotPushedRef.current = true; // 新增本身已推過快照
    setEditorId(id);
  }

  function quickAddScheduledTask(name: string) {
    if (!project) return;
    const id = newId();
    const selectedTask = project.tasks.find((item) => item.id === selectedId);
    const groupId = resolveValidGroupId(
      activePhaseId && activePhaseId !== "__ungrouped__" ? activePhaseId : selectedTask?.groupId,
      project,
    );
    const sameGroupScheduled = project.tasks.filter((item) => item.groupId === groupId && isScheduled(item));
    const lastTask = sameGroupScheduled.at(-1);
    const start = lastTask ? addDays(taskEndIso(lastTask), 1) : today;
    const task: GanttTask = {
      id,
      name,
      start,
      durationDays: 3,
      progress: 0,
      color: "hanada",
      groupId,
      dependsOn: [],
    };
    commit((previous) => ({ ...previous, tasks: [...previous.tasks, task] }));
    setSelectedId(id);
    chartRef.current?.scrollToDate(start);
  }

  function addUnscheduledTask(name: string) {
    if (!project) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    const id = newId();
    const groupId = resolveValidGroupId(activePhaseId, project);
    const task: GanttTask = {
      id,
      name: trimmed,
      start: "",
      durationDays: 3,
      progress: 0,
      color: "hanada",
      groupId,
      dependsOn: [],
    };
    commit((previous) => ({ ...previous, tasks: [...previous.tasks, task] }));
    setBacklogInput("");
    showNotice(`已加入未排程任務「${trimmed}」，可拖曳至時間軸排程`);
  }

  function scheduleTaskOnDate(taskId: string, iso: string) {
    if (!project || !isValidIsoDate(iso)) return;
    const task = project.tasks.find((item) => item.id === taskId);
    if (!task) return;
    commit((previous) => ({
      ...previous,
      tasks: previous.tasks.map((item) => (item.id === taskId ? { ...item, start: iso } : item)),
    }));
    setSelectedId(taskId);
    showNotice(`已將「${task.name}」排程於 ${iso}`);
  }

  function deleteTask(id: string) {
    commit((previous) => ({
      ...previous,
      tasks: previous.tasks
        .filter((task) => task.id !== id)
        .map((task) => ({ ...task, dependsOn: task.dependsOn.filter((dependencyId) => dependencyId !== id) })),
    }));
    if (selectedId === id) setSelectedId(null);
    if (editorId === id) setEditorId(null);
  }

  function addGroup() {
    commit((previous) => ({
      ...previous,
      groups: [
        ...previous.groups,
        {
          id: newId(),
          name: `新階段 ${previous.groups.length + 1}`,
          color: GANTT_PHASE_ORDER[previous.groups.length % GANTT_PHASE_ORDER.length],
          status: "none",
        },
      ],
    }));
  }

  function deleteGroup(id: string) {
    commit((previous) => ({
      ...previous,
      groups: previous.groups.filter((group) => group.id !== id),
      tasks: previous.tasks.map((task) => (task.groupId === id ? { ...task, groupId: undefined } : task)),
    }));
    if (activePhaseId === id) setActivePhaseId(null);
  }

  function toggleGroupCollapse(id: string) {
    updateDirect((previous) => ({
      ...previous,
      groups: previous.groups.map((group) => (group.id === id ? { ...group, collapsed: !group.collapsed } : group)),
    }));
  }

  function cycleGroupStatus(id: string, status: GanttStatus) {
    commit((previous) => ({
      ...previous,
      groups: previous.groups.map((group) => (group.id === id ? { ...group, status } : group)),
    }));
  }

  function updateGroupColor(groupId: string, color: GanttPhaseColor) {
    ensureEditorSnapshot();
    updateDirect((previous) => ({
      ...previous,
      groups: previous.groups.map((group) => (group.id === groupId ? { ...group, color } : group)),
    }));
  }

  function addDependency(taskId: string, dependencyId: string) {
    if (!project) return;
    const task = project.tasks.find((item) => item.id === taskId);
    if (!task) return;
    if (task.dependsOn.includes(dependencyId)) {
      showNotice("這條相依關係已經存在");
      return;
    }
    if (wouldCreateCycle(project.tasks, taskId, dependencyId)) {
      showNotice("加入這條相依會形成循環，已略過", "error");
      return;
    }
    commit((previous) => ({
      ...previous,
      tasks: previous.tasks.map((item) =>
        item.id === taskId ? { ...item, dependsOn: [...item.dependsOn, dependencyId] } : item,
      ),
    }));
    showNotice("已建立相依關係");
  }

  function removeDependency(taskId: string, dependencyId: string) {
    if (!project) return;
    commit((previous) => ({
      ...previous,
      tasks: previous.tasks.map((item) =>
        item.id === taskId ? { ...item, dependsOn: item.dependsOn.filter((dep) => dep !== dependencyId) } : item,
      ),
    }));
    showNotice("已移除相依關係（Ctrl+Z 可復原）");
  }

  function changeView(nextView: GanttView) {
    updateDirect((previous) => ({ ...previous, view: nextView }));
  }

  function exportSvgMarkup() {
    const markup = chartRef.current?.exportSvg();
    if (!markup) {
      showNotice("圖表尚未就緒，請再試一次", "error");
      return null;
    }
    return markup;
  }

  function downloadSvg() {
    if (!project) return;
    const markup = exportSvgMarkup();
    if (markup) downloadBlob(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }), `${safeFilename(project.title)}.svg`);
  }

  function downloadPng() {
    if (!project) return;
    const markup = exportSvgMarkup();
    if (!markup) return;
    const size = markup.match(/width="(\d+)" height="(\d+)"/);
    const width = size ? Number(size[1]) : 1200;
    const height = size ? Number(size[2]) : 600;
    const image = new Image();
    const source = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
    image.onload = () => {
      const scale = Math.min(2, 4200 / width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const context = canvas.getContext("2d");
      if (!context) return;
      context.scale(scale, scale);
      context.drawImage(image, 0, 0, width, height);
      canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, `${safeFilename(project.title)}.png`);
      }, "image/png");
      URL.revokeObjectURL(source);
    };
    image.onerror = () => {
      URL.revokeObjectURL(source);
      showNotice("PNG 產生失敗，請改下載 SVG", "error");
    };
    image.src = source;
  }

  function downloadCsv() {
    if (!project) return;
    downloadBlob(new Blob([toCsv(project)], { type: "text/csv;charset=utf-8" }), `${safeFilename(project.title)}.csv`);
  }

  function downloadJson() {
    if (!project) return;
    downloadBlob(
      new Blob([JSON.stringify(project, null, 2)], { type: "application/json;charset=utf-8" }),
      `${safeFilename(project.title)}.json`,
    );
  }

  async function copyMermaid() {
    if (!project) return;
    try {
      await navigator.clipboard.writeText(toMermaid(project));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      showNotice("無法複製到剪貼簿，請展開下方原始碼手動複製", "error");
    }
  }

  async function importFile(file: File) {
    try {
      const text = await file.text();
      const title = file.name.replace(/\.(json|csv)$/i, "").slice(0, 80) || "匯入的專案";
      const normalized = /\.csv$/i.test(file.name) ? fromCsv(text, title) : normalizeProject(JSON.parse(text));
      if (!normalized) {
        showNotice("無法解析這個檔案 — 請使用本工具匯出的 JSON、規格 JSON 或 CSV", "error");
        return;
      }
      commit(() => normalized.project);
      setSelectedId(null);
      setActivePhaseId(null);
      setEditorId(null);
      showNotice(normalized.repairs.length > 0 ? `已匯入，並自動整理 ${normalized.repairs.length} 個問題` : "已匯入專案");
    } catch {
      showNotice("讀取檔案失敗，請確認內容是合法的 JSON 或 CSV", "error");
    }
  }

  function handleCommitTask(id: string, patch: Partial<GanttTask>) {
    if (!project) {
      patchTask(id, patch);
      return;
    }
    const result = applyTaskScheduleChange(project.tasks, id, patch, { autoShift });
    commit((previous) => ({ ...previous, tasks: result.tasks }));
    if (result.conflicts.length > 0) {
      showNotice(`排程衝突：${result.conflicts[0]}（相依線已標紅，未自動刪除）`, "error");
    } else if (result.shiftedCount > 0) {
      showNotice(`已連動順延 ${result.shiftedCount} 個後續任務`);
    }
  }

  const criticalIds = useMemo(() => (project && showCritical ? criticalPathIds(project.tasks) : null), [project, showCritical]);
  const summary = useMemo(() => (project ? computeProjectSummary(project, today) : null), [project, today]);
  const unscheduledTasks = useMemo(() => (project ? project.tasks.filter((task) => !isScheduled(task)) : []), [project]);
  const editingTask = project?.tasks.find((task) => task.id === editorId) ?? null;
  const editingGroup = editingTask?.groupId ? project?.groups.find((group) => group.id === editingTask.groupId) ?? null : null;
  const editingGroupIndex = editingGroup && project ? project.groups.findIndex((g) => g.id === editingGroup.id) : -1;
  const projectStatus: GanttStatus = project?.status ?? "none";

  return (
    <section className="gantt-workspace page-shell" aria-label="甘特圖工具">
      {/* 頂部精簡工具列 */}
      <div className="gantt-toolbar">
        <input
          className="gantt-title-input"
          aria-label="專案名稱"
          value={project?.title ?? ""}
          maxLength={80}
          disabled={!project}
          onChange={(event) => updateDirect((previous) => ({ ...previous, title: event.target.value }))}
          onBlur={() => updateDirect((previous) => ({ ...previous, title: previous.title.trim() || "未命名專案" }))}
        />

        <div className="gantt-seg" role="group" aria-label="檢視層級">
          <button type="button" className={!summaryOnly ? "on" : ""} aria-pressed={!summaryOnly} disabled={!project} onClick={() => setSummaryOnly(false)}>
            詳細排程
          </button>
          <button type="button" className={summaryOnly ? "on" : ""} aria-pressed={summaryOnly} disabled={!project} onClick={() => setSummaryOnly(true)}>
            高層摘要
          </button>
        </div>

        <div className="gantt-seg" role="group" aria-label="時間刻度">
          {(Object.keys(VIEW_LABELS) as GanttView[]).map((option) => (
            <button
              key={option}
              type="button"
              className={project?.view === option ? "on" : ""}
              aria-pressed={project?.view === option}
              disabled={!project}
              onClick={() => changeView(option)}
            >
              {VIEW_LABELS[option]}
            </button>
          ))}
        </div>

        <button className="gantt-btn" type="button" disabled={!project} onClick={() => chartRef.current?.scrollToToday()}>
          今天
        </button>
        <button className="gantt-btn" type="button" disabled={!project} onClick={() => chartRef.current?.fitAll()} title="捲動到專案起點">
          全覽
        </button>
        <button
          className={`gantt-btn${autoShift ? " gantt-btn-active" : ""}`}
          type="button"
          aria-pressed={autoShift}
          title="移動或拉長前置任務時自動連動後續任務（Finish-to-Start）"
          disabled={!project}
          onClick={() => setAutoShift((value) => !value)}
        >
          連動後續
        </button>
        <button
          className={`gantt-btn${showCritical ? " gantt-btn-active" : ""}`}
          type="button"
          aria-pressed={showCritical}
          title="以加粗框線與斜紋標示關鍵路徑（黑白列印亦可見）"
          disabled={!project}
          onClick={() => setShowCritical((value) => !value)}
        >
          關鍵路徑
        </button>
        <button className="gantt-btn" type="button" disabled={!project || historyDepth.undo === 0} onClick={undo} aria-label="復原" title="復原 (Ctrl/Cmd + Z)">
          ↺
        </button>
        <button className="gantt-btn" type="button" disabled={!project || historyDepth.redo === 0} onClick={redo} aria-label="重做" title="重做 (Ctrl/Cmd + Shift + Z)">
          ↻
        </button>

        <span className="gantt-toolbar-spring" />

        <button
          className={`gantt-btn${showBacklog ? " gantt-btn-active" : ""}`}
          type="button"
          aria-pressed={showBacklog}
          disabled={!project}
          onClick={() => setShowBacklog((value) => !value)}
        >
          {`未排程 (${unscheduledTasks.length})`}
        </button>
        <button className="gantt-btn" type="button" disabled={!project} onClick={addGroup}>
          ＋ 階段
        </button>
        <button className="gantt-btn" type="button" disabled={!project} onClick={() => addTask(true)}>
          ＋ 里程碑
        </button>
        <button className="gantt-btn gantt-btn-primary" type="button" disabled={!project} onClick={() => addTask(false)}>
          ＋ 新增任務
        </button>
      </div>

      {/* 狀態與階段圖例條：一眼回答四問題（進行中 / 延遲 / 等待 / 下個里程碑）+ 階段高亮篩選 */}
      {project && summary && (
        <div className="gantt-meta-strip" aria-label="專案狀態摘要與階段圖例">
          <div className="gantt-kpi-row">
            <button
              className="gantt-status-pill"
              type="button"
              title="點擊切換專案人工狀態"
              onClick={() => commit((previous) => ({ ...previous, status: nextStatus(previous.status) }))}
            >
              <span
                className="gantt-status-dot"
                style={{ background: `var(${GANTT_STATUS_META[projectStatus].cssVar})` }}
              />
              <span>{GANTT_STATUS_META[projectStatus].label}</span>
            </button>

            <span className="gantt-kpi">
              進行中 <strong>{summary.inProgress.length}</strong>
            </span>

            {summary.overdue.length > 0 ? (
              <button
                type="button"
                className="gantt-kpi gantt-kpi-overdue"
                title={`點擊定位延遲項目：${summary.overdue.map((t) => t.name).join("、")}`}
                onClick={() => {
                  const first = summary.overdue[0];
                  if (first) focusTask(first);
                }}
              >
                已延遲 <strong>{summary.overdue.length}</strong>
              </button>
            ) : (
              <span className="gantt-kpi">
                延遲 <strong>0</strong>
              </span>
            )}

            <span className="gantt-kpi" title={summary.waiting.length > 0 ? `等待前置：${summary.waiting.map((t) => t.name).join("、")}` : "目前沒有等待前置的任務"}>
              等待前置 <strong>{summary.waiting.length}</strong>
            </span>

            {summary.nextMilestone && (
              <button
                type="button"
                className="gantt-kpi"
                title="點擊定位下一個里程碑"
                onClick={() => focusTask(summary.nextMilestone!)}
              >
                下個里程碑 <strong>{`◆ ${summary.nextMilestone.name} · ${formatShortDate(summary.nextMilestone.start)}`}</strong>
              </button>
            )}
          </div>

          {/* 階段圖例：點選可 highlight 該階段、dim 其他 */}
          <div className="gantt-legend" role="group" aria-label="階段圖例篩選">
            {activePhaseId !== null && (
              <button
                type="button"
                className="gantt-legend-chip on"
                onClick={() => setActivePhaseId(null)}
                title="顯示所有階段"
              >
                全部 ✕
              </button>
            )}
            {project.groups.map((group, index) => {
              const color = resolveGroupColor(group, index);
              const isOn = activePhaseId === group.id;
              const isDim = activePhaseId !== null && !isOn;
              return (
                <button
                  key={group.id}
                  type="button"
                  className={`gantt-legend-chip${isOn ? " on" : ""}${isDim ? " dim" : ""}`}
                  aria-pressed={isOn}
                  title={`點擊聚焦「${group.name}」階段`}
                  onClick={() => handleTogglePhaseFilter(group.id)}
                >
                  <span
                    className="gantt-legend-swatch"
                    style={{ background: `var(${GANTT_PHASE_COLORS[color].cssVar})` }}
                  />
                  <span>{group.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {notice && (
        <p className={`gantt-notice gantt-notice-${notice.tone}`} role="status">
          {notice.message}
        </p>
      )}

      {sharedProject && (
        <div className="gantt-share-banner" role="dialog" aria-label="載入分享的專案">
          <span>
            收到分享的專案「{sharedProject.title}」（{sharedProject.tasks.length} 個任務）。載入會取代目前內容，隨時可用復原還原。
          </span>
          <span className="gantt-share-actions">
            <button
              className="gantt-btn gantt-btn-primary"
              type="button"
              onClick={() => {
                commit(() => sharedProject);
                setSharedProject(null);
                setSelectedId(null);
                setActivePhaseId(null);
                setEditorId(null);
                showNotice("已載入分享的專案");
              }}
            >
              載入
            </button>
            <button className="gantt-btn" type="button" onClick={() => setSharedProject(null)}>
              忽略
            </button>
          </span>
        </div>
      )}

      {/* 主時間軸 + 右側未排程任務側欄 */}
      {project ? (
        <div className="gantt-split">
          <GanttChart
            ref={chartRef}
            project={project}
            todayIso={today}
            selectedId={selectedId}
            activePhaseId={activePhaseId}
            highlightIds={criticalIds}
            autoShift={autoShift}
            summaryOnly={summaryOnly}
            onSelect={handleSelectTask}
            onBarClick={handleBarClick}
            onClearFilter={() => setActivePhaseId(null)}
            onOpenEditor={openEditor}
            onCommitTask={handleCommitTask}
            onAddDependency={addDependency}
            onRemoveDependency={removeDependency}
            onDeleteTask={deleteTask}
            onRenameGroup={(id, name) =>
              updateDirect((previous) => ({
                ...previous,
                groups: previous.groups.map((group) => (group.id === id ? { ...group, name } : group)),
              }))
            }
            onFocusGroupName={() => project && pushSnapshot(project)}
            onToggleGroupCollapse={toggleGroupCollapse}
            onCycleGroupStatus={cycleGroupStatus}
            onDeleteGroup={deleteGroup}
            onQuickAddTask={quickAddScheduledTask}
            onScheduleTaskOnDate={scheduleTaskOnDate}
            onCancelDragNotice={(message) => showNotice(message)}
          />

          {showBacklog && (
            <aside className="gantt-backlog" aria-label="未排程任務欄">
              <div className="gantt-backlog-head">
                <span>未排程任務</span>
                <span className="gantt-backlog-count">{unscheduledTasks.length}</span>
              </div>
              <div className="gantt-backlog-list">
                {unscheduledTasks.length === 0 ? (
                  <p style={{ margin: "12px 4px", fontSize: 12, color: "var(--gantt-muted)", lineHeight: 1.5 }}>
                    沒有未排程任務。可在下方新增待辦，之後直接拖入左側時間軸排程。
                  </p>
                ) : (
                  unscheduledTasks.map((task) => {
                    const phaseColor = taskPhaseColor(task, project.groups);
                    return (
                      <div
                        key={task.id}
                        className="gantt-backlog-card"
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData("application/x-toolverse-gantt-task", task.id);
                          event.dataTransfer.effectAllowed = "move";
                        }}
                        onDoubleClick={() => openEditor(task.id)}
                      >
                        <div className="gantt-backlog-card-top">
                          <span
                            className="gantt-phase-dot"
                            style={{ background: `var(${GANTT_PHASE_COLORS[phaseColor].cssVar})` }}
                          />
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {task.milestone ? `◇ ${task.name}` : task.name}
                          </span>
                        </div>
                        <div className="gantt-backlog-card-meta">
                          <span>
                            {task.milestone ? "里程碑" : `${task.durationDays} 天`}
                            {task.assignee ? ` · ${task.assignee}` : ""}
                          </span>
                          <button
                            type="button"
                            className="gantt-backlog-schedule-btn"
                            onClick={() => scheduleTaskOnDate(task.id, today)}
                            title="排程到今天"
                          >
                            排今天
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <form
                className="gantt-backlog-add"
                onSubmit={(event) => {
                  event.preventDefault();
                  addUnscheduledTask(backlogInput);
                }}
              >
                <input
                  aria-label="新增未排程任務"
                  placeholder="＋ 未排程待辦…"
                  value={backlogInput}
                  maxLength={80}
                  onChange={(event) => setBacklogInput(event.target.value)}
                />
                <button className="gantt-btn" type="submit" style={{ height: 28, padding: "0 8px" }}>
                  加入
                </button>
              </form>
            </aside>
          )}
        </div>
      ) : (
        <div className="gantt-body gantt-loading">正在載入這台裝置上的專案…</div>
      )}

      <div className="gantt-hint">
        <span>拖條身＝移日期</span>
        <span>拖左右緣＝調工期</span>
        <span>拖曳中按 Esc＝取消</span>
        <span>Hover 尾端圓點拖曳＝建相依</span>
        <span>點折線＝刪相依</span>
        <span>未排程卡片可拖進時間軸</span>
        <span>Ctrl/Cmd+Z＝復原</span>
      </div>

      <div className="export-toolbar">
        <button className="gantt-btn" type="button" disabled={!project} onClick={downloadPng}>下載 PNG</button>
        <button className="gantt-btn" type="button" disabled={!project} onClick={downloadSvg}>下載 SVG</button>
        <button className="gantt-btn" type="button" disabled={!project} onClick={downloadCsv}>下載 CSV</button>
        <button className="gantt-btn" type="button" disabled={!project} onClick={downloadJson}>下載備份 JSON</button>
        <button className="gantt-btn" type="button" disabled={!project} onClick={() => fileInputRef.current?.click()}>匯入 JSON／CSV</button>
        <button className="gantt-btn" type="button" disabled={!project} onClick={shareLink}>分享唯讀連結</button>
        <button className="gantt-btn" type="button" disabled={!project} onClick={() => window.print()}>列印／PDF</button>
        <button className="gantt-btn" type="button" disabled={!project} onClick={copyMermaid}>
          {copied ? "已複製 Mermaid ✓" : "複製 Mermaid"}
        </button>
        <input
          ref={fileInputRef}
          className="file-input"
          type="file"
          accept="application/json,.json,text/csv,.csv"
          aria-label="匯入 JSON 或 CSV 檔"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importFile(file);
            event.target.value = "";
          }}
        />
      </div>

      {project && (
        <details className="mermaid-code">
          <summary>查看 Mermaid 原始碼</summary>
          <pre>{toMermaid(project)}</pre>
        </details>
      )}

      {/* 右側編輯抽屜 */}
      {project && editingTask && (
        <dialog
          ref={editorDialogRef}
          className="gantt-editor"
          aria-label={`編輯 ${editingTask.name}`}
          onClick={(event) => {
            if (event.target === editorDialogRef.current) setEditorId(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setEditorId(null);
          }}
        >
          <div className="panel-header">
            <h2>編輯{editingTask.milestone ? "里程碑" : "任務"}</h2>
            <button className="gantt-editor-close" type="button" aria-label="關閉編輯" onClick={() => setEditorId(null)}>
              ✕
            </button>
          </div>

          <label className="field-label" htmlFor="gantt-edit-name">
            名稱
            <input
              id="gantt-edit-name"
              className="key-input"
              value={editingTask.name}
              maxLength={80}
              onChange={(event) => patchTask(editingTask.id, { name: event.target.value }, { snapshot: false })}
            />
          </label>

          <label className="check-row gantt-editor-check">
            <input
              type="checkbox"
              checked={editingTask.milestone === true}
              onChange={(event) =>
                patchTask(
                  editingTask.id,
                  event.target.checked
                    ? { milestone: true, durationDays: 0, progress: editingTask.progress >= 100 ? 100 : 0 }
                    : { milestone: undefined, durationDays: Math.max(1, editingTask.durationDays || 3) },
                  { snapshot: false },
                )
              }
            />
            里程碑（零工期事件：空心未完成／實心已完成）
          </label>

          {editingTask.milestone && (
            <label className="check-row gantt-editor-check">
              <input
                type="checkbox"
                checked={editingTask.progress >= 100}
                onChange={(event) =>
                  patchTask(editingTask.id, { progress: event.target.checked ? 100 : 0 }, { snapshot: false })
                }
              />
              已達成此里程碑（實心菱形）
            </label>
          )}

          <div className="gantt-editor-row">
            <label className="field-label" htmlFor="gantt-edit-start">
              {editingTask.milestone ? "日期" : "開始日期"}
              <input
                id="gantt-edit-start"
                className="key-input"
                type="date"
                value={editingTask.start}
                onChange={(event) => {
                  const val = event.target.value;
                  if (val === "") patchTask(editingTask.id, { start: "" }, { snapshot: false });
                  else if (isValidIsoDate(val)) patchTaskScheduleInEditor(editingTask.id, { start: val });
                }}
              />
            </label>

            {!editingTask.milestone && (
              <label className="field-label" htmlFor="gantt-edit-end">
                結束日期
                <input
                  id="gantt-edit-end"
                  className="key-input"
                  type="date"
                  value={isScheduled(editingTask) ? taskEndIso(editingTask) : ""}
                  disabled={!isScheduled(editingTask)}
                  onChange={(event) => {
                    const val = event.target.value;
                    if (isScheduled(editingTask) && isValidIsoDate(val)) {
                      const nextDuration = Math.min(Math.max(diffDays(editingTask.start, val) + 1, 1), 3650);
                      patchTaskScheduleInEditor(editingTask.id, { durationDays: nextDuration });
                    }
                  }}
                />
              </label>
            )}
          </div>

          {isScheduled(editingTask) && (
            <button
              type="button"
              className="gantt-btn"
              onClick={() => {
                patchTask(editingTask.id, { start: "" }, { snapshot: false });
                setShowBacklog(true);
              }}
            >
              移至未排程任務欄
            </button>
          )}

          {!editingTask.milestone && (
            <>
              <label className="field-label" htmlFor="gantt-edit-duration">
                工期（天）
                <input
                  id="gantt-edit-duration"
                  className="key-input"
                  type="number"
                  min={1}
                  max={3650}
                  value={editingTask.durationDays}
                  onChange={(event) => {
                    const value = Math.round(Number(event.target.value));
                    if (Number.isFinite(value)) {
                      patchTaskScheduleInEditor(editingTask.id, { durationDays: Math.min(Math.max(value, 1), 3650) });
                    }
                  }}
                />
              </label>
              <label className="field-label" htmlFor="gantt-edit-progress">
                實際完成度：{editingTask.progress}%
                <input
                  id="gantt-edit-progress"
                  className="gantt-range"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={editingTask.progress}
                  onChange={(event) => patchTask(editingTask.id, { progress: Number(event.target.value) }, { snapshot: false })}
                />
              </label>
            </>
          )}

          <div className="gantt-editor-row">
            <label className="field-label" htmlFor="gantt-edit-assignee">
              負責人
              <input
                id="gantt-edit-assignee"
                className="key-input"
                value={editingTask.assignee ?? ""}
                maxLength={40}
                placeholder="選填"
                onChange={(event) => patchTask(editingTask.id, { assignee: event.target.value || undefined }, { snapshot: false })}
              />
            </label>

            <label className="field-label" htmlFor="gantt-edit-status">
              人工狀態
              <select
                id="gantt-edit-status"
                className="key-input"
                value={editingTask.status ?? "none"}
                onChange={(event) =>
                  patchTask(
                    editingTask.id,
                    { status: event.target.value === "none" ? undefined : (event.target.value as GanttStatus) },
                    { snapshot: false },
                  )
                }
              >
                {(Object.keys(GANTT_STATUS_META) as GanttStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {GANTT_STATUS_META[key].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="field-label" htmlFor="gantt-edit-group">
            所屬階段／群組（同階段共用顏色）
            <select
              id="gantt-edit-group"
              className="key-input"
              value={editingTask.groupId ?? ""}
              onChange={(event) => patchTask(editingTask.id, { groupId: event.target.value || undefined }, { snapshot: false })}
            >
              <option value="">未分組</option>
              {project.groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </select>
          </label>

          {editingGroup && (
            <fieldset className="gantt-phase-picker">
              <legend className="field-label" style={{ marginBottom: 6 }}>
                階段「{editingGroup.name}」顏色
              </legend>
              {GANTT_PHASE_ORDER.map((phaseColor) => {
                const current = resolveGroupColor(editingGroup, editingGroupIndex);
                return (
                  <label
                    key={phaseColor}
                    className={`gantt-phase-swatch${current === phaseColor ? " on" : ""}`}
                    style={{ background: `var(${GANTT_PHASE_COLORS[phaseColor].cssVar})` }}
                    title={GANTT_PHASE_COLORS[phaseColor].name}
                  >
                    <input
                      type="radio"
                      name="gantt-phase-color"
                      checked={current === phaseColor}
                      onChange={() => updateGroupColor(editingGroup.id, phaseColor)}
                    />
                    <span className="visually-hidden">{GANTT_PHASE_COLORS[phaseColor].name}</span>
                  </label>
                );
              })}
            </fieldset>
          )}

          {project.tasks.length > 1 && (
            <fieldset className="gantt-deps">
              <legend className="field-label">前置任務（完成後才能開始 · FS）</legend>
              {project.tasks
                .filter((task) => task.id !== editingTask.id)
                .map((task) => {
                  const checked = editingTask.dependsOn.includes(task.id);
                  const blocked = !checked && wouldCreateCycle(project.tasks, editingTask.id, task.id);
                  return (
                    <label key={task.id} className="check-row gantt-dep-row" title={blocked ? "會形成循環依賴" : undefined}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={blocked}
                        onChange={(event) =>
                          patchTask(
                            editingTask.id,
                            {
                              dependsOn: event.target.checked
                                ? [...editingTask.dependsOn, task.id]
                                : editingTask.dependsOn.filter((id) => id !== task.id),
                            },
                            { snapshot: false },
                          )
                        }
                      />
                      <span>
                        {task.milestone ? "◆ " : ""}
                        {task.name}
                        {blocked ? "（循環）" : ""}
                      </span>
                    </label>
                  );
                })}
            </fieldset>
          )}

          <button
            className="button button-small button-coral gantt-delete-button"
            type="button"
            onClick={() => deleteTask(editingTask.id)}
          >
            刪除這個{editingTask.milestone ? "里程碑" : "任務"}
          </button>
        </dialog>
      )}
    </section>
  );
}

// --- 分享連結編解碼（deflate + base64url；不支援 CompressionStream 時退回純 JSON） ---

function bytesToBase64Url(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function base64UrlToBytes(encoded: string) {
  const binary = atob(encoded.replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function encodeShare(project: GanttProject) {
  const json = new TextEncoder().encode(JSON.stringify(project));
  if ("CompressionStream" in window) {
    const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return `d.${bytesToBase64Url(await new Response(stream).arrayBuffer())}`;
  }
  return `j.${bytesToBase64Url(json.buffer as ArrayBuffer)}`;
}

async function decodeShare(encoded: string): Promise<unknown> {
  const [prefix, payload] = [encoded.slice(0, 2), encoded.slice(2)];
  const bytes = base64UrlToBytes(payload);
  if (prefix === "d.") {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return JSON.parse(await new Response(stream).text());
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
