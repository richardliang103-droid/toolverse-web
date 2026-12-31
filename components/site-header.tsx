import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
import { CommandPalette } from "@/components/command-palette";
import { DraftWarning } from "@/components/draft-storage";
import { Icon } from "@/components/icon";
import { ThemeToggle } from "@/components/theme-toggle";

export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <>
      <header className="site-header">
        <div className="page-shell">
          <Link href="/" aria-label="ToolVerse 首頁"><Brand /></Link>
          <nav className="site-nav" aria-label="主要導覽">
            <Link href="/#tools" className="nav-tools" aria-label="所有工具">
              <Icon name="grid" size={18} /><span>所有工具</span>
            </Link>
            {children}
            <Link href="/workspace" aria-label="本機工作區">
              <Icon name="folder" /><span>工作區</span>
            </Link>
            <CommandPalette />
            <ThemeToggle />
          </nav>
        </div>
      </header>
      <DraftWarning />
    </>
  );
}
