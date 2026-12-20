import { video } from "../../browser/api";

export default function Player(){
  return <div className="fixed inset-0 flex items-end bg-black text-white">
    <div className="flex h-11 w-full items-center justify-center gap-1 bg-zinc-900 px-1 text-xs">
      {([["back","−10s"],["pause","Play / Pause"],["skip","+10s"],["return","Back to tab"]] as const).map(([action,label])=>
        <button key={action} className="rounded-md px-2 py-2 hover:bg-white/15" onClick={()=>void video(action)}>{label}</button>)}
    </div>
  </div>;
}
