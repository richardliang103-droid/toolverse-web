"use client";

import { draftStorage } from "@/components/draft-storage";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { decodeTextBytes, encodingLabel, type DetectedTextEncoding, type TextEncodingPreference } from "@/lib/text-encoding";
import { parseLeaderNames, parsePersonnelRoster, parseSeparationRules, personnelGroupsToCsv, personnelGroupsToText, resolveGroupCount, splitIntoGroups } from "@/lib/groups";
import type { GroupingMode, PersonnelMember } from "@/lib/groups";
import { RosterPicker } from "@/components/roster-picker";

const STORAGE_KEY = "toolverse:groups:v1";
const TONE_COUNT = 4;

type StoredState = {
  raw: string;
  dedupe: boolean;
  mode: GroupingMode;
  countValue: number;
  sizeValue: number;
  groups: PersonnelMember[][];
  separations: string;
  leaders: string;
  autoLeader: boolean;
  balanceDepartment: boolean;
  leaderIds: string[];
  locked: boolean[];
};

function positiveInt(value: unknown, fallback: number) {
  const parsed = Math.round(Number(value));
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
}

/** localStorage 可能被寫壞；逐欄驗證，避免整頁 render 掛掉。 */
function sanitizeStoredState(value: unknown): StoredState {
  const data = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const groups = Array.isArray(data.groups)
    ? data.groups
        .map((group, groupIndex) => (Array.isArray(group)
          ? group.map((member, memberIndex) => sanitizeStoredMember(member, groupIndex, memberIndex)).filter((member): member is PersonnelMember => Boolean(member))
          : []))
        .filter((group) => group.length > 0)
    : [];
  const memberIds = new Set(groups.flat().map((member) => member.id));
  const storedLocked = Array.isArray(data.locked) ? data.locked : [];
  return {
    raw: typeof data.raw === "string" ? data.raw : "",
    dedupe: data.dedupe !== false,
    mode: data.mode === "bySize" ? "bySize" : "byCount",
    countValue: positiveInt(data.countValue, 2),
    separations: typeof data.separations === "string" ? data.separations : "",
    sizeValue: positiveInt(data.sizeValue, 4),
    groups,
    leaders: typeof data.leaders === "string" ? data.leaders : "",
    autoLeader: data.autoLeader === true,
    balanceDepartment: data.balanceDepartment === true,
    leaderIds: Array.isArray(data.leaderIds)
      ? data.leaderIds.filter((id): id is string => typeof id === "string" && memberIds.has(id))
      : [],
    locked: groups.map((_, index) => storedLocked[index] === true),
  };
}

