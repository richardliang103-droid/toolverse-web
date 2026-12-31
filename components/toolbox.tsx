"use client";

import { useRef, useState, type PointerEvent } from "react";
import { CATEGORIES, type CategoryId } from "@/lib/tools";
import { BoxBack, BoxFront, ChartSheet, DeskMarks, Pencils, RaffleTicket, Scissors, Snapshot } from "./toolbox-art";

const objects = [
  { id: "text", shape: <Pencils /> },
  { id: "image", shape: <Snapshot /> },
  { id: "chart", shape: <ChartSheet /> },
  { id: "random", shape: <RaffleTicket /> },
  { id: "utility", shape: <Scissors /> },
] as const;

type ToolboxProps = {
  category: CategoryId | "all";
  onChoose: (id: CategoryId) => void;
};

// 命中區保持固定，避免文具抬起時游標反覆移入、移出。
// 在同一格內只更新傾角，游標移動不觸發 React 重繪。
export function Toolbox({ category, onChoose }: ToolboxProps) {
  const drawing = useRef<SVGSVGElement>(null);
  const reducedMotion = useRef<MediaQueryList | null>(null);
  const [preview, setPreview] = useState<CategoryId | null>(null);
  const label = CATEGORIES.find(({ id }) => id === (preview ?? category))?.label;

  function tilt(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse") return;
    reducedMotion.current ??= window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.current.matches) return;
    const button = event.currentTarget;
    const offset = event.nativeEvent.offsetX / button.clientWidth - 0.5;
    drawing.current?.style.setProperty("--lean", `${offset * 8}deg`);
  }

  return (
    <div className="toolbox" role="group" aria-label="點選文具篩選工具">
      <svg ref={drawing} aria-hidden="true" viewBox="0 0 560 340" fill="none" stroke="#212831" strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round">
        <BoxBack />
        {objects.map(({ id, shape }) => (
          <g key={id} className={`stationery${preview === id ? " lifted" : category === id ? " selected" : ""}`}>
            {shape}
          </g>
        ))}
        <BoxFront label={label} />
        <DeskMarks />
      </svg>
      <div className="toolbox-targets">
        {objects.map(({ id }) => (
          <button
            key={id}
            type="button"
            aria-label={`選擇${CATEGORIES.find((item) => item.id === id)?.label}工具`}
            aria-controls="tools"
            aria-pressed={category === id}
            onPointerEnter={(event) => { if (event.pointerType === "mouse") setPreview(id); }}
            onPointerMove={tilt}
            onPointerLeave={() => {
              setPreview(null);
              drawing.current?.style.removeProperty("--lean");
            }}
            onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) setPreview(id); }}
            // 連續點選時，上一個按鈕失焦會晚於游標進入下一個按鈕。
            onBlur={() => setPreview((current) => current === id ? null : current)}
            onClick={() => onChoose(id)}
          />
        ))}
      </div>
    </div>
  );
}
