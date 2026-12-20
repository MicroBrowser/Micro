import {useEffect,useRef,useState} from "react";
import type {Visit} from "../../browser/suggestions";
import ChromePanel,{type Browser} from "./ChromePanel";
import {CloseIcon,SearchIcon} from "./Icons";
import {Favicon} from "./Tabs";
import "./Library.css";

function useHistory(browser:Browser,enabled:boolean){
  const [items,set]=useState<Visit[]>([]);
  const [error,fail]=useState("");
  const read=browser.suggestions.recentVisits;
  useEffect(()=>{
    if(!enabled)return;
    let live=true;
    read().then(rows=>{if(live)set(rows)}).catch(()=>fail("Could not load history."));
    return ()=>{live=false};
  },[read,enabled]);
  return {items,error,remove:async(urls:string[])=>set(await browser.forgetVisits(urls))};
}

export function HistoryButton({browser,className,kind="history"}:{browser:Browser;className:string;kind?:"history"|"downloads"}){
  const open=browser.panel?.kind===kind;
  const history=kind==="history";
  const progress=!history&&browser.downloadList.entries.some(entry=>entry.status==="Downloading");
  const label=history?"History":"Downloads";
  const {items,error}=useHistory(browser,open&&history);
  const manage=browser.manageDownloads;
  const [failure,setFailure]=useState("");
  useEffect(()=>{if(open&&!history){setFailure("");manage("list").catch(e=>setFailure(String(e)))}},[open,history,manage]);
  const timer=useRef<number>(0);
  const cancel=()=>clearTimeout(timer.current);
  const dismiss=()=>{cancel();timer.current=window.setTimeout(()=>browser.setPanel(p=>p?.kind===kind?null:p),220)};
  useEffect(()=>cancel,[]);
  const go=()=>{cancel();browser.openLibrary(kind)};
  return <>
    <button className={className+" relative"} aria-label={progress?"Downloads in progress":label} title={label+" ("+browser.settings.shortcuts[kind]+")"} aria-expanded={open}
      onPointerEnter={()=>{if(!browser.panel)timer.current=window.setTimeout(()=>browser.setPanel({kind,ids:[]}),350)}}
      onPointerLeave={()=>open?dismiss():cancel()} onClick={go}
      onKeyDown={e=>{if(e.key==="ArrowDown")browser.setPanel({kind,ids:[]})}}>
      {history?<svg viewBox="0 0 24 24" className="size-[18px]" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 4v6h6M3.5 10a9 9 0 1 1 1 7M12 7v5l3 2"/>
      </svg>:<svg viewBox="0 0 20 20" className="size-4" stroke="currentColor" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 2v10m-4-4 4 4 4-4M3 13v4h14v-4" />
        </svg>}
      {progress&&<span aria-hidden className="absolute bottom-0.5 left-1/2 h-0.5 w-4 -translate-x-1/2 rounded-full bg-indigo-500 motion-safe:animate-pulse"/>}
    </button>
    {open&&<ChromePanel passive browser={browser} label={"Recent "+kind} align={browser.vertical?"above":"right"}>
      <div className="library-actions" onPointerEnter={cancel} onPointerLeave={dismiss}>
        <button onClick={go}>Open {kind} <kbd>{browser.settings.shortcuts[kind]}</kbd></button>
        <hr className="my-1 opacity-15"/>
        {history?<>{items.slice(0,8).map(i=><button key={i.url} title={i.url} onClick={()=>browser.openBookmark(i.url)} style={{justifyContent:"flex-start",gap:10}}>
          {browser.settings.siteIcons&&URL.canParse(i.url)&&<Favicon url={i.url}/>}
          <span className="truncate">{i.title||i.url}</span></button>)}
        {!items.length&&<p className="p-2 opacity-70">{error||"No recent pages"}</p>}</>:<>
        {browser.downloadList.entries.slice(0,6).map(({path,status},i)=><button key={i} title={"Show in folder · "+path} onClick={()=>manage("show",i,path).catch(e=>setFailure(String(e)))}><span className="truncate">{path.split(/[\\/]/).pop()}</span><small className="opacity-70">{status}</small></button>)}
        {(failure||!browser.downloadList.entries.length)&&<p className="p-2 opacity-70">{failure||"No downloads yet"}</p>}</>}
      </div>
    </ChromePanel>}
  </>;
}

