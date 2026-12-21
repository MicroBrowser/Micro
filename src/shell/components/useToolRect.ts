import { useLayoutEffect, useRef } from "react";
import { toolBounds } from "../../browser/api";

// WebView2 panes are native windows, so CSS stacking alone cannot cover them.
export function useToolRect<T extends HTMLElement>(menu: boolean, visible: boolean, layout: string) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!visible || !el) return;
    let frame = 0;
    let previous = "";
    const measure = () => {
      const { left, top, right, bottom } = el.getBoundingClientRect();
      const bounds = [left, top, right, bottom].map(n => Math.max(0, Math.round(n)));
      if (previous !== bounds.join()) {
        previous = bounds.join();
        void toolBounds(menu, bounds).catch(console.error);
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    // Moving a floating panel changes its native clipping region without resizing it.
    const position = new MutationObserver(schedule);
    position.observe(el, { attributes: true, attributeFilter: ["style"] });
    window.addEventListener("resize", schedule);
    frame = requestAnimationFrame(measure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      position.disconnect();
      window.removeEventListener("resize", schedule);
      void toolBounds(menu, null).catch(console.error);
    };
  }, [menu, visible, layout]);
  return ref;
}
