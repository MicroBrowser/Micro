import {useTranslate} from "../locale";
import Toggle from "./Toggle";
import { useEffect, useState } from "react";
import type { DataChoice, SiteData } from "../../browser/api";

export type Profile = {
  popupSites: (change?: {origin:string; allow:boolean}) => Promise<string[]>;
  siteData: () => Promise<SiteData>;
  clearProfile: (options: DataChoice & {site?: string; sites?: string[]}) => Promise<void>;
};

const labels = {
  history: "Browsing history",
  cache: "Cached files",
  cookies: "Cookies",
  storage: "Detected site storage",
};
const button = "rounded-lg bg-zinc-500/10 px-3 py-2 text-sm hover:bg-zinc-500/20 disabled:opacity-40";
const allSiteData = {history:false, cache:false, cookies:true, storage:true};

export function PopupSites({profile}: {profile: Profile}) {
  const {popupSites}=profile;
  const [sites,setSites]=useState<string[]>([]);
  const [address,setAddress]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    let current=true;
    setBusy(true);
    popupSites().then(list=>{if(current)setSites(list)},e=>{if(current)setError(String(e))})
      .finally(()=>{if(current)setBusy(false)});
    return ()=>{current=false};
  },[popupSites]);

  async function update(origin:string,allow:boolean) {
    setBusy(true);
    setError("");
    try {
      setSites(await popupSites({origin,allow}));
      if(allow)setAddress("");
    } catch(e) { setError(String(e)); }
    finally { setBusy(false); }
  }

  return <div className="space-y-2 border-t border-zinc-500/15 py-4 text-sm">
    <strong className="font-medium">Allow automatic popups</strong>
    <p className="text-xs opacity-70">Popups you click can open. Only add sites you trust to open windows without a click. Exceptions do not apply in private tabs.</p>
    <form className="flex gap-2" onSubmit={event=>{
      event.preventDefault();
      const value=address.trim();
      void update(value.includes("://")?value:"https://"+value,true);
    }}>
      <input aria-label="Website to allow automatic popups" className="min-w-0 flex-1 rounded-lg bg-zinc-500/10 p-2" placeholder="https://example.com" value={address} disabled={busy} onChange={event=>setAddress(event.target.value)}/>
      <button className={button} disabled={busy||!address.trim()}>Allow</button>
    </form>
    {sites.map(site=><div className="flex items-center justify-between gap-2" key={site}>
      <span className="truncate" title={site}>{site}</span>
      <button className={button} disabled={busy} aria-label={"Remove "+site} onClick={()=>void update(site,false)}>Remove</button>
    </div>)}
    {error&&<p role="alert">{error}</p>}
  </div>;
}

