import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { useBrowser } from "../useBrowser";

export type Browser = ReturnType<typeof useBrowser>;

type Props = {
  browser: Browser;
  label: string;
  children: ReactNode;
  align?: "left" | "right" | "above";
};

export default function ChromePanel({browser, label, children, align="left"}:Props) {
  const ref = useRef<HTMLDivElement>(null);
  const {vertical, setPanel, suggestions:{suggestionBounds}} = browser;

  useLayoutEffect(()=>{
    const panel = ref.current!;
    const trigger = panel.parentElement!.querySelector<HTMLButtonElement>("[aria-expanded=true]");
    const dismiss = () => setPanel(null);
    function outside(event:PointerEvent) {
      const path=event.composedPath();
      if(!path.includes(panel) && !(trigger && path.includes(trigger))) dismiss();
    }
    function escape(event:KeyboardEvent) {
      if(event.key!=="Escape" || event.defaultPrevented || event.isComposing) return;
      event.preventDefault();
      dismiss();
      trigger?.focus({preventScroll:true});
    }
    panel.focus({preventScroll:true});
    window.addEventListener("pointerdown",outside,true);
    window.addEventListener("keydown",escape);
    window.addEventListener("blur",dismiss);

    // The vertical rail already owns its full column. Horizontal panels
    // share the same native clipping region as address suggestions.
    const measure=()=>{
      if(vertical)return;
      const r=panel.getBoundingClientRect();
      void suggestionBounds([r.left,r.top,r.right,r.bottom].map(n=>Math.max(0,Math.round(n)))).catch(console.error);
    };
    const observer=new ResizeObserver(measure);
    observer.observe(panel);
    window.addEventListener("resize",measure);
    return ()=>{
      observer.disconnect();
      window.removeEventListener("resize",measure);
      window.removeEventListener("pointerdown",outside,true);
      window.removeEventListener("keydown",escape);
      window.removeEventListener("blur",dismiss);
      if(!vertical)void suggestionBounds(null).catch(console.error);
    };
  },[vertical,setPanel,suggestionBounds]);

  return <div ref={ref} role="dialog" tabIndex={-1} aria-label={label}
    onContextMenu={event=>event.stopPropagation()}
    className={"chrome-panel absolute z-50 "+(align==="above"?"bottom-full mb-1 ":"top-full mt-1.5 ")+"max-h-[min(560px,calc(100vh-136px))] overflow-y-auto overscroll-contain rounded-2xl border border-black/10 bg-white p-1.5 text-left text-[13px] font-normal text-zinc-900 shadow-xl outline-none dark:border-white/10 dark:bg-[#29292d] dark:text-zinc-100 "+
      (vertical?"inset-x-0":align==="left"?"left-0 w-64":"right-0 w-72")}>
    {children}
  </div>;
}
