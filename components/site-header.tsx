import { DraftWarning } from "@/components/draft-storage";
import Link from "next/link";
import { CommandPalette } from "@/components/command-palette";
import { Magnet } from "@/components/magnet";
import { ThemeToggle } from "@/components/theme-toggle";

export function SiteHeader() {
  return (
    <>
    <header className="site-header page-shell">
      <Link className="brand" href="/" aria-label="ToolVerse 首頁"><span className="brand-mark" aria-hidden="true">T</span><span>TOOLVERSE</span></Link>
      <nav className="site-nav" aria-label="主要導覽"><CommandPalette /><Magnet><Link href="/#tools">工具</Link></Magnet><ThemeToggle /></nav>
    </header>
    <DraftWarning />
    </>
  );
}
