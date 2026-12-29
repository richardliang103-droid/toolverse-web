"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

// Keep storage failures scoped to this tab and tool. Never put draft data
// in the notification, and never overwrite a key we could not read.
const unreadable = new Set<string>();
const failed = new Map<string, string>();
const listeners = new Set<() => void>();

function report(key: string, ok: boolean) {
  const path = window.location.pathname;
  if (ok ? !failed.delete(key) : failed.get(key) === path) return;
  if (!ok) failed.set(key, path);
  for (const notify of listeners) notify();
}

export const draftStorage = {
  getItem(key: string) {
    try {
      const value = window.localStorage.getItem(key);
      unreadable.delete(key);
      return value;
    } catch {
      unreadable.add(key);
      report(key, false);
      return null;
    }
  },
  setItem(key: string, value: string): boolean {
    if (unreadable.has(key)) return false;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      report(key, false);
      return false;
    }
    report(key, true);
    return true;
  },
  removeItem(key: string) {
    if (unreadable.has(key)) return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      report(key, false);
    }
  },
};

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
}

export function DraftWarning() {
  const path = usePathname();
  const unavailable = useSyncExternalStore(
    subscribe, () => Array.from(failed.values()).includes(path), () => false,
  );
  return unavailable ? (
    <p role="alert" className="page-shell error-message no-print">
      無法儲存本機草稿或偏好。仍可繼續操作，請在離開前下載或複製重要內容。
    </p>
  ) : null;
}
