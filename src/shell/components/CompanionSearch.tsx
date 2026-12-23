import {useEffect,useRef} from "react";
import type {BrowserSettings} from "../../browser/types";
import {companionSites,frequentSites} from "../../browser/companion";
import type {CompanionSearch} from "../useCompanionSearch";
import Toggle from "./Toggle";
import {Portrait} from "./Pets";
import {useTranslate} from "../locale";

type Props={settings:BrowserSettings;search:CompanionSearch};
const row="flex items-center justify-between gap-4 py-3 text-sm";
const button="rounded-lg bg-zinc-500/10 px-3 py-2 text-xs hover:bg-zinc-500/20 disabled:opacity-50";
const link="text-xs font-medium text-indigo-600 dark:text-indigo-300 hover:underline";

function Listening({search,settings}:Props) {
  const t=useTranslate();
  return <>
    <p className="text-sm font-semibold">{t("Click to speak (recommended)")}</p>
    <p className="mt-1 text-xs opacity-80">{t("Use the microphone or your voice shortcut to dictate locally. Review the words before searching.")}</p>
    <label className={row}>
      <span>{t("Always listen for “Hey Micro”")}
        <span className="mt-1 block text-xs opacity-75">{t("For this session only. Keeps the microphone active and may use more memory and battery. Say “Hey Micro”, pause, then speak. Stops in private browsing or when you close Micro or switch profiles.")}</span>
      </span>
      <Toggle checked={!!search?.always} disabled={!search?.enabled || !settings.companion.voice || search.privateMode}
        onChange={e=>search.setAlways(e.target.checked)}/>
    </label>
    {search?.always && <p role="status" className="text-xs font-medium">{search.listening?t("Listening for “Hey Micro”"):t("Wake phrase paused while the panel is open.")}</p>}
    {search?.error && !search.view && <p role="alert" className="text-sm text-red-600">{search.error}</p>}
  </>;
}

