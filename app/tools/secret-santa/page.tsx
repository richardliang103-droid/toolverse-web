import { ToolTitle } from "@/components/tool-title";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { ToolInfo } from "@/components/tool-info";
import { SecretSantaTool } from "./secret-santa-tool";

export const metadata: Metadata = { title: "交換禮物配對", description: "輸入名單，用安全亂數排出交換禮物配對，每人拿到一條專屬連結，點開才知道自己的送禮對象；不會抽到自己、沒有兩人互送，免註冊、配對不經過伺服器。" };

export default function SecretSantaPage() {
  return <main className="tool-page"><SiteHeader /><section className="compact-tool-heading page-shell"><Link className="back-link" href="/">← 所有工具</Link><div><ToolTitle slug="secret-santa">交換禮物配對</ToolTitle><span className="privacy-badge">✓ 配對藏在專屬連結裡</span></div></section><SecretSantaTool /><ToolInfo slug="secret-santa" /></main>;
}
