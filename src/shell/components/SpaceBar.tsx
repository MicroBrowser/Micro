import { useRef, useState } from "react";
import type { Collection, Organization, Tab, Theme } from "../../browser/types";
import ChromePanel, { type Browser } from "./ChromePanel";
import { ChevronDownIcon, GlobeIcon, PlusIcon } from "./Icons";
import { Favicon } from "./Tabs";
import { colors } from "./Organizer";

const hover="rounded-lg transition-colors hover:bg-black/[.06] dark:hover:bg-white/10";
const smallButton="grid size-7 shrink-0 place-items-center "+hover;

function Mark({space}:{space?:Collection}) {
  if(space?.icon) return <span className="w-4 shrink-0 truncate text-center text-sm" style={{color:space.color}}>{space.icon}</span>;
  return <span className="mx-0.5 size-3 shrink-0 rounded-[4px]" style={{backgroundColor:space?.color}}/>;
}

function Preview({tabs,icons}:{tabs:Tab[];icons:boolean}) {
  return <span aria-hidden className="ml-auto flex -space-x-1">
    {tabs.slice(0,3).map(tab=><span key={tab.id} className="grid size-5 place-items-center rounded-full bg-white ring-1 ring-black/10 dark:bg-zinc-700 [&_img]:size-3.5">
      {!tab.url ? <img src="/micro-icon.png" alt=""/> : icons && /^https?:/.test(tab.url)
        ? <Favicon host={new URL(tab.url).hostname}/> : <GlobeIcon className="size-3.5"/>}
    </span>)}
    {tabs.length>3 && <span className="pl-2 text-xs opacity-60">+{tabs.length-3}</span>}
  </span>;
}

export default function SpaceBar({browser}:{browser:Browser}) {
  const {space,vertical,setPanel,addTab,settings}=browser;
  const open=browser.panel?.kind==="spaces";
  return <div className={"relative z-30 flex shrink-0 items-center gap-1 "+(vertical?"mx-2 justify-between":"max-w-36")}>
    <button type="button" aria-label={"Spaces, "+space?.name} title="Switch spaces" aria-haspopup="dialog" aria-expanded={open}
      className={"flex h-[30px] min-w-0 items-center gap-2 pl-2.5 pr-1.5 text-[13px] font-semibold tracking-tight text-zinc-600 aria-expanded:bg-zinc-500/10 dark:text-zinc-300 "+hover}
      onClick={()=>setPanel(open?null:{kind:"spaces",ids:[]})}>
      <Mark space={space}/><span className="truncate">{space?.name}</span>
      <ChevronDownIcon className={"size-3 shrink-0 opacity-65 transition-transform "+(open?"rotate-180":"")}/>
    </button>
    {vertical && <button className={smallButton} aria-label="New tab" title={"New tab ("+settings.shortcuts.newTab+")"} onClick={addTab}>
      <PlusIcon className="size-4"/>
    </button>}
    {open && <ChromePanel browser={browser} label="Spaces"><Switcher browser={browser}/></ChromePanel>}
  </div>;
}

function Switcher({browser}:{browser:Browser}) {
  const {space,spaces,allTabs,organize}=browser;
  const [edit,setEdit]=useState<Collection|"new"|null>(null);
  const [error,setError]=useState("");
  const list=useRef<HTMLDivElement>(null);
  const submit=(action:Organization)=>organize(action).catch(e=>setError(String(e)));
  function move(id:number,index:number){
    if(index>=0 && index<spaces.length) void submit({kind:"order",id,index});
  }
  if(edit) {
    const item=edit==="new"?null:edit;
    return <SpaceEditor item={item} count={allTabs.filter(t=>t.space===item?.id).length}
      error={error} back={()=>{setError("");setEdit(null);}} canDelete={spaces.length>1} submit={submit}/>;
  }
  return <div role="menu" aria-label="Switch space" ref={list}>
    {spaces.map((item,index)=>{
      const tabs=allTabs.filter(t=>t.space===item.id);
      return <div key={item.id} className={"group/row flex items-center rounded-[10px] "+(space?.id===item.id?"bg-indigo-500/10":"hover:bg-zinc-500/10")}
        onContextMenu={e=>{e.preventDefault();setEdit(item);}}
        onDragOver={e=>e.preventDefault()} onDrop={e=>{
          e.preventDefault();
          const source=e.dataTransfer.getData("application/x-micro-space");
          if(source)move(Number(source),index);
        }}>
        <button draggable onDragStart={e=>e.dataTransfer.setData("application/x-micro-space",String(item.id))}
          className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1.5"
          role="menuitemradio" aria-checked={item.id===space?.id} aria-label={item.name+", "+tabs.length+(tabs.length===1?" tab":" tabs")}
          title={item.name+" · Alt+↑/↓ to reorder"} onClick={()=>void submit({kind:"switch",id:item.id})}
          onKeyDown={e=>{
            if(e.key!=="ArrowUp"&&e.key!=="ArrowDown")return;
            e.preventDefault();
            const to=index+(e.key==="ArrowUp"?-1:1);
            if(e.altKey)move(item.id,to);
            else list.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')[(to+spaces.length)%spaces.length]?.focus();
          }}>
          <Mark space={item}/><span className="truncate">{item.name}</span>
          <Preview tabs={tabs} icons={browser.settings.siteIcons}/>
        </button>
        <button aria-label={"Edit "+item.name} title="Edit space" className={smallButton+" opacity-55 group-hover/row:opacity-100"} onClick={()=>setEdit(item)}>
          <svg width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" fill="none" strokeWidth="1.5" strokeLinejoin="round"><path d="m2 14 3-.7 9-9-2.3-2.3-9 9L2 14ZM10 4l2 2"/></svg>
        </button>
      </div>;
    })}
    <div className="my-1 border-t border-zinc-500/20"/>
    <button role="menuitem" className={"flex h-8 w-full items-center gap-2 px-2 "+hover} onClick={()=>setEdit("new")}><PlusIcon className="size-4"/>New space</button>
    {error&&<p role="alert">{error}</p>}
  </div>;
}

