import { useRef } from "react";

type Props = { right?: boolean; width: number; onResize: (width: number) => void };

export default function SidebarGrip({ right, width, onResize }: Props) {
  const sign = right ? -1 : 1;
  const start = useRef(0);
  const clamp = (value: number) => Math.round(Math.min(360, Math.max(176, value)));
  const target = (x: number) => clamp(width + sign * (x - start.current));

  // Preview with a guide. Commit one native layout and settings write on release.
  return (
    <div
      role="separator"
      aria-label="Resize tabs"
      aria-orientation="vertical"
      aria-valuemin={176}
      aria-valuemax={360}
      aria-valuenow={width}
      tabIndex={0}
      style={right ? {left:-4} : {right:-4}}
      className="absolute inset-y-0 z-20 w-2 touch-none cursor-col-resize data-[width]:bg-indigo-500 data-[width]:after:absolute data-[width]:after:top-2 data-[width]:after:right-3 data-[width]:after:rounded data-[width]:after:bg-indigo-600 data-[width]:after:px-2 data-[width]:after:text-xs data-[width]:after:text-white data-[width]:after:content-[attr(data-width)] hover:bg-indigo-500/40 focus-visible:bg-indigo-500/40"
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        onResize(clamp(width + sign * (event.key === "ArrowLeft" ? -8 : 8)));
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        start.current = event.clientX;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const grip = event.currentTarget;
        if (!grip.hasPointerCapture(event.pointerId)) return;
        const next = target(event.clientX);
        grip.style.transform = `translateX(${(next - width) * sign}px)`;
        grip.dataset.width = `${next}px`;
      }}
      onPointerUp={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) onResize(target(event.clientX));
      }}
      onLostPointerCapture={(event) => {
        event.currentTarget.style.transform = "";
        delete event.currentTarget.dataset.width;
      }}
    />
  );
}
