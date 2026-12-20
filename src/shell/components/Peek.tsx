import {useLayoutEffect,useRef} from "react";
import {CloseIcon} from "./Icons";
import type {Browser} from "./ChromePanel";

export default function Peek({browser:b}:{browser:Browser}){
  const surface=useRef<HTMLDivElement>(null);
  const {preview,showPreview}=b;
  useLayoutEffect(()=>{
    if(!preview||!surface.current)return;
    const node=surface.current;
    let first=true;
    function measure(){
      const r=node.getBoundingClientRect();
      showPreview(first?"open":"resize",preview!,[r.left,r.top,r.width,r.height].map(Math.round));
      first=false;
    }
    measure();
    const watcher=new ResizeObserver(measure);
    watcher.observe(node);
    window.addEventListener("resize",measure);
    return ()=>{watcher.disconnect();window.removeEventListener("resize",measure)};
  },[preview,showPreview]);
  const button="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-zinc-500/15 focus-visible:outline-2";
  return <div className="fixed inset-0 z-[100] grid place-items-center bg-black/40" onMouseDown={e=>{if(e.target===e.currentTarget)void b.endPreview()}}>
    <div className="flex h-[82vh] w-[86vw] max-w-[1200px] flex-col rounded-2xl bg-white p-2 shadow-2xl dark:bg-[#28282b]" role="dialog" aria-modal="true" aria-label="Peek view">
      <header className="mb-2 flex items-center gap-1 px-1 text-sm">
        <span className="rounded-md bg-indigo-500/15 px-2 py-1 text-xs font-semibold">Peek</span>
        <span className="mx-2 flex-1 truncate" title={b.previewLocation||preview||""}>{b.previewLocation||preview}</span>
        <button className={button} aria-label="Open as tab" title="Open as tab" onClick={()=>void b.endPreview("tab")}>
          <svg className="size-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M8 4H3v13h13v-5M10 3h7v7M8 12l9-9"/></svg>
        </button>
        <button className={button} title="Open in split view" aria-label="Open in split view" onClick={()=>void b.endPreview("split")}>
          <svg className="size-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="2" y="3" width="16" height="14" rx="3"/><path d="M10 3v14"/></svg>
        </button>
        <button autoFocus className={button} title="Close Peek (Esc)" aria-label="Close Peek" onClick={()=>void b.endPreview()}><CloseIcon className="size-4"/></button>
      </header>
      <div ref={surface} className="flex-1 rounded-xl bg-zinc-500/10"/>
    </div>
  </div>;
}
