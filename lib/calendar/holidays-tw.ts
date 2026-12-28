/**
 * 台灣國定假日查詢。零依賴、可測。
 *
 * 資料來源：行政院人事行政總處「中華民國政府行政機關辦公日曆表」，發布於政府
 * 資料開放平台 https://data.gov.tw/dataset/14718（政府資料開放授權條款第 1 版，
 * 免費、免 API key）。這是官方逐年公告的辦公日曆，農曆節日（春節、端午、中秋）
 * 與政府公告的彈性補假，日期都已經是官方換算好的結果——不用自己算農曆，也不用
 * 等不到來源就先猜。目前收錄 115（2026）～116（2027）年；範圍外的年份 `holidayFor`
 * 一律回 null，不顯示沒把握是否正確的日期（同樣的理由，過去這裡只收錄日期固定
 * 的假日，見 git 歷史）。
 *
 * 補班日：這兩年官方公告都沒有把週末改成上班日的案例，所以目前沒有處理這種
 * 情況。如果之後年度出現補班日，`isWeekend` 為真但當天其實要上班，需要另外
 * 加一份補班日資料表與對應的畫面標示，不能只靠這份「放假」清單硬套。
 *
 * 逐年更新：從資料集頁面抓當年度 CSV（欄位：西元日期,星期,是否放假,備註；
 * 是否放假 0=上班 2=放假），篩出「放假且備註非空」的列轉成 `{ date, name }`
 * append 進 `HOLIDAYS_TW`，`name` 直接用官方備註原文，不用自己改寫或補充是
 * 哪個節日的補假——備註寫「補假」就存「補假」，避免猜錯。
 */

export interface Holiday {
  /** yyyy-mm-dd */
  date: string;
  name: string;
}

/** 資料下載時間 2026-07-28，來源見檔案開頭；涵蓋 2026-01-01 至 2027-12-31。 */
export const HOLIDAYS_TW: readonly Holiday[] = [
  { date: "2026-01-01", name: "開國紀念日" },
  { date: "2026-02-15", name: "小年夜" },
  { date: "2026-02-16", name: "農曆除夕" },
  { date: "2026-02-17", name: "春節" },
  { date: "2026-02-18", name: "春節" },
  { date: "2026-02-19", name: "春節" },
  { date: "2026-02-20", name: "補假" },
  { date: "2026-02-27", name: "補假" },
  { date: "2026-02-28", name: "和平紀念日" },
  { date: "2026-04-03", name: "補假" },
  { date: "2026-04-04", name: "兒童節" },
  { date: "2026-04-05", name: "清明節" },
  { date: "2026-04-06", name: "補假" },
  { date: "2026-05-01", name: "勞動節" },
  { date: "2026-06-19", name: "端午節" },
  { date: "2026-09-25", name: "中秋節" },
  { date: "2026-09-28", name: "孔子誕辰紀念日/教師節" },
  { date: "2026-10-09", name: "補假" },
  { date: "2026-10-10", name: "國慶日" },
  { date: "2026-10-25", name: "臺灣光復暨金門古寧頭大捷紀念日" },
  { date: "2026-10-26", name: "補假" },
  { date: "2026-12-25", name: "行憲紀念日" },
  { date: "2027-01-01", name: "開國紀念日" },
  { date: "2027-02-04", name: "小年夜" },
  { date: "2027-02-05", name: "農曆除夕" },
  { date: "2027-02-06", name: "春節" },
  { date: "2027-02-07", name: "春節" },
  { date: "2027-02-08", name: "春節" },
  { date: "2027-02-09", name: "補假" },
  { date: "2027-02-10", name: "補假" },
  { date: "2027-02-28", name: "和平紀念日" },
  { date: "2027-03-01", name: "補假" },
  { date: "2027-04-04", name: "兒童節" },
  { date: "2027-04-05", name: "清明節" },
  { date: "2027-04-06", name: "補假" },
  { date: "2027-04-30", name: "補假" },
  { date: "2027-05-01", name: "勞動節" },
  { date: "2027-06-09", name: "端午節" },
  { date: "2027-09-15", name: "中秋節" },
  { date: "2027-09-28", name: "孔子誕辰紀念日/教師節" },
  { date: "2027-10-10", name: "國慶日" },
  { date: "2027-10-11", name: "補假" },
  { date: "2027-10-25", name: "臺灣光復暨金門古寧頭大捷紀念日" },
  { date: "2027-12-24", name: "補假" },
  { date: "2027-12-25", name: "行憲紀念日" },
  { date: "2027-12-31", name: "補假" },
];

const BY_DATE = new Map(HOLIDAYS_TW.map((holiday) => [holiday.date, holiday]));

/** `dateIso` 是 yyyy-mm-dd。查不到就回 null——沒有把握的日期不硬猜，見檔案開頭說明。 */
export function holidayFor(dateIso: string): Holiday | null {
  return BY_DATE.get(dateIso) ?? null;
}

/** 兩日期之間的工作日，不計較早日，計入較晚日。 */
export function workdaysBetween(a: string, b: string): number | null {
  const [start, end] = a <= b ? [a, b] : [b, a];
  if (start < "2026-01-01" || end > "2027-12-31") return null;
  let count = 0;
  const cursor = new Date(start);
  const limit = Date.parse(end);
  while (cursor.getTime() < limit) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6 && !holidayFor(cursor.toISOString().slice(0, 10))) count++;
  }
  return count;
}
