import Palette, {spacePalette} from "./Palette";
import { useLayoutEffect, useRef, useState } from "react";
import type { Collection, Organization, Tab } from "../../browser/types";
import ChromePanel, { type Browser } from "./ChromePanel";
import { ChevronDownIcon, GlobeIcon, PlusIcon } from "./Icons";
import { Favicon } from "./Tabs";
import { colors, ColorPicker } from "./ColorPicker";

const hover="rounded-lg transition-colors hover:bg-black/[.06] dark:hover:bg-white/10";
const smallButton="grid size-7 shrink-0 place-items-center "+hover;

function Mark({space,plain=false}:{space?:Pick<Collection,"icon"|"color">;plain?:boolean}) {
  if(plain) return <span aria-hidden className="grid size-4 shrink-0 place-items-center text-base leading-none">
    {!space?.icon || space.icon==="💼" ? <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <rect x="2" y="6" width="20" height="15" rx="3"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M2 11q10 4 20 0M12 12v3"/>
    </svg> : space.icon}
  </span>;
  if(!space?.icon) return null;
  return <span aria-hidden className="grid size-5 shrink-0 place-items-center overflow-hidden rounded-md text-[13px] leading-none text-white"
    style={{backgroundColor:space.color}}>{space.icon}</span>;
}

function Preview({tabs,icons}:{tabs:Tab[];icons:boolean}) {
  return <span aria-hidden className="ml-auto flex -space-x-1">
    {tabs.slice(0,3).map(tab=><span key={tab.id} className="grid size-5 place-items-center rounded-full bg-white ring-1 ring-black/10 dark:bg-zinc-700 [&_img]:size-3.5">
      {!tab.private && icons && /^https?:/.test(tab.url)
        ? <Favicon url={tab.url}/> : <GlobeIcon className="size-3.5"/>}
    </span>)}
    {tabs.length>3 && <span className="pl-2 text-xs opacity-60">+{tabs.length-3}</span>}
  </span>;
}

// Keep same-named spaces reachable. Never drop tabs or rename stored data.
function spaceLabel(browser:Browser, item?:Collection) {
  if (!item) return "";
  const name=item.name.trim().toLowerCase();
  if(name!==browser.identity?.name.trim().toLowerCase())return item.name;
  const used=new Set(browser.spaces.map(s=>s.name.trim().toLowerCase()));
  let index=browser.spaces.findIndex(s=>s.id===item.id)+1;
  while(used.has("space "+index))index++;
  return "Space "+index;
}

export default function SpaceBar({browser}:{browser:Browser}) {
  const {space,vertical,setPanel,addTab,settings}=browser;
  const open=browser.panel?.kind==="spaces";
  if (browser.iconRail) return <button type="button" className={smallButton+" mx-auto my-1"} aria-haspopup="dialog"
    aria-label={"Spaces, "+spaceLabel(browser,space)} title={"Switch spaces · "+spaceLabel(browser,space)}
    onClick={()=>setPanel({kind:"spaces",ids:[]})}><Mark space={space} plain/></button>;
  return <div className={"relative z-30 flex shrink-0 items-center gap-1 "+(vertical?"mx-0.5 mt-1 mb-0.5 h-9 justify-between pr-0.5":"max-w-36")}>
    <button type="button" aria-label={"Spaces, "+spaceLabel(browser,space)} title="Switch spaces" aria-haspopup="dialog" aria-expanded={open}
      className={"flex h-[30px] min-w-0 items-center gap-2 pl-2.5 pr-1.5 text-[13px] font-semibold tracking-tight text-zinc-700 aria-expanded:bg-zinc-500/10 dark:text-zinc-300 "+hover}
      onClick={()=>{browser.setToolsOpen(false);setPanel(open?null:{kind:"spaces",ids:[]});}}>
      <Mark space={space} plain={vertical}/><span className="truncate">{spaceLabel(browser,space)}</span>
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
    return <SpaceEditor item={item} preview={browser.previewPalette} count={allTabs.filter(t=>t.space===item?.id).length}
      error={error} back={()=>{setError("");setEdit(null);}} canDelete={spaces.length>1} submit={submit}/>;
  }
  return <div role="menu" aria-label="Switch space" ref={list}>
    {spaces.map((item,index)=>{
      const label=spaceLabel(browser,item);
      const tabs=allTabs.filter(t=>t.space===item.id);
      return <div key={item.id} className="group/row flex items-center rounded-[10px] hover:bg-zinc-500/10" data-current-space={space?.id===item.id || undefined}
        onContextMenu={e=>{e.preventDefault();setEdit(item);}}
        onDragOver={e=>e.preventDefault()} onDrop={e=>{
          e.preventDefault();
          const source=e.dataTransfer.getData("application/x-micro-space");
          if(source)move(Number(source),index);
        }}>
        <button draggable onDragStart={e=>e.dataTransfer.setData("application/x-micro-space",String(item.id))}
          className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1.5"
          role="menuitemradio" aria-checked={item.id===space?.id} aria-label={label+", "+tabs.length+(tabs.length===1?" tab":" tabs")}
          title={label+" · Alt+↑/↓ to reorder"} onClick={()=>void submit({kind:"switch",id:item.id})}
          onKeyDown={e=>{
            if(e.key!=="ArrowUp"&&e.key!=="ArrowDown")return;
            e.preventDefault();
            const to=index+(e.key==="ArrowUp"?-1:1);
            if(e.altKey)move(item.id,to);
            else list.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')[(to+spaces.length)%spaces.length]?.focus();
          }}>
          <Mark space={item}/><span className="truncate">{label}</span>
          <Preview tabs={tabs} icons={browser.settings.siteIcons}/>
        </button>
        <button aria-label={"Edit "+label} title="Edit space" className={smallButton+" opacity-55 group-hover/row:opacity-100"} onClick={()=>setEdit(item)}>
          <svg width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" fill="none" strokeWidth="1.5" strokeLinejoin="round"><path d="m2 14 3-.7 9-9-2.3-2.3-9 9L2 14ZM10 4l2 2"/></svg>
        </button>
      </div>;
    })}
    <div className="my-1 border-t border-zinc-500/20"/>
    <button role="menuitem" className={"flex h-8 w-full items-center gap-2 px-2 "+hover} onClick={()=>setEdit("new")}><PlusIcon className="size-4"/>New space</button>
    {error&&<p role="alert">{error}</p>}
  </div>;
}

