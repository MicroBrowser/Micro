import {useEffect,useLayoutEffect,useRef,useState} from "react";
import type {Visit} from "../../browser/suggestions";
import ChromePanel,{type Browser} from "./ChromePanel";
import {CloseIcon,SearchIcon} from "./Icons";
import CopyLink from "./CopyLink";
import {Filters,accepts,type DownloadFilter} from "./DownloadFilters";
import {Favicon} from "./Tabs";
import "./Library.css";

function DownloadBar({browser,path,time}:{browser:Browser;path:string;time?:number}){
  const [received,total]=browser.samples?.[time+":"+path]??[0,0];
  return <progress className="block mt-1 h-1.5 w-full accent-indigo-500" aria-label="Download progress"
    value={total>0?received:undefined} max={total>0?total:1}/>;
}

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

export function RecentItems({browser,kind,anchor}:{browser:Browser;kind:"history"|"downloads";anchor?:HTMLElement}){
  const history=kind==="history";
  const {items,error}=useHistory(browser,history);
  const manage=browser.manageDownloads;
  const [failure,setFailure]=useState("");
  useEffect(()=>{if(!history)manage("list").catch(e=>setFailure(String(e)))},[history,manage]);
  const ref=useRef<HTMLDivElement>(null);
  const {suggestionBounds}=browser.suggestions;
  useLayoutEffect(()=>{
    const el=ref.current;
    if(!anchor||!el)return;
    if(!el.matches(":popover-open"))el.showPopover();
    const position=()=>{
      const menu=anchor.getBoundingClientRect();
      const x=menu.right+el.offsetWidth+6<=innerWidth?menu.right:menu.left-el.offsetWidth;
      el.style.left=Math.max(6,x)+"px";
      el.style.top=Math.max(6,Math.min(innerHeight-el.offsetHeight-6,menu.top))+"px";
      const r=el.getBoundingClientRect();
      void suggestionBounds([r.left,r.top,r.right,r.bottom].map(Math.round)).catch(console.error);
    };
    const observer=new ResizeObserver(position);
    observer.observe(el);
    window.addEventListener("resize",position);
    return ()=>{
      observer.disconnect();
      window.removeEventListener("resize",position);
      void suggestionBounds(null).catch(console.error);
    };
  },[anchor,suggestionBounds]);
  const go=()=>browser.openLibrary(kind);
  const contents=(
      <div ref={ref} popover={anchor?"manual":undefined} className={"library-actions"+(anchor?" tool-recent":"")} aria-label={"Recent "+kind}>
        <button onClick={go}>Open {kind} <kbd>{browser.settings.shortcuts[kind]}</kbd></button>
        <hr className="my-1 opacity-15"/>
        {history?<>{items.slice(0,8).map(i=><button key={i.url} data-href={i.url} title={i.url} onClick={()=>browser.openBookmark(i.url)} style={{justifyContent:"flex-start",gap:10}}>
          {browser.settings.siteIcons&&URL.canParse(i.url)&&<Favicon url={i.url}/>}
          <span className="truncate">{i.title||i.url}</span></button>)}
        {!items.length&&<p className="p-2 opacity-70">{error||"No recent pages"}</p>}</>:<>
        {browser.downloadList.entries.slice(0,6).map(({path,status,time,link},i)=><button key={i} title={"Show in folder · "+path} onClick={()=>manage("show",i,path).catch(e=>setFailure(String(e)))}>
          {link&&browser.settings.siteIcons&&<Favicon url={link}/>}
          <span className="min-w-0 flex-1 truncate">{path.split(/[\\/]/).pop()}{status==="Downloading"&&<DownloadBar browser={browser} path={path} time={time}/>}</span><small className="opacity-70">{status}</small></button>)}
        {(failure||!browser.downloadList.entries.length)&&<p className="p-2 opacity-70">{failure||"No downloads yet"}</p>}</>}
      </div>
  );
  return anchor?contents:<ChromePanel browser={browser} label={"Recent "+kind} align={browser.vertical?"above":"right"}>
    {contents}
  </ChromePanel>;
}

