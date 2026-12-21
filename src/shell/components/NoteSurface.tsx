import { useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent } from "react";
import type { useBrowser } from "../useBrowser";
import { useToolRect } from "./useToolRect";

type Box = { left: number; top: number; width: number; height: number };
const edges = ["n", "e", "s", "w", "nw", "ne", "sw", "se"];
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function adjust(box: Box, edge: string, dx: number, dy: number, area: Box): Box {
  const right = area.left + area.width, bottom = area.top + area.height;
  if (!edge) return { ...box, left: clamp(box.left + dx, area.left, right - box.width),
    top: clamp(box.top + dy, area.top, bottom - box.height) };
  const w = Math.min(310, area.width), h = Math.min(240, area.height);
  const x = box.left + box.width, y = box.top + box.height;
  const left = edge.includes("w") ? clamp(box.left + dx, area.left, x - w) : box.left;
  const top = edge.includes("n") ? clamp(box.top + dy, area.top, y - h) : box.top;
  return { left, top, width: (edge.includes("e") ? clamp(x + dx, left + w, right) : x) - left,
    height: (edge.includes("s") ? clamp(y + dy, top + h, bottom) : y) - top };
}

export default function NoteSurface({ browser, children, pageId }: {
  browser: ReturnType<typeof useBrowser>; children: ReactNode; pageId: number | string;
}) {
  const { notesView, vertical, settingsOpen, headerHeight, sidebarWidth } = browser;
  const floating = notesView === "preview";
  const ref = useToolRect<HTMLElement>(false, !browser.notesWidth,
    [notesView, headerHeight, sidebarWidth, pageId, vertical].join(":"));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [saved, setSaved] = useState<Box>();
  const [small, minimize] = useState(false);
  const [large, maximize] = useState(false);
  const drag = useRef<{ x: number; y: number; box: Box; edge: string; id: number } | undefined>(undefined);
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!floating || !parent) return;
    const measure = () => setSize({ width: parent.clientWidth, height: parent.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [floating]);
  useLayoutEffect(() => { if (browser.newNote) minimize(false); }, [browser.newNote]);
  const top = settingsOpen ? 40 : headerHeight;
  const gap = vertical && !settingsOpen ? 8 : 0;
  const area = { left: 8, top: top + 8, width: Math.max(0, size.width - 16), height: Math.max(0, size.height - top - 16) };
  const width = Math.min(area.width, saved?.width ?? 410);
  const height = Math.min(area.height, saved?.height ?? 640);
  const normal = adjust({ width, height, left: saved?.left ?? size.width - width - 10,
    top: saved?.top ?? area.top + (area.height - height) / 2 }, "", 0, 0, area);
  const box = small ? { ...normal, width: Math.min(width, 220), height: 36 } : large ? area : normal;
  function start(event: PointerEvent<HTMLElement>, edge = "") {
    if (event.button !== 0 || (large && !small) || (event.target as Element).closest("button")) return;
    if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { edge, x: event.clientX, y: event.clientY, box: normal, id: event.pointerId };
  }
  function stop() { drag.current = undefined; }
  const toggle = () => { maximize(!large); minimize(false); };
  return <aside aria-label="Notes panel" ref={ref} className="note-surface" data-mode={notesView}
    style={floating ? box : { top, left: 0, bottom: gap, right: browser.notesWidth ? undefined : gap }}
    onPointerMove={event => {
      const d = drag.current;
      if (d && d.id === event.pointerId) setSaved(adjust(d.box, d.edge, event.clientX - d.x, event.clientY - d.y, area));
    }} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
    {floating && <div className="note-grip" onPointerDown={event => start(event)}
      onDoubleClick={event => { if (!(event.target as Element).closest("button")) small ? minimize(false) : toggle(); }}
      tabIndex={0} title="Drag to move or use arrow keys. Hold Shift to resize."
      onKeyDown={event => {
        if (event.target !== event.currentTarget || !event.key.startsWith("Arrow") || large || small) return;
        event.preventDefault();
        const dx = event.key === "ArrowRight" ? 12 : event.key === "ArrowLeft" ? -12 : 0;
        setSaved(adjust(normal, event.shiftKey ? "se" : "", dx, dx ? 0 : event.key === "ArrowDown" ? 12 : -12, area));
      }}>
      <span>Notes</span>
      <button aria-label={small ? "Restore Notes" : "Minimize Notes"} onClick={() => minimize(!small)}>{small ? "▢" : "−"}</button>
      {!small && <button aria-label={large ? "Restore Notes" : "Maximize Notes"} onClick={toggle}>{large ? "❐" : "□"}</button>}
      <button aria-label="Close floating Notes" onClick={browser.closeNotes}>×</button>
    </div>}
    <div className="note-content" hidden={floating && small}>{children}</div>
    {floating && !small && !large && edges.map(edge => <div key={edge} data-edge={edge}
      style={{ cursor: edge + "-resize" }} onPointerDown={event => start(event, edge)} />)}
  </aside>;
}