export function sectionDate(time?:number){
  if(!time)return "Earlier";
  const date=new Date(time),today=new Date();
  if(date.toDateString()===today.toDateString())return "Today";
  today.setDate(today.getDate()-1);
  return date.toDateString()===today.toDateString()?"Yesterday":date.toLocaleDateString(undefined,{dateStyle:"long"});
}

type Row={url:string;title:string;time?:number;status?:string;index?:number};

export default function Library({browser:b}:{browser:Browser}){
  const {url,title}=b.active;
  const history=url==="micro://history", downloads=url==="micro://downloads";
  const visits=useHistory(b,history);
  const [query,search]=useState("");
  const [selected,select]=useState<string[]>([]);
  const [error,fail]=useState("");
  const manage=b.manageDownloads;
  const handle=(task:Promise<void>)=>{fail("");task.catch(e=>fail(String(e)))};
  useEffect(()=>{if(downloads)handle(manage("list"))},[downloads,manage]);
  const rows:Row[]=downloads?b.downloadList.entries.map(({path,status,time},index)=>({
    url:path,title:path.split(/[\\/]/).pop()||path,status,time,index
  })):history?visits.items:[...b.bookmarks].reverse();
  const sections=new Map<string,Row[]>();
  const term=query.trim().toLowerCase();
  for(const row of rows){
    if(!(row.title+" "+row.url).toLowerCase().includes(term))continue;
    const label=history||downloads?sectionDate(row.time):"Saved pages";
    if(!sections.has(label))sections.set(label,[]);
    sections.get(label)!.push(row);
  }
  function remove(row:Row){
    if(downloads)handle(manage("remove",row.index,row.url));
    else if(history)handle(visits.remove([row.url]).then(()=>select(current=>current.filter(u=>u!==row.url))));
    else b.setSettings(s=>({...s,bookmarks:s.bookmarks.filter(i=>i.url!==row.url)}));
  }
  return <section className="library">
    <header>
      <h1><img src="/micro-icon.png" alt=""/>{title}</h1>
      <label><SearchIcon className="size-4"/><input type="search" placeholder={"Search "+title.toLowerCase()} aria-label={"Search "+title} value={query} onChange={e=>search(e.target.value)}/></label>
      <div>
        {history&&(selected.length?<button onClick={()=>handle(visits.remove(selected).then(()=>select([])))}>Remove selected ({selected.length})</button>:<button onClick={b.openPrivacy}>Clear browsing data</button>)}
        {downloads&&<><button onClick={()=>handle(manage("folder"))}>Open folder</button><button title="Keep files on disk" onClick={()=>handle(manage("clear"))}>Clear list</button></>}
      </div>
    </header>
    <div className="library-body">
      {(error||visits.error)&&<p role="alert">{error||visits.error}</p>}
      {!sections.size&&<p className="pt-16 text-center opacity-70">{term?"No matching results":history?"No browsing history yet":downloads?"No downloads yet":"Your saved pages will appear here"}</p>}
      {[...sections].map(([date,items])=><section key={date}>
        <h2>{date}</h2>
        {items.map(row=><div className="library-row" key={row.url+String(row.index??"")} onContextMenu={!history&&!downloads?e=>b.bookmarkMenu(e,row.url):undefined}>
          {history&&<>
            <input type="checkbox" aria-label={"Select "+row.title} checked={selected.includes(row.url)} onChange={e=>select(e.target.checked?[...selected,row.url]:selected.filter(u=>u!==row.url))}/>
            <time>{row.time?new Date(row.time).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"}):""}</time>
          </>}
          {downloads?<span className="file-mark">↓</span>:b.settings.siteIcons&&URL.canParse(row.url)&&<Favicon url={row.url}/>}
          <button className="library-title" title={row.url} onClick={()=>downloads?handle(manage("show",row.index,row.url)):b.openBookmark(row.url)}>
            <span>{row.title||row.url}</span><small>{row.status||(URL.canParse(row.url)?new URL(row.url).host:row.url)}</small>
          </button>
          {downloads&&<button onClick={()=>handle(manage("show",row.index,row.url))} title="Show in folder" aria-label="Show in folder">
            <svg className="size-4" viewBox="0 0 20 20" stroke="currentColor" fill="none" strokeWidth="1.5"><path d="M2 4h6l2 2h8v11H2Z"/></svg>
          </button>}
          <button disabled={row.status==="Downloading"} aria-label={"Remove "+row.title} title={downloads?"Remove from list":"Remove"} onClick={()=>remove(row)}><CloseIcon className="size-4"/></button>
        </div>)}
      </section>)}
    </div>
  </section>;
}
