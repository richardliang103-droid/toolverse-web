"use client";

import { draftStorage } from "@/components/draft-storage";

import { useEffect, useState } from "react";
import {
  buildSantaLinkEntries,
  buildSecretSantaAssignments,
  decodeGiftPayload,
  ensureSantaNames,
  parseSantaNames,
  readGiftTokenFromHash,
  type GiftRevealPayload,
  type SantaLinkEntry,
} from "@/lib/secret-santa";

const STORAGE_KEY = "toolverse:secret-santa:v1";

type SantaHostState = {
  names: string;
  budget: string;
  date: string;
  title: string;
  entries: SantaLinkEntry[];
};

function sanitizeHostState(value: unknown): SantaHostState {
  const data = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const entries: SantaLinkEntry[] = [];
  if (Array.isArray(data.entries)) {
    for (const item of data.entries) {
      if (typeof item !== "object" || item === null) continue;
      const record = item as Record<string, unknown>;
      if (typeof record.giver !== "string" || typeof record.token !== "string") continue;
      const giver = record.giver.trim().slice(0, 80);
      const payload = decodeGiftPayload(record.token);
      if (!giver || !payload || payload.giver !== giver) continue;
      entries.push({ giver, token: record.token });
      if (entries.length >= 200) break;
    }
  }
  return {
    names: typeof data.names === "string" ? data.names.slice(0, 4000) : "",
    budget: typeof data.budget === "string" ? data.budget.slice(0, 80) : "",
    date: typeof data.date === "string" ? data.date.slice(0, 80) : "",
    title: typeof data.title === "string" ? data.title.slice(0, 80) : "",
    entries,
  };
}

