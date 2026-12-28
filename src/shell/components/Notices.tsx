import {useEffect,useLayoutEffect,useState,useCallback,useRef} from "react";

type Action={label:string;run:()=>void};
type Notice={text:string;action?:Action;key:string};
export function enqueue<T>(queue:T[],message:T){
  return queue.includes(message)?queue:[...queue.slice(-3),message];
}

export function useNotices(bounds?:(rect:number[]|null)=>Promise<void>){
  const [queue,set]=useState<Notice[]>([]);
  const notify=useCallback((text:string,action?:Action,key=text)=>set(q=>{
    const next={text,action,key};
    const previous=q.find(n=>n.key===key);
    return previous?q.map(n=>n===previous?next:n):enqueue(q,next);
  }),[]);
  const dismiss=useCallback(()=>{set(q=>q.slice(1));pause(false)},[]);
  const [paused,pause]=useState(false);
  const current=queue[0];
  useEffect(()=>{
    if(!current||paused)return;
    let timer:number;
    function schedule(){
      window.clearTimeout(timer);
      if(!document.hidden)timer=window.setTimeout(dismiss,current?.action?6500:4500);
    }
    schedule();
    document.addEventListener("visibilitychange",schedule);
    return ()=>{window.clearTimeout(timer);document.removeEventListener("visibilitychange",schedule)};
  },[current,paused,dismiss]);
  return {message:current?.text,action:current?.action,notify,dismiss,pause,pending:queue.length-1,bounds};
}

export function Notices({notices:n,inline,timer}:{timer?:React.ReactNode;notices:ReturnType<typeof useNotices>;inline?:boolean}){
  const card=useRef<HTMLDivElement>(null);
  const position=useRef<{x:number;y:number}|null>(null);
  useEffect(()=>()=>n.pause(false),[n.pause]);
  useLayoutEffect(()=>{
    const el=card.current,send=n.bounds;
    if(!el||inline)return;
    const handle=el.querySelector<HTMLElement>("[data-move-timer]");
    const place=()=>{
      if(handle){
        const maxX=Math.max(0,innerWidth-el.offsetWidth-16);
        const maxY=Math.max(0,innerHeight-el.offsetHeight-16);
        const x=Math.min(maxX,Math.max(16,position.current?.x??maxX));
        const y=Math.min(maxY,Math.max(16,position.current?.y??maxY));
        el.style.left=x+"px";
        el.style.top=y+"px";
      }
      const r=el.getBoundingClientRect();
      void send?.([r.left,r.top,r.right,r.bottom].map(x=>Math.max(0,Math.round(x)))).catch(console.error);
    };
    let dx=0,dy=0;
    function start(e:PointerEvent){
      if(!e.isPrimary||e.button!==0||!handle)return;
      const rect=el!.getBoundingClientRect();
      dx=e.clientX-rect.left;
      dy=e.clientY-rect.top;
      handle.setPointerCapture(e.pointerId);
    }
    function move(e:PointerEvent){
      if(!handle?.hasPointerCapture(e.pointerId))return;
      position.current={x:e.clientX-dx,y:e.clientY-dy};
      place();
    }
    function key(e:KeyboardEvent){
      const rect=el!.getBoundingClientRect();
      const step=e.shiftKey?40:10;
      const arrows:Record<string,number[]>={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
      if(e.key==="Home")position.current=null;
      else if(arrows[e.key]){
        const [x,y]=arrows[e.key];
        position.current={x:rect.left+x,y:rect.top+y};
      }else return;
      e.preventDefault();
      e.stopPropagation();
      place();
    }
    handle?.addEventListener("pointerdown",start);
    handle?.addEventListener("pointermove",move);
    handle?.addEventListener("pointerup",move);
    handle?.addEventListener("keydown",key);
    place();
    const observer=new ResizeObserver(place);
    observer.observe(el);
    window.addEventListener("resize",place);
    return ()=>{
      observer.disconnect();
      handle?.removeEventListener("pointerdown",start);
      handle?.removeEventListener("pointermove",move);
      handle?.removeEventListener("pointerup",move);
      handle?.removeEventListener("keydown",key);
      window.removeEventListener("resize",place);
      void send?.(null).catch(console.error);
    };
  },[inline,!!n.message,!!timer,n.bounds]);
  return <div role={n.message?"status":undefined} aria-live={n.message?"polite":"off"} aria-atomic="true" className={inline?"sticky bottom-0":"pointer-events-none fixed inset-x-4 bottom-6 z-[120] flex justify-center"}>
    {!n.message&&timer&&<div className="pointer-events-auto fixed select-none" ref={card}>{timer}</div>}
    {n.message&&<div ref={card} onPointerEnter={()=>n.pause(true)} onPointerLeave={()=>n.pause(false)}
      onFocus={()=>n.pause(true)} onBlur={()=>n.pause(false)}
      className="pointer-events-auto flex min-w-0 max-w-md items-center gap-2.5 rounded-lg bg-zinc-900 pl-3.5 pr-2 py-2 text-[13px] text-white shadow-md dark:bg-zinc-100 dark:text-zinc-900">
      <span className="truncate" title={n.message}>{n.message}</span>
      {n.pending>0&&<small>+{n.pending}</small>}
      {n.action&&<button className="shrink-0 font-medium text-indigo-300 hover:underline dark:text-indigo-700" onClick={()=>{n.action?.run();n.dismiss()}}>{n.action.label}</button>}
      <button aria-label="Dismiss notification" onClick={n.dismiss} className="grid size-6 shrink-0 place-items-center rounded-md opacity-70 hover:bg-zinc-500/20 hover:opacity-100">
        <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="m4 4 8 8m0-8-8 8"/></svg>
      </button>
    </div>}
  </div>;
}
