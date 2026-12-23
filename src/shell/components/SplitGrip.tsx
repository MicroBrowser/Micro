import {useLayoutEffect, useRef, type PointerEvent} from "react";
import type {BrowserState} from "../../browser/types";

type Split = NonNullable<BrowserState["split"]>;
type Props = {
  split: Split;
  resize: (target: Split, commit: boolean) => Promise<void>;
  notify: (message: string) => void;
};

export default function SplitGrip({split, resize, notify}: Props) {
  const stacked = split.orientation === "stacked";
  const element = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const frame = useRef(0);
  const busy = useRef(false);
  const pending = useRef<{ratio: number; commit: boolean} | null>(null);
  const latest = useRef(split.ratio);

  useLayoutEffect(() => {
    latest.current = split.ratio;
  }, [split.ratio]);
  useLayoutEffect(() => {
    const main = element.current!.parentElement!;
    return () => {
      cancelAnimationFrame(frame.current);
      pending.current = null;
      main.style.removeProperty("--preview");
    };
  }, []);

  // Coalesce motion while WebView2 applies the previous pair of bounds.
  function flush() {
    frame.current = 0;
    const next = pending.current;
    const main = element.current?.parentElement;
    if (!next || !main || busy.current) return;
    pending.current = null;
    busy.current = true;
    main.style.setProperty("--preview", String(next.ratio));
    void resize({...split, ratio: next.ratio}, next.commit).catch(() => {
      if (!element.current) return;
      main.style.removeProperty("--preview");
      notify("Could not resize the split.");
    }).finally(() => {
      busy.current = false;
      if (!element.current) return;
      if (pending.current) frame.current = requestAnimationFrame(flush);
    });
  }

  function schedule(value: number, commit = true) {
    const ratio = Math.max(.2, Math.min(.8, value));
    if (!commit && ratio === latest.current) return;
    latest.current = ratio;
    pending.current = {ratio, commit};
    if (!frame.current && !busy.current) frame.current = requestAnimationFrame(flush);
  }

  function position(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.parentElement!.getBoundingClientRect();
    const offset = stacked ? event.clientY - rect.top : event.clientX - rect.left;
    return (offset - 3) / Math.max(1, (stacked ? rect.height : rect.width) - 6);
  }

  function cancel() {
    if (pointer.current === null) return;
    pointer.current = null;
    schedule(split.ratio);
  }

  return <div ref={element} role="separator" tabIndex={0} aria-label="Resize split view"
    aria-orientation={stacked ? "horizontal" : "vertical"} aria-valuemin={20} aria-valuemax={80}
    aria-valuenow={Math.round(split.ratio * 100)} className="split-grip"
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointer.current = event.pointerId;
    }}
    onPointerMove={event => {
      if (pointer.current === event.pointerId) schedule(position(event), false);
    }}
    onPointerUp={event => {
      if (pointer.current !== event.pointerId) return;
      pointer.current = null;
      schedule(position(event));
    }}
    onLostPointerCapture={cancel} onPointerCancel={cancel}
    onDoubleClick={() => schedule(.5)}
    onKeyDown={event => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "Escape") return cancel();
      if (event.key === (stacked ? "ArrowUp" : "ArrowLeft")) schedule(latest.current - .05);
      else if (event.key === (stacked ? "ArrowDown" : "ArrowRight")) schedule(latest.current + .05);
      else if (event.key === "Enter") schedule(.5);
      else return;
      event.preventDefault();
    }}/>;
}