export function CompanionPreferences({search,settings,update}:Props & {update:(patch:Partial<BrowserSettings["companion"]>)=>void}) {
  const t=useTranslate();
  const prefs=settings.companion;
  const sites=companionSites(settings).filter(s=>s.enabled);
  const selected=sites.filter(site=>!prefs.excluded.includes(site.url)).length;
  return <>
    <h3 className="general-heading">{t("Companion search")}</h3>
    <div className="settings-card">
      <label className={row}>{t("Click your pet to search")}
        <Toggle checked={prefs.enabled} onChange={e=>update({enabled:e.target.checked})}/>
      </label>
      {prefs.enabled && <>
        <label className={row}>{t("Voice input")}
          <Toggle checked={prefs.voice} onChange={e=>update({voice:e.target.checked})}/>
        </label>
        {prefs.voice && <Listening search={search} settings={settings}/>}
        <details className="py-3 text-sm">
          <summary className="cursor-pointer">{t("Search providers")} · {selected}/{sites.length}</summary>
          <div className="my-2 flex gap-3">
            <button className={link} onClick={()=>update({excluded:[]})}>{t("Select all")}</button>
            <button className={link} onClick={()=>update({excluded:sites.map(site=>site.url)})}>{t("Deselect all")}</button>
          </div>
          <div className="grid gap-1" style={{gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))"}}>
            {sites.map(site=><label key={site.keys+site.url} className="flex items-center gap-2 py-1">
              <input type="checkbox" checked={!prefs.excluded.includes(site.url)} onChange={e=>update({excluded:e.target.checked?
                prefs.excluded.filter(url=>url!==site.url):[...prefs.excluded,site.url]})}/>
              <span className="truncate">{site.name}</span><small className="opacity-60">{site.keys.split(" ")[0]}</small>
            </label>)}
          </div>
        </details>
        {(["recommend","history"] as const).map(key=><div key={key} className={row}>
          <label className="flex flex-1 items-center justify-between gap-2">{t(key==="recommend"?"Suggest frequent searches":"Save companion search history")}
            <Toggle checked={prefs[key]} onChange={e=>update({[key]:e.target.checked})}/>
          </label>
          {key==="history" && <button className={link} onClick={()=>search.open("history")}>{t("View")}</button>}
          <button className={link} onClick={()=>search.clear(key==="history"?"recent":"frequent")}>{t(key==="history"?"Clear history":"Clear suggestions")}</button>
        </div>)}
        <p className="pb-3 text-xs opacity-75">{t("This profile keeps up to 50 recent searches and 50 frequent searches separately. Clear both to remove all companion searches. Browser history is separate.")}</p>
        <details className="pb-3 text-sm"><summary className="cursor-pointer">{t("Edit keys in Settings > Shortcuts")}</summary>
          {(["petSearch","petVoice","petHistory","petListening"] as const).map((key,i)=>
            <div className={row} key={key}>{t(["Search","Microphone","History","Listening controls"][i])}<kbd>{settings.shortcuts[key]}</kbd></div>)}
        </details>
      </>}
    </div>
  </>;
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
  const entries=history?s.log.recent:s.log.frequent.filter(entry=>entry.count>1 && available.some(site=>site.url===entry.provider)).slice(0,4);
  useEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  useEffect(()=>{if (!s.dictating) input.current?.focus()},[s.view,s.dictating]);
  return <dialog ref={dialog} aria-label={t("Companion search")} onCancel={s.close}
    onClick={e=>{if(e.target===dialog.current)s.close()}}
    className="m-auto w-[min(92vw,480px)] rounded-3xl bg-white text-zinc-900 shadow-xl backdrop:bg-black/20 dark:bg-zinc-900 dark:text-white">
    <div className="p-5 text-sm">
      <div className="mb-4 flex items-center gap-3">
        <Portrait name={pet.character} size={48} full={pet.fullBody[pet.character]}/>
        <strong className="min-w-0 flex-1 truncate">{pet.nickname || pet.character}</strong>
        <button className={link} onClick={()=>s.open(history?"search":"history")}>{t(history?"Search":"History")}</button>
        {prefs.voice && <button className={link} onClick={()=>s.open(s.view==="listening"?"search":"listening")}>{t(s.view==="listening"?"Back":s.always?"Voice on":"Voice")}</button>}
        <button className={button} aria-label={t("Close")} onClick={s.close}>×</button>
      </div>
      {s.view==="listening" ? <Listening search={s} settings={settings}/> : <>
        {!history && <form onSubmit={e=>{e.preventDefault();void submit()}}>
          <input ref={input} className="w-full rounded-xl bg-zinc-500/10 p-3 text-base" maxLength={512}
            aria-label={t("Search with companion")} placeholder={t("Try gh rust or search YouTube for jazz")}
            value={s.query} onChange={e=>{s.setQuery(e.target.value);s.setError("")}} readOnly={s.dictating}/>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select aria-label={t("Search provider")} className="min-w-0 flex-1 rounded-lg bg-zinc-100 p-2 dark:bg-zinc-800"
              value={s.provider} onChange={e=>{s.setProvider(e.target.value);s.setError("")}}>
              <option value="">{t("Auto · use shortcuts")}</option>
              {available.map(site=><option key={site.keys+site.url} value={site.url}>{site.name}</option>)}
            </select>
            {prefs.voice && <button type="button" aria-pressed={s.dictating} className={button+" aria-pressed:bg-red-500/20"}
              title={settings.shortcuts.petVoice} onClick={()=>s.open("search",true)}>{t(s.dictating?"Stop":"Speak")}</button>}
            <button className="rounded-lg bg-indigo-600 px-3 py-2 text-white disabled:opacity-50" disabled={s.pending || s.dictating || !available.length}>{t("Search")}</button>
          </div>
          {s.dictating && <p role="status" className="mt-2">{t("Listening locally. Speak now, then review your search.")}</p>}
          {!available.length && <p role="alert">{t("Enable at least one provider in Settings > Features > Pets.")}</p>}
        </form>}
        {(history || suggestions.length>0 || (prefs.recommend && entries.length>0)) && <section className="mt-4">
          <div className="flex justify-between gap-3"><strong>{t(history?"Search history":"Frequently used")}</strong>
            {(entries.length>0 || (!history && suggestions.length>0)) && <button className={link} onClick={()=>s.clear(history?"recent":"frequent")}>{t("Clear")}</button>}
          </div>
          {!history && <div className="my-2 flex flex-wrap gap-1">
            {suggestions.map(site=><button key={site.keys+site.url} className={button+" aria-pressed:ring-2 aria-pressed:ring-indigo-500"}
              aria-pressed={site.url===s.provider} onClick={()=>{s.setProvider(site.url===s.provider?"":site.url);input.current?.focus()}}>{site.name}</button>)}
          </div>}
          {s.privateMode ? <p>{t("Companion history is unavailable in private browsing.")}</p>
            : history && !entries.length && <p>{t("No saved searches.")}</p>}
          <div className="max-h-[38vh] overflow-auto">
            {entries.map((entry,i)=>{
              const site=sites.find(site=>site.url===entry.provider);
              const allowed=available.some(item=>item.url===entry.provider);
              return <button key={i} disabled={!allowed} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-zinc-500/10 disabled:opacity-50"
                onClick={()=>{s.setProvider(entry.provider);s.setQuery(entry.query);s.open()}}>
                <span className="flex-1 truncate">{entry.query}</span><small>{site?.name} · {allowed?(history?new Date(entry.time).toLocaleDateString():entry.count+"×"):t("Unavailable")}</small>
              </button>
            })}
          </div>
        </section>}
      </>}
      {s.error && <p className="mt-3 text-sm text-red-600 dark:text-red-300" role="alert">{s.error}</p>}
    </div>
  </dialog>;
}