export default function Privacy({profile}: {profile: Profile}) {
  const t=useTranslate();
  const [panel,setPanel] = useState<"clear"|"sites"|null>(null);
  const [choices,setChoices] = useState<DataChoice>({...allSiteData, cookies:false,storage:false});
  const [sites,setSites] = useState<SiteData>({});
  const [filter,setFilter] = useState("");
  const [target,setTarget] = useState<string[]|null>(null);
  const [selected,setSelected] = useState<string[]>([]);
  const visible=Object.entries(sites).filter(([name])=>name.includes(filter.trim().toLowerCase()));
  const [busy,setBusy] = useState(false);
  const locked=busy || target!==null;
  const [message,setMessage] = useState("");
  const windows = navigator.userAgent.includes("Windows");

  async function open(next: typeof panel,refresh=false) {
    setTarget(null);
    setSelected([]);
    setFilter("");
    setSites({});
    setMessage("");
    setPanel(!refresh && panel === next ? null : next);
    if (next !== "sites" || !refresh && panel === next) return;
    setBusy(true);
    try { setSites(await profile.siteData()); }
    catch (error) { setMessage(String(error)); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (target === null) return;
    setBusy(true);
    setMessage("");
    try {
      await profile.clearProfile(panel==="sites" ? {...allSiteData,sites:target,storage:windows} : choices);
      if (panel==="sites") {
        setSelected([]);
        setSites({});
        setSites(await profile.siteData());
      }
      setMessage("Selected data cleared. Open pages can store new data.");
    } catch (error) { setMessage(String(error)); }
    finally { setBusy(false); setTarget(null); }
  }

  return <div className="py-1 text-sm">
    {(["clear","sites"] as const).map(id =>
      <div key={id}>
      <button disabled={busy} aria-expanded={panel===id} onClick={()=>void open(id)}
        className="flex w-full items-center justify-between gap-4 border-b border-zinc-500/15 rounded-xl px-3 py-4 text-left hover:bg-zinc-500/10 aria-expanded:bg-zinc-500/10">
        <svg aria-hidden="true" className="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          {id==="clear"?<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>:
            <><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/></>}
        </svg>
        <span className="flex-1"><strong className="font-medium">{id==="clear" ? t("Clear browsing data") : t("Manage site data")}</strong>
          <small className="mt-1 block opacity-70">{id==="clear" ? t("Remove browsing history, cookies and cached files from this profile.") : t("Review cookies and detected storage, then remove data by site.")}</small>
        </span><span aria-hidden>{panel===id ? "−" : "+"}</span>
      </button>
      {panel===id && <>
    {panel==="clear" && <div className="space-y-3 px-4 py-5">
      <button className={button} disabled={locked} onClick={()=>{
        const keys=(Object.keys(labels) as (keyof DataChoice)[]).filter(key=>windows||key==="cookies");
        const value=!keys.every(key=>choices[key]);
        setChoices({history:windows&&value,cache:windows&&value,cookies:value,storage:windows&&value});
      }}>{(windows?Object.values(choices).every(Boolean):choices.cookies)?"Deselect all":"Select all"}</button>
      {(Object.keys(labels) as (keyof DataChoice)[]).filter(key=>windows || key==="cookies").map(key=>
        <label key={key} className="flex items-center justify-between gap-3">
          {labels[key]}<Toggle disabled={busy || target!==null} checked={choices[key]}
            onChange={event=>setChoices({...choices,[key]:event.target.checked})}/>
        </label>)}
      <p className="text-xs opacity-70">All time. Bookmarks, preferences and open tabs stay in place.</p>
      <button className={button} disabled={locked || !Object.values(choices).some(Boolean)} onClick={()=>setTarget([])}>{t("Review removal")}</button>
    </div>}
    {panel==="sites" && <div className="space-y-3 px-4 py-5">
      <input type="search" className="w-full rounded-lg bg-zinc-500/10 p-2" disabled={locked} aria-label="Filter sites" placeholder="Filter sites" value={filter} onChange={e=>{setFilter(e.target.value);setSelected([])}}/>
      <p className="text-xs opacity-70">Cookies by domain and storage detected on page load. Data created later may appear after a reload.</p>
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={locked||!visible.length} onClick={()=>setSelected(selected.length===visible.length?[]:visible.map(([name])=>name))}>{selected.length&&selected.length===visible.length?"Deselect all":filter?"Select matching":"Select all"}</button>
        <button className={button} disabled={locked||!selected.length} onClick={()=>setTarget(selected)}>Remove selected ({selected.length})</button>
        <button className={button} disabled={locked} onClick={()=>void open("sites",true)}>Refresh</button>
      </div>
      <div className="max-h-64 overflow-auto">
        {!busy && !visible.length && <p>{filter?"No matching sites.":"No stored sites found."}</p>}
        {visible.map(([name,data])=>
          <div key={name} className="flex items-center justify-between gap-2 border-b border-zinc-500/10 py-2">
            <input type="checkbox" aria-label={"Select "+name} disabled={locked} checked={selected.includes(name)} onChange={event=>setSelected(event.target.checked?[...selected,name]:selected.filter(site=>site!==name))}/>
            <span className="min-w-0 flex-1 truncate">{name}<small className="block opacity-70">{data.cookies} cookies{data.storage ? " and site storage" : ""}</small></span>
            <button className={button} disabled={locked} onClick={()=>setTarget([name])}>{t("Remove")}</button>
          </div>)}
      </div>
    </div>}
    {target!==null && <div className="max-h-64 space-y-3 overflow-auto rounded-xl break-all bg-red-500/10 p-4" role="alert">
      <p>{t("Remove")} {target.length ? "stored data for "+target.join(", ") : Object.entries(labels).filter(([id])=>choices[id as keyof DataChoice]).map(([,label])=>label).join(", ")}? This cannot be undone and may sign you out.</p>
      <button className={button} disabled={busy} onClick={()=>setTarget(null)}>{t("Cancel")}</button>
      <button className="ml-2 rounded-lg bg-red-600 px-3 py-2 text-white" disabled={busy} onClick={()=>void remove()}>{t("Confirm removal")}</button>
    </div>}
    <div role="status" className="px-4 pb-3 text-xs">{busy ? target!==null ? "Clearing data..." : "Loading sites..." : message}</div>
    </>}
    </div>)}
  </div>;
}
