import {useTranslate} from "../locale";
import Toggle from "./Toggle";
import {PlusIcon} from "./Icons";
import {useState} from "react";
import type {BrowserSettings} from "../../browser/types";

type Policy = BrowserSettings["sleep"];
const modes = [
  ["balanced", "Balanced", "Keep recent tabs ready and put less active tabs to sleep."],
  ["memory", "Memory saver", "Put memory-intensive tabs to sleep sooner."],
  ["speed", "Performance", "Keep more recent tabs ready for faster switching."],
] as const;
const row = "flex items-center justify-between gap-4 border-b border-zinc-500/15 py-5 text-sm";
const control = "rounded-lg border border-zinc-500/20 bg-white px-3 py-2 text-sm dark:bg-zinc-800";

export default function PerformanceSettings({policy,onChange}:{policy:Policy;onChange:(value:Policy)=>void}) {
  const [adding,setAdding]=useState(false);
  const [site,setSite]=useState("");
  const [error,setError]=useState("");
  const update=(patch:Partial<Policy>)=>onChange({...policy,...patch});
  const t=useTranslate();
  function add() {
    try {
      const value=site.trim();
      const url=new URL(value.includes("://") ? value : "https://"+value);
      const host=url.hostname.replace(/\.$/,"");
      if (!["https:","http:"].includes(url.protocol) || !host || url.username || url.password) throw Error();
      if (policy.exceptions.includes(host)) {setError("This site is already listed.");return;}
      update({exceptions:[...policy.exceptions,host]});
      setSite("");setError("");setAdding(false);
    } catch {setError("Enter a hostname or an HTTP or HTTPS URL.");}
  }

  if (!navigator.userAgent.includes("Windows")) return <p className={row}>Automatic tab sleep currently requires Windows.</p>;
  return <>
    <h3 className="general-heading">{t("Sleeping tabs")}</h3>
    <div className="settings-card">
    <label className={row}>
      <span>{t("Put inactive tabs to sleep")}
        <small className="mt-1 block opacity-70">{t("Sleeping tabs pause in place and keep their Back and Forward history. Pinned tabs stay awake unless memory runs critically low. Turning this off limits sleep to critical memory pressure.")}</small>
      </span>
      <Toggle checked={policy.enabled} onChange={e=>update({enabled:e.target.checked})}/>
    </label>
    <label className={row}>
      <span>{t("Sleep inactive tabs after")}
        <small className="mt-1 block opacity-70">{t("Both split panes, media playback and edited forms stay awake.")}</small>
      </span>
      <select className={control} disabled={!policy.enabled} value={policy.minutes} onChange={e=>update({minutes:Number(e.target.value)})}>
        {[1,5,15,30,60,120].map(n=><option key={n} value={n}>{n===1?"1 minute":n===60?"1 hour":n===120?"2 hours":n+" minutes"}</option>)}
      </select>
    </label>
    </div>
    <h3 className="general-heading">{t("Resource preferences")}</h3>
    <div className="settings-card">
    <label className={row}>
      <span>{t("Resource preference")}
        <small className="mt-1 block opacity-70">{t(modes.find(([value])=>value===policy.preference)?.[2] ?? "")}</small>
      </span>
      <select aria-label="Resource preference" className={control+" disabled:opacity-50"}
        disabled={!policy.enabled} value={policy.preference}
        onChange={event=>update({preference:event.target.value as Policy["preference"]})}>
        {modes.map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}
      </select>
    </label>
    </div>
    <h3 className="general-heading">{t("Always keep these sites awake")}</h3>
    <div className="settings-card"><div className="py-5 text-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs opacity-75">{t("Includes all subdomains, even under memory pressure.")}</p>
        <button className={control+" inline-flex items-center gap-1.5 shrink-0"} aria-expanded={adding}
          onClick={()=>{setAdding(!adding);setError("");setSite("")}}>
          {!adding&&<PlusIcon className="size-4"/>}{t(adding?"Cancel":"Add site…")}
        </button>
      </div>
      {adding&&<form className="mt-4 flex gap-2" onSubmit={e=>{e.preventDefault();add();}}>
        <input autoFocus aria-label={t("Website or URL")} id="site-exception" className={control+" min-w-0 flex-1"} placeholder="Website or URL" value={site} onChange={e=>setSite(e.target.value)}/>
        <button className={control} disabled={!site.trim()}>{t("Add")}</button>
      </form>}
      {error && <p role="alert" className="mt-2 text-xs text-red-500">{error}</p>}
      {policy.exceptions.map(host=><div key={host} className={row}><span className="truncate">{host}</span>
        <button className={control} onClick={()=>update({exceptions:policy.exceptions.filter(v=>v!==host)})}>{t("Remove")}</button></div>)}
    </div></div>
  </>;
}
