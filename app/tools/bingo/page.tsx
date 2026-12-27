import { ToolTitle } from "@/components/tool-title";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { ToolInfo } from "@/components/tool-info";
import { BingoGeneratorTool } from "./bingo-generator-tool";

export const metadata: Metadata = { title: "賓果卡與叫號機", description: "線上產生 A4 賓果卡（每頁 2 張、最多 30 張），數字 1–75、尾牙與過年字詞或自訂字詞；另有全螢幕大螢幕叫號機，不重複叫號。全部在本機完成、免登入。" };

export default function BingoPage() {
  return <main className="tool-page"><SiteHeader /><section className="compact-tool-heading page-shell"><Link className="back-link" href="/">← 所有工具</Link><div><ToolTitle slug="bingo">賓果卡與叫號機</ToolTitle><span className="privacy-badge">✓ 卡片與叫號只在此裝置處理</span></div></section><BingoGeneratorTool /><ToolInfo slug="bingo" /></main>;
}
