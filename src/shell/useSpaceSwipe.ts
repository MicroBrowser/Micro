import {useLayoutEffect, useRef, type HTMLAttributes} from "react";
import type {Browser} from "./components/ChromePanel";

export function swipeDirection(dx: number, dy: number) {
  return Math.abs(dx) >= 52 && Math.abs(dx) > Math.abs(dy) * 1.6 ? Math.sign(dx) : 0;
}

export function wheelGesture() {
  // Trackpads emit small pixel deltas, often followed by a long inertial tail.
  // Measure short strokes separately from touch drags and consume each once.
  let x = 0, y = 0, last = -Infinity, previous = 0, switched = false;
  return (dx:number, dy:number, time:number) => {
    const gap = time - last;
    const horizontal = Math.abs(dx) > Math.abs(dy) * 1.6;
    const reverse = dx * x < 0;
    const accelerate = Math.abs(previous) <= 6 && Math.abs(dx) >= 6 &&
      Math.abs(dx) > Math.abs(previous) * 2;
    if (gap > 95 || (horizontal && (
      reverse || Math.abs(y) > Math.abs(x) || (switched && accelerate)
    ))) {
      x = y = 0;
      switched = false;
    }
    // Windows may interleave a zero horizontal sample in an inertial tail.
    if (dx || !switched) previous = dx;
    last = time;
    if (switched) return 0;
    x += dx;
    y += Math.abs(dy);
    if (Math.abs(x) < 16 || Math.abs(x) <= y * 1.6) return 0;
    switched = true;
    return Math.sign(x);
  };
}

export function useSpaceSwipe(browser: Browser): HTMLAttributes<HTMLDivElement> {
  const {space, spaces, active, panel, sidebarHidden, overlay, searchOpen, organize, notify} = browser;
  const wheel = useRef<ReturnType<typeof wheelGesture> | null>(null);
  const touch = useRef<{id:number; x:number; y:number; horizontal:boolean} | null>(null);
  const pending = useRef<{id:number; from:number; direction:number; list:Element|null; done:boolean} | null>(null);
  const settle = useRef<() => void>(()=>{});
  const queued = useRef<number | null>(null);
  const animation = useRef<Animation | null>(null);
  const suppress = useRef(false);
  const enabled = !active.private && !panel && !searchOpen && (!sidebarHidden || !!overlay) && spaces.length > 1;

  // The event may commit before organize resolves, or vice versa. Advance
  // only once both the engine and the rendered selection reached the target.
  useLayoutEffect(() => {
    if (!enabled) {
      wheel.current = touch.current = queued.current = null;
      animation.current?.cancel();
    }
  }, [enabled]);

  useLayoutEffect(() => {
    settle.current = () => {
      const move = pending.current;
      if (!move?.done || space?.id === move.from) return;
      pending.current = null;
      const next = queued.current;
      queued.current = null;
      if (move.id !== space?.id || !enabled) return;
      if (next != null && next !== move.id && spaces.some(item => item.id === next)) {
        const index = spaces.findIndex(item => item.id === move.id);
        start(next, Math.sign(spaces.findIndex(item => item.id === next) - index), move.list);
        return;
      }
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      animation.current = move.list?.animate([
        {transform:"translateX("+move.direction*16+"px)", opacity:.86},
        {transform:"translateX(0)", opacity:1}
      ], {duration:130, easing:"cubic-bezier(.2,.7,.2,1)"}) ?? null;
    };
    settle.current();
  });

  useLayoutEffect(() => () => {
    animation.current?.cancel();
    pending.current = null;
    queued.current = null;
  }, []);

  function switchBy(direction:number, card:HTMLElement) {
    const from = queued.current ?? pending.current?.id ?? space?.id;
    const index = spaces.findIndex(item=>item.id===from);
    const target = spaces[index + direction];
    if (index < 0 || !target) return;
    if (pending.current) {
      queued.current = target.id;
      return;
    }
    start(target.id,direction,card.querySelector('[role="tablist"]'));
  }

  function start(id:number, direction:number, list:Element|null) {
    if (!space) return;
    animation.current?.cancel();
    const move = {id, direction, list, from:space.id, done:false};
    pending.current = move;
    void organize({kind:"switch",id}).then(()=>{
      if (pending.current !== move) return;
      move.done = true;
      settle.current();
    }).catch(()=>{
      if (pending.current !== move) return;
      queued.current = null;
      pending.current = null;
      notify("Could not switch spaces.");
    });
  }

  function excluded(target:EventTarget) {
    return (target as Element).closest('input,textarea,select,[contenteditable=true],[role=separator],[role=dialog],[role=menu]');
  }

  return {
    style: enabled ? {touchAction:"pan-y pinch-zoom"} : undefined,
    onWheel(event) {
      if (!enabled || event.ctrlKey || event.shiftKey || excluded(event.target)) return;
      const scale = event.deltaMode === 1 ? 16 : 1;
      wheel.current ??= wheelGesture();
      const direction = wheel.current(event.deltaX * scale,event.deltaY * scale,event.timeStamp);
      if (direction) switchBy(direction,event.currentTarget);
    },
    onPointerDownCapture(event) {
      suppress.current = false;
      touch.current = enabled && event.isPrimary && event.pointerType === "touch" && !excluded(event.target)
        ? {id:event.pointerId,x:event.clientX,y:event.clientY,horizontal:false} : null;
    },
    onPointerMoveCapture(event) {
      const start = touch.current;
      if (!start || start.id !== event.pointerId) return;
      const dx = start.x - event.clientX, dy = start.y - event.clientY;
      if (!start.horizontal && Math.abs(dy) >= 5 && Math.abs(dy) >= Math.abs(dx)) {
        touch.current = null;
        return;
      }
      if (Math.abs(dx) >= 5) start.horizontal = true;
      if (start.horizontal || Math.hypot(dx,dy) >= 5) event.stopPropagation();
    },
    onPointerUpCapture(event) {
      const start = touch.current;
      touch.current = null;
      if (!enabled || !start || start.id !== event.pointerId) return;
      const direction = swipeDirection(start.x-event.clientX,start.y-event.clientY);
      suppress.current = start.horizontal || !!direction;
      if (direction) switchBy(direction,event.currentTarget);
    },
    onPointerCancelCapture() { touch.current = null; },
    onClickCapture(event) {
      if (suppress.current && event.detail) {
        event.stopPropagation();
        event.preventDefault();
        suppress.current = false;
      }
    },
  };
}
