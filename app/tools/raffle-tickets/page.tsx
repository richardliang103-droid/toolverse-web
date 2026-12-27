import { ToolTitle } from "@/components/tool-title";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { ToolInfo } from "@/components/tool-info";
import { RaffleTicketsTool } from "./raffle-tickets-tool";

export const metadata: Metadata = { title: "抽獎券產生器", description: "線上製作連號抽獎券：起始號碼自動補零、最多 500 張、每頁 8 張含存根與剪裁虛線，可加姓名／電話欄，A4 列印或存 PDF；免登入、資料只留本機。" };

export default function RaffleTicketsPage() {
  return <main className="tool-page"><SiteHeader /><section className="compact-tool-heading page-shell"><Link className="back-link" href="/">← 所有工具</Link><div><ToolTitle slug="raffle-tickets">抽獎券產生器</ToolTitle><span className="privacy-badge">✓ 號碼與版面只在此裝置處理</span></div></section><RaffleTicketsTool /><ToolInfo slug="raffle-tickets" /></main>;
}