function sanitizeStoredMember(value: unknown, groupIndex: number, memberIndex: number): PersonnelMember | null {
  if (typeof value === "string" && value.trim()) {
    return { id: `legacy-${groupIndex}-${memberIndex}-${value}`, name: value.trim(), department: "", fields: [value.trim(), ""] };
  }
  if (typeof value !== "object" || value === null) return null;
  const data = value as Record<string, unknown>;
  const name = typeof data.name === "string" ? data.name.trim() : "";
  if (!name) return null;
  const fields = Array.isArray(data.fields) ? data.fields.filter((field): field is string => typeof field === "string").map((field) => field.trim()) : [name, ""];
  return {
    id: typeof data.id === "string" ? data.id : `member-${groupIndex}-${memberIndex}-${name}`,
    name,
    department: typeof data.department === "string" ? data.department.trim() : fields[1] ?? "",
    fields,
  };
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function RandomGroupsTool() {
  const fileRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [raw, setRaw] = useState("");
  const [dedupe, setDedupe] = useState(true);
  const [mode, setMode] = useState<GroupingMode>("byCount");
  const [countValue, setCountValue] = useState(2);
  const [sizeValue, setSizeValue] = useState(4);
  const [groups, setGroups] = useState<PersonnelMember[][]>([]);
  const [leaderIds, setLeaderIds] = useState<string[]>([]);
  const [locked, setLocked] = useState<boolean[]>([]);
  const [leadersRaw, setLeadersRaw] = useState("");
  const [autoLeader, setAutoLeader] = useState(false);
  const [balanceDepartment, setBalanceDepartment] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [shuffleRound, setShuffleRound] = useState(0);
  const [separations, setSeparations] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [projector, setProjector] = useState(false);
  const [encodingPreference, setEncodingPreference] = useState<TextEncodingPreference>("auto");
  const [detectedEncoding, setDetectedEncoding] = useState<DetectedTextEncoding | null>(null);

  useEffect(() => {
    try {
      const saved = draftStorage.getItem(STORAGE_KEY);
      if (saved) {
        const data = sanitizeStoredState(JSON.parse(saved));
        // 還原此裝置的名單需要一次性的 client hydration。
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setRaw(data.raw); setDedupe(data.dedupe); setMode(data.mode); setCountValue(data.countValue); setSizeValue(data.sizeValue); setGroups(data.groups); setSeparations(data.separations);
        setLeadersRaw(data.leaders); setAutoLeader(data.autoLeader); setBalanceDepartment(data.balanceDepartment); setLeaderIds(data.leaderIds); setLocked(data.locked);
      }
    } catch { draftStorage.removeItem(STORAGE_KEY); }

    setHydrated(true);
  }, []);

  // hydrated 之前不寫入，避免初始空狀態在還原完成前蓋掉既有資料。
  useEffect(() => {
    if (!hydrated) return;
    draftStorage.setItem(STORAGE_KEY, JSON.stringify({ raw, dedupe, mode, countValue, sizeValue, groups, separations, leaders: leadersRaw, autoLeader, balanceDepartment, leaderIds, locked }));
  }, [hydrated, raw, dedupe, mode, countValue, sizeValue, groups, separations, leadersRaw, autoLeader, balanceDepartment, leaderIds, locked]);

  // 投影模式：Esc 或離開全螢幕（工具列按鈕）都還原成一般檢視。
  useEffect(() => {
    if (!projector) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setProjector(false);
    }
    function onFullscreenChange() {
      if (!document.fullscreenElement) setProjector(false);
    }
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, [projector]);

  const roster = useMemo(() => parsePersonnelRoster(raw, dedupe), [raw, dedupe]);
  const members = roster.members;
  const currentValue = mode === "byCount" ? countValue : sizeValue;
  const expectedCount = resolveGroupCount(members.length, mode, currentValue);
  const hasDepartments = useMemo(() => members.some((member) => member.department), [members]);
  const leaderIdSet = useMemo(() => new Set(leaderIds), [leaderIds]);
  const lockedCount = groups.reduce((count, _, index) => count + (locked[index] ? 1 : 0), 0);

  function handleSplit() {
    setError(""); setCopied(false);
    try {
      // 用 Map<name, member> 只會留下同名者的最後一筆，另一位同名的人就悄悄
      // 不受任何「不同組」或組長指定約束。名單允許同名但不同列的人（部門不同，
      // 或關閉「移除重複名字」時逐字重複的名字），所以要把同一個名字底下的所有
      // 成員都收進來，規則才會涵蓋每一位符合名字的人，不會漏掉其中一位。
      const membersByName = new Map<string, PersonnelMember[]>();
      for (const member of members) {
        const list = membersByName.get(member.name);
        if (list) list.push(member); else membersByName.set(member.name, [member]);
      }
      const separationMembers = parseSeparationRules(separations, members.map((member) => member.name))
        .map((rule) => rule.flatMap((name) => membersByName.get(name) ?? []));
      const leaders: PersonnelMember[] = [];
      for (const name of parseLeaderNames(leadersRaw)) {
        const matches = membersByName.get(name);
        if (!matches) throw new Error(`組長「${name}」不在名單中 — 請確認名字，或先把名字加進名單`);
        if (matches.length > 1) throw new Error(`名單中有 ${matches.length} 位「${name}」，無法判定哪位要當組長 — 請用不同名字區分`);
        leaders.push(matches[0]);
      }
      // 鎖定的組沿用目前結果的成員（以名單最新內容更新部門等欄位），
      // 並記住該組的組長；名單已找不到的成員會被略過。
      const memberById = new Map(members.map((member) => [member.id, member] as const));
      const lockedGroups = groups.flatMap((groupMembers, index) => {
        if (!locked[index]) return [];
        const kept = groupMembers.flatMap((member) => memberById.get(member.id) ?? []);
        if (kept.length === 0) return [];
        const leaderKey = leaderIds.find((id) => kept.some((member) => member.id === id));
        return [{ index, members: kept, leaderKey }];
      });
      const result = splitIntoGroups(members, mode, currentValue, separationMembers, (member) => member.id, {
        leaders,
        lockedGroups,
        autoLeaders: autoLeader,
        balanceByKey: balanceDepartment ? (member) => member.department : undefined,
        labelOf: (member) => member.name,
      });
      if (!projector) resultsRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
      setGroups(result.groups);
      setLeaderIds(result.leaderKeys);
      setLocked(result.groups.map((_, index) => lockedGroups.some((entry) => entry.index === index)));
      setShuffleRound((round) => round + 1); // 換 key 讓進場動畫重新播放
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "分組時發生錯誤");
    }
  }

  function toggleLock(target: number) {
    setLocked((previous) => groups.map((_, index) => (index === target ? !previous[index] : Boolean(previous[index]))));
  }

  function enterProjector() {
    if (groups.length === 0) return;
    setProjector(true);
    const request = resultsRef.current?.requestFullscreen?.();
    if (request) void request.catch(() => undefined); // 瀏覽器拒絕全螢幕時仍以全視窗覆蓋層顯示
  }

  function exitProjector() {
    setProjector(false);
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
  }

  async function copyGroups() {
    try {
      await navigator.clipboard.writeText(personnelGroupsToText(groups, leaderIds));
      setCopied(true);
    } catch {
      setError("無法複製到剪貼簿，請手動選取結果複製");
    }
  }

  function downloadCsv() {
    downloadBlob(new Blob([personnelGroupsToCsv(groups, roster.headers, leaderIds)], { type: "text/csv;charset=utf-8" }), "toolverse-groups.csv");
  }

  function clearAll() {
    setRaw(""); setGroups([]); setLeaderIds([]); setLocked([]); setError(""); setCopied(false); setDetectedEncoding(null);
    exitProjector();
  }

  function onPickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setError("檔案超過 10 MB 上限"); return; }
    void file.arrayBuffer().then((buffer) => {
      const decoded = decodeTextBytes(new Uint8Array(buffer), encodingPreference);
      if (!decoded.text.trim()) throw new Error("檔案是空的，請選擇有人員資料的 CSV／TSV 檔案");
      setRaw(decoded.text);
      setDetectedEncoding(decoded.encoding);
      setError("");
    }).catch((caught) => setError(caught instanceof Error ? caught.message : "無法讀取人員名單檔案"));
  }

  const sizeSummary = useMemo(() => {
    if (expectedCount === 0 || members.length === 0) return "";
    const base = Math.floor(members.length / expectedCount);
    const larger = members.length % expectedCount;
    const range = larger === 0 ? `${base}` : `${base}–${base + 1}`;
    return `預計分成 ${expectedCount} 組，每組 ${range} 人`;
  }, [expectedCount, members.length]);

  return <section className="workspace groups-workspace page-shell" aria-label="隨機分組工具">
    <div className="panel">
      <div className="panel-header"><h2>人員名單與規則</h2><span className="panel-meta">共 {members.length} 人</span></div>
      <div className="groups-import-toolbar">
        <button className="button button-small button-secondary" type="button" onClick={() => fileRef.current?.click()}>開啟人員名單</button>
        <input ref={fileRef} className="file-input" type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" onChange={onPickFile} aria-label="選擇人員名單 CSV 檔案" />
        <label className="encoding-field" htmlFor="groups-encoding">檔案編碼
          <select id="groups-encoding" value={encodingPreference} onChange={(event) => setEncodingPreference(event.target.value as TextEncodingPreference)}>
            <option value="auto">自動辨識</option>
            <option value="utf-8">UTF-8</option>
            <option value="big5">Big5／ANSI 繁中</option>
            <option value="windows-1252">ANSI 西文</option>
          </select>
        </label>
      </div>
      <p className="groups-input-note">可直接貼上姓名，或開啟 CSV／TSV；欄名含「姓名」與「部門」即可保留欄位。下載一律附 UTF-8 BOM，Excel 開啟不易亂碼。{detectedEncoding && <span>本次讀取：{encodingLabel(detectedEncoding)}</span>}</p>
      <label className="sr-only" htmlFor="group-members">參加者名單，一行一位</label>
      <textarea id="group-members" className="participant-input participant-input-compact" value={raw} onChange={(event) => { setRaw(event.target.value); setDetectedEncoding(null); }} placeholder={'輸入或貼上姓名，或貼上 CSV／TSV\n例如：\n姓名,部門,員編\n小明,行銷,A001\n小美,工程,A002'} spellCheck={false} />
      <RosterPicker currentText={raw} onLoad={setRaw} /><div className="form-controls">
        <label className="check-row"><input type="checkbox" checked={dedupe} onChange={(event) => setDedupe(event.target.checked)} />移除重複名字</label>
      </div>
      <div className="flow-mode-toggle" role="group" aria-label="分組方式">
        <button type="button" className={`button button-small ${mode === "byCount" ? "button-blue" : "button-secondary"}`} aria-pressed={mode === "byCount"} onClick={() => setMode("byCount")}>分成幾組</button>
        <button type="button" className={`button button-small ${mode === "bySize" ? "button-blue" : "button-secondary"}`} aria-pressed={mode === "bySize"} onClick={() => setMode("bySize")}>每組幾人</button>
      </div>
      <div className="groups-value-row">
        <label className="number-field" htmlFor="group-value">{mode === "byCount" ? "組數" : "每組人數"}
          <input
            id="group-value"
            className="number-input"
            type="number"
            min="1"
            value={currentValue}
            onChange={(event) => {
              const next = positiveInt(event.target.value, 1);
              if (mode === "byCount") setCountValue(next); else setSizeValue(next);
            }}
          />
        </label>
        {sizeSummary && <span className="groups-forecast">{sizeSummary}</span>}
      </div>
      <label className="field-label groups-leaders" htmlFor="group-leaders">指定組長（選填，一行一個名字）
        <textarea id="group-leaders" className="participant-input groups-leaders-input" value={leadersRaw} onChange={(event) => setLeadersRaw(event.target.value)} placeholder={"每位各帶一組、彼此不同組，例如：\n小明\n小美"} spellCheck={false} />
      </label>
      <div className="groups-option-checks">
        <label className="check-row"><input type="checkbox" checked={autoLeader} onChange={(event) => setAutoLeader(event.target.checked)} />每組自動選一位組長（已指定的優先）</label>
        <label className={`check-row groups-dept-option${hasDepartments ? "" : " is-disabled"}`} title={hasDepartments ? undefined : "名單需要有「部門」欄位才能依部門平均分配"}>
          <input type="checkbox" checked={balanceDepartment && hasDepartments} disabled={!hasDepartments} onChange={(event) => setBalanceDepartment(event.target.checked)} />
          依部門平均分配{hasDepartments ? "（每組各部門人數盡量接近）" : "（名單需有部門欄位）"}
        </label>
      </div>
      <label className="field-label groups-separations" htmlFor="group-separations">不同組名單（選填）
        <textarea id="group-separations" className="participant-input groups-separations-input" value={separations} onChange={(event) => setSeparations(event.target.value)} placeholder={"一行一條規則，成員用逗號分隔\n例如：小明,小美（兩人會被分進不同組）"} spellCheck={false} />
      </label>
      <p className="key-note">使用 Web Crypto 安全隨機來源洗牌後輪流分配，各組人數最多差 1 人；名單只留在你的瀏覽器。</p>
    </div>
    <div ref={resultsRef} className={`panel panel-tinted${projector ? " groups-projector" : ""}`}>
      <div className="panel-header">
        <h2>{projector ? "分組結果（投影中）" : "分組結果"}</h2>
        <span className="panel-meta">{groups.length > 0 ? `${groups.length} 組${leaderIdSet.size > 0 ? ` · ${leaderIdSet.size} 位組長` : ""}` : "尚未分組"}</span>
      </div>
      {!projector && (
        <button className="button button-blue groups-split" type="button" onClick={handleSplit} disabled={!members.length}>
          {groups.length ? "重新分組" : "開始分組"}
        </button>
      )}
      {error && <p className="error-message" role="alert">{error}</p>}
      {projector && groups.length > 0 && (
        <div className="groups-projector-bar">
          <span>{groups.length} 組 · {groups.reduce((total, group) => total + group.length, 0)} 人</span>
          <div className="groups-projector-actions">
            <button className="button button-small button-blue" type="button" onClick={handleSplit}>重新分組</button>
            <button className="button button-small button-secondary" type="button" onClick={exitProjector}>離開投影（Esc）</button>
          </div>
        </div>
      )}
      {groups.length > 0
        ? <>
            {lockedCount > 0 && !projector && <p className="groups-lock-note">已鎖定 {lockedCount} 組 — 按「重新分組」只會重排未鎖定的組。</p>}
            <div className="groups-result-grid">
              {groups.map((group, index) => {
                const groupLocked = Boolean(locked[index]);
                return (
                  <article
                    className={`group-card group-card-tone-${index % TONE_COUNT}${groupLocked ? " group-card-locked" : ""}`}
                    key={`${shuffleRound}-${index}`}
                    style={{ "--card-index": Math.min(index, 6) } as React.CSSProperties}
                  >
                    <div className="group-card-head">
                      <h3>第 {index + 1} 組<span>{group.length} 人</span></h3>
                      <button
                        className="group-lock-btn"
                        type="button"
                        aria-pressed={groupLocked}
                        aria-label={`${groupLocked ? "解除鎖定" : "鎖定"}第 ${index + 1} 組`}
                        title={groupLocked ? "重新分組時保留這組成員" : "鎖定這組，重新分組時不動它"}
                        onClick={() => toggleLock(index)}
                      >{groupLocked ? "已鎖定" : "鎖定"}</button>
                    </div>
                    <ol>
                      {group.map((member, memberIndex) => {
                        const isLeader = leaderIdSet.has(member.id);
                        return (
                          <li
                            className={`animated-list-item group-member-row${isLeader ? " group-leader-row" : ""}`}
                            style={{ animationDelay: `${Math.min(index, 6) * 70 + 200 + Math.min(memberIndex, 8) * 65}ms` }}
                            key={member.id}
                          >
                            <span>{member.name}{isLeader && <b className="group-leader-tag">組長</b>}</span>
                            {member.department && <small>{member.department}</small>}
                          </li>
                        );
                      })}
                    </ol>
                  </article>
                );
              })}
            </div>
            {!projector && (
              <div className="result-actions">
                <button className="button button-small button-secondary" type="button" onClick={copyGroups}>{copied ? "已複製 ✓" : "複製結果"}</button>
                <button className="button button-small button-secondary" type="button" onClick={downloadCsv}>下載 CSV</button>
                <button className="button button-small button-secondary" type="button" onClick={enterProjector}>全螢幕投影</button>
                {lockedCount > 0 && <button className="button button-small button-secondary" type="button" onClick={() => setLocked([])}>解除全部鎖定</button>}
                <button className="button button-small button-secondary" type="button" onClick={clearAll}>清空</button>
              </div>
            )}
          </>
        : <div className="result-stage"><div className="result-empty"><strong>準備好分組了嗎？</strong>輸入名單、選好分組方式，按「開始分組」就會公平隨機分好。</div></div>}
    </div>
  </section>;
}
