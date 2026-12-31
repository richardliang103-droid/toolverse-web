"use client";

import { useRef, type MouseEvent, type PointerEvent } from "react";

function isBackdrop(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
}

export function useDialogDismiss() {
  const pressedBackdrop = useRef(false);

  return {
    onPointerDown(event: PointerEvent<HTMLDialogElement>) {
      pressedBackdrop.current = event.button === 0 && isBackdrop(event);
    },
    onClick(event: MouseEvent<HTMLDialogElement>) {
      // 跨過面板邊界反白文字時，click 也可能落在 dialog 上。按下和放開都在背景才關閉。
      const clickedBackdrop = pressedBackdrop.current && isBackdrop(event);
      pressedBackdrop.current = false;
      const link = event.target instanceof Element && event.target.closest('a[href]:not([download], [target="_blank"])');
      const navigating = link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
      if (clickedBackdrop || navigating) event.currentTarget.close();
    },
  };
}
