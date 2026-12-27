import { ToolTitle } from "@/components/tool-title";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { ToolInfo } from "@/components/tool-info";
import { RandomGroupsTool } from "./random-groups-tool";

export const metadata: Metadata = { title: "隨機分組", description: "貼上名單，用安全隨機來源公平分組：可指定組數或每組人數、指定組長、鎖定組別重抽，也能依部門平均分配；結果可複製、下載 CSV 或全螢幕投影。名單只留在你的瀏覽器。" };

export default function RandomGroupsPage() {
  return <main className="tool-page"><SiteHeader /><section className="compact-tool-heading page-shell"><Link className="back-link" href="/">← 所有工具</Link><div><ToolTitle slug="random-groups">隨機分組</ToolTitle><span className="privacy-badge">✓ 名單只在此裝置處理</span></div></section><RandomGroupsTool /><ToolInfo slug="random-groups" /></main>;
}
