import { ToolTitle } from "@/components/tool-title";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { ToolInfo } from "@/components/tool-info";
import { TournamentBracketTool } from "./tournament-bracket-tool";

export const metadata: Metadata = { title: "賽程表產生器", description: "輸入 2–32 隊名單，線上產生單淘汰賽對戰圖（自動補輪空、直接晉級、隨機抽籤）或循環賽完整賽程表，A4 可列印或存 PDF；免登入、資料只留本機。" };

export default function TournamentBracketPage() {
  return <main className="tool-page"><SiteHeader /><section className="compact-tool-heading page-shell"><Link className="back-link" href="/">← 所有工具</Link><div><ToolTitle slug="tournament-bracket">賽程表產生器</ToolTitle><span className="privacy-badge">✓ 名單與賽程只在此裝置處理</span></div></section><TournamentBracketTool /><ToolInfo slug="tournament-bracket" /></main>;
}
