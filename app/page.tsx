import type { Viewport } from "next";
import { PersonalHome } from "@/components/personal/personal-home";
import { SiteHeader } from "@/components/site-header";
import { ToolDirectory } from "@/components/tool-directory";
import "./directory.css";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8f2" },
    { media: "(prefers-color-scheme: dark)", color: "#171c24" },
  ],
};

export default function Home() {
  return (
    <main className="directory-page">
      <SiteHeader><PersonalHome /></SiteHeader>
      <ToolDirectory />
      <footer className="directory-footer page-shell">
        <p>TOOLVERSE — 免登入・資料留在你手上</p>
        <p>多數工具在本機處理，需連線的功能會另外標示。</p>
      </footer>
    </main>
  );
}