export function SpaceEditor({item,count,error,back,canDelete,submit,preview}:{
  preview?:(color:string|null|undefined)=>void;
  item:Collection|null;count:number;error:string;back:()=>void;canDelete:boolean;submit:(action:Organization)=>void;
}) {
  const [icon,setIcon]=useState(item?.icon??"");
  const [color,setColor]=useState(item?.color??colors[1]);
  const [theme,setTheme]=useState(()=>spacePalette(item));
  useLayoutEffect(()=>{
    preview?.(theme);
    return ()=>preview?.(undefined);
  },[theme,preview]);
  const [confirm,setConfirm]=useState(false);
  const [name,setName]=useState(item?.name??"");
  if(confirm && item && canDelete) return <div role="alertdialog" aria-labelledby="delete-space" aria-describedby="delete-impact"
    className="collection-editor" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();setConfirm(false);}}}>
    <h3 id="delete-space" className="break-words font-semibold">Delete “{item.name}”?</h3>
    <p id="delete-impact" className="opacity-75">{!count?"It has no tabs open.":count===1?"Its one tab will close.":"Its "+count+" tabs will close."}</p>
    {error&&<p role="alert">{error}</p>}
    <footer>
      <button autoFocus className={hover+" px-2"} onClick={()=>setConfirm(false)}>Cancel</button>
      <button className="confirm" onClick={()=>submit({kind:"remove",id:item.id})}>Delete space</button>
    </footer>
  </div>;
  return <form className="collection-editor" onKeyDown={e=>{
    if(e.key==="Escape"){e.preventDefault();back();}
  }} onSubmit={event=>{
    event.preventDefault();
    const fields={name:name.trim(),color,icon,theme};
    submit(item?{kind:"rename",id:item.id,...fields}:{kind:"space",...fields});
  }}>
    <div className="name">
      <Mark space={{icon,color}}/>
      <input className="min-w-0 flex-1 py-2" autoFocus required maxLength={48} name="name" aria-label="Space name" placeholder="Space name" value={name} onChange={e=>setName(e.target.value)}/>
    </div>
    <section><div className="caption">Icon<input aria-label="Emoji" maxLength={8} placeholder="Emoji" value={icon} onChange={e=>setIcon(e.target.value)}/></div>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(24px,1fr))] gap-px">{["","💼","⌂","☆","♡","☼","✈","♧","♬","☕","◈","⚑","⚙"].map(g=>
      <button key={g} type="button" aria-label={g||"No icon"} aria-pressed={g===icon} onClick={()=>setIcon(g)}
        style={g&&icon===g?{backgroundColor:color,color:"white"}:undefined} className={hover+" h-[26px] text-base aria-pressed:bg-zinc-500/20"}>{g||"⊘"}</button>)}</div></section>
    <ColorPicker value={color} onChange={setColor}/>
    <Palette inherit value={theme} onChange={setTheme}/>
    {error&&<p role="alert">{error}</p>}
    <footer>
      {item&&canDelete?<button type="button" className="danger" onClick={()=>setConfirm(true)}>Delete…</button>
        :<button type="button" onClick={back}>Back</button>}
      <button className="primary">{item?"Done":"Create"}</button>
    </footer>
  </form>;
}
