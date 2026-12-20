import {useEffect,useState,useCallback} from "react";
export function enqueue(queue:string[],message:string){
  return queue.includes(message)?queue:[...queue.slice(-3),message];
}
export function useNotices(){
  const [queue,set]=useState<string[]>([]);
  const notify=useCallback((message:string)=>set(q=>enqueue(q,message)),[]);
  const dismiss=useCallback(()=>set(q=>q.slice(1)),[]);
  const [paused,pause]=useState(false);
  const message=queue[0];
  useEffect(()=>{
    if(!message||paused)return;
    const timer=setTimeout(dismiss,4500);
    return ()=>clearTimeout(timer);
  },[message,paused,dismiss]);
  return {message,notify,dismiss,pause,pending:queue.length-1};
}
export function Notices({notices:n,inline}:{notices:ReturnType<typeof useNotices>;inline?:boolean}){
  useEffect(()=>()=>n.pause(false),[n.pause]);
  return <div role="status" aria-live="polite" aria-atomic="true" className={inline?"sticky bottom-0":"pointer-events-none fixed inset-x-4 bottom-6 z-[120] flex justify-center"}>
    {n.message&&<div onPointerEnter={()=>n.pause(true)} onPointerLeave={()=>n.pause(false)}
      className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border border-zinc-500/20 bg-zinc-900 px-4 py-3 text-sm text-white shadow-xl dark:bg-zinc-100 dark:text-zinc-900">
      <span>{n.message}</span>{n.pending>0&&<small>+{n.pending}</small>}
      <button aria-label="Dismiss notification" onClick={()=>{n.pause(false);n.dismiss()}} className="size-6 rounded hover:bg-zinc-500/20">×</button>
    </div>}
  </div>;
}
