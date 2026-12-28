import {useTranslate} from "../locale";
import {extraSymbols} from "./spaceSymbols";
import {Glyph,icons} from "./Glyph";
import {paths} from "./ToolIcon";
import Palette, {spacePalette} from "./Palette";
import { useLayoutEffect, useRef, useState } from "react";
import type { Collection, Organization, Tab } from "../../browser/types";
import ChromePanel, { type Browser } from "./ChromePanel";
import { ChevronDownIcon, GlobeIcon, PlusIcon } from "./Icons";
import { Favicon } from "./Tabs";
import { colors, ColorPicker } from "./ColorPicker";

const hover="rounded-lg transition-colors hover:bg-black/[.06] dark:hover:bg-white/10";
const smallButton="grid size-7 shrink-0 place-items-center "+hover;

// Keep built-in keys within the eight-character storage limit.
const symbols:Record<string,string>={
  work:"M3 6h18v15H3zM8 6V3h8v3M3 11q9 4 18 0M12 13v2",
  home:"M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9",
  person:paths.profile,notes:icons.notes,tasks:icons.tasks,clock:icons.clock,planner:icons.calendar,
  folder:"M3 5h7l2 3h9v12H3z",saved:icons.bookmark,
  book:"M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  code:"m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  screen:"M2 4h20v13H2zM12 17v4M8 21h8",
  lab:"M9 3h6m-5 0v7L3 21h18l-7-11V3M7 15h10",
  globe:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18",
  mail:"M3 5h18v14H3zM3 6l9 7 9-7",chat:"M3 4h18v13H9l-6 4z",
  camera:"M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  gallery:"M3 3h18v18H3zM3 18l6-6 4 4 3-3 5 5M16 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  video:icons.play,radio:"M3 15v-3a9 9 0 0 1 18 0v3M3 13h4v7H3zM17 13h4v7h-4z",
  heart:"M12 21 3 12C-1 5 7 1 12 7c5-6 13-2 9 5z",
  star:"M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z",
  sun:icons.sun,moon:icons.moon,
  coffee:"M4 8h13v6a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 9h2a3 3 0 0 1 0 6h-2M7 3v2m4-2v2m4-2v2",
  bag:"M4 8h16l1 13H3zM8 10V6a4 4 0 1 1 8 0v4",
  cards:"M2 5h20v14H2zM2 10h20M6 15h4",
  chart:"M4 3v17h17M8 16v-4m5 4V5m5 11V8",
  flag:"M5 22V4q4-2 8 0t7 0v10q-4 2-7 0t-8 0",
  peak:"M2 20 10 5l5 9 3-5 5 11zM7 11l3 2 3-2",
  compass:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 8l-2 6-6 2 2-6z",
  bolt:"M14 2 4 14h7l-1 8 10-12h-7z",
  lock:"M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3",
  tools:paths.settings,history:paths.history,archive:"M2 4h20v5H2zM4 9v11h16V9M9 13h6",
  ...extraSymbols,
};
function symbol(value:string){
  return value.startsWith(":") && Object.prototype.hasOwnProperty.call(symbols,value.slice(1)) ? symbols[value.slice(1)] : undefined;
}
const imageIcon = (value:string) => value.startsWith("data:image/png;base64,");

async function readIcon(file:File) {
  // Windows may supply an empty MIME type for WebP. Decode the file itself.
  if (file.size > 10*1024*1024) throw new Error("Choose an image up to 10 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const context = canvas.getContext("2d")!;
    const size = Math.min(bitmap.width,bitmap.height);
    context.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,64,64);
    return canvas.toDataURL();
  } finally { bitmap.close(); }
}

function spaceIconValue(value?:string|null){
  if(value==="★")return ":star";
  if(value==="💼")return ":work";
  return value && (imageIcon(value)||symbol(value)) ? value : "";
}

function NoIcon(){
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
    <circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>
  </svg>;
}

function SpaceIcon({value}:{value:string}){
  if(imageIcon(value)) return <img alt="" className="size-4 rounded-sm" src={value}/>;
  const path=symbol(value);
  return path?<svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>:null;
}

