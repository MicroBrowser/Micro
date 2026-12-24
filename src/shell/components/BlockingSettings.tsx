import {useTranslate} from "../locale";
import Toggle from "./Toggle";
import { useEffect, useState } from "react";
import type { BlockingPolicy, blockerSettings } from "../../browser/api";

const button = "rounded-lg bg-zinc-500/10 px-3 py-2 text-sm hover:bg-zinc-500/20 disabled:opacity-50";

export default function BlockingSettings({configure,notify}:{configure:typeof blockerSettings;notify:(message:string)=>void}) {
  const t=useTranslate();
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
      const updated=await configure(next);
      const key=(["ads","trackers","banners"] as const).find(k=>updated[k]!==policy?.[k]);
      const label=key==="banners"?"Cookie banner hiding":key==="ads"?"Ad blocking":"Tracker blocking";
      notify(key?label+(updated[key]?" enabled":" disabled"):updated.exceptions.length>(policy?.exceptions.length??0)?"Site allowed":"Site exception removed");
      setPolicy(updated);
      setMessage("Saved. Reload open pages to apply changes to loaded content.");
      setSite("");
    } catch(error) {
      setMessage(String(error));
    } finally { setBusy(false); }
  }
  if(!supported)return <p>Request blocking requires WebView2 on Windows.</p>;
  if(!policy)return message ? <p role="alert">{message}</p> : <span className="sr-only" role="status">Loading preferences…</span>;
  return <fieldset disabled={busy} className="min-w-0 py-4 text-sm">
    <p className="opacity-75">{t("Micro checks requests against a built-in list of known domains. Some ads, including those served by the site itself, may still appear.")}</p>
    {([["ads","Block ads","Prevent requests to known advertising networks."],
      ["banners","Hide cookie banners","Use a subset of EasyList Cookie to hide common notices. This does not accept or reject cookies. If a page stops scrolling, add a site exception and reload."],
      ["trackers","Block trackers","Limit third-party analytics and tracking requests."]] as const).map(([key,label,help])=>
        <label key={key} className="flex items-center justify-between gap-4 border-b border-zinc-500/15 py-4">
          <span>{t(label)}<small className="mt-1 block opacity-70">{t(help)}</small></span>
          <Toggle checked={policy[key]} onChange={e=>void save({...policy,[key]:e.target.checked})}/>
        </label>)}
    <details className="mt-3 text-xs opacity-80">
      <summary className="cursor-pointer">{t("About the cookie filters")}</summary>
      <p className="mt-2">Micro bundles selected class and ID rules from EasyList Cookie by The EasyList authors (https://easylist.to/). These rules are shared under CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/). They update with the app.</p>
    </details>
    <h3 className="pt-4 font-semibold">{t("Site exceptions")}</h3>
    <p>{t("Allow ads, trackers and cookie notices on these websites and their subdomains.")}</p>
    <form className="flex gap-2" onSubmit={event=>{
      event.preventDefault();
      if(site.trim()) void save({...policy,exceptions:[...policy.exceptions,site.trim()]});
    }}>
      <input required className="min-w-0 flex-1 rounded-lg border border-zinc-500/30 px-3" value={site}
        onChange={event=>setSite(event.target.value)} aria-label="Website or URL" placeholder="Website or URL"/>
      <button className={button}>{t("Add")}</button>
    </form>
    <p role="status" className="text-xs">{message}</p>
    {policy.exceptions.map(host=><div key={host} className="flex items-center justify-between gap-3">
      <span className="break-all">{host}</span>
      <button className={button} aria-label={"Remove "+host}
        onClick={()=>void save({...policy,exceptions:policy.exceptions.filter(h=>h!==host)})}>{t("Remove")}</button>
    </div>)}
  </fieldset>;
}
