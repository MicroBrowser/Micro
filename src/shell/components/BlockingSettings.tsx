import Toggle from "./Toggle";
import { useEffect, useState } from "react";
import type { BlockingPolicy, blockerSettings } from "../../browser/api";

const button = "rounded-lg bg-zinc-500/10 px-3 py-2 text-sm hover:bg-zinc-500/20 disabled:opacity-50";

export default function BlockingSettings({configure}:{configure:typeof blockerSettings}) {
  const [policy,setPolicy]=useState<BlockingPolicy>();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [site,setSite]=useState("");
  const supported=navigator.userAgent.includes("Windows");
  useEffect(()=>{
    if(supported) configure().then(setPolicy).catch(error=>setMessage(String(error)));
  },[configure,supported]);

  async function save(next:BlockingPolicy) {
    setBusy(true);
    try {
      setPolicy(await configure(next));
      setMessage("Saved. Reload open pages to apply changes to loaded content.");
      setSite("");
    } catch(error) {
      setMessage(String(error));
    } finally { setBusy(false); }
  }
  if(!supported)return <p>Request blocking requires WebView2 on Windows.</p>;
  if(!policy)return <p role="status">{message||"Loading preferences…"}</p>;
  return <fieldset disabled={busy} className="space-y-4 text-sm">
    <p className="opacity-75">Micro checks requests against a built-in list of known domains. Some ads, including those served by the site itself, may still appear.</p>
    {([["ads","Block ads","Prevent requests to known advertising networks."],
      ["trackers","Block trackers","Limit third-party analytics and tracking requests."]] as const).map(([key,label,help])=>
        <label key={key} className="flex items-center justify-between gap-4 rounded-xl bg-zinc-500/5 p-4">
          <span>{label}<small className="mt-1 block opacity-70">{help}</small></span>
          <Toggle checked={policy[key]} onChange={e=>void save({...policy,[key]:e.target.checked})}/>
        </label>)}
    <h3 className="pt-4 font-semibold">Site exceptions</h3>
    <p>Allow ads and trackers on these websites and their subdomains.</p>
    <form className="flex gap-2" onSubmit={event=>{
      event.preventDefault();
      if(site.trim()) void save({...policy,exceptions:[...policy.exceptions,site.trim()]});
    }}>
      <input required className="min-w-0 flex-1 rounded-lg border border-zinc-500/30 px-3" value={site}
        onChange={event=>setSite(event.target.value)} aria-label="Website or URL" placeholder="Website or URL"/>
      <button className={button}>Add</button>
    </form>
    <p role="status" className="text-xs">{message}</p>
    {policy.exceptions.map(host=><div key={host} className="flex items-center justify-between gap-3">
      <span className="break-all">{host}</span>
      <button className={button} aria-label={"Remove "+host}
        onClick={()=>void save({...policy,exceptions:policy.exceptions.filter(h=>h!==host)})}>Remove</button>
    </div>)}
  </fieldset>;
}
