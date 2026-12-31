"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/icon";

type DirectoryDialogProps = {
  title: string;
  trigger: ReactNode;
  className: string;
  children: ReactNode;
  onFiles?: (files: FileList) => void;
};

export function DirectoryDialog({ title, trigger, className, children, onFiles }: DirectoryDialogProps) {
  const titleId = useId();
  const panel = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const open = useCallback((focusInput: boolean) => {
    if (!panel.current?.open) panel.current?.showModal();
    if (focusInput) content.current?.querySelector("textarea")?.focus({ preventScroll: true });
    content.current?.scrollTo(0, 0);
  }, []);

  // 首頁任一處都能放檔案。對話框內的拖放區若已接手，避免重複分析。
  useEffect(() => {
    if (!onFiles) return;
    function onDragOver(event: DragEvent) {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      if (!document.querySelector("dialog[open]")) setDragging(true);
    }
    function onDragLeave(event: DragEvent) {
      if (!event.relatedTarget) setDragging(false);
    }
    function onDrop(event: DragEvent) {
      setDragging(false);
      if (event.defaultPrevented || !event.dataTransfer?.files.length) return;
      event.preventDefault();
      const current = document.querySelector("dialog[open]");
      if (current && current !== panel.current) return;
      open(false);
      onFiles?.(event.dataTransfer.files);
    }
    document.addEventListener("dragover", onDragOver);
    document.addEventListener("dragleave", onDragLeave);
    document.addEventListener("drop", onDrop);
    return () => {
      document.removeEventListener("dragover", onDragOver);
      document.removeEventListener("dragleave", onDragLeave);
      document.removeEventListener("drop", onDrop);
    };
  }, [onFiles, open]);

  return (
    <>
      <button
        className={`${className}-trigger`}
        type="button"
        aria-haspopup="dialog"
        onClick={() => open(true)}
      >
        {dragging ? "放開檔案，幫我找工具" : trigger}
      </button>
      <dialog
        ref={panel}
        className={`directory-dialog ${className}-dialog`}
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === panel.current || (event.target instanceof Element && event.target.closest("a"))) {
            panel.current?.close();
          }
        }}
      >
        <div className="directory-dialog-header">
          <h2 id={titleId}>{title}</h2>
          <button className="dialog-close" type="button" aria-label="關閉" onClick={() => panel.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <div ref={content} className="directory-dialog-body">{children}</div>
      </dialog>
    </>
  );
}
