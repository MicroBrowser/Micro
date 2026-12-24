import {useTranslate} from "../locale";
import Toggle from "./Toggle";
import { useState } from "react";
import type { DataChoice, SiteData } from "../../browser/api";

export type Profile = {
  siteData: () => Promise<SiteData>;
  clearProfile: (options: DataChoice & {site?: string}) => Promise<void>;
};

const labels = {
  history: "Browsing history",
  cache: "Cached files",
  cookies: "Cookies",
  storage: "Detected site storage",
};
const button = "rounded-lg bg-zinc-500/10 px-3 py-2 text-sm hover:bg-zinc-500/20 disabled:opacity-40";
const allSiteData = {history:false, cache:false, cookies:true, storage:true};

export default function Privacy({profile}: {profile: Profile}) {
  const t=useTranslate();
  const [panel,setPanel] = useState<"clear"|"sites"|null>(null);
  const [choices,setChoices] = useState<DataChoice>({...allSiteData, cookies:false,storage:false});
  const [sites,setSites] = useState<SiteData>({});
  const [filter,setFilter] = useState("");
  const [target,setTarget] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const windows = navigator.userAgent.includes("Windows");

  async function open(next: typeof panel) {
    setTarget(null);
    setMessage("");
    setPanel(panel === next ? null : next);
    if (next !== "sites" || panel === next) return;
    setBusy(true);
    try { setSites(await profile.siteData()); }
    catch (error) { setMessage(String(error)); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (target === null) return;
    setBusy(true);
    try {
      await profile.clearProfile(target ? {...allSiteData,site:target,storage:windows} : choices);
      if (target) setSites(await profile.siteData());
      setMessage("Selected data cleared. Open pages can store new data.");
    } catch (error) { setMessage(String(error)); }
    finally { setBusy(false); setTarget(null); }
  }

  return <div className="py-1 text-sm">
    {(["clear","sites"] as const).map(id =>
      <div key={id}>
      <button disabled={busy} aria-expanded={panel===id} onClick={()=>void open(id)}
        className="flex w-full items-center justify-between gap-4 border-b border-zinc-500/15 last:border-0 py-4 text-left hover:bg-zinc-500/10 aria-expanded:bg-zinc-500/10">
        <svg aria-hidden="true" className="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          {id==="clear"?<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>:
            <><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/></>}
        </svg>
        <span className="flex-1"><strong className="font-medium">{id==="clear" ? t("Clear browsing data") : t("Manage site data")}</strong>
          <small className="mt-1 block opacity-70">{id==="clear" ? t("Remove browsing history, cookies and cached files from this profile.") : t("Review cookies and detected storage, then remove data by site.")}</small>
        </span><span aria-hidden>{panel===id ? "−" : "+"}</span>
      </button>
      {panel===id && <>
    {panel==="clear" && <div className="space-y-3 p-3">
      {(Object.keys(labels) as (keyof DataChoice)[]).filter(key=>windows || key==="cookies").map(key=>
        <label key={key} className="flex items-center justify-between gap-3">
          {labels[key]}<Toggle disabled={busy || target!==null} checked={choices[key]}
            onChange={event=>setChoices({...choices,[key]:event.target.checked})}/>
        </label>)}
      <p className="text-xs opacity-70">All time. Bookmarks, preferences and open tabs stay in place.</p>
      <button className={button} disabled={busy || !Object.values(choices).some(Boolean)} onClick={()=>setTarget("")}>{t("Review removal")}</button>
    </div>}
    {panel==="sites" && <div className="space-y-3 p-3">
      <input type="search" className="w-full rounded-lg bg-zinc-500/10 p-2" placeholder="Filter sites" value={filter} onChange={e=>setFilter(e.target.value)}/>
      <p className="text-xs opacity-70">Cookies by domain and storage detected on page load. Data created later may appear after a reload.</p>
      <div className="max-h-64 overflow-auto">
        {!busy && !Object.keys(sites).length && <p>No stored sites found.</p>}
        {Object.entries(sites).filter(([name])=>name.includes(filter.toLowerCase())).map(([name,data])=>
          <div key={name} className="flex items-center justify-between gap-2 border-b border-zinc-500/10 py-2">
            <span className="truncate">{name}<small className="block opacity-70">{data.cookies} cookies{data.storage ? " and site storage" : ""}</small></span>
            <button className={button} disabled={busy} onClick={()=>setTarget(name)}>{t("Remove")}</button>
          </div>)}
      </div>
    </div>}
    {target!==null && <div className="space-y-3 rounded-xl bg-red-500/10 p-4" role="alert">
      <p>{t("Remove")} {target ? "stored data for "+target : Object.entries(labels).filter(([id])=>choices[id as keyof DataChoice]).map(([,label])=>label).join(", ")}? This cannot be undone and may sign you out.</p>
      <button className={button} disabled={busy} onClick={()=>setTarget(null)}>{t("Cancel")}</button>
      <button className="ml-2 rounded-lg bg-red-600 px-3 py-2 text-white" disabled={busy} onClick={()=>void remove()}>{t("Confirm removal")}</button>
    </div>}
    </>}
    </div>)}
    <div role="status" className="py-1 text-xs">{busy ? "Working..." : message}</div>
  </div>;
}
