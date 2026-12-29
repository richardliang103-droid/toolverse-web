"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FormEvent,
  type TouchEvent,
} from "react";
import { draftStorage } from "@/components/draft-storage";
import {
  buildMonthGrid,
  buildWeekGrid,
  formatIsoDate,
  isoDateOf,
  parseIsoDate,
  relativeDayLabel,
  shiftDays,
  shiftMonth,
} from "@/lib/calendar/month-grid";
import { HOLIDAYS_TW, holidayFor, workdaysBetween } from "@/lib/calendar/holidays-tw";

type CalendarSkin = "white" | "aurora";
type CalendarView = "month" | "week";

interface CalendarMemo {
  id: string;
  time: string;
  title: string;
  place: string;
}

type MemoMap = Record<string, CalendarMemo[]>;

const SKIN_STORAGE_KEY = "toolverse:calendar:skin";
const MEMO_STORAGE_KEY = "toolverse:calendar:memos";
const WEEKDAY_SHORT = ["日", "一", "二", "三", "四", "五", "六"];
const WEEKDAY_HEADER = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];
const WEEKDAY_FULL = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const MONTH_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const EMPTY_MEMOS: MemoMap = {};
const storeListeners = new Set<() => void>();
let cachedSkinRaw: string | null | undefined;
let cachedSkin: CalendarSkin = "white";
let cachedMemoRaw: string | null | undefined;
let cachedMemos: MemoMap = EMPTY_MEMOS;

function notifyStore() {
  for (const listener of storeListeners) listener();
}

function subscribeStore(listener: () => void) {
  storeListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SKIN_STORAGE_KEY || event.key === MEMO_STORAGE_KEY) {
      cachedSkinRaw = undefined;
      cachedMemoRaw = undefined;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    storeListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getSkinSnapshot(): CalendarSkin {
  const raw = draftStorage.getItem(SKIN_STORAGE_KEY);
  if (raw !== cachedSkinRaw) {
    cachedSkinRaw = raw;
    cachedSkin = raw === "aurora" ? "aurora" : "white";
  }
  return cachedSkin;
}

function parseMemoMap(raw: string | null): MemoMap {
  if (!raw) return EMPTY_MEMOS;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return EMPTY_MEMOS;
    const clean: MemoMap = {};
    for (const [dateKey, list] of Object.entries(parsed)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Array.isArray(list)) continue;
      const items: CalendarMemo[] = [];
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const record = item as Record<string, unknown>;
        const title = typeof record.title === "string" ? record.title.trim() : "";
        if (!title) continue;
        const time = typeof record.time === "string" && /^\d{2}:\d{2}$/.test(record.time) ? record.time : "";
        const place = typeof record.place === "string" ? record.place.trim() : "";
        const id = typeof record.id === "string" && record.id ? record.id : `${dateKey}-${items.length}-${title}`;
        items.push({ id, time, title, place });
      }
      if (items.length > 0) {
        items.sort((a, b) => a.time.localeCompare(b.time));
        clean[dateKey] = items;
      }
    }
    return clean;
  } catch {
    return EMPTY_MEMOS;
  }
}

function getMemoSnapshot(): MemoMap {
  const raw = draftStorage.getItem(MEMO_STORAGE_KEY);
  if (raw !== cachedMemoRaw) {
    cachedMemoRaw = raw;
    cachedMemos = parseMemoMap(raw);
  }
  return cachedMemos;
}

function writeSkin(next: CalendarSkin) {
  // 寫入失敗時保留上次讀到的原始值，避免下次快照把記憶體中的變更還原。
  if (draftStorage.setItem(SKIN_STORAGE_KEY, next)) cachedSkinRaw = next;
  cachedSkin = next;
  notifyStore();
}

function writeMemos(next: MemoMap) {
  const serialized = JSON.stringify(next);
  if (draftStorage.setItem(MEMO_STORAGE_KEY, serialized)) cachedMemoRaw = serialized;
  cachedMemos = next;
  notifyStore();
}

function monthInputValue(year: number, month: number) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

