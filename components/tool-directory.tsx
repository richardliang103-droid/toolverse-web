"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePersonalTools } from "@/components/personal/use-personal-tools";
import { ToolCard } from "@/components/tool-card";
import { CATEGORIES, tools, filterTools, type CategoryId } from "@/lib/tools";

function isTypingTarget(element: EventTarget | null) {
  if (!(element instanceof HTMLElement)) return false;
  return element.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName);
}

// 首頁工具目錄：分類 chips ＋ 即時搜尋。
// 初始狀態（全部、無關鍵字）在 SSR 就渲染完整清單，搜尋引擎看得到所有工具。
// 快速鍵：/ 聚焦搜尋框，Esc 清除條件並離開搜尋框。
export function ToolDirectory() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryId | "all">("all");
  const searchRef = useRef<HTMLInputElement | null>(null);
  const { favoriteSlugs, toggleFavorite } = usePersonalTools();
  const favorites = useMemo(() => new Set(favoriteSlugs), [favoriteSlugs]);
  const visible = useMemo(() => filterTools(query, category), [query, category]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // 命令面板開著時，這些鍵歸它管：Esc 應該只關閉面板，
      // 不該順手把首頁的搜尋條件也清掉。
      if (event.isComposing || event.keyCode === 229 || event.defaultPrevented ||
          event.metaKey || event.ctrlKey || event.altKey || document.querySelector("dialog[open]")) return;
      if (event.target !== searchRef.current && isTypingTarget(event.target)) return;
      if (event.key === "/" && !isTypingTarget(event.target)) {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (event.key === "Escape") {
        setQuery("");
        setCategory("all");
        searchRef.current?.blur();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      <div className="directory-filters page-shell" data-rise>
        <label className="sr-only" htmlFor="tool-search">搜尋工具</label>
        <input
          ref={searchRef}
          id="tool-search"
          className="directory-search"
          type="search"
          placeholder="搜尋工具（按 / 快速聚焦），例如：抽獎、PDF…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="directory-chips" role="group" aria-label="工具分類">
          <button className={category === "all" ? "directory-chip directory-chip-active" : "directory-chip"} type="button" aria-pressed={category === "all"} onClick={() => setCategory("all")}>全部</button>
          {CATEGORIES.map((item) => (
            <button
              key={item.id}
              className={category === item.id ? "directory-chip directory-chip-active" : "directory-chip"}
              type="button"
              aria-pressed={category === item.id}
              onClick={() => setCategory((current) => (current === item.id ? "all" : item.id))}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <section className="compact-tool-grid page-shell" id="tools" aria-label="工具列表">
        <div className="directory-summary">
          <p role="status" aria-live="polite" aria-atomic="true">
            {CATEGORIES.find((item) => item.id === category)?.label ?? "所有工具"}
            <strong key={visible.length}>{visible.length}</strong> / {tools.length}
          </p>
          {(query || category !== "all") && (
            <button type="button" className="directory-clear" onClick={() => {
              setQuery("");
              setCategory("all");
              searchRef.current?.focus();
            }}>清除條件</button>
          )}
        </div>
        {visible.map((tool, index) => (
          <ToolCard
            className={`compact-tool compact-tool-${tool.accent}`}
            href={`/tools/${tool.slug}`}
            key={tool.slug}
            toolName={tool.name}
            favorite={favorites.has(tool.slug)}
            onToggleFavorite={() => toggleFavorite(tool.slug)}
          >
            <span className="compact-tool-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <span className="compact-tool-icon" aria-hidden="true">{tool.symbol}</span>
            <span className="compact-tool-copy">
              <strong>{tool.name}</strong>
              <small>{tool.description}</small>
            </span>
            <span className="compact-tool-arrow" aria-hidden="true">→</span>
          </ToolCard>
        ))}
        {visible.length === 0 && (
          <p className="directory-empty">找不到符合「{query}」的工具。請換個關鍵字或清除條件。</p>
        )}
      </section>
    </>
  );
}
