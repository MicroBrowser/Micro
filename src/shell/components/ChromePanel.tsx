import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { useBrowser } from "../useBrowser";

export type Browser = ReturnType<typeof useBrowser>;

type Props = {
  browser: Browser;
  label: string;
  passive?:boolean;
  floating?:boolean;
  anchor?:string;
  children: ReactNode;
  align?: "left" | "right" | "above";
};

export default function ChromePanel({browser, passive=false,floating=false,label, children, anchor, align="left"}:Props) {
  const ref = useRef<HTMLDivElement>(null);
  const {vertical, setPanel, suggestions:{suggestionBounds}} = browser;

  useLayoutEffect(()=>{
    const panel = ref.current!;
    const trigger = panel.parentElement!.querySelector<HTMLElement>(anchor??"[aria-expanded=true]");
    const dismiss = () => setPanel(null);
    // A native file picker takes focus before the input receives its file.
    let picker: HTMLInputElement | undefined;
    function fileEvent(event: Event) {
      if (event.target instanceof HTMLInputElement && event.target.type === "file") {
        picker = event.type === "click" ? event.target : undefined;
      }
    }
    const blur = () => {
      if (!picker?.isConnected && !panel.querySelector('input[type="color"]:focus')) dismiss();
    };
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
    if(!passive&&!panel.contains(document.activeElement))panel.focus({preventScroll:true});
    window.addEventListener("pointerdown",outside,true);
    window.addEventListener("keydown",escape);
    for (const type of ["click","change","cancel"]) panel.addEventListener(type,fileEvent,true);
    window.addEventListener("blur",blur);

    // The vertical rail already owns its full column. Horizontal panels
    // share the same native clipping region as address suggestions.
    const measure=()=>{
      if(anchor) {
        const parent=panel.parentElement!.getBoundingClientRect();
        const target=trigger?.getBoundingClientRect()??parent;
        if(vertical){
          const below=target.bottom-parent.top+4;
          const above=target.top-parent.top-panel.offsetHeight-4;
          const top=below+panel.offsetHeight>parent.height-6?above:below;
          panel.style.top=Math.max(6,top)+"px";
          panel.style.insetInline="8px";
        }else{
          panel.style.left=Math.max(0,Math.min(target.left,innerWidth-panel.offsetWidth-8)-parent.left)+"px";
        }
      }
      if(vertical&&!floating)return;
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
      for (const type of ["click","change","cancel"]) panel.removeEventListener(type,fileEvent,true);
      window.removeEventListener("blur",blur);
      if(!vertical||floating)void suggestionBounds(null).catch(console.error);
    };
  },[vertical,setPanel,suggestionBounds,anchor,passive,floating]);

  return <div ref={ref} role="dialog" tabIndex={-1} aria-label={label}
    onContextMenu={event=>event.stopPropagation()}
    className={"chrome-panel absolute z-50 "+(align==="above"?"bottom-full mb-1 ":"top-full mt-1.5 ")+"max-h-[min(560px,calc(100vh-136px))] overflow-y-auto rounded-2xl border border-black/10 bg-white p-1.5 text-left text-[13px] font-normal text-zinc-900 shadow-xl outline-none dark:border-white/10 dark:bg-[#29292d] dark:text-zinc-100 "+
      (floating?"right-0 w-56":vertical?"inset-x-0":align==="left"?"left-0 w-64":"right-0 w-72")}>
    {children}
  </div>;
}