/**
 * 初始月份直接讀系統時間，不像倒數計時器的時鐘模式延後到掛載後才填值——
 * 這裡的整份月曆格線都是「今天是幾號」算出來的，延後顯示會讓使用者一開
 * 頁就看到錯的月份，體感比偶爾跨到日期交界時 React 補一次 client patch
 * 還差。這個頁面本來就是每個請求都重新算（route 是動態渲染，不是靜態
 * 快取），伺服器與瀏覽器算出來的「現在」正常情況下只差幾毫秒，唯一會不
 * 一致的情境是請求剛好卡在月份交界那一刻——機率低、後果輕（React 會自己
 * 用瀏覽器端的值把文字補正確），用 suppressHydrationWarning 承認這個
 * 已知、可接受的差異，而不是讓主控台冒出使用者也修不了的警告。
 */
export function CalendarTool() {
  const today = new Date();
  const todayIso = isoDateOf(today);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [selectedIso, setSelectedIso] = useState(todayIso);
  const [view, setView] = useState<CalendarView>("month");
  const [motion, setMotion] = useState<{ kind: "next" | "prev" | "fade"; seq: number }>({ kind: "fade", seq: 0 });
  const [formOpen, setFormOpen] = useState(false);
  const [memoTime, setMemoTime] = useState("09:00");
  const [memoTitle, setMemoTitle] = useState("");
  const [memoPlace, setMemoPlace] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const skin = useSyncExternalStore(subscribeStore, getSkinSnapshot, () => "white" as const);
  const memos = useSyncExternalStore(subscribeStore, getMemoSnapshot, () => EMPTY_MEMOS);

  const selectedDate = parseIsoDate(selectedIso);
  const selectedYear = selectedDate.getFullYear();
  const selectedMonth = selectedDate.getMonth() + 1;
  const selectedDay = selectedDate.getDate();
  const selectedWeekday = selectedDate.getDay();

  const days = view === "month"
    ? buildMonthGrid(year, month, today)
    : buildWeekGrid(selectedIso, today);

  const monthPrefix = `${monthInputValue(year, month)}-`;
  const monthHolidays = HOLIDAYS_TW.filter((h) => h.date.startsWith(monthPrefix));
  const selectedHoliday = holidayFor(selectedIso);
  const selectedMemos = memos[selectedIso] ?? [];
  const workdays = workdaysBetween(todayIso, selectedIso);
  const relativeText = relativeDayLabel(selectedIso, todayIso);
  const todayLabel = `${today.getFullYear()} 年 ${today.getMonth() + 1} 月 ${today.getDate()} 日（週${WEEKDAY_SHORT[today.getDay()]}）`;
  const isOnToday = year === today.getFullYear() && month === today.getMonth() + 1 && selectedIso === todayIso;

  function triggerMotion(kind: "next" | "prev" | "fade") {
    setMotion((prev) => ({ kind, seq: prev.seq + 1 }));
  }

  function selectDate(nextIso: string, slide?: "next" | "prev") {
    const parsed = parseIsoDate(nextIso);
    const nextY = parsed.getFullYear();
    const nextM = parsed.getMonth() + 1;
    setSelectedIso(nextIso);
    if (nextY !== year || nextM !== month) {
      const autoDir = (nextY * 12 + nextM) > (year * 12 + month) ? "next" : "prev";
      setYear(nextY);
      setMonth(nextM);
      triggerMotion(slide ?? autoDir);
    } else if (slide) {
      triggerMotion(slide);
    }
  }

  function stepPeriod(delta: number) {
    const dir = delta > 0 ? "next" : "prev";
    if (view === "week") {
      const next = shiftDays(selectedIso, delta * 7);
      setSelectedIso(next.date);
      setYear(next.year);
      setMonth(next.month);
      triggerMotion(dir);
      return;
    }
    const next = shiftMonth(year, month, delta);
    const maxDay = new Date(next.year, next.month, 0).getDate();
    const clampedDay = Math.min(selectedDay, maxDay);
    setYear(next.year);
    setMonth(next.month);
    setSelectedIso(formatIsoDate(next.year, next.month, clampedDay));
    triggerMotion(dir);
  }

  function jumpToday() {
    const dir = (today.getFullYear() * 12 + (today.getMonth() + 1)) - (year * 12 + month);
    setYear(today.getFullYear());
    setMonth(today.getMonth() + 1);
    setSelectedIso(todayIso);
    if (dir !== 0) triggerMotion(dir > 0 ? "next" : "prev");
  }

  function onPickMonth(event: ChangeEvent<HTMLInputElement>) {
    const [nextYear, nextMonth] = event.target.value.split("-").map(Number);
    if (Number.isFinite(nextYear) && Number.isFinite(nextMonth) && nextMonth >= 1 && nextMonth <= 12) {
      const maxDay = new Date(nextYear, nextMonth, 0).getDate();
      const nextIso = formatIsoDate(nextYear, nextMonth, Math.min(selectedDay, maxDay));
      selectDate(nextIso);
    }
  }

  function switchView(nextView: CalendarView) {
    if (nextView === view) return;
    setView(nextView);
    if (nextView === "month") {
      setYear(selectedYear);
      setMonth(selectedMonth);
    }
    triggerMotion("fade");
  }

  function toggleForm() {
    setFormOpen((open) => {
      const next = !open;
      if (next) {
        requestAnimationFrame(() => titleInputRef.current?.focus());
      }
      return next;
    });
  }

  function onAddMemo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = memoTitle.trim();
    if (!title) {
      titleInputRef.current?.focus();
      return;
    }
    const entry: CalendarMemo = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      time: memoTime,
      title,
      place: memoPlace.trim(),
    };
    const nextList = [...selectedMemos, entry].sort((a, b) => a.time.localeCompare(b.time));
    writeMemos({ ...memos, [selectedIso]: nextList });
    setMemoTitle("");
    setMemoPlace("");
    setFormOpen(false);
  }

  function onDeleteMemo(id: string) {
    const remaining = selectedMemos.filter((item) => item.id !== id);
    const next = { ...memos };
    if (remaining.length > 0) next[selectedIso] = remaining;
    else delete next[selectedIso];
    writeMemos(next);
  }

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStartRef.current = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY,
    };
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      stepPeriod(dx < 0 ? 1 : -1);
    }
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const deltaMap: Record<string, number> = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowUp: -7,
        ArrowDown: 7,
      };
      const delta = deltaMap[event.key];
      if (!delta) return;
      event.preventDefault();
      const next = shiftDays(selectedIso, delta);
      const nextDate = parseIsoDate(next.date);
      const nextY = nextDate.getFullYear();
      const nextM = nextDate.getMonth() + 1;
      setSelectedIso(next.date);
      if (nextY !== year || nextM !== month) {
        setYear(nextY);
        setMonth(nextM);
        setMotion((prev) => ({ kind: delta > 0 ? "next" : "prev", seq: prev.seq + 1 }));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIso, year, month]);

  const trayMotionClass = motion.seq === 0
    ? ""
    : motion.kind === "next"
      ? "cal-tray-slide-next"
      : motion.kind === "prev"
        ? "cal-tray-slide-prev"
        : "cal-tray-fade";

  return (
    <section className="page-shell cal-shell" aria-label="月曆" suppressHydrationWarning>
      <div className="cal-stage" data-cal-skin={skin}>
        <div className="cal-card">
          {/* 頂部操作列：檢視切換 + 配色切換 + 上/下期 */}
          <div className="cal-topbar">
            <div className={`cal-seg ${view === "week" ? "is-second" : ""}`} role="group" aria-label="日曆檢視方式">
              <span className="cal-seg-pill" aria-hidden="true" />
              <button type="button" aria-pressed={view === "month"} onClick={() => switchView("month")}>月曆</button>
              <button type="button" aria-pressed={view === "week"} onClick={() => switchView("week")}>週曆</button>
            </div>

            <div className="cal-topbar-right">
              <div className={`cal-seg cal-seg-skin ${skin === "aurora" ? "is-second" : ""}`} role="group" aria-label="日曆配色">
                <span className="cal-seg-pill" aria-hidden="true" />
                <button type="button" aria-pressed={skin === "white"} onClick={() => writeSkin("white")}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                  </svg>
                  <span>純白</span>
                </button>
                <button type="button" aria-pressed={skin === "aurora"} onClick={() => writeSkin("aurora")}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
                  </svg>
                  <span>星夜</span>
                </button>
              </div>

              <div className="cal-nav-arrows">
                <button
                  type="button"
                  className="cal-round-btn"
                  onClick={() => stepPeriod(-1)}
                  aria-label={view === "week" ? "上一週" : "上個月"}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 5l-7 7 7 7" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="cal-round-btn"
                  onClick={() => stepPeriod(1)}
                  aria-label={view === "week" ? "下一週" : "下個月"}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          {/* 主視覺日期標題列 */}
          <div className="cal-hero">
            <div key={selectedIso} className="cal-big-day" suppressHydrationWarning>
              {selectedDay}
            </div>
            <div className="cal-hero-side">
              <div className="cal-hero-ym" suppressHydrationWarning>
                <span className="cal-hero-year">{year} 年</span>
                <h2>{month} 月</h2>
                <span className="cal-hero-en" aria-hidden="true">{MONTH_EN[month - 1]}</span>
              </div>
              <div className="cal-hero-meta" suppressHydrationWarning>
                <span className="cal-hero-weekday">{WEEKDAY_FULL[selectedWeekday]}</span>
                {selectedIso !== todayIso && <>
                  <span className="cal-hero-rel">{relativeText}</span>
                  <span className="cal-hero-rel" title="不計起日，計入迄日，排除週末、國定假日與補假">
                    {workdays === null ? "工作日資料限 2026～2027 年" : `${workdays} 個工作日`}
                  </span>
                </>}
                {selectedHoliday && <span className="cal-hero-holiday-pill">{selectedHoliday.name}</span>}
              </div>
            </div>
          </div>

          {/* 今日與月份快速跳轉條 */}
          <div className="cal-utility-bar">
            <p className="cal-today-line" suppressHydrationWarning>
              今天是 <strong>{todayLabel}</strong>
            </p>
            <div className="cal-utility-controls">
              <label className="sr-only" htmlFor="calendar-month-picker">跳到指定月份</label>
              <input
                id="calendar-month-picker"
                className="cal-month-input"
                type="month"
                value={monthInputValue(year, month)}
                onChange={onPickMonth}
                suppressHydrationWarning
              />
              <button
                type="button"
                className="cal-today-btn"
                onClick={jumpToday}
                disabled={isOnToday}
              >
                回到今日
              </button>
            </div>
          </div>

          {/* 內凹日期托盤 */}
          <div className="cal-tray-wrap">
            <div
              key={`${view}-${motion.seq}`}
              className={`cal-tray ${trayMotionClass}`}
              onTouchStart={onTouchStart}
              onTouchEnd={onTouchEnd}
            >
              {view === "month" && (
                <div className="cal-weekdays" aria-hidden="true">
                  {WEEKDAY_HEADER.map((label, index) => (
                    <span
                      key={label}
                      className={
                        index === 0
                          ? "cal-dow cal-dow-sun"
                          : index === 6
                            ? "cal-dow cal-dow-sat"
                            : "cal-dow"
                      }
                    >
                      {label}
                    </span>
                  ))}
                </div>
              )}

              <div
                className={view === "month" ? "cal-grid-month" : "cal-grid-week"}
                role="grid"
                aria-label={`${year} 年 ${month} 月`}
                suppressHydrationWarning
              >
                {Array.from({ length: days.length / 7 }, (_, week) => (
                  <div role="row" className="cal-grid-row" key={week}>
                    {days.slice(week * 7, week * 7 + 7).map((day) => {
                      const holiday = holidayFor(day.date);
                      const dayMemos = memos[day.date] ?? [];
                      const isSelected = day.date === selectedIso;
                      const classes = ["cal-day"];
                      if (!day.inCurrentMonth) classes.push("is-other");
                      if (day.weekday === 0) classes.push("is-sun");
                      if (day.weekday === 6) classes.push("is-sat");
                      if (holiday) classes.push("is-holiday");
                      if (day.isToday) classes.push("is-today");
                      if (isSelected) classes.push("is-selected");

                      const ariaParts = [`${day.year} 年 ${day.month} 月 ${day.day} 日（週${WEEKDAY_SHORT[day.weekday]}）`];
                      if (day.isToday) ariaParts.push("今天");
                      if (holiday) ariaParts.push(holiday.name);
                      if (dayMemos.length > 0) ariaParts.push(`${dayMemos.length} 筆備忘`);

                      return (
                        <button
                          key={day.date}
                          type="button"
                          role="gridcell"
                          className={classes.join(" ")}
                          aria-label={ariaParts.join("，")}
                          aria-current={day.isToday ? "date" : undefined}
                          aria-selected={isSelected}
                          onClick={() => selectDate(day.date)}
                        >
                          {view === "week" && (
                            <span
                              className={`cal-week-dow ${day.weekday === 0 ? "is-sun" : day.weekday === 6 ? "is-sat" : ""}`}
                              aria-hidden="true"
                            >
                              週{WEEKDAY_SHORT[day.weekday]}
                            </span>
                          )}
                          <span className="cal-day-num">{day.day}</span>
                          {holiday && (
                            <span className="cal-day-holiday-tag" title={holiday.name}>
                              {holiday.name}
                            </span>
                          )}
                          <span className="cal-day-dots" aria-hidden="true">
                            {holiday && <span className="cal-dot cal-dot-holiday" />}
                            {dayMemos.length > 0 && <span className="cal-dot cal-dot-memo" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 選中日期的假日與本機備忘列 */}
          <div className="cal-agenda">
            <div className="cal-agenda-list" aria-live="polite">
              {selectedHoliday && (
                <div className="cal-pill-item is-holiday">
                  <span className="cal-pill-bar" aria-hidden="true" />
                  <span className="cal-pill-badge">國定假日</span>
                  <span className="cal-pill-name">{selectedHoliday.name}</span>
                  <span className="cal-pill-meta">{selectedMonth}/{selectedDay}</span>
                </div>
              )}

              {selectedMemos.map((item) => (
                <div key={item.id} className="cal-pill-item">
                  <span className="cal-pill-bar cal-pill-bar-memo" aria-hidden="true" />
                  {item.time && <span className="cal-pill-time">{item.time}</span>}
                  <span className="cal-pill-name">{item.title}</span>
                  {item.place && <span className="cal-pill-place">{item.place}</span>}
                  <button
                    type="button"
                    className="cal-pill-del"
                    aria-label={`刪除備忘 ${item.title}`}
                    onClick={() => onDeleteMemo(item.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              className={`cal-round-btn cal-plus-btn ${formOpen ? "is-open" : ""}`}
              onClick={toggleForm}
              aria-label="新增當日備忘"
              aria-expanded={formOpen}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>

          {formOpen && (
            <form className="cal-add-form" onSubmit={onAddMemo}>
              <h3>
                新增本機備忘 <span>· {selectedYear} 年 {selectedMonth} 月 {selectedDay} 日</span>
              </h3>
              <div className="cal-field-row">
                <div className="cal-field cal-field-time">
                  <label htmlFor="cal-memo-time">時間</label>
                  <input
                    id="cal-memo-time"
                    type="time"
                    value={memoTime}
                    onChange={(e) => setMemoTime(e.target.value)}
                  />
                </div>
                <div className="cal-field">
                  <label htmlFor="cal-memo-title">事項</label>
                  <input
                    ref={titleInputRef}
                    id="cal-memo-title"
                    type="text"
                    value={memoTitle}
                    onChange={(e) => setMemoTitle(e.target.value)}
                    placeholder="例如：牙醫回診、繳卡費"
                    autoComplete="off"
                  />
                </div>
                <div className="cal-field">
                  <label htmlFor="cal-memo-place">地點（選填）</label>
                  <input
                    id="cal-memo-place"
                    type="text"
                    value={memoPlace}
                    onChange={(e) => setMemoPlace(e.target.value)}
                    placeholder="例如：公司、診所"
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="cal-form-actions">
                <button type="button" className="cal-btn cal-btn-plain" onClick={() => setFormOpen(false)}>取消</button>
                <button type="submit" className="cal-btn cal-btn-accent">加入備忘</button>
              </div>
            </form>
          )}

          {/* 本月國定假日快覽 */}
          {monthHolidays.length > 0 && (
            <div className="cal-foot">
              <div className="cal-holiday-strip" aria-label="本月國定假日">
                <span className="cal-holiday-strip-label">本月假日</span>
                <div className="cal-holiday-chips">
                  {monthHolidays.map((h) => {
                    const [, m, d] = h.date.split("-").map(Number);
                    const active = h.date === selectedIso;
                    return (
                      <button
                        key={h.date}
                        type="button"
                        className={`cal-holiday-chip ${active ? "is-active" : ""}`}
                        onClick={() => selectDate(h.date)}
                      >
                        <strong>{m}/{d}</strong>
                        <span>{h.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
