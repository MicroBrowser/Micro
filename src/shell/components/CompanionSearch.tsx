import {Glyph as UiMark} from "./Glyph";
import {LetterIcons} from "./Tabs";
import {useContext,useEffect,useLayoutEffect,useRef,useState} from "react";
import type {BrowserSettings} from "../../browser/types";
import {companionSites,frequentSites,matchingSearches,providerMatches,typedSite} from "../../browser/companion";
import type {CompanionSearch} from "../useCompanionSearch";
import {SearchIcon} from "./Icons";
import Toggle from "./Toggle";
import {Portrait} from "./Pets";
import {useTranslate} from "../locale";

type Props={settings:BrowserSettings;search:CompanionSearch};
const row="flex items-center justify-between gap-4 py-3 text-sm";
function Listening({search,settings}:Props) {
  const t=useTranslate();
  return <>
    {settings.pet.desktop && !search?.desktop ? <p className="py-3 text-sm">Use listening controls in the desktop pet chat.</p> : <label className={row}>
      <span>{t("Always listen for “Hey Micro”")}
        <small>{t("This session only. Keeps the microphone active and uses more battery. Say “Hey Micro”, pause, then speak.")}</small>
        {search?.privateMode && <small>{t("Unavailable in private browsing.")}</small>}
      </span>
      <Toggle checked={!!search?.always} disabled={!search?.enabled || !settings.companion.voice || search.privateMode}
        onChange={e=>search.setAlways(e.target.checked)}/>
    </label>}
    {search?.always && <p role="status" className="pb-3 text-xs">{search.listening?t("Listening for “Hey Micro”"):t("Wake phrase paused while the panel is open.")}</p>}
    {search?.error && !search.view && <p role="alert" className="text-sm text-red-600">{search.error}</p>}
  </>;
}

type Patch=(patch:Partial<BrowserSettings["companion"]>)=>void;
function ProviderChoices({settings,update}:{settings:BrowserSettings;update:Patch}){
  const t=useTranslate();
  const [filter,setFilter]=useState("");
  const {excluded}=settings.companion;
  const sites=companionSites(settings).filter(site=>site.enabled);
  const selected=sites.filter(site=>!excluded.includes(site.url)).length;
  const visible=sites.filter(site=>(site.name+" "+site.keys).toLowerCase().includes(filter.trim().toLowerCase()));
  function choose(yes:boolean) {
    const next=new Set(excluded);
    for(const site of visible) {
      if(yes)next.delete(site.url);
      else next.add(site.url);
    }
    update({excluded:[...next]});
  }
  return <details className="pet-choices">
    <summary>{t("Search providers")}<span>{selected} / {sites.length}</span></summary>
    <div className="pet-provider-tools">
      <label className="shortcut-filter"><SearchIcon className="size-4 shrink-0 opacity-65"/>
        <input aria-label={t("Find a provider")} placeholder={t("Name or shortcut")} type="search" value={filter} onChange={e=>setFilter(e.target.value)}/>
      </label>
      <button disabled={visible.every(site=>!excluded.includes(site.url))} onClick={()=>choose(true)}>{t(filter.trim()?"Select results":"Select all")}</button>
      <button disabled={visible.every(site=>excluded.includes(site.url))} onClick={()=>choose(false)}>{t(filter.trim()?"Clear results":"Deselect all")}</button>
    </div>
    <div className="pet-provider-list">
      {visible.map(site=><label key={site.url+site.keys}>
        <input type="checkbox" checked={!excluded.includes(site.url)} onChange={e=>update({excluded:e.target.checked?
          excluded.filter(url=>url!==site.url):[...excluded,site.url]})}/>
        <ProviderIcon site={site}/><span className="truncate">{site.name}</span><kbd>{site.keys.split(" ")[0]}</kbd>
      </label>)}
      {!visible.length&&<p className="py-3 text-sm">{t("No matching providers.")}</p>}
    </div>
  </details>;
}

