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

const row="flex w-full items-center gap-2 rounded-lg h-7 px-1.5 text-left text-[12px] hover:bg-zinc-500/10";

export default function Organizer({browser,panel}:{browser:Browser;panel:NonNullable<Browser["panel"]>}) {
  const {groups,tabs}=browser;
  const {ids}=panel;
  const edit=groups.find(group=>group.id===panel.id);
  const [confirmClose,setConfirmClose]=useState(false);
  const [error,setError]=useState("");
  const [color,setColor]=useState(edit?.color??colors.find(c=>!groups.some(g=>g.color===c))??colors[0]);
  const [draft,setDraft]=useState(edit?.name??"");
  const suggested=availableGroupName(groups);
  const children=new Set(groups.filter(g=>g.parent===edit?.id && edit).map(g=>g.id));
  const parents=groups.filter(g=>g.parent==null && g.id!==edit?.id);
  const [parent,setParent]=useState<number|null>(edit?.parent??null);
  const count=edit?tabs.filter(t=>t.group===edit.id || (t.group!==null && children.has(t.group))).length:ids.length;
  const submit=(action:Organization)=>browser.organize(action).catch(e=>setError(String(e)));
  const title=edit?"Edit group":"New group";
  const anchor=edit?'[data-group-id="'+edit.id+'"]':'[data-tab-id="'+ids[0]+'"]';

  if(edit && confirmClose)return <ChromePanel browser={browser} label="Close group" anchor={anchor}>
    <div role="alertdialog" aria-label="Close group" className="collection-editor"
      onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();setConfirmClose(false);}}}>
      <h2 className="break-words font-semibold">Close “{edit.name}”?</h2>
      <p>{count===1?"The tab will close.":`All ${count} tabs will close.`} To keep them open, choose Ungroup tabs.</p>
      {error&&<p role="alert">{error}</p>}
      <footer>
        <button autoFocus onClick={()=>setConfirmClose(false)}>Cancel</button>
        <button className="confirm" onClick={()=>submit({kind:"closeGroup",id:edit.id})}>Close group</button>
      </footer>
    </div>
  </ChromePanel>;

  return <ChromePanel browser={browser} label={title} anchor={anchor}>
    <form className="collection-editor group-editor" onSubmit={event=>{
      event.preventDefault();
      const name=draft.trim()||suggested;
      void submit(edit?{kind:"rename",id:edit.id,name,color,parent}:{kind:"group",ids,name,color,parent});
    }}>
      <label className="name">
        <span className="size-2.5 shrink-0 rounded-full" style={{backgroundColor:color}}/>
        <input name="name" autoFocus maxLength={48} value={draft} onChange={e=>setDraft(e.target.value)}
          onFocus={e=>e.target.select()} placeholder={suggested} aria-label="Group name"/>
        <span className="text-xs opacity-60">{count} {count===1?"tab":"tabs"}</span>
      </label>
      {!children.size && parents.length>0 && <label className="flex items-center gap-2 px-1 py-1.5 text-xs">
        <span className="shrink-0">Parent group</span>
        <select className="min-w-0 flex-1 rounded-md bg-zinc-500/10 p-1" value={parent??""}
          onChange={event=>setParent(event.target.value?Number(event.target.value):null)}>
          <option value="">Top level</option>
          {parents.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}
        </select>
      </label>}
      <ColorPicker value={color} onChange={setColor}/>
      {edit&&<div className="border-y border-zinc-500/15 py-0.5">
        <button type="button" className={row} onClick={()=>submit({kind:"newInGroup",id:edit.id})}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden stroke="currentColor" strokeWidth="1.5"><path d="M8 2v12M2 8h12"/></svg>
          Add a tab
        </button>
        <button type="button" className={row} title="Keep tabs open without the group" onClick={()=>submit({kind:"remove",id:edit.id})}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden stroke="currentColor" fill="none" strokeWidth="1.4"><rect x="1" y="3" width="5" height="10" rx="1.5"/><rect x="10" y="3" width="5" height="10" rx="1.5"/></svg>
          Ungroup tabs
        </button>
      </div>}
      {error&&<p role="alert">{error}</p>}
      <footer>
        {edit?<button type="button" className="danger" onClick={()=>browser.settings.askGroup?setConfirmClose(true):submit({kind:"closeGroup",id:edit.id})}>Close group{browser.settings.askGroup?"…":""}</button>
          :<button type="button" onClick={()=>browser.setPanel(null)}>Cancel</button>}
        <button className="primary">{edit?"Done":"Create"}</button>
      </footer>
    </form>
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
