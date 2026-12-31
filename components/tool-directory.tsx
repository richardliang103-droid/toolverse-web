"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { SmartIntake } from "@/components/intake/smart-intake";
import { usePersonalTools } from "@/components/personal/use-personal-tools";
import { ToolCard } from "@/components/tool-card";
import { Toolbox } from "@/components/toolbox";
import { CATEGORIES, filterTools, type CategoryId } from "@/lib/tools";

function isTypingTarget(element: EventTarget | null) {
  if (!(element instanceof HTMLElement)) return false;
  return element.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName);
}

const filters = [{ id: "all", label: "全部工具" }, ...CATEGORIES] as const;

export function ToolDirectory() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryId | "all">("all");
  const [list, setList] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const { favoriteSlugs, toggleFavorite } = usePersonalTools();
  const visible = useMemo(() => filterTools(query, category), [query, category]);
  const filtered = Boolean(query || category !== "all");

  function chooseCategory(id: CategoryId | "all") {
    setCategory((current) => current === id ? "all" : id);
  }

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // 對話框或中文選字開著時，保留搜尋條件。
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
      <section className="directory-heading page-shell" aria-labelledby="directory-title">
        <div className="directory-intro">
          <h1 id="directory-title">
            你的日常<span>工具箱<svg aria-hidden="true" viewBox="0 0 220 16" fill="currentColor">
              <path d="M2 11C48 2 144-2 213 4q10 2 2 4C162 5 71 7 6 15q-8 0-4-4Z" />
              <path d="M108 11q72-6 96 0l-3 2q-48-2-91 1Z" />
            </svg></span>
          </h1>
          <p>免安裝、免登入。選一個，直接開始。</p>
          <label className="directory-search">
            <Icon name="search" size={23} />
            <span className="sr-only">搜尋工具</span>
            <input
              ref={searchRef}
              id="tool-search"
              type="search"
              enterKeyHint="search"
              placeholder="搜尋工具或格式，例如抽獎、PDF"
              autoComplete="off"
              aria-keyshortcuts="/"
              aria-controls="tools"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
                  event.preventDefault();
                  resultsRef.current?.querySelector("a")?.focus();
                }
              }}
            />
            {!query && <kbd aria-hidden="true">/</kbd>}
          </label>
          <SmartIntake />
        </div>
        <Toolbox category={category} onChoose={chooseCategory} />
      </section>
      <section className="directory-results page-shell" id="tools" aria-label="工具列表">
        <div className="directory-filters">
          <div className="directory-chips" role="group" aria-label="工具分類">
            {filters.map(({ id, label }) => (
              <button
                key={id}
                className="directory-chip"
                type="button"
                aria-pressed={category === id}
                onClick={() => chooseCategory(id)}
              >
                <Icon name={id === "all" ? "grid" : id} size={18} />
                {label}
              </button>
            ))}
          </div>
          <div className="directory-summary">
            <p role="status" aria-atomic="true">
              <span className="sr-only">{filters.find((item) => item.id === category)?.label}，</span>
              共 <strong>{visible.length}</strong> 項
            </p>
            {filtered && (
              <button type="button" className="directory-clear" onClick={() => {
                setQuery("");
                setCategory("all");
                searchRef.current?.focus();
              }}>清除條件</button>
            )}
          </div>
          <div className="directory-view" role="group" aria-label="顯示方式">
            <button type="button" aria-label="卡片檢視" aria-pressed={!list} onClick={() => setList(false)}>
              <Icon name="grid" size={17} />
            </button>
            <button type="button" aria-label="清單檢視" aria-pressed={list} onClick={() => setList(true)}>
              <Icon name="list" size={19} />
            </button>
          </div>
        </div>
        <div ref={resultsRef} className={list ? "compact-tool-grid is-list" : "compact-tool-grid"}>
          {visible.map((tool) => (
            <ToolCard
              key={tool.slug}
              tool={tool}
              favorite={favoriteSlugs.includes(tool.slug)}
              onToggleFavorite={() => toggleFavorite(tool.slug)}
            />
          ))}
          {visible.length === 0 && (
            <p className="directory-empty">找不到符合「{query}」的工具。請換個關鍵字或清除條件。</p>
          )}
        </div>
      </section>
    </>
  );
}