export function sectionDate(time?:number){
  if(!time)return "Earlier";
  const date=new Date(time),today=new Date();
  if(date.toDateString()===today.toDateString())return "Today";
  today.setDate(today.getDate()-1);
  return date.toDateString()===today.toDateString()?"Yesterday":date.toLocaleDateString(undefined,{dateStyle:"long"});
}

type Row={link?:string;url:string;title:string;time?:number;status?:string;index?:number};

export default function Library({browser:b, tab=b.active}:{browser:Browser; tab?:Browser["active"]}){
  const {url,title}=tab;
  const history=url==="micro://history", downloads=url==="micro://downloads";
  const visits=useHistory(b,history);
  const [filter,change]=useState<DownloadFilter>({types:[],when:""});
  const [query,search]=useState("");
  const [selected,select]=useState<string[]>([]);
  const [error,fail]=useState("");
  const manage=b.manageDownloads;
  const handle=(task:Promise<void>)=>{fail("");task.catch(e=>fail(String(e)))};
  useEffect(()=>{if(downloads)handle(manage("list"))},[downloads,manage]);
  const rows:Row[]=downloads?b.downloadList.entries.map(({path,status,time,link},index)=>({link,
    url:path,title:path.split(/[\\/]/).pop()||path,status,time,index
  })):history?visits.items:[...b.bookmarks].reverse();
  const sections=new Map<string,Row[]>();
  const term=query.trim().toLowerCase();
  let count=0;
  const now=new Date();
  for(const row of rows){
    if(downloads&&!accepts(row.title,row.time,filter,now))continue;
    if(!(row.title+" "+row.url).toLowerCase().includes(term))continue;
    count++;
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
        {downloads&&<><Filters filter={filter} change={change} count={count}/><button onClick={()=>handle(manage("folder"))}>Open folder</button><button title="Keep files on disk" onClick={()=>handle(manage("clear"))}>Clear list</button></>}
      </div>
    </header>
    <div className="library-body">
      {(error||visits.error)&&<p role="alert">{error||visits.error}</p>}
      {!sections.size&&<p className="pt-16 text-center opacity-70">{term||downloads&&(filter.when||filter.types.length)?"No matching results":history?"No browsing history yet":downloads?"No downloads yet":"Your saved pages will appear here"}</p>}
      {[...sections].map(([date,items])=><section key={date}>
        <h2>{date}</h2>
        {items.map(row=><div className="library-row" key={row.url+String(row.index??"")} onContextMenu={!history&&!downloads?e=>b.bookmarkMenu(e,row.url):undefined}>
          {history&&<>
            <input type="checkbox" aria-label={"Select "+row.title} checked={selected.includes(row.url)} onChange={e=>select(e.target.checked?[...selected,row.url]:selected.filter(u=>u!==row.url))}/>
            <time>{row.time?new Date(row.time).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"}):""}</time>
          </>}
          {downloads?(row.link&&b.settings.siteIcons?<Favicon url={row.link}/>:<span className="file-mark">↓</span>):b.settings.siteIcons&&URL.canParse(row.url)&&<Favicon url={row.url}/>}
          <button className="library-title" data-href={downloads?undefined:row.url} title={row.url} onClick={()=>downloads?handle(manage("show",row.index,row.url)):b.openBookmark(row.url)}>
            <span>{row.title||row.url}</span><small>{row.status||(URL.canParse(row.url)?new URL(row.url).host:row.url)}</small>
            {downloads&&row.status==="Downloading"&&<DownloadBar browser={b} path={row.url} time={row.time}/>}
          </button>
          <CopyLink url={downloads?row.link||"":row.url}/>
          {downloads&&<button onClick={()=>handle(manage("show",row.index,row.url))} title="Show in folder" aria-label="Show in folder">
            <svg className="size-4" viewBox="0 0 20 20" stroke="currentColor" fill="none" strokeWidth="1.5"><path d="M2 4h6l2 2h8v11H2Z"/></svg>
          </button>}
          <button disabled={row.status==="Downloading"} aria-label={"Remove "+row.title} title={downloads?"Remove from list":"Remove"} onClick={()=>remove(row)}><CloseIcon className="size-4"/></button>
        </div>)}
      </section>)}
    </div>
  </section>;
}
