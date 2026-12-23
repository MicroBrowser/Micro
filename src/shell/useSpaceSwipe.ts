import {useLayoutEffect, useRef, type HTMLAttributes} from "react";
import type {Browser} from "./components/ChromePanel";

export function swipeDirection(dx: number, dy: number) {
  return Math.abs(dx) >= 52 && Math.abs(dx) > Math.abs(dy) * 1.6 ? Math.sign(dx) : 0;
}

export function useSpaceSwipe(browser: Browser): HTMLAttributes<HTMLDivElement> {
  const {space, spaces, active, panel, sidebarHidden, searchOpen, organize, notify} = browser;
  const wheel = useRef({x:0, y:0, last:0, switched:false});
  const touch = useRef<{id:number; x:number; y:number; horizontal:boolean} | null>(null);
  const pending = useRef<{id:number; direction:number; list:Element|null} | null>(null);
  const suppress = useRef(false);
  const enabled = !active.private && !panel && !searchOpen && !sidebarHidden && spaces.length > 1;

  useLayoutEffect(() => {
    const move = pending.current;
    if (!move) return;
    pending.current = null;
    if (move.id !== space?.id || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    move.list?.animate([
      {transform:"translateX("+move.direction*28+"px)", opacity:.55},
      {transform:"translateX(0)", opacity:1}
    ], {duration:190, easing:"cubic-bezier(.2,.7,.2,1)"});
  }, [space?.id]);

  function switchBy(direction:number, card:HTMLElement) {
    const index = spaces.findIndex(item=>item.id===space?.id);
    const target = spaces[index + direction];
    if (index < 0 || !target || pending.current) return;
    pending.current = {id:target.id, direction, list:card.querySelector('[role="tablist"]')};
    void organize({kind:"switch", id:target.id}).catch(()=>{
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
      const state = wheel.current;
      if (event.timeStamp - state.last > 180) {
        state.x = state.y = 0;
        state.switched = false;
      }
      state.last = event.timeStamp;
      if (state.switched) return;
      const scale = event.deltaMode === 1 ? 16 : 1;
      state.x += event.deltaX * scale;
      state.y += event.deltaY * scale;
      const direction = swipeDirection(state.x,state.y);
      if (direction) {
        state.switched = true;
        switchBy(direction,event.currentTarget);
      }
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
