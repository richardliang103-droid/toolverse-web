/**
 * 月曆格線的純日期運算。零依賴，不管假日、不管畫面，只算「這個月要畫哪 42 格」
 * 與週曆、相對天數等純日期轉換。
 *
 * 固定 6 週（42 格）而不是依月份長度算 4–6 週：格數固定，換月份時版面高度
 * 不會跳動。以週日為一週的第一天，符合台灣月曆的慣例。
 */

export interface CalendarDay {
  /** ISO 日期字串 yyyy-mm-dd，同時當這一格的 React key。 */
  date: string;
  year: number;
  /** 1–12。 */
  month: number;
  day: number;
  /** 0（週日）–6（週六），對應 `Date.prototype.getDay()`。 */
  weekday: number;
  /** 這一格是不是落在目前檢視的月份內；框外是上個月尾巴或下個月開頭。 */
  inCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isoDateOf(date: Date): string {
  return formatIsoDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/** 安全解析 yyyy-mm-dd 為本機日曆日期（避免 `new Date("yyyy-mm-dd")` 依 UTC 偏移一天）。 */
export function parseIsoDate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/**
 * 產生 `year` 年 `month`（1–12）月的 42 格月曆。
 *
 * `today` 預設是呼叫當下的系統時間；測試與「跳到今天」以外的畫面渲染會
 * 傳入固定值，讓結果可預期。只比對年／月／日，不比對時分秒。
 */
export function buildMonthGrid(year: number, month: number, today: Date = new Date()): CalendarDay[] {
  const firstOfMonth = new Date(year, month - 1, 1);
  // 往回退到當週週日：JS Date 的 setDate 會正確跨月甚至跨年往前推，不用自己處理借位。
  const gridStart = new Date(year, month - 1, 1 - firstOfMonth.getDay());
  const todayIso = isoDateOf(today);

  const days: CalendarDay[] = [];
  for (let i = 0; i < 42; i += 1) {
    const cursor = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const weekday = cursor.getDay();
    days.push({
      date: isoDateOf(cursor),
      year: cursor.getFullYear(),
      month: cursor.getMonth() + 1,
      day: cursor.getDate(),
      weekday,
      inCurrentMonth: cursor.getMonth() + 1 === month && cursor.getFullYear() === year,
      isToday: isoDateOf(cursor) === todayIso,
      isWeekend: weekday === 0 || weekday === 6,
    });
  }
  return days;
}

/**
 * 產生包含 `anchorIso` 的 7 天週曆（週日開頭、週六結尾，與月曆慣例一致）。
 * `inCurrentMonth` 標示該天是否與 `anchorIso` 同月。
 */
export function buildWeekGrid(anchorIso: string, today: Date = new Date()): CalendarDay[] {
  const anchor = parseIsoDate(anchorIso);
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - anchor.getDay());
  const anchorMonth = anchor.getMonth() + 1;
  const anchorYear = anchor.getFullYear();
  const todayIso = isoDateOf(today);

  const days: CalendarDay[] = [];
  for (let i = 0; i < 7; i += 1) {
    const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const weekday = cursor.getDay();
    days.push({
      date: isoDateOf(cursor),
      year: cursor.getFullYear(),
      month: cursor.getMonth() + 1,
      day: cursor.getDate(),
      weekday,
      inCurrentMonth: cursor.getMonth() + 1 === anchorMonth && cursor.getFullYear() === anchorYear,
      isToday: isoDateOf(cursor) === todayIso,
      isWeekend: weekday === 0 || weekday === 6,
    });
  }
  return days;
}

/** 月份加減，正確跨年（1 月減 1 個月 → 上一年 12 月）。回傳 1-based 月份。 */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const base = new Date(year, month - 1 + delta, 1);
  return { year: base.getFullYear(), month: base.getMonth() + 1 };
}

/** 日期加減指定天數（週切換傳 ±7、方向鍵傳 ±1／±7）。 */
export function shiftDays(anchorIso: string, deltaDays: number): { year: number; month: number; day: number; date: string } {
  const base = parseIsoDate(anchorIso);
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
  const year = next.getFullYear();
  const month = next.getMonth() + 1;
  const day = next.getDate();
  return { year, month, day, date: formatIsoDate(year, month, day) };
}

/** 計算所選日期與今天的中文相對天數描述。 */
export function relativeDayLabel(selectedIso: string, todayIso: string): string {
  const selected = parseIsoDate(selectedIso);
  const today = parseIsoDate(todayIso);
  const diff = Math.round((selected.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return "就是今天";
  if (diff === 1) return "明天";
  if (diff === -1) return "昨天";
  return diff > 0 ? `還有 ${diff} 天` : `${Math.abs(diff)} 天前`;
}
