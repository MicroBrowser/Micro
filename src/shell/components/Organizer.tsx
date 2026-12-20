import { useState } from "react";
import type { Collection, Organization } from "../../browser/types";
import ChromePanel, { type Browser } from "./ChromePanel";
import { ColorPicker, colors } from "./ColorPicker";

export function availableGroupName(groups: Pick<Collection,"name">[]) {
  const used=new Set(groups.map(group=>group.name.trim().toLowerCase()));
  let index=1;
  while(used.has("group "+index)) index++;
  return "Group "+index;
}

const row="flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-zinc-500/10";

export default function Organizer({browser,panel}:{browser:Browser;panel:NonNullable<Browser["panel"]>}) {
  const {groups,tabs}=browser;
  const {ids}=panel;
  const edit=groups.find(group=>group.id===panel.id);
  const [confirmClose,setConfirmClose]=useState(false);
  const [error,setError]=useState("");
  const [color,setColor]=useState(edit?.color??colors.find(c=>!groups.some(g=>g.color===c))??colors[0]);
  const suggested=availableGroupName(groups);
  const count=edit?tabs.filter(t=>t.group===edit.id).length:ids.length;
  const submit=(action:Organization)=>browser.organize(action).catch(e=>setError(String(e)));
  const title=edit?"Edit group":"New group";
  const anchor=edit?'[data-group-id="'+edit.id+'"]':'[data-tab-id="'+ids[0]+'"]';

  if(edit && confirmClose)return <ChromePanel browser={browser} label="Close group" anchor={anchor}>
    <div role="alertdialog" aria-label="Close group" className="space-y-3 p-2">
      <h2 className="break-words font-semibold">Close “{edit.name}”?</h2>
      <p>This will close {count===1?"one tab":count+" tabs"}. Choose Ungroup to keep the tabs open.</p>
      {error&&<p role="alert">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button autoFocus onClick={()=>setConfirmClose(false)}>Cancel</button>
        <button className="rounded-lg bg-red-600 px-2 py-1.5 text-white" onClick={()=>submit({kind:"closeGroup",id:edit.id})}>Close group</button>
      </div>
    </div>
  </ChromePanel>;

  return <ChromePanel browser={browser} label={title} anchor={anchor}>
    <form className="space-y-3 p-2" onSubmit={event=>{
      event.preventDefault();
      const name=String(new FormData(event.currentTarget).get("name")).trim()||suggested;
      void submit(edit?{kind:"rename",id:edit.id,name,color}:{kind:"group",ids,name,color});
    }}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        <span className="ml-auto text-xs opacity-60">{count} {count===1?"tab":"tabs"}</span>
        <button type="button" aria-label="Close" className="size-6 rounded-md hover:bg-zinc-500/10" onClick={()=>browser.setPanel(null)}>×</button>
      </div>
      <label className="flex items-center gap-2 rounded-lg bg-zinc-500/10 px-2 focus-within:ring-1 focus-within:ring-indigo-400">
        <span className="size-2.5 shrink-0 rounded-full" style={{backgroundColor:color}}/>
        <input name="name" autoFocus maxLength={48} defaultValue={edit?.name} onFocus={e=>e.target.select()}
          placeholder={suggested} aria-label="Group name" className="min-w-0 flex-1 py-2 outline-none"/>
      </label>
      <ColorPicker value={color} onChange={setColor}/>
      {error&&<p role="alert">{error}</p>}
      <div className="flex flex-wrap justify-between gap-1 border-t border-zinc-500/15 pt-2">
        <button className="ml-auto rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-700">{edit?"Done":"Create group"}</button>
      </div>
    </form>
    {edit&&<div className="border-t border-zinc-500/15 pt-1">
      <button className={row} onClick={()=>submit({kind:"newInGroup",id:edit.id})}>New tab in group</button>
      <button className={row} title="Keep all tabs and remove the group" onClick={()=>submit({kind:"remove",id:edit.id})}>Ungroup</button>
      <button className={row+" text-red-600 dark:text-red-400"} onClick={()=>setConfirmClose(true)}>Close group…</button>
    </div>}
    {!edit&&groups.length>0&&<div className="border-t border-zinc-500/15 pt-2">
      <h3 className="px-2 pb-1 text-xs opacity-65">Add to existing group</h3>
      {groups.map(group=><button key={group.id} className={row} onClick={()=>submit({kind:"assign",ids,group:group.id})}>
        <span className="size-2.5 shrink-0 rounded-full" style={{backgroundColor:group.color}}/>
        <span className="truncate">{group.name}</span>
      </button>)}
      {tabs.some(t=>ids.includes(t.id)&&t.group!==null)&&
        <button className={row} onClick={()=>submit({kind:"assign",ids,group:null})}>Remove from group</button>}
    </div>}
  </ChromePanel>;
}
