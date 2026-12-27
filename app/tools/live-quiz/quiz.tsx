"use client";
import { DraftWarning, draftStorage } from "@/components/draft-storage";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { buildXlsx, parseXlsx } from "@/lib/xlsx";

type Question = { text: string; options: string[]; correct: number; seconds: number };
type Row = { name: string; rank: number; score: number; hits: number };
type Room = {
  code: string;
  title: string;
  name: string | null;
  host: boolean;
  speed: boolean;
  phase: "lobby" | "open" | "result" | "done";
  idx: number;
  size: number;
  now: number;
  start: number;
  end: number;
  question: Pick<Question, "text" | "options"> | null;
  correct: number | null;
  choice: number | null;
  counts: number[] | null;
  total: number;
  received: number;
  board: Row[];
  rank: number | null;
  score: number | null;
  details?: [string, number, number, number][];
};
const sample: Question[] = [
  {
    text: "太陽系裡，哪一顆行星的體積最大？",
    options: ["火星", "土星", "木星", "海王星"],
    correct: 2,
    seconds: 15,
  },
  { text: "章魚有三顆心臟。", options: ["是", "否"], correct: 0, seconds: 10 },
  {
    text: "台灣第一座國家公園是哪一座？",
    options: ["玉山", "墾丁", "陽明山", "太魯閣"],
    correct: 1,
    seconds: 20,
  },
];
const chars = "ABCD";
const base = "/tools/live-quiz";
const saved = "toolverse:quiz:draft:1";
// Drafts can contain empty or duplicate answers mid-edit. Use strict
// validation only for import, practice and starting an actual game.
function isDraft(value: unknown): value is { title: string; deck: Question[]; speed: boolean; at?: number } {
  if (!value || typeof value !== "object") return false;
  const { title, speed, deck } = value as Record<string, unknown>;
  return typeof title === "string" && typeof speed === "boolean" &&
    Array.isArray(deck) && deck.length > 0 && deck.length <= 100 &&
    deck.every((q) => q && typeof q.text === "string" && Array.isArray(q.options) &&
      q.options.length >= 2 && q.options.length <= 4 &&
      q.options.every((o: unknown) => typeof o === "string") &&
      Number.isInteger(q.correct) && q.correct >= 0 && q.correct < q.options.length &&
      Number.isFinite(q.seconds));
}
function check(deck: Question[]) {
  if (deck.length < 1 || deck.length > 100) throw Error("請設定 1 至 100 題");
  deck.forEach(({ text, options, correct, seconds }, i) => {
    if (
      !text.trim() ||
      text.length > 240 ||
      options.length < 2 ||
      options.length > 4 ||
      options.some((o) => !o.trim() || o.length > 90) ||
      new Set(options.map((o) => o.trim())).size !== options.length ||
      !Number.isInteger(correct) ||
      correct < 0 ||
      correct >= options.length ||
      !Number.isInteger(seconds) ||
      seconds < 5 ||
      seconds > 120
    )
      throw Error("第 " + (i + 1) + " 題請填妥題目、不重複的選項、正解及 5～120 秒整數。");
  });
}
function download(name: string, rows: (string | number)[][]) {
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(buildXlsx({ name: "問答", rows }))], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
async function request(action: string, pin: string, payload: object = {}): Promise<Room> {
  const client = getSupabaseBrowserClient();
  if (!client) throw Error("連線服務尚未設定，請先使用單人試玩。");
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (!data.session) {
    const login = await client.auth.signInAnonymously();
    if (login.error) {
      const limited =
        login.error.status === 429 ||
        /rate[ _-]?limit/i.test(login.error.code ?? "") ||
        /rate[ _-]?limit|too many requests/i.test(login.error.message);
      throw Error(
        limited
          ? "目前同網路連線人數較多，請切換手機 4G/5G 或稍後再試"
          : "無法匿名登入，請確認網路或稍後再試。",
      );
    }
  }
  const { data: room, error: problem } = await client
    .rpc("live_quiz", { action, pin, payload })
    .abortSignal(AbortSignal.timeout(10000));
  if (problem)
    throw Error(
      problem.code === "PGRST202"
        ? "尚未安裝問答資料表，請先使用單人試玩。"
        : problem.code === "P0001"
          ? problem.message
          : "連線失敗，請稍後重試。",
    );
  return room as Room;
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "連線中斷，請重試";
}
function playUrl(code: string) {
  return location.origin + base + "?join=" + code;
}
function QR({ code }: { code: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let alive = true;
    void import("qrcode")
      .then((m) => m.default.toDataURL(playUrl(code), { width: 480, margin: 3 }))
      .then((s) => {
        if (alive) setSrc(s);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [code]);
  // Local QR data URLs cannot benefit from image optimization.
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="lq-qr" src={src} alt="掃碼進入房間" width={260} height={260} />
  ) : (
    <span>輸入房號加入</span>
  );
}
function Board({ rows, final = false, mine, total = rows.length }: {
  rows: Row[];
  final?: boolean;
  mine?: string | null;
  total?: number;
}) {
  const leaders = final ? rows : rows.slice(0, 5);
  return (
    <section className="lq-card lq-board" aria-label={final ? "最終成績" : "即時排名"}>
      <div className="lq-board-head">
        <small>{final ? "FINAL · 最終成績" : "TOP 5 · 即時排名"}</small>
        <span>{total} 人參賽</span>
      </div>
      {leaders.map((x, index) => (
        <div key={x.name} className="lq-row" data-self={x.name === mine} data-first={x.rank === 1}
          style={{ animationDelay: Math.min(index, 4) * 65 + "ms" }}>
          <b>{final && x.rank <= 3 ? ["🥇", "🥈", "🥉"][x.rank - 1] : "#" + x.rank}</b>
          <span>{x.name}{x.name === mine && <em>你</em>}</span>
          <strong>{x.score.toLocaleString()} 分</strong>
        </div>
      ))}
      {total > leaders.length && <p className="lq-note">顯示前 {leaders.length} 位，同分並列，按暱稱排序</p>}
    </section>
  );
}

// Mounted once per question. Polling the same result must not restart the reveal.
function Recap({ room: r, stage }: { room: Room; stage: boolean }) {
  const [ranking, setRanking] = useState(!stage);
  const auto = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!stage) return;
    const timer = setTimeout(() => setRanking(true), 3800);
    auto.current = timer;
    return () => clearTimeout(timer);
  }, [stage]);
  const correct = r.correct;
  if (correct === null || !r.question) return null;
  const verdict = r.choice === null ? "未作答" : r.choice === correct ? "答對了！" : "答錯了";
  const answers = (
    <div className="lq-distribution">
      {r.question.options.map((option, index) => {
        const votes = r.counts?.[index] ?? 0;
        return (
          <div key={index} data-correct={correct === index}>
            <i style={{ width: (100 * votes) / Math.max(1, r.received) + "%" }} />
            <b>{chars[index]}</b><span>{option}{index === r.choice && "（你的選擇）"}</span>
            <strong>{index === correct && "✓ "}{votes} 票</strong>
          </div>
        );
      })}
    </div>
  );
  return (
    <section className="lq-recap">
      <div className="lq-line">
        <small>QUESTION　{r.idx + 1} / {r.size}</small>
        <strong>{r.received} / {r.total} 人作答</strong>
      </div>
      {!stage && (
        <div className="lq-personal" aria-live="polite">
          <div>{verdict}<strong>第 {r.rank} 名</strong></div>
          <div>累計分數<strong>{r.score?.toLocaleString()} 分</strong></div>
        </div>
      )}
      <div className="lq-solution">
        <b>正解 {chars[correct]}</b><span>{r.question.options[correct]}</span>
      </div>
      {ranking ? (
        <Board rows={r.board} mine={r.name} total={r.total} />
      ) : (
        <><h2 className="lq-question">{r.question.text}</h2>{answers}</>
      )}
      {stage ? (
        <button className="lq-review" onClick={() => {
          if (auto.current) clearTimeout(auto.current);
          setRanking(!ranking);
        }}>
          {ranking ? "查看答題分布" : "查看即時排名"}
        </button>
      ) : (
        <details><summary>查看題目與答題分布</summary><h2>{r.question.text}</h2>{answers}</details>
      )}
    </section>
  );
}
function practice(
  deck: Question[],
  title: string,
  speed: boolean,
  prior?: Room,
  choice: number | null = null,
): Room {
  const idx = prior ? prior.idx + (prior.phase === "result" ? 1 : 0) : 0;
  if (prior && idx === deck.length) return { ...prior, phase: "done" };
  const q = deck[idx],
    now = Date.now(),
    shown = prior?.phase === "open",
    start = shown ? prior.start : now;
  const hit = shown && choice === q.correct && now < prior.end;
  const score =
    (prior?.score ?? 0) +
    (hit ? (speed ? 1000 - Math.round((500 * (now - start)) / (q.seconds * 1000)) : 1000) : 0);
  return {
    code: "",
    name: "自己",
    title,
    speed,
    host: false,
    phase: shown ? "result" : "open",
    now,
    start,
    end: start + q.seconds * 1000,
    idx,
    size: deck.length,
    question: q,
    choice,
    correct: shown ? q.correct : null,
    counts: shown ? q.options.map((_, i) => Number(choice === i)) : null,
    total: 1,
    received: choice === null ? 0 : 1,
    rank: 1,
    score,
    board: [{ name: "自己", score, rank: 1, hits: (prior?.board[0]?.hits ?? 0) + Number(hit) }],
  };
}