export function CompanionPreferences({search,settings,update,editKeys}:Props & {update:Patch;editKeys:()=>void}) {
  const t=useTranslate();
  const prefs=settings.companion;
  const [feedback,setFeedback]=useState("");
  return <div className="pet-preferences">
    <h3 className="general-heading">{t("Companion search")}</h3>
    <div className="settings-card">
      <label className={row}><span>{t("Click your pet to search")}
        <small>{t("Open a search bubble and send your query to a website.")}</small></span>
        <Toggle checked={prefs.enabled} onChange={e=>update({enabled:e.target.checked})}/>
      </label>
      {prefs.enabled && <ProviderChoices settings={settings} update={update}/>}
    </div>
    {prefs.enabled && <>
      <h3 className="general-heading">{t("Voice")}</h3>
      <div className="settings-card">
        <label className={row}><span>{t("Voice input")}
          <small>{t("Click to speak (recommended)")} · {settings.shortcuts.petVoice}</small>
          <small>{t("Dictate locally and review the words before searching.")}</small></span>
          <Toggle checked={prefs.voice} onChange={e=>update({voice:e.target.checked})}/>
        </label>
        {prefs.voice && <Listening search={search} settings={settings}/>}
      </div>
      <h3 className="general-heading">{t("History and suggestions")}</h3>
      <div className="settings-card">
        {(["history","recommend"] as const).map(key=>{
          const history=key==="history";
          return <div key={key} className="pet-record">
            <label className={row}><span>{t(history?"Save companion search history":"Suggest frequent searches")}
              <small>{t(history?"Remember the last 50 searches in this profile.":"Show matching searches as you type, including recent searches if history is on.")}</small></span>
              <Toggle checked={prefs[key]} onChange={e=>update({[key]:e.target.checked})}/>
            </label>
            <div className="pet-record-actions">
              <button onClick={()=>{
                if(search.clear(history?"recent":"frequent"))setFeedback(t(history?"Search history cleared.":"Suggestions cleared."));
              }}>{t(history?"Clear history":"Clear suggestions")}</button>
            </div>
          </div>;
        })}
        <p role="status">{feedback||t("These lists are separate from browsing history. Private searches are never saved here.")}</p>
      </div>
      <h3 className="general-heading">{t("Shortcuts")}</h3>
      <div className="settings-card">
        {(["petSearch","petVoice","petHistory","petListening"] as const).map((key,i)=>
          <div className="pet-binding" key={key}>{t(["Search","Microphone","History","Listening controls"][i])}<kbd>{settings.shortcuts[key]}</kbd></div>)}
        <button className="pet-edit-keys" onClick={editKeys}>{t("Edit shortcuts")} <UiMark name="right"/></button>
      </div>
    </>}
  </div>;
}

