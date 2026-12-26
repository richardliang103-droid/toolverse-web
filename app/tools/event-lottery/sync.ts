"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  createEmptyEventState,
  EVENT_LOTTERY_CHANNEL_NAME,
  EVENT_LOTTERY_STORAGE_KEY,
  sanitizeEventState,
  type LotteryEventState,
} from "@/lib/event-lottery";

/**
 * 控制台與舞台的分頁同步事件。抽出結果一律先在控制台用安全亂數確定並完整寫進
 * localStorage（含這一輪的揭曉時間表），這裡的訊息只是「請重新讀取狀態」的
 * 即時提示，不是唯一的真相來源——就算訊息遺失或分頁重新整理，接收端都能單靠
 * localStorage 目前的內容＋目前時間，算出正確畫面（見 lib/event-lottery.ts 的
 * resolveStageDisplay）。
 */
export type EventLotterySyncMessage =
  | { type: "STATE_UPDATED" }
  | { type: "PREPARE_PRIZE"; prizeId: string }
  | { type: "START_DRAW"; prizeId: string }
  | { type: "DRAW_RESULT"; prizeId: string }
  /** 舞台把這一輪（drawId）全部揭曉完畢後回報；控制台收到才確定解鎖下一輪，
   *  不是單純猜測動畫應該播完了。 */
  | { type: "DRAW_FINISHED"; drawId: string }
  | { type: "DRAW_ERROR"; message: string }
  | { type: "CLEAR_STAGE" }
  | { type: "DISQUALIFY_WINNER"; winnerId: string }
  | { type: "RESET_EVENT" }
  /** 控制台分頁被聚焦時（後台操作後忘了點回前台），把簡報筆／鍵盤按鍵轉送給
   *  舞台分頁執行；舞台仍是唯一執行抽選的地方，控制台只發訊號不動手。 */
  | { type: "STAGE_ADVANCE" }
  | { type: "STAGE_BACK" };

/** localStorage 可能被寫壞；讀取失敗一律退回空活動狀態，不讓頁面崩潰。 */
export function loadEventState(): LotteryEventState {
  if (typeof window === "undefined") return createEmptyEventState();
  try {
    const raw = window.localStorage.getItem(EVENT_LOTTERY_STORAGE_KEY);
    return raw ? sanitizeEventState(JSON.parse(raw)) : createEmptyEventState();
  } catch {
    return createEmptyEventState();
  }
}

// The channel is ephemeral. Keep only the last completed round (never names or commands).
const FINISHED_KEY = `${EVENT_LOTTERY_STORAGE_KEY}:finished`;
export function lastFinishedDraw(): string | null {
  try { return window.localStorage.getItem(FINISHED_KEY); } catch { return null; }
}

const EVENT_LOTTERY_LOCK_NAME = "toolverse:event-lottery:write";

/**
 * 讀取－修改－寫入 localStorage 這三步本身不是原子操作：兩個分頁都可能先
 * 各自讀到同一份舊資料，都通過自己的 revision 檢查後才動手寫入，後寫的一方
 * 會把先寫的一方（例如舞台剛抽出的得獎者）蓋掉。單一分頁內這三步之間雖然
 * 沒有 await、不會被同一份 JS 執行緒插隊，但跨分頁沒有 JS 語意保證兩個分頁
 * 的執行緒不會在這幾行之間交錯。用 Web Locks API 把整段讀改寫包起來，取得
 * 同一把鎖之前另一個分頁的讀改寫一定已經完整落地，才是真正跨分頁互斥；沒有
 * Web Locks 支援的瀏覽器（極少數舊版本）就直接執行，退回舊的（大幅縮小過
 * 但仍非嚴格原子）best-effort 行為，不因為缺乏這個 API 就整個功能不能用。
 */
export function withEventLotteryLock<T>(run: () => T): Promise<T> {
  if (typeof navigator === "undefined" || !navigator.locks) return Promise.resolve(run());
  return navigator.locks.request(EVENT_LOTTERY_LOCK_NAME, () => run());
}

/** 寫入失敗（例如 localStorage 容量不足）回傳 false，呼叫端負責顯示訊息，不拋例外。 */
export function saveEventState(state: LotteryEventState): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(EVENT_LOTTERY_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * 分頁同步：優先用 BroadcastChannel 即時廣播事件，並疊加 `storage` 事件
 * 當備援（BroadcastChannel 不支援或訊息遺失時，只要 localStorage 有變動，
 * 其他分頁至少會收到一次 STATE_UPDATED 而重新讀取）。只需同源、同瀏覽器的
 * 不同分頁或視窗之間同步。
 */
export function useEventLotterySync(onMessage: (message: EventLotterySyncMessage) => void) {
  const handlerRef = useRef(onMessage);
  useEffect(() => { handlerRef.current = onMessage; });
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(EVENT_LOTTERY_CHANNEL_NAME) : null;
    channelRef.current = channel;
    if (channel) {
      channel.onmessage = (event) => {
        const data = event.data as EventLotterySyncMessage;
        if (data && typeof data.type === "string") handlerRef.current(data);
      };
    }

    function onStorage(event: StorageEvent) {
      if (event.key === FINISHED_KEY && event.newValue && !channel) {
        handlerRef.current({ type: "DRAW_FINISHED", drawId: event.newValue });
      }
      if (event.key === EVENT_LOTTERY_STORAGE_KEY) handlerRef.current({ type: "STATE_UPDATED" });
    }
    function resume() {
      if (document.visibilityState === "visible") handlerRef.current({ type: "STATE_UPDATED" });
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) resume();
    }
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("storage", onStorage);

    return () => {
      channel?.close();
      channelRef.current = null;
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  // 穩定的函式身分：控制台的鍵盤轉送 effect 以 post 為依賴，若每次 render 都換
  // 一個新函式，會讓 effect 在揭曉倒數的 250ms tick 上反覆拆掉／重掛監聽器。
  const post = useCallback((message: EventLotterySyncMessage) => {
    if (message.type === "DRAW_FINISHED") {
      try { window.localStorage.setItem(FINISHED_KEY, message.drawId); }
      catch { /* Broadcast and the controller timeout still work when storage is full. */ }
    }
    channelRef.current?.postMessage(message);
  }, []);

  return post;
}