export default function Quiz() {
  const [title, setTitle] = useState("週末知識挑戰"),
    [deck, setDeck] = useState(sample),
    [at, setAt] = useState(0),
    [speed, setSpeed] = useState(false);
  const [pin, setPin] = useState(""),
    [name, setName] = useState(""),
    [room, setRoom] = useState<Room | null>(null),
    [entry, setEntry] = useState<"home" | "join" | "host" | "stage">("home");
  const stage = entry === "stage";
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [offline, setOffline] = useState(false),
    [now, setNow] = useState(0),
    [ready, setReady] = useState(false);
  const serial = useRef(0),
    offset = useRef(0),
    pending = useRef(false);
  const q = deck[at];
  function patch(part: Partial<Question>) {
    setDeck(deck.map((x, i) => (i === at ? { ...x, ...part } : x)));
  }
  function apply(r: Room, before: number) {
    offset.current = r.now - (before + Date.now()) / 2;
    setNow(Date.now() + offset.current);
    setOffline(false);
    setRoom(r);
  }
  useEffect(() => {
    let alive = true;
    async function init() {
      const params = new URLSearchParams(location.search);
      const mode = params.has("join") ? "join" : params.has("stage") ? "stage" : params.has("host") ? "host" : "home";
      const code = mode === "home" ? "" : params.get(mode) ?? "";
      setEntry(mode);
      setPin(code);
      if (mode === "home") {
        try {
          const draft = JSON.parse(draftStorage.getItem(saved) || "null");
          if (isDraft(draft)) {
            const index = draft.at ?? 0;
            if (Number.isInteger(index) && index >= 0 && index < draft.deck.length) setAt(index);
            setDeck(draft.deck);
            setTitle(draft.title);
            setSpeed(draft.speed);
          }
        } catch {}
      }
      if (/^\d{6}$/.test(code)) {
        try {
          const before = Date.now();
          const r = await request("read", code);
          if (alive) {
            if (mode === "join" && r.host) throw Error("請用另一支手機或不同瀏覽器參賽");
            if (mode !== "join" && !r.host) throw Error("請掃描活動 QR Code 參加問答。");
            apply(r, before);
          }
        } catch (e) {
          if (alive && (mode !== "join" || message(e) !== "請先加入房間")) setNotice(message(e));
        }
      }
      if (alive) setReady(true);
    }
    void init();
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!ready || room || entry !== "home") return;
    draftStorage.setItem(saved, JSON.stringify({ title, deck, speed, at }));
  }, [title, deck, speed, at, ready, room, entry]);
  const code = room?.code,
    phase = room?.phase,
    host = room?.host;
  useEffect(() => {
    if (!code || phase === "done") return;
    let stopped = false,
      timer: ReturnType<typeof setTimeout>,
      reading = false;
    function schedule() {
      clearTimeout(timer);
      if (stopped) return;
      const playerDelay = phase === "result" ? 3200 + Math.random() * 1200 : 1800 + Math.random() * 800;
      timer = setTimeout(poll, document.hidden ? 7000 : host ? 850 : playerDelay);
    }
    async function poll() {
      if (stopped || reading) return;
      if (pending.current) {
        schedule();
        return;
      }
      const id = serial.current,
        before = Date.now();
      reading = true;
      try {
        const r = await request("read", code!);
        if (!stopped && serial.current === id) apply(r, before);
      } catch (e) {
        if (!stopped && serial.current === id) {
          if (["房間不存在或已到期", "請先加入房間"].includes(message(e))) {
            setNotice(message(e));
            setRoom(null);
          } else setOffline(true);
        }
      } finally {
        reading = false;
        schedule();
      }
    }
    function wake() {
      if (!document.hidden) void poll();
    }
    schedule();
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [code, phase, host]);
  useEffect(() => {
    if (phase !== "open") return;
    const timer = setInterval(() => setNow(Date.now() + offset.current), 150);
    return () => clearInterval(timer);
  }, [phase]);
  useEffect(() => {
    if (!room || room.code || room.phase !== "open") return;
    const timer = setTimeout(
      () => setRoom(practice(deck, title, speed, room)),
      Math.max(0, room.end - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [room, deck, title, speed]);

  async function run(action: string, choice?: number) {
    if (pending.current) return;
    pending.current = true;
    serial.current++;
    setBusy(true);
    setNotice("");
    try {
      if (action === "create" || action === "solo") {
        check(deck);
        if (!title.trim()) throw Error("請輸入活動名稱");
      }
      if (action === "solo" || room?.code === "") {
        offset.current = 0;
        setNow(Date.now());
        setRoom(practice(deck, title, speed, room ?? undefined, choice));
        return;
      }
      const before = Date.now();
      const result = await request(
        action,
        room?.code || pin,
        action === "create"
          ? { title, deck, speed }
          : action === "join"
            ? { name }
            : { idx: room?.idx, choice },
      );
      if (action === "export") {
        download("問答成績-" + result.code, [
          ["排名", "暱稱", "分數", "答對題數"],
          ...result.board.map((x) => [x.rank, x.name, x.score, x.hits]),
          [],
          ["暱稱", "題號", "作答", "得分"],
          ...(result.details ?? []).map(([n, i, c, p]) => [n, i, chars[c], p]),
        ]);
        return;
      }
      if (!room) {
        setEntry(result.host ? "host" : "join");
        history.replaceState(null, "", base + (result.host ? "?host=" : "?join=") + result.code);
      }
      apply(result, before);
    } catch (e) {
      setNotice(message(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function upload(file: File) {
    try {
      if (file.size > 1024 * 1024) throw Error("題庫檔案不可超過 1 MB");
      const rows = parseXlsx(new Uint8Array(await file.arrayBuffer()));
      if (rows[0]?.[0] !== "題目") throw Error("請使用下載的 Excel 題庫格式");
      const next = rows
        .slice(1)
        .filter((row) => row.some(Boolean))
        .map((row) => {
          const options = Array.from({ length: 4 }, (_, i) => String(row[i + 1] ?? "").trim());
          while (options.length && !options.at(-1)) options.pop();
          return {
            text: (row[0] || "").trim(),
            options,
            correct: ["A", "B", "C", "D"].indexOf((row[5] || "").trim().toUpperCase()),
            seconds: Number(row[6]),
          };
        });
      check(next);
      setDeck(next);
      setAt(0);
      setNotice("");
    } catch (e) {
      setNotice(message(e));
    }
  }
  const feedback = (
    <>
      {notice && <p role="alert">{notice}</p>}
      {offline && <p role="status">連線中斷，正在重連。未顯示「已送出」時請重試。</p>}
    </>
  );
  if (!ready) return <main className="lq">連線準備中…</main>;
  if (!room && (entry === "stage" || entry === "host"))
    return (
      <main className="lq">
        <div className="lq-wrap">
          <h1>無法開啟此場次</h1>
          <p>主持與投影請使用建立房間的瀏覽器。參加者請掃描活動 QR Code。</p>
          {feedback}
          <button onClick={() => location.reload()}>重新連線</button>
        </div>
      </main>
    );
  if (!room)
    return (
      <main className="lq">
        <div className="lq-wrap">
          <nav>
            {entry === "home" && <Link href="/">← ToolVerse</Link>}
            <small>LIVE QUIZ　／　BETA</small>
          </nav>
          <h1>
            現場互動問答<span>.</span>
          </h1>
          <section className="lq-card lq-join">
            <h2>加入遊戲</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run("join");
              }}
            >
              <input
                placeholder="6 位房號"
                aria-label="房號"
                inputMode="numeric"
                required
                pattern="[0-9]{6}"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <input
                aria-label="暱稱"
                placeholder="你的暱稱"
                maxLength={16}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <button disabled={busy} className="lq-primary">
                加入房間
              </button>
            </form>
            <p>建議優先使用個人手機 4G/5G，共用 Wi-Fi 可能觸發登入限流。</p>
            <p>免註冊。暱稱、題庫與成績會儲存在 Supabase，請勿填寫敏感資料。房間有效 6 小時。</p>
          </section>
          {feedback}
          {entry === "home" && (
            <>
              <DraftWarning />
              <div className="lq-line">
                <h2>主持人題庫</h2>
                <small>{deck.length} QUESTIONS</small>
              </div>
              <section className="lq-card">
                <div className="lq-line">
                  <input
                    aria-label="活動名稱"
                    value={title}
                    maxLength={48}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                  <select
                    aria-label="計分模式"
                    value={speed ? "speed" : "fixed"}
                    onChange={(e) => setSpeed(e.target.value === "speed")}
                  >
                    <option value="fixed">固定計分 · 答對 1000</option>
                    <option value="speed">競速 · 500～1000</option>
                  </select>
                </div>
                <div className="lq-tabs">
                  {deck.map((_, i) => (
                    <button key={i} aria-pressed={at === i} onClick={() => setAt(i)}>
                      {i + 1}
                    </button>
                  ))}
                  <button
                    disabled={deck.length >= 100}
                    onClick={() => {
                      setDeck([...deck, { text: "", options: ["", ""], correct: 0, seconds: 20 }]);
                      setAt(deck.length);
                    }}
                  >
                    ＋ 新題
                  </button>
                </div>
                <textarea
                  placeholder="輸入題目"
                  aria-label="題目"
                  maxLength={240}
                  value={q.text}
                  onChange={(e) => patch({ text: e.target.value })}
                />
                <div className="lq-grid">
                  {q.options.map((o, i) => (
                    <label className="lq-opt" key={i}>
                      <input
                        type="radio"
                        name={"correct-" + at}
                        checked={q.correct === i}
                        aria-label={chars[i] + " 設為正解"}
                        onChange={() => patch({ correct: i })}
                      />
                      {chars[i]}
                      <input
                        aria-label={"選項 " + chars[i]}
                        maxLength={90}
                        value={o}
                        onChange={(e) =>
                          patch({ options: q.options.map((x, j) => (i === j ? e.target.value : x)) })
                        }
                      />
                    </label>
                  ))}
                </div>
                <p>勾選正確答案。是非題保留兩個選項即可。</p>
                <div className="lq-tabs">
                  <label>
                    秒數{" "}
                    <input
                      aria-label="秒數"
                      type="number"
                      min={5}
                      max={120}
                      value={q.seconds || ""}
                      onChange={(e) => patch({ seconds: Number(e.target.value) })}
                    />
                  </label>
                  <button
                    disabled={q.options.length === 4}
                    onClick={() => patch({ options: [...q.options, ""] })}
                  >
                    ＋ 選項
                  </button>
                  <button
                    disabled={q.options.length === 2}
                    onClick={() =>
                      patch({
                        options: q.options.slice(0, -1),
                        correct: Math.min(q.correct, q.options.length - 2),
                      })
                    }
                  >
                    － 選項
                  </button>
                  <button
                    disabled={deck.length === 1}
                    onClick={() => {
                      setDeck(deck.filter((_, i) => i !== at));
                      setAt(Math.max(0, at - 1));
                    }}
                  >
                    刪除此題
                  </button>
                </div>
              </section>
              <div className="lq-tabs">
                <button
                  onClick={() =>
                    download("互動題庫", [
                      ["題目", "A", "B", "C", "D", "正解", "秒數"],
                      ...deck.map((x) => [
                        x.text,
                        ...Array.from({ length: 4 }, (_, i) => x.options[i] || ""),
                        chars[x.correct],
                        x.seconds,
                      ]),
                    ])
                  }
                >
                  下載 Excel 題庫
                </button>
                <label className="lq-file">
                  匯入 Excel
                  <input
                    type="file"
                    accept=".xlsx"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void upload(file);
                      e.target.value = "";
                    }}
                  />
                </label>
                <button disabled={busy} onClick={() => run("solo")}>
                  單人試玩
                </button>
                <button className="lq-primary" disabled={busy} onClick={() => run("create")}>
                  建立房間 →
                </button>
              </div>
              <p>未填完的題目也會在此瀏覽器暫存。匯入會取代目前題庫，請先下載備份。單人試玩不需雲端連線。</p>
            </>
          )}
        </div>
      </main>
    );
  return <Round room={room} now={now} stage={stage} busy={busy} run={run} feedback={feedback} />;
}
function Podium({ room: r }: { room: Room }) {
  const top3 = r.board.filter((x) => x.rank <= 3 && x.score > 0);
  if (!top3.length) return null;
  const groups =
    top3.length <= 6
      ? top3.map((row) => [row])
      : [1, 2, 3].map((rank) => top3.filter((x) => x.rank === rank)).filter((rows) => rows.length);
  return (
    <div className="lq-podium" data-compact={groups.length > 3}>
      {groups.map((rows) => {
        const first = rows[0];
        return (
          <section className="lq-card" key={first.name} data-rank={first.rank}>
            <b>#{first.rank}</b>
            <h2>{rows.slice(0, 3).map((x) => x.name).join("、")}</h2>
            {rows.length > 1 && (
              <p>{rows.length > 3 ? "等" : ""}共 {rows.length} 位並列第 {first.rank} 名</p>
            )}
            {first.score} 分
          </section>
        );
      })}
    </div>
  );
}

function Round({
  room: r,
  now,
  stage,
  busy,
  run,
  feedback,
}: {
  room: Room;
  now: number;
  stage: boolean;
  busy: boolean;
  run: (action: string, choice?: number) => Promise<void>;
  feedback: React.ReactNode;
}) {
  const solo = !r.code,
    operator = r.host && !stage,
    canPlay = !r.host,
    result = r.phase === "result",
    done = r.phase === "done";
  const left = Math.max(0, Math.ceil((r.end - now) / 1000)),
    wait = Math.ceil((r.start - now) / 1000);
  const control = operator || solo;
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [r.idx, r.phase]);
  return (
    <main className={"lq" + (stage ? " lq-stage" : "")}>
      <div className="lq-wrap">
        <nav>
          <strong>{r.title}</strong>
          <small>{solo ? "單人試玩" : r.host ? "房號 " + r.code : r.name}</small>
          {stage && (
            <button
              className="lq-full"
              onClick={() => void document.documentElement.requestFullscreen().catch(() => {})}
            >
              全螢幕
            </button>
          )}
          {operator && (
            <a target="_blank" rel="noopener" href={base + "?stage=" + r.code}>
              開啟投影舞台 ↗
            </a>
          )}
          {solo && <a href={base}>結束試玩</a>}
        </nav>
        {feedback}
        {r.phase === "lobby" ? (
          <section className="lq-wait">
            {r.host ? (
              <>
                <div>
                  <small>SCAN TO JOIN　／　{r.size} 題</small>
                  <h1>
                    掃碼加入<span>.</span>
                  </h1>
                  <div className="lq-pin">{r.code}</div>
                  <p>{r.total} / 100 人已加入</p>
                  {operator && (
                    <div className="lq-tabs">
                      <button
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(playUrl(r.code));
                            setCopied(true);
                          } catch {
                            window.prompt("複製連結", playUrl(r.code));
                          }
                        }}
                      >
                        {copied ? "已複製" : "複製邀請連結"}
                      </button>
                      <button className="lq-primary" disabled={busy || !r.total} onClick={() => run("next")}>
                        開始遊戲 →
                      </button>
                    </div>
                  )}
                </div>
                <QR code={r.code} />
                <div className="lq-names">
                  {r.board.map((x) => (
                    <span key={x.name}>{x.name}</span>
                  ))}
                </div>
              </>
            ) : (
              <div>
                <small>已加入 · {r.code}</small>
                <h1>{r.name}，準備好了嗎？</h1>
                <p>等待主持人開始，請保持此頁開啟。</p>
              </div>
            )}
          </section>
        ) : done ? (
          <>
            <small>GAME OVER　／　{r.idx + 1} 題</small>
            <h1>
              {r.board[0]?.score > 0 ? "恭喜優勝者" : "挑戰完成"}
              <span>!</span>
            </h1>
            {canPlay && (
              <h2>
                第 {r.rank} 名 · {r.score} 分
              </h2>
            )}
            {stage && <Podium room={r} />}
            {!stage && (
              <>
                <Board rows={r.board} final mine={r.name} total={r.total} />
                {operator && (
                  <button disabled={busy} onClick={() => run("export")}>
                    下載成績 Excel
                  </button>
                )}
                {control ? <a href={base}>回到問答首頁</a> : <p>感謝參加！可以關閉此頁面了。</p>}
              </>
            )}
          </>
        ) : result && !control ? (
          <Recap key={r.idx} room={r} stage={stage} />
        ) : (
          <div key={r.idx} className="lq-round">
            <div className="lq-line">
              <small>
                QUESTION　{r.idx + 1} / {r.size}　·　{r.speed ? "競速" : "固定計分"}
              </small>
              <strong role="timer" data-urgent={!result && wait <= 0 && left <= 5}>
                {result ? "正解公布" : wait > 0 ? "倒數 " + wait : left ? left + " 秒" : "收題中"}
              </strong>
            </div>
            {!result && (
              <progress max={r.end - r.start} value={Math.max(0, Math.min(r.end - r.start, r.end - now))} />
            )}
            {r.host && (
              <p>
                {r.received} / {r.total} 人作答
              </p>
            )}
            {!result && wait > 0 ? (
              <h1>
                準備作答<span key={wait} className="lq-count"> {wait}</span>
              </h1>
            ) : (
              <>
                <h2 className="lq-question">{r.question?.text}</h2>
                <div className="lq-grid">
                  {r.question?.options.map((o, i) => (
                    <button
                      key={i}
                      className="lq-answer"
                      data-right={result && i === r.correct}
                      aria-pressed={r.choice === i}
                      disabled={!canPlay || result || !left || busy || r.choice !== null}
                      onClick={() => run("answer", i)}
                    >
                      <b>{chars[i]}</b>
                      <span>{o}</span>
                      {result && (
                        <strong>
                          {r.correct === i ? "✓ " : ""}
                          {r.counts?.[i]} 票
                        </strong>
                      )}
                      {result && (
                        <i style={{ width: (100 * (r.counts?.[i] ?? 0)) / Math.max(1, r.received) + "%" }} />
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}
            {canPlay && (
              <h2 aria-live="polite">
                {result
                  ? (r.choice === null ? "未作答" : r.choice === r.correct ? "答對了！" : "答錯了") +
                    " · 累計 " +
                    r.score +
                    " 分 · 第 " +
                    r.rank +
                    " 名"
                  : r.choice !== null
                    ? "已送出 " + chars[r.choice] + "，等待公布"
                    : busy
                      ? "傳送中…"
                      : ""}
              </h2>
            )}
            {control && (
              <div className="lq-tabs">
                {result ? (
                  <>
                    {r.idx + 1 < r.size && (
                      <button className="lq-primary" disabled={busy} onClick={() => run("next")}>
                        下一題 →
                      </button>
                    )}
                    {(operator || r.idx + 1 === r.size) && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (solo || r.idx + 1 === r.size || confirm("提前結束剩餘題目？"))
                            void run("finish");
                        }}
                      >
                        結算成績
                      </button>
                    )}
                  </>
                ) : (
                  operator && (
                    <button disabled={busy || wait > 0 || !left} onClick={() => run("close")}>
                      提前收題
                    </button>
                  )
                )}
              </div>
            )}
            {result && <Board rows={r.board} />}
          </div>
        )}
      </div>
    </main>
  );
}