export default function CompanionDialog({settings,search:s,submit}:Props & {submit:()=>Promise<void>}) {
  const t=useTranslate();
  const input=useRef<HTMLInputElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const {pet,companion:prefs}=settings;
  const sites=companionSites(settings);
  const available=sites.filter(site=>site.enabled && !prefs.excluded.includes(site.url));
  const suggestions=prefs.recommend && !s.privateMode ? frequentSites(s.log.frequent,available) : [];
  const history=s.view==="history";
  const listening=s.view==="listening";
  const platform=available.find(site=>site.url===s.provider);
  const typed=platform?undefined:typedSite(s.query,available);
  const selected=platform?.url||typed?.url;
  const filtered=platform?[]:providerMatches(s.query,available);
  const providers=filtered.length?filtered:[...suggestions,...available.filter(site=>!suggestions.includes(site))];
  const entries=history?s.log.recent:[];
  const matches=settings.autocomplete!==false&&platform&&!s.privateMode && prefs.recommend && !s.dictating
    ? matchingSearches(s.log,s.query,available,platform.url,prefs.history) : [];
  function chooseProvider(url:string,text=""){
    s.setProvider(url);
    s.setQuery(text);
    s.setError("");
    input.current?.focus();
  }
  function type(text:string){
    if(!platform&&/\s/.test(text.trimStart())){
      const site=typedSite(text,available);
      if(site){chooseProvider(site.url,text.trimStart().replace(/^\S+\s*/,""));return}
      s.setError("Choose a provider first.");
      return;
    }
    s.setQuery(text);
    s.setError("");
  }
  const [cursor,setCursor]=useState(-1);
  const active=cursor>=0&&cursor<matches.length?cursor:-1;
  function chooseMatch(index:number){
    const entry=matches[index];
    s.setProvider(entry.provider);
    s.setQuery(entry.query);
    s.setError("");
    setCursor(-1);
    input.current?.focus();
  }
  useEffect(()=>setCursor(-1),[selected,s.query]);
  useLayoutEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    const position=()=>{
      const x=s.anchor?.x ?? window.innerWidth-65;
      const y=s.anchor?.y ?? window.innerHeight-64;
      const left=Math.max(12,Math.min(x-node.offsetWidth/2,window.innerWidth-node.offsetWidth-12));
      node.style.left=left+"px";
      node.style.top=Math.max(12,Math.min(y-node.offsetHeight+46,window.innerHeight-node.offsetHeight-12))+"px";
      node.style.setProperty("--head",Math.max(38,Math.min(x-left,node.offsetWidth-38))+"px");
    };
    position();
    const observer=new ResizeObserver(position);
    observer.observe(node);
    window.addEventListener("resize",position);
    return ()=>{observer.disconnect();window.removeEventListener("resize",position);node.close()};
  },[s.anchor]);
  useEffect(()=>{if (!s.dictating) input.current?.focus()},[s.view,s.dictating,s.sent]);
  useEffect(()=>{
    dialog.current?.querySelector(".pet-providers [aria-pressed=true]")?.scrollIntoView({block:"nearest",inline:"nearest"});
  },[selected,s.view,filtered.length]);
  return <dialog ref={dialog} aria-label={t("Companion search")} onCancel={s.close}
    onClick={e=>{if(e.target===dialog.current)s.close()}} className="pet-chat">
    <div className="pet-bubble">
      <div className="mb-3 flex items-center gap-1 pl-1">
        <strong className="min-w-0 flex-1 truncate">{history?t("Search history"):listening?t("Voice input"):pet.nickname || pet.character}</strong>
        {history&&<button type="button" onClick={()=>s.open("search")}>{t("Back")}</button>}
        {prefs.voice && <button aria-label={t("Listening controls")} title={t("Listening controls")} aria-pressed={listening} onClick={()=>s.open(listening?"search":"listening")}><Glyph path="M4 8v8m4-12v16m4-10v4m4-8v12m4-10v8"/></button>}
        <button aria-label={t("Close")} onClick={s.close}><Glyph path="M6 6l12 12M18 6 6 18"/></button>
      </div>
      {listening ? <Listening search={s} settings={settings}/> : history ? <>
        {s.privateMode ? <p>{t("Companion history is unavailable in private browsing.")}</p>
          : !entries.length ? <p>{t(prefs.history?"No saved searches.":"Search history is off in Settings > Pets.")}</p>
          : <><div className="max-h-[38vh] overflow-auto">
            {entries.map((entry,i)=>{
              const site=available.find(item=>item.url===entry.provider);
              return <button key={i} disabled={!site} className="w-full text-left" onClick={()=>{s.setProvider(entry.provider);s.setQuery(entry.query);s.open()}}>
                {site && <ProviderIcon site={site}/>}<span className="flex-1 truncate">{entry.query}</span><small>{site?.name ?? t("Unavailable")} · {new Date(entry.time).toLocaleDateString()}</small>
              </button>;
            })}
          </div><button onClick={()=>s.clear("recent")}>{t("Clear history")}</button></>}
      </> : s.sent ? <div role="status">
        <p className="ml-auto mb-3 w-fit max-w-[85%] truncate rounded-2xl rounded-br-sm bg-zinc-500/15 px-3 py-2">{s.sent.query}</p>
        <p>{t("Opened in")} {sites.find(site=>site.url===s.sent?.provider)?.name}</p>
      </div> : <form onSubmit={e=>{
        e.preventDefault();
        if(platform)void submit();
        else if(typed||filtered.length===1)chooseProvider((typed??filtered[0]).url);
        else s.setError("Choose a provider first.");
      }}>
        <p className="mb-1 px-1 text-xs opacity-70">{platform?"Search "+platform.name:t("Choose a provider or type a shortcut followed by a space.")}</p>
        <div className="pet-providers" aria-label={t("Search providers")} role="group" onWheel={e=>{
          if(!e.deltaX&&!e.ctrlKey&&!e.shiftKey)e.currentTarget.scrollLeft+=e.deltaY;
        }}>
          {providers.map(site=>
            <button type="button" key={site.url+site.keys} aria-label={site.name} title={site.name+" "+site.keys} aria-pressed={selected===site.url}
              onClick={()=>{
                chooseProvider(platform?.url===site.url?"":site.url,platform&&platform.url!==site.url?s.query:"");
              }}>
              <ProviderIcon site={site}/>{site.keys&&<kbd>{site.keys.split(" ")[0]}</kbd>}{site.name}
            </button>)}
        </div>
        <div className="pet-composer">
          <input ref={input} className="min-w-0 flex-1 bg-transparent outline-none" maxLength={512}
            aria-label={t("Search with companion")} placeholder={s.dictating?t("Listening…"):platform?"Search "+platform.name+"…":"Type a shortcut, like yt…"}
            role="combobox" aria-autocomplete="list" aria-expanded={matches.length>0}
            aria-controls={matches.length?"pet-matches":undefined} aria-activedescendant={active>=0?"pet-match-"+active:undefined}
            onKeyDown={e=>{
              if(e.nativeEvent.isComposing)return;
              if(!platform&&e.key==="Tab"&&!e.shiftKey&&(typed||filtered.length===1)){
                e.preventDefault();chooseProvider((typed??filtered[0]).url);return;
              }
              if(platform&&!s.query&&e.key==="Backspace"){e.preventDefault();chooseProvider("");return}
              if(!matches.length)return;
              if(e.key==="ArrowDown"||e.key==="ArrowUp"){
                e.preventDefault();
                setCursor(e.key==="ArrowDown"?(active+1)%matches.length:active<=0?matches.length-1:active-1);
              }else if(e.key==="Enter"&&active>=0){
                e.preventDefault();chooseMatch(active);
              }
            }}
            value={s.query} onChange={e=>type(e.target.value)} readOnly={s.dictating||s.pending}/>
          {prefs.voice && <button type="button" aria-label={t(s.dictating?"Stop listening":"Start voice input")} aria-pressed={s.dictating}
            title={settings.shortcuts.petVoice} onClick={()=>s.open("search",true)}><Glyph path={s.dictating?"M6 6h12v12H6z":"M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 11a7 7 0 0 0 14 0 M12 18v4M9 22h6"}/></button>}
          <button type="submit" aria-label={t("Search")} disabled={s.pending||s.dictating||(!platform&&!typed&&filtered.length!==1)||!s.query.trim()}><Glyph path="M5 11l7-7 7 7M12 4v16"/></button>
        </div>
        {matches.length>0&&<div id="pet-matches" role="listbox" aria-label={t("Suggested searches")} className="mt-2 border-t border-zinc-500/20 pt-1">
          {matches.map((entry,index)=>{
            const site=available.find(item=>item.url===entry.provider)!;
            return <button key={index} id={"pet-match-"+index} role="option" type="button" tabIndex={-1}
              aria-selected={active===index} className="w-full text-start aria-selected:bg-zinc-500/15"
              onPointerDown={e=>e.preventDefault()} onClick={()=>chooseMatch(index)}>
              <ProviderIcon site={site}/><span className="flex-1 truncate">{entry.query}</span><small>{site.name}</small>
            </button>;
          })}
        </div>}
        {s.dictating && <p role="status" className="mt-2">{t("Listening locally. Speak now, then review your search.")}</p>}
        {!available.length && <p role="alert">{t("Enable at least one provider in Settings > Pets.")}</p>}
      </form>}
      {s.error && <p className="mt-3 text-red-600 dark:text-red-300" role="alert">{s.error}</p>}
    </div>
    <div className="pet-speaker"><Portrait name={pet.character} size={44} full={pet.fullBody[pet.character]}/></div>
  </dialog>;
}