export function SpaceEditor({item,count,error,back,canDelete,submit}:{
  item:Collection|null;count:number;error:string;back:()=>void;canDelete:boolean;submit:(action:Organization)=>void;
}) {
  const [icon,setIcon]=useState(item?.icon??"");
  const [color,setColor]=useState(item?.color??colors[1]);
  const [theme,setTheme]=useState<Theme|null>(item?.theme??null);
  const [confirm,setConfirm]=useState(false);
  const primary="rounded-lg px-3 py-1.5 font-medium text-white ";
  if(confirm && item && canDelete) return <div role="alertdialog" aria-labelledby="delete-space" aria-describedby="delete-impact"
    className="space-y-3 p-3" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();setConfirm(false);}}}>
    <h3 id="delete-space" className="break-words font-semibold">Delete “{item.name}”?</h3>
    <p id="delete-impact" className="opacity-75">{!count?"It has no tabs open.":count===1?"Its one tab will close.":"Its "+count+" tabs will close."}</p>
    {error&&<p role="alert">{error}</p>}
    <div className="flex justify-end gap-2">
      <button autoFocus className={hover+" px-2"} onClick={()=>setConfirm(false)}>Cancel</button>
      <button className={primary+"bg-red-600 hover:bg-red-700"} onClick={()=>submit({kind:"remove",id:item.id})}>Delete Space</button>
    </div>
  </div>;
  return <form className="space-y-3 p-2" onKeyDown={e=>{
    if(e.key==="Escape"){e.preventDefault();back();}
  }} onSubmit={event=>{
    event.preventDefault();
    const fields={name:String(new FormData(event.currentTarget).get("name")),color,icon,theme};
    submit(item?{kind:"rename",id:item.id,...fields}:{kind:"space",...fields});
  }}>
    <div className="flex items-center gap-2 font-semibold"><button type="button" className={smallButton} onClick={back} aria-label="Back to spaces">←</button>{item?"Edit space":"New space"}</div>
    <div className="flex items-center gap-2 rounded-lg bg-zinc-500/10 px-2">
      <span style={{color}}>{icon||"●"}</span>
      <input className="min-w-0 flex-1 py-2" autoFocus required maxLength={48} name="name" aria-label="Space name" placeholder="Space name" defaultValue={item?.name}/>
    </div>
    <div className="flex items-center justify-between">Icon<input className="w-20 rounded-md bg-zinc-500/10 p-1 text-center" aria-label="Emoji" maxLength={8} placeholder="Emoji" value={icon} onChange={e=>setIcon(e.target.value)}/></div>
    <div className="grid grid-cols-6 gap-1">{["","⌂","☆","♡","☼","✈","♧","♬","☕","◈","⚑","⚙"].map(g=>
      <button key={g} type="button" aria-label={g||"No icon"} aria-pressed={g===icon} onClick={()=>setIcon(g)}
        className={hover+" h-8 text-lg aria-pressed:bg-zinc-500/20"}>{g||"⊘"}</button>)}</div>
    <fieldset><legend>Color</legend><div className="mt-2 grid grid-cols-8 gap-1">{colors.map(c=>
      <button key={c} type="button" onClick={()=>setColor(c)} aria-pressed={color===c} aria-label={c}
        className="aspect-square w-full max-w-5 rounded-full text-xs text-white" style={{background:c}}>{color===c?"✓":""}</button>)}</div></fieldset>
    <fieldset><legend>Theme</legend><div className="mt-2 grid grid-cols-4 gap-1">
      {([null,"system","light","dark"] as const).map((t,i)=><button key={i} type="button" aria-pressed={theme===t} onClick={()=>setTheme(t)}
        className="rounded-md p-1 text-[11px] capitalize aria-pressed:ring-2 aria-pressed:ring-indigo-500">
        <span className="mb-1 block h-6 rounded border border-zinc-500/25" style={{background:["transparent","linear-gradient(135deg,#fafafa 50%,#28282b 50%)","#fafafa","#28282b"][i]}}/>{t??"Default"}</button>)}
    </div></fieldset>
    {error&&<p role="alert">{error}</p>}
    <div className="flex justify-between border-t border-zinc-500/15 pt-2">
      {item&&canDelete&&<button type="button" className="px-1 text-red-500" onClick={()=>setConfirm(true)}>Delete…</button>}
      <button className={primary+"ml-auto bg-indigo-600 hover:bg-indigo-700"}>{item?"Done":"Create space"}</button>
    </div>
  </form>;
}
