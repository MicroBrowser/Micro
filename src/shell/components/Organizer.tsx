import {useLayoutEffect,useRef,useState} from "react";
import type {useBrowser} from "../useBrowser";
import type {Collection,Organization} from "../../browser/types";

type Browser=ReturnType<typeof useBrowser>;
type Panel=NonNullable<Browser["panel"]>;
export const colors=["#64748b","#6366f1","#a855f7","#db2777","#ea580c","#0d9488","#16803d","#d53538"];
const button="rounded-lg px-3 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/10";

export default function Organizer({browser,panel}:{browser:Browser;panel:Panel}) {
  const {spaces,space,groups,tabs}=browser;
  const {kind,ids}=panel;
  const groupMode=kind==="group" || kind==="edit";
  const edit:Collection|undefined=groups.find(g=>g.id===panel.id);
  const [error,setError]=useState("");
  const dialog=useRef<HTMLDialogElement>(null);
  const [color,setColor]=useState(edit?.color??colors[groups.length%colors.length]);
  const [name,setName]=useState(edit?.name??"");
  useLayoutEffect(()=>{
    const popup=dialog.current!;
    popup.showModal();
    const anchor=document.querySelector(edit?'[data-group-id="'+edit.id+'"]':'[data-tab-id="'+ids[0]+'"]');
    if(anchor){
      const rect=anchor.getBoundingClientRect();
      popup.style.margin="0";
      popup.style.left=Math.max(8,Math.min(innerWidth-popup.offsetWidth-8,browser.vertical?rect.right+6:rect.left))+"px";
      popup.style.top=Math.max(8,Math.min(innerHeight-popup.offsetHeight-8,browser.vertical?rect.top:rect.bottom+4))+"px";
    }
    popup.querySelector("input")?.select();
    return ()=>popup.close();
  },[browser.vertical,edit?.id,ids]);
  const close=()=>browser.setPanel(null);
  const submit=(action:Organization)=>browser.organize(action).catch(e=>setError(String(e)));
  const items=groupMode?groups.filter(g=>tabs.some(t=>t.group===g.id)):spaces;
  const title=edit ? groupMode?"Edit group":"Edit space" : groupMode?ids.length===1?"Group tab":"Group "+ids.length+" tabs":"Move tabs to space";
  return <dialog ref={dialog} aria-label={title} onCancel={close}
    onClick={e=>{if(e.target===e.currentTarget)close();}}
    className="m-auto max-h-[80vh] w-[min(324px,90vw)] rounded-2xl bg-white text-zinc-900 shadow-2xl backdrop:bg-black/5 dark:bg-zinc-800 dark:text-white">
    <div className="p-4">
      <header className="mb-3 flex items-center justify-between"><h2 className="font-semibold">{title}</h2>
        <button className={button} aria-label="Close" onClick={close}>×</button></header>
      <form key={edit?.id??"new"} className="mt-3 border-t border-black/10 pt-4 dark:border-white/10" onSubmit={e=>{
        e.preventDefault();
        const fields={name:name.trim() || "Group "+(groups.length+1),color};
        if(edit) return void submit({kind:"rename",id:edit.id,...fields});
        if(kind==="move")return void submit({kind:"moveNew",ids,...fields});
        void submit(groupMode?{kind:"group",ids,...fields}:{kind:"space",...fields});
      }}>
        <input name="name" required={!groupMode||!!edit} autoFocus maxLength={48} value={name} onChange={e=>setName(e.target.value)} style={{borderColor:color}}
          placeholder={groupMode?"Group "+(groups.length+1):"New space name"} aria-label="Name"
          className="w-full rounded-lg border border-zinc-400/50 bg-transparent p-2 text-sm"/>
        <div className="my-4 flex justify-between px-1">{colors.map(color=><input key={color} type="radio" name="color" value={color}
          aria-label={color} defaultChecked={color===(edit?.color??colors[groups.length%colors.length])} onChange={()=>setColor(color)}
          className="size-5 cursor-pointer appearance-none rounded-full checked:ring-2 checked:ring-zinc-400 checked:ring-offset-2"
          style={{backgroundColor:color}}/>)}</div>
        {error&&<p role="alert">{error}</p>}
        <div className="flex justify-between">
          {edit&&(groupMode||spaces.length>1)&&<button className={button} type="button" onClick={()=>submit({kind:"remove",id:edit.id})}>{groupMode?"Ungroup":"Remove space"}</button>}
          <button className="ml-auto rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-700">{edit?"Save":groupMode?"Create group":kind==="move"?"Create and move":"Create space"}</button>
        </div>
      </form>
      {!edit && items.length>0 && <p className="mt-3 border-t border-zinc-500/20 pt-3 text-xs opacity-65">{groupMode?"Add to existing group":"Move to space"}</p>}
      {!edit && items.map(item=><div key={item.id} className="flex items-center gap-1">
        <button disabled={kind==="move" && item.id===space?.id}
          className={button+" flex min-w-0 flex-1 items-center gap-2 disabled:opacity-50"}
          onClick={()=>submit(groupMode?{kind:"assign",ids,group:item.id}:kind==="move"?{kind:"move",ids,space:item.id}:{kind:"switch",id:item.id})}>
          <span className="size-3 shrink-0 rounded" style={{backgroundColor:item.color}}/>
          <span className="truncate">{item.name}</span>
          {space?.id===item.id && <span className="ml-auto text-xs opacity-60">Current</span>}
        </button>

      </div>)}
      {kind==="group" && tabs.some(t=>ids.includes(t.id)&&t.group!==null) &&
        <button className={button} onClick={()=>submit({kind:"assign",ids,group:null})}>Remove from group</button>}

    </div>
  </dialog>;
}