function Mark({space,plain=false}:{space?:Pick<Collection,"icon"|"color">;plain?:boolean}) {
  const value=spaceIconValue(space?.icon);
  if(!value)return null;
  if(imageIcon(value))return <img src={value} alt="" draggable={false} className="size-5 shrink-0 rounded-md"/>;
  if(plain)return <span aria-hidden className="grid size-4 shrink-0 place-items-center"><SpaceIcon value={value}/></span>;
  return <span aria-hidden className="grid size-5 shrink-0 place-items-center overflow-hidden rounded-md text-white"
    style={{backgroundColor:space?.color}}><SpaceIcon value={value}/></span>;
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
  const t=useTranslate();
  const {space,vertical,setPanel}=browser;
  const open=browser.panel?.kind==="spaces";
  if (browser.iconRail && !open) return <button type="button" data-tour="spaces" className={smallButton+" mx-auto my-1"} aria-haspopup="dialog"
    aria-label={"Spaces, "+spaceLabel(browser,space)} title={"Switch spaces · "+spaceLabel(browser,space)}
    onClick={()=>setPanel({kind:"spaces",ids:[]})}>{spaceIconValue(space?.icon)?<Mark space={space} plain/>:<NoIcon/>}</button>;
  return <div className={"relative z-30 flex shrink-0 items-center gap-1 "+(vertical?"space-switcher mx-2 mt-0 mb-0.5 h-8 justify-between":"max-w-36")}>
    <button type="button" data-tour="spaces" aria-label={"Spaces, "+spaceLabel(browser,space)} title="Switch spaces" aria-haspopup="dialog" aria-expanded={open}
      className={(vertical?"flex-initial pl-1 ":"flex-1 pl-1 ")+"flex h-[30px] min-w-0 items-center gap-2 pr-1.5 text-[13px] font-semibold tracking-tight text-zinc-700 dark:text-zinc-300 "+hover}
      onClick={()=>{browser.setToolsOpen(false);setPanel(open?null:{kind:"spaces",ids:[]});}}>
      <Mark space={space} plain={vertical}/><span className="truncate">{spaceLabel(browser,space)}</span>
      <ChevronDownIcon className={"size-3.5 shrink-0 opacity-65 motion-safe:transition-transform "+(open?"rotate-180":"")}/>
    </button>

    {vertical&&<button type="button" className={smallButton} aria-label={t("New tab")}
      title={browser.settings ? t("New tab")+" ("+browser.settings.shortcuts.newTab+")" : t("New tab")} onClick={()=>{setPanel(null);browser.addTab()}}>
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
      return <div key={item.id} className="group/row flex items-center rounded-[10px] hover:bg-zinc-500/10"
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
    <button role="menuitem" className={"flex h-8 w-full items-center gap-2 px-2 "+hover} onClick={()=>setEdit("new")}><PlusIcon className="size-4"/>New space</button>
    {error&&<p role="alert">{error}</p>}
  </div>;
}

export function SpaceEditor({item,count,error,back,canDelete,submit,preview}:{
  preview?:(color:string|null|undefined)=>void;
  item:Collection|null;count:number;error:string;back:()=>void;canDelete:boolean;submit:(action:Organization)=>void;
}) {
  const translate=useTranslate();
  const [reading,setReading]=useState(false);
  const [uploadError,setUploadError]=useState("");
  const fileInput=useRef<HTMLInputElement>(null);
  const initial=spaceIconValue(item?.icon);
  const [uploaded,setUploaded]=useState(imageIcon(initial)?initial:"");
  const [icon,setIcon]=useState(initial);
  const choose=(value:string)=>{setIcon(value);setUploadError("")};
  const tile=hover+" grid h-7 place-items-center aria-pressed:bg-zinc-500/20 aria-pressed:ring-1 aria-pressed:ring-inset";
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
    if(reading)return;
    const fields={name:name.trim(),color,icon,theme};
    submit(item?{kind:"rename",id:item.id,...fields}:{kind:"space",...fields});
  }}>
    <div className="name">
      <Mark space={{icon,color}}/>
      <input className="min-w-0 flex-1 py-2" autoFocus required maxLength={48} name="name" aria-label="Space name" placeholder="Space name" value={name} onChange={e=>setName(e.target.value)}/>
    </div>
    <section><div className="caption space-icon-caption">Icon
      <input ref={fileInput} type="file" hidden accept=".webp,.png,.jpg,.jpeg,.gif,.bmp,.avif,image/webp,image/png,image/jpeg,image/gif,image/bmp,image/avif" disabled={reading}
        onChange={async e=>{
          const file=e.target.files?.[0];
          e.target.value="";
          if(!file)return;
          setReading(true);
          setUploadError("");
          try {
            const image=await readIcon(file);
            setUploaded(image);
            choose(image);
          }
          catch(error){ setUploadError(error instanceof DOMException?"Unable to read this image.":String(error)); }
          finally { setReading(false); }
        }}/>
      <div className="space-icon-actions">
        <button className={tile} disabled={reading} type="button" aria-pressed={!icon}
          title={translate("No icon")} aria-label={translate("No icon")} onClick={()=>choose("")}>
          <NoIcon/>
        </button>
        <button className={tile} disabled={reading} type="button" title={translate("Upload image")}
          aria-label={translate("Upload image")} onClick={()=>fileInput.current?.click()}>
          <Glyph name="upload"/>
        </button>
        {uploaded&&<button type="button" disabled={reading} className={tile} aria-pressed={icon===uploaded}
          title={translate("Uploaded image")} aria-label={translate("Uploaded image")} onClick={()=>choose(uploaded)}>
          <SpaceIcon value={uploaded}/>
        </button>}
      </div></div>
      <div className="grid max-h-36 grid-cols-[repeat(auto-fill,minmax(28px,1fr))] gap-1 overflow-y-auto overscroll-contain">
        {Object.keys(symbols).map(name=>{
          const value=":"+name;
          const label=name[0].toUpperCase()+name.slice(1);
          return <button disabled={reading} key={name} type="button" aria-label={label} title={label} aria-pressed={value===icon} onClick={()=>choose(value)} className={tile}>
            <SpaceIcon value={value}/>
          </button>
        })}
      </div>
    </section>
    {uploadError&&<p role="alert">{uploadError}</p>}
    {symbol(icon)&&<ColorPicker label="Icon color" value={color} onChange={setColor}/>}
    <Palette inherit value={theme} onChange={setTheme}/>
    {error&&<p role="alert">{error}</p>}
    <footer>
      {item&&canDelete?<button type="button" className="danger" onClick={()=>setConfirm(true)}>Delete…</button>
        :<button type="button" onClick={back}>Back</button>}
      <button disabled={reading} className="primary">{item?"Done":"Create"}</button>
    </footer>
  </form>;
}
