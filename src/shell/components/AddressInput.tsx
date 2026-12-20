import { remoteSearch } from "../../browser/search";
import { useEffect,useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { completion, suggest, type Visit, type Suggestion } from "../../browser/suggestions";
import type { useBrowser } from "../useBrowser";

export type Sources = ReturnType<typeof useBrowser>["suggestions"];
type Props = {
  sources: Sources;
  inputRef?: RefObject<HTMLInputElement|null>;
  address?: string;
  setAddress?: (text:string)=>void;
  current?: string;
  placeholder: string;
  onNavigate: (text:string)=>void;
  dismiss?: ()=>void;
};

export const displayUrl = (url:string) => url.replace(/^https?:\/\//i,"");

export default function AddressInput({sources,inputRef,address,setAddress,current,placeholder,onNavigate,dismiss}:Props) {
  const id=useId();
  const list=useRef<HTMLDivElement>(null);
  const [local,setLocal]=useState("");
  const [history,setHistory]=useState<Visit[]>([]);
  const [focused,setFocused]=useState(false);
  const [cursor,setCursor]=useState(-1);
  const [requested,setRequested]=useState(false);
  const [completed,setCompleted]=useState(false);
  const fieldRef=useRef<HTMLInputElement>(null);
  const field=inputRef??fieldRef;
  const value=address??local;
  const home=address===undefined;
  const options=focused && !completed && (requested || value.trim()) ? suggest(value===current?"":value,sources.tabs,sources.bookmarks,history) : [];
  const [matches,setMatches]=useState<string[]>([]);
  const {provider,sites}=sources;
  const query=focused&&!completed&&value!==current?value.trim():"";
  useEffect(()=>{
    setMatches([]);
    if(!provider?.enabled||!provider.suggestions||!query)return;
    const controller=new AbortController();
    const timer=setTimeout(()=>{
      remoteSearch(provider,query,sites,controller.signal).then(list=>{
        if(!controller.signal.aborted)setMatches(list);
      }).catch(()=>{});
    },250);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[provider,query,sites]);
  if(query&&provider?.enabled&&matches.length){
    options.splice(4);
    for(const url of matches)options.push({title:url,url,source:"Search"});
  }
  const selected=options[cursor];
  const candidate=completion(options,cursor,value,current);
  useLayoutEffect(()=>{
    if(completed)field.current?.setSelectionRange(value.length,value.length);
  },[completed,value,field]);
  const {recentVisits,suggestionBounds}=sources;
  useLayoutEffect(()=>{
    if(!focused || (!requested && !value))return;
    let alive=true;
    recentVisits().then(visits=>{if(alive)setHistory(visits);}).catch(console.error);
    return ()=>{alive=false;};
  },[focused,recentVisits,requested,!!value]);

  // Native child views sit above React. Only mask the menu rectangle.
  useLayoutEffect(()=>{
    const menu=list.current;
    if(!menu || home || dismiss)return;
    const update=()=>{
      const r=menu.getBoundingClientRect();
      suggestionBounds([r.left,r.top,r.right,r.bottom].map(n=>Math.max(0,Math.round(n)))).catch(console.error);
    };
    const observer=new ResizeObserver(update);
    observer.observe(menu);
    window.addEventListener("resize",update);
    return ()=>{
      observer.disconnect();
      window.removeEventListener("resize",update);
      suggestionBounds(null).catch(console.error);
    };
  },[options.length>0,home,!!dismiss,suggestionBounds]);

  function fill(option:Suggestion) {
    (setAddress??setLocal)(option.url);
    setCursor(-1);
    setCompleted(true);
    setRequested(false);
  }

  function choose(option:Suggestion) {
    setFocused(false);
    setCursor(-1);
    field.current?.blur();
    if(option.source==='Search'&&provider)onNavigate(provider.url.replace('{query}',encodeURIComponent(option.url)));
    else if(option.command)sources.command(option.command);
    else if(option.id!==undefined)sources.switchTo(option.id);
    else onNavigate(option.url);
  }
  return <>
    <input role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={options.length>0}
      aria-controls={options.length?id:undefined} aria-activedescendant={selected?id+cursor:undefined}
      ref={field} aria-keyshortcuts={candidate?"Tab":undefined} name={home?"home-search":undefined} title={current}
      aria-label={home?"Search from new tab":"Address bar"} placeholder={placeholder}
      className="min-w-0 flex-1 truncate bg-transparent text-[13px] outline-none"
      value={focused||home ? value:displayUrl(value)}
      onClick={()=>{setCompleted(false);setRequested(true);}}
      onChange={event=>{setCompleted(false);(setAddress??setLocal)(event.target.value);setCursor(-1);setFocused(true);}}
      onFocus={event=>{
        setFocused(true);setCursor(-1);
        const field=event.currentTarget;
        if(!home)requestAnimationFrame(()=>field.select());
      }}
      onBlur={()=>{setCompleted(false);setRequested(false);setFocused(false);setHistory([]);setCursor(-1);}}
      onKeyDown={event=>{
        if(event.nativeEvent.isComposing)return;
        if(event.key==="Tab" && candidate && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey){
          event.preventDefault();
          fill(candidate);
          return;
        }
        if(event.key==="ArrowDown" && (completed || (!requested && !value))){
          setCompleted(false);
          event.preventDefault();setRequested(true);setCursor(0);return;
        }
        if(event.key==="Escape"){
          event.preventDefault();setAddress?.(current??"");dismiss?.();event.currentTarget.blur();
        } else if((event.key==="ArrowDown"||event.key==="ArrowUp")&&options.length){
          event.preventDefault();
          const step=event.key==="ArrowDown"?1:-1;
          const next=cursor<0&&step<0?options.length-1:(cursor+step+options.length)%options.length;
          setCursor(next);
          list.current?.children[next]?.scrollIntoView({block:"nearest"});
        } else if(event.key==="Enter"){
          event.preventDefault();
          if(selected)choose(selected);
          else if(options[0]?.command)choose(options[0]);
          else if(value.trim().startsWith(">"))return;
          else if(value.trim()){event.currentTarget.blur();onNavigate(value);}
        }
      }}/>
    {!!options.length && <div ref={list} id={id} role="listbox" aria-label="Suggestions"
      className="absolute inset-x-0 top-full z-50 mt-1 max-h-[min(32vh,18rem)] overflow-y-auto rounded-xl border border-black/10 bg-white p-1 text-left text-zinc-900 shadow-xl dark:border-white/10 dark:bg-zinc-800 dark:text-white">
      {options.map((item,i)=><div key={item.url} id={id+i} role="option" aria-selected={i===cursor}
        onMouseMove={()=>{if(cursor!==i)setCursor(i);}}
        onMouseDown={event=>event.preventDefault()} onClick={()=>choose(item)}
        className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-sm hover:bg-zinc-500/10 aria-selected:bg-indigo-500/15">
        <span className="min-w-0 flex-1"><span className="block truncate">{item.title||displayUrl(item.url)}</span>
          {!item.command&&item.source!=='Search'&&<small className="block truncate opacity-65">{displayUrl(item.url)}</small>}</span>
        <small className="opacity-60">{item.source}</small>
        {candidate===item && <kbd title="Fill address without opening" aria-label="Tab to fill address"
          onClick={event=>{event.stopPropagation();fill(item);}}
          className="inline-flex items-center gap-1 rounded-md border border-current/15 bg-zinc-500/5 px-1.5 py-0.5 font-sans text-[11px] font-medium opacity-75 hover:opacity-100">
          Tab <svg aria-hidden="true" className="size-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 8h9m-4-4 4 4-4 4m7-9v10"/>
          </svg>
        </kbd>}
      </div>)}
    </div>}
  </>;
}
