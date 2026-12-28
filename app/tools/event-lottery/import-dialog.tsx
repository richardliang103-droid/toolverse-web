"use client";

import { useRef, useState, type ReactNode } from "react";

export function useImportDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(upload: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await upload();
    } finally {
      setBusy(false);
    }
  }
  return { ref, error, setError, busy, run };
}

export function ImportDialog({ dialog, subject, children }: {
  dialog: ReturnType<typeof useImportDialog>;
  subject: string;
  children: ReactNode;
}) {
  const { ref, error, busy } = dialog;
  return (
    <>
      <button type="button" className="button button-small button-secondary" aria-haspopup="dialog"
        onClick={() => { dialog.setError(""); ref.current?.showModal(); }}>
        CSV／Excel 匯入
      </button>
      <dialog ref={ref} className="event-import" aria-label={subject + " CSV／Excel 匯入"}
        onCancel={(event) => { if (busy) event.preventDefault(); }}>
        <div className="event-import-heading">
          <h3>{subject} CSV／Excel 匯入</h3>
          <button type="button" className="button button-small button-secondary" disabled={busy} onClick={() => ref.current?.close()}>關閉</button>
        </div>
        <fieldset disabled={busy} className="event-import-fields">{children}</fieldset>
        {busy && <p role="status">讀取中…</p>}
        {error && <p role="alert" className="error-message">{error}</p>}
      </dialog>
    </>
  );
}
