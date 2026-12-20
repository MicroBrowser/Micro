import { useRef, useState } from "react";
import type { Collection, Organization, Tab } from "../../browser/types";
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
      {!tab.url ? <img src="/micro-logo.png" alt=""/> : icons && /^https?:/.test(tab.url)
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
    const destination=item?.id===space?.id?spaces.find(s=>s.id!==item?.id):space;
    return <form className="space-y-3 p-1.5" onKeyDown={e=>{
      if(e.key==="Escape"){e.preventDefault();setEdit(null);}
    }} onSubmit={event=>{
      event.preventDefault();
      const data=new FormData(event.currentTarget);
      const fields={name:String(data.get("name")),color:String(data.get("color")),icon:String(data.get("icon")).trim()};
      void submit(item?{kind:"rename",id:item.id,...fields}:{kind:"space",...fields});
    }}>
      <div className="flex items-center gap-2 font-semibold"><button type="button" className={smallButton} onClick={()=>setEdit(null)} aria-label="Back to spaces">←</button>{item?"Edit space":"New space"}</div>
      <div className="flex gap-1">
        <input className="w-9 rounded-lg bg-zinc-500/10 p-1 text-center" name="icon" aria-label="Emoji or initial" title="Emoji or initial" maxLength={8} placeholder="◈" defaultValue={item?.icon??""}/>
        <input className="min-w-0 flex-1 rounded-lg bg-zinc-500/10 p-2" autoFocus required maxLength={48} name="name" aria-label="Space name" placeholder="Space name" defaultValue={item?.name}/>
      </div>
      <div className="flex flex-wrap justify-between gap-1.5 px-1">{colors.map((c,i)=>
        <input key={c} name="color" type="radio" value={c} defaultChecked={c===(item?.color??colors[1])}
          aria-label={["Slate","Indigo","Purple","Pink","Orange","Teal"][i]}
          className="size-4 cursor-pointer appearance-none rounded-full checked:ring-2 checked:ring-zinc-400 checked:ring-offset-2 dark:ring-offset-zinc-800" style={{background:c}}/>)}</div>
      <button className="w-full rounded-lg bg-indigo-600 py-1.5 font-medium text-white hover:bg-indigo-700">{item?"Save":"Create space"}</button>
      {item && spaces.length>1 && <div className="border-t border-zinc-500/20 pt-2 text-xs">
        <p className="break-words opacity-70">Removing this space moves its tabs to {destination?.name}.</p>
        <button type="button" className="mt-2 text-red-500" onClick={()=>void submit({kind:"remove",id:item.id})}>Remove space</button>
      </div>}
      {error&&<p role="alert">{error}</p>}
    </form>;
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
          role="menuitemradio" aria-checked={item.id===space?.id} aria-label={item.name+", "+tabs.length+" tabs"}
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
