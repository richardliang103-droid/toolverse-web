import { ToolTitle } from "@/components/tool-title";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { ToolInfo } from "@/components/tool-info";
import { CalendarTool } from "./calendar-tool";

export const metadata: Metadata = { title: "月曆", description: "快速檢視日期的月曆：標示今天、週末與國定假日（含農曆節日），可跳到任何月份，免登入直接用。" };

export default function CalendarPage() {
  return (
    <main className="tool-page">
      <SiteHeader />
      <section className="compact-tool-heading page-shell"><Link className="back-link" href="/">← 所有工具</Link><div><ToolTitle slug="calendar">月曆</ToolTitle><span className="privacy-badge">✓ 免登入直接用</span></div></section>
      <CalendarTool />
      <ToolInfo slug="calendar" />
      <p className="page-shell cal-footnote">
        週末與國定假日資料來自行政院人事行政總處
        <a href="https://data.gov.tw/dataset/14718" target="_blank" rel="noopener noreferrer">
          政府行政機關辦公日曆表
        </a>
        （含農曆節日與補假，目前涵蓋 2026～2027 年）。個人備忘與配色設定僅儲存在此瀏覽器本機。
      </p>
    </main>
  );
}