function readStoredHostState(): SantaHostState | null {
  try {
    const saved = draftStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    return sanitizeHostState(JSON.parse(saved));
  } catch {
    draftStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

export function SecretSantaTool() {
  const [view, setView] = useState<"loading" | "host" | "reveal" | "invalid">("loading");
  const [payload, setPayload] = useState<GiftRevealPayload | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const [names, setNames] = useState("");
  const [budget, setBudget] = useState("");
  const [date, setDate] = useState("");
  const [title, setTitle] = useState("");
  const [entries, setEntries] = useState<SantaLinkEntry[]>([]);
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState("");

  // 有 #gift= token 就進入參加者的揭曉畫面；沒有就是主辦人畫面。
  useEffect(() => {
    function syncFromLocation() {
      const token = readGiftTokenFromHash(window.location.hash);
      if (!token) {
        const stored = readStoredHostState();
        if (stored) {
          setNames(stored.names);
          setBudget(stored.budget);
          setDate(stored.date);
          setTitle(stored.title);
          setEntries(stored.entries);
        }
        setPayload(null);
        setRevealed(false);
        setView("host");
        setHydrated(true);
        return;
      }
      const decoded = decodeGiftPayload(token);
      if (!decoded) {
        setPayload(null);
        setView("invalid");
        return;
      }
      setPayload(decoded);
      setRevealed(false);
      setView("reveal");
    }
    syncFromLocation();
    window.addEventListener("hashchange", syncFromLocation);
    return () => window.removeEventListener("hashchange", syncFromLocation);
  }, []);

  // 只在主辦人畫面存檔；開別人的專屬連結不會覆蓋主辦人的名單與連結。
  useEffect(() => {
    if (view !== "host" || !hydrated) return;
    draftStorage.setItem(STORAGE_KEY, JSON.stringify({ names, budget, date, title, entries }));
  }, [view, hydrated, names, budget, date, title, entries]);

  function handleGenerate() {
    setError("");
    setCopiedKey("");
    try {
      const cleaned = ensureSantaNames(parseSantaNames(names));
      const assignments = buildSecretSantaAssignments(cleaned);
      setEntries(buildSantaLinkEntries(assignments, { budget, date, title }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "產生連結時發生錯誤");
    }
  }

  async function copyLink(url: string, key: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? "" : current)), 1800);
    } catch {
      setError("無法複製連結，請手動選取連結欄位複製");
    }
  }

  function goHome() {
    history.replaceState(null, "", window.location.pathname);
    const stored = readStoredHostState();
    if (stored) {
      setNames(stored.names);
      setBudget(stored.budget);
      setDate(stored.date);
      setTitle(stored.title);
      setEntries(stored.entries);
    }
    setHydrated(true);
    setError("");
    setView("host");
  }

  if (view === "loading") {
    return (
      <section className="workspace santa-workspace santa-reveal-workspace" aria-busy="true">
        <div className="panel panel-tinted santa-reveal-panel">
          <p className="key-note">正在讀取專屬連結…</p>
        </div>
      </section>
    );
  }

  if (view === "invalid") {
    return (
      <section className="workspace santa-workspace santa-reveal-workspace">
        <div className="panel panel-tinted santa-reveal-panel">
          <span className="santa-kicker">交換禮物配對</span>
          <h2 className="santa-reveal-title">這個連結無效或已損壞</h2>
          <p className="santa-reveal-hint">請向主辦人索取新的專屬連結。重新產生配對後，舊連結仍會顯示舊結果，請以新連結為準。</p>
          <button className="button button-small button-secondary" type="button" onClick={goHome}>回到主辦頁</button>
        </div>
      </section>
    );
  }

  if (view === "reveal" && payload) {
    return (
      <section className="workspace santa-workspace santa-reveal-workspace" aria-label="交換禮物配對結果">
        <div className="panel panel-tinted santa-reveal-panel">
          <span className="santa-kicker">交換禮物配對</span>
          {payload.title && <h2 className="santa-reveal-title">{payload.title}</h2>}
          <p className="santa-reveal-hint">哈囉，{payload.giver}！請確認周圍沒有人偷看，再按下面按鈕揭曉你要送禮給誰。</p>
          {!revealed ? (
            <button className="button button-blue santa-reveal-button" type="button" onClick={() => setRevealed(true)}>點我揭曉送禮對象</button>
          ) : (
            <div className="santa-reveal-result" aria-live="polite">
              <div className="santa-box" aria-hidden="true"><i /></div>
              <span>你要送禮物給</span>
              <strong>{payload.recipient}</strong>
              {(payload.budget || payload.date) && (
                <p className="santa-reveal-meta">
                  {payload.budget && <span>禮物預算：{payload.budget}</span>}
                  {payload.date && <span>活動日期／備註：{payload.date}</span>}
                </p>
              )}
            </div>
          )}
          <p className="key-note">拿到這條連結的人都能揭曉結果，請勿轉傳。配對資料只放在網址 # 後面，不會送到伺服器。</p>
          <button className="button button-small button-secondary" type="button" onClick={goHome}>這不是我的連結？回到主辦頁</button>
        </div>
      </section>
    );
  }

  const baseUrl = typeof window === "undefined" ? "" : `${window.location.origin}${window.location.pathname}`;
  const links = entries.map((entry, index) => ({
    key: `${index}-${entry.giver}`,
    giver: entry.giver,
    url: `${baseUrl}#gift=${entry.token}`,
  }));

  return (
    <section className="workspace santa-workspace" aria-label="交換禮物配對">
      <div className="panel">
        <div className="panel-header"><h2>活動設定</h2><span className="panel-meta">至少 3 人</span></div>
        <label className="field-label" htmlFor="santa-title">活動名稱（選填）
          <input id="santa-title" className="key-input" type="text" value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} placeholder="例：聖誕交換禮物" />
        </label>
        <label className="field-label santa-field" htmlFor="santa-names">參加者名單（一行一人）
          <textarea
            id="santa-names"
            className="participant-input participant-input-compact"
            value={names}
            onChange={(event) => setNames(event.target.value)}
            placeholder={"小明\n小美\n阿豪\n怡君"}
            spellCheck={false}
          />
        </label>
        <div className="santa-meta-fields">
          <label className="field-label" htmlFor="santa-budget">禮物預算（選填）
            <input id="santa-budget" className="key-input" type="text" value={budget} maxLength={80} onChange={(event) => setBudget(event.target.value)} placeholder="例：500 元" />
          </label>
          <label className="field-label" htmlFor="santa-date">活動日期／備註（選填）
            <input id="santa-date" className="key-input" type="text" value={date} maxLength={80} onChange={(event) => setDate(event.target.value)} placeholder="例：12/24 晚上" />
          </label>
        </div>
        <button className="button button-blue draw-button" type="button" onClick={handleGenerate}>產生專屬連結</button>
        {error && <p className="error-message" role="alert">{error}</p>}
        <p className="key-note">
          配對用 Web Crypto 安全亂數把名單排成一個圈：每人送給圈裡的下一位，不會抽到自己，也沒有兩人互送。名單與連結只留在你的瀏覽器。
        </p>
      </div>

      <div className="panel panel-tinted">
        <div className="panel-header">
          <h2>每人專屬連結</h2>
          <span className="panel-meta">{links.length > 0 ? `${links.length} 人 · 一條一人` : "尚未產生"}</span>
        </div>
        {links.length === 0 ? (
          <div className="result-stage">
            <div className="result-empty">
              <strong>產生後，一人一條連結</strong>
              把每個人的連結私下傳給本人（LINE、Messenger 都可以）；對方點開才會看到自己的送禮對象。
            </div>
          </div>
        ) : (
          <>
            <div className="santa-link-list">
              {links.map((link, index) => (
                <div className="santa-link-row" key={link.url} style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
                  <strong className="santa-link-name">{link.giver}</strong>
                  <input
                    className="santa-link-input"
                    type="text"
                    readOnly
                    value={link.url}
                    aria-label={`${link.giver} 的專屬連結`}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <button
                    className="button button-small button-secondary santa-copy-btn"
                    type="button"
                    onClick={() => void copyLink(link.url, link.key)}
                  >{copiedKey === link.key ? "已複製 ✓" : "複製連結"}</button>
                </div>
              ))}
            </div>
            <p className="key-note">
              一人一條，請私下傳給本人；不要貼在群組，別人才不會看到誰抽到誰。重新按「產生專屬連結」會得到全新配對，舊連結仍顯示舊配對，記得把新連結全部重發。
            </p>
          </>
        )}
      </div>
    </section>
  );
}
