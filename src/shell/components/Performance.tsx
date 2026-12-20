import Toggle from "./Toggle";
import {useState} from "react";
import type {BrowserSettings} from "../../browser/types";

type Policy = BrowserSettings["sleep"];
const modes = [
  ["memory", "Memory saver", 0],
  ["balanced", "Balanced", 2],
  ["speed", "Performance", 3],
] as const;
const row = "flex items-center justify-between gap-4 border-b border-zinc-500/15 py-5 text-sm";
const control = "rounded-lg border border-zinc-500/20 bg-white px-3 py-2 text-sm dark:bg-zinc-800";

export default function PerformanceSettings({policy,onChange}:{policy:Policy;onChange:(value:Policy)=>void}) {
  const [site,setSite]=useState("");
  const [error,setError]=useState("");
  const update=(patch:Partial<Policy>)=>onChange({...policy,...patch});
  function add() {
    try {
      const value=site.trim();
      const url=new URL(value.includes("://") ? value : "https://"+value);
      const host=url.hostname.replace(/\.$/,"");
      if (!["https:","http:"].includes(url.protocol) || !host || url.username || url.password) throw Error();
      if (policy.exceptions.includes(host)) {setError("This site is already listed.");return;}
      update({exceptions:[...policy.exceptions,host]});
      setSite("");setError("");
    } catch {setError("Enter a hostname or an HTTP or HTTPS URL.");}
  }

  if (!navigator.userAgent.includes("Windows")) return <p className={row}>Automatic tab sleep currently requires Windows.</p>;
  return <>
    <label className={row}>
      <span>Put inactive tabs to sleep
        <small className="mt-1 block opacity-70">Sleeping tabs pause in place and keep their Back and Forward history. Pinned tabs stay awake unless memory runs critically low. Turning this off limits sleep to critical memory pressure.</small>
      </span>
      <Toggle checked={policy.enabled} onChange={e=>update({enabled:e.target.checked})}/>
    </label>
    <label className={row}>
      <span>Sleep inactive tabs after
        <small className="mt-1 block opacity-70">Both split panes, media playback and edited forms stay awake.</small>
      </span>
      <select className={control} disabled={!policy.enabled} value={policy.minutes} onChange={e=>update({minutes:Number(e.target.value)})}>
        {[1,5,15,30,60,120].map(n=><option key={n} value={n}>{n===1?"1 minute":n===60?"1 hour":n===120?"2 hours":n+" minutes"}</option>)}
      </select>
    </label>
    <fieldset className="min-w-0 border-b border-zinc-500/15 py-5 text-sm" disabled={!policy.enabled}>
      <legend className="float-left w-full">Resource preference</legend>
      <p className="clear-both pt-1 text-xs opacity-70">Recent background tabs kept awake after the sleep timer expires. Critical memory pressure can override this preference.</p>
      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2">
        {modes.map(([value,label,count])=>
          <label key={value} className="flex cursor-pointer items-start gap-2 rounded-xl border border-zinc-500/25 p-3 transition-colors hover:bg-zinc-500/5 has-checked:border-indigo-500 has-checked:bg-indigo-500/10 has-disabled:cursor-default has-disabled:opacity-70">
            <input type="radio" className="mt-1 accent-indigo-500" name="resource-mode" value={value} checked={policy.preference===value} onChange={()=>update({preference:value})}/>
            <span>{label}<small className="mt-1 block opacity-75">{count} tabs kept awake</small></span>
          </label>)}
      </div>
      {policy.enabled && policy.preference==="memory" && <p className="mt-2 text-xs opacity-70">Memory-heavy tabs can sleep halfway through the timer.</p>}
    </fieldset>
    <div className={row}>
      <span>Live webview limit
        <small className="mt-1 block opacity-70">Micro can keep up to 64 pages in memory at once. With sleep on, it starts unloading eligible tabs above 24 live pages. Unloaded tabs reload when selected.</small>
      </span>
      <span className="shrink-0 rounded-lg bg-zinc-500/10 px-3 py-1.5 font-medium tabular-nums">64 pages</span>
    </div>
    <div className="py-5 text-sm">
      <label htmlFor="site-exception">Always keep these sites awake</label>
      <p className="mt-1 text-xs opacity-70">Includes all subdomains, even under memory pressure.</p>
      <form className="mt-4 flex gap-2" onSubmit={e=>{e.preventDefault();add();}}>
        <input id="site-exception" className={control+" min-w-0 flex-1"} placeholder="Website or URL" value={site} onChange={e=>setSite(e.target.value)}/>
        <button className={control} disabled={!site.trim()}>Add</button>
      </form>
      {error && <p role="alert" className="mt-2 text-xs text-red-500">{error}</p>}
      {policy.exceptions.map(host=><div key={host} className={row}><span className="truncate">{host}</span>
        <button className={control} onClick={()=>update({exceptions:policy.exceptions.filter(v=>v!==host)})}>Remove</button></div>)}
    </div>
  </>;
}