function Glyph({path}:{path:string}) {
  return <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>;
}

function ProviderIcon({site}:{site:BrowserSettings["searchSites"][number]}) {
  if (useContext(LetterIcons)) return <span aria-hidden className="grid size-4 place-items-center rounded bg-zinc-500/15 text-[11px] font-semibold">{site.name[0]?.toUpperCase()}</span>;
  if (site.icon) return <img alt="" src={"/"+site.icon+".png"} className="size-4"/>;
  if (!site.custom && site.name==="YouTube") return <svg aria-hidden width="17" height="16" viewBox="0 0 24 24"><rect y="4" width="24" height="16" rx="5" fill="#f03"/><path fill="white" d="M10 8l6 4-6 4z"/></svg>;
  if (!site.custom && site.name==="Reddit") return <svg aria-hidden width="17" height="17" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#ff4500"/><path stroke="white" fill="none" d="M12 10l1-5 4 1"/><g fill="white"><circle cx="18" cy="6" r="1.5"/><ellipse cx="12" cy="14" rx="8" ry="5"/><circle cx="5" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g><g fill="#ff4500"><circle cx="9" cy="13" r="1.3"/><circle cx="15" cy="13" r="1.3"/></g><path stroke="#ff4500" fill="none" d="M9 16q3 2 6 0"/></svg>;
  return <span aria-hidden className="grid size-4 place-items-center rounded bg-zinc-500/15 text-[10px] font-bold">{site.name==="GitHub"?"GH":site.name[0]}</span>;
}
