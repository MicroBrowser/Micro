import { useEffect, useState } from "react";
import type { SiteData } from "../../browser/api";
import type { BlockingPolicy } from "../../browser/api";
import {Notices} from "./Notices";
import ChromePanel, {type Browser} from "./ChromePanel";

const button = "rounded-lg bg-zinc-500/10 px-3 py-2 text-xs hover:bg-zinc-500/20 disabled:opacity-40";
const kinds = ["Camera", "Microphone", "Location", "Notifications"];

export default function SiteControls({browser,editor=false}: {browser:Browser;editor?:boolean}) {
  const {active,panel,setPanel}=browser;
  if(active.private || !/^https?:/.test(active.url)) return null;
  const open = panel?.kind==="site";
  const blocked=browser.popupBlocked;
  const insecure = active.url.startsWith("http:");
  return <>
    <button type="button" aria-label={blocked?"Site controls, popup blocked":"Site controls"} title={blocked?"Popup blocked. Open site permissions":"Site controls, permissions and cookies"}
      aria-haspopup="dialog" aria-expanded={open}
      className="site-trigger relative grid size-[26px] shrink-0 place-items-center rounded-md text-zinc-500 transition hover:bg-black/10 aria-expanded:bg-black/10 dark:text-zinc-300 dark:hover:bg-white/10 dark:aria-expanded:bg-white/10"
      data-warning={insecure||!!blocked||undefined}
      onClick={()=>{
        browser.dismissSearch();
        setPanel(open ? null : {kind:"site",ids:[active.id]});
      }}>
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        {insecure ? <path d="M10 2 1.5 17h17L10 2ZM10 7v4m0 3v.1"/> : <>
          <path d="M2 6h3m4 0h9M2 14h9m4 0h3"/><circle cx="7" cy="6" r="2"/><circle cx="13" cy="14" r="2"/>
        </>}
      </svg>
      {blocked&&<span aria-hidden="true" className="absolute right-0 top-0 size-2 rounded-full bg-orange-600 ring-1 ring-white dark:ring-zinc-900"/>}
    </button>
    {open && !editor && <ChromePanel browser={browser} label="Site controls" align="right">
      <SiteDetails key={active.url} browser={browser}/>
    </ChromePanel>}
  </>;
}

function PopupPermission({browser,origin}:{browser:Browser;origin:string}) {
  const {popupSites,popupBlocked}=browser;
  const [allowed,setAllowed]=useState<boolean>();
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    let current=true;
    popupSites().then(sites=>{if(current)setAllowed(sites.includes(origin))})
      .catch(error=>{if(current)setMessage(String(error))});
    return ()=>{current=false};
  },[origin,popupSites]);

  async function change(allow:boolean) {
    setSaving(true);
    try {
      const sites=await popupSites({origin,allow});
      setAllowed(sites.includes(origin));
      setMessage(allow?"Allowed. Try the action again.":"Automatic popups are blocked.");
    } catch(error) {setMessage(String(error))}
    finally {setSaving(false)}
  }

  return <div className="py-1">
    <label className="flex flex-wrap items-center justify-between gap-1">
      Automatic popups
      <select className="rounded-lg bg-zinc-100 px-1 py-1 text-xs dark:bg-zinc-700"
        disabled={saving||allowed===undefined} value={allowed===undefined?"loading":allowed?"allow":"block"}
        onChange={event=>void change(event.target.value==="allow")}>
        {allowed===undefined&&<option value="loading">Loading…</option>}
        <option value="block">Block</option><option value="allow">Allow</option>
      </select>
    </label>
    {popupBlocked&&<p className="text-xs text-orange-700 dark:text-orange-300">{popupBlocked.embedded
      ?"Popup blocked from an embedded site. This permission only covers the main site."
      :"Popup blocked. Allow only if you trust this site."}</p>}
    {message&&<p role="status" className="text-xs">{message}</p>}
  </div>;
}

function SiteDetails({browser}:{browser:Browser}) {
  const {origin,hostname,protocol} = new URL(browser.active.url);
  const {sitePermissions,siteData,clearProfile} = browser;
  const [values,setValues] = useState<Record<string,string>>();
  const [data,setData] = useState<SiteData>();
  const [target,setTarget] = useState<string>();
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [permissionError,setPermissionError] = useState("");
  const [policy,setPolicy]=useState<BlockingPolicy>();
  const {blockerSettings}=browser;
  const close = () => browser.setPanel(null);
  useEffect(()=>{

    let current = true;
    if(navigator.userAgent.includes("Windows")) blockerSettings().then(next=>{if(current)setPolicy(next);})
      .catch(e=>{if(current)setMessage(String(e));});
    sitePermissions(origin).then(result=>{if(current)setValues(result);})
      .catch(e=>{if(current)setPermissionError(String(e));});
    siteData().then(result=>{if(current)setData(result);})
      .catch(e=>{if(current)setMessage(String(e));});
    return ()=>{current=false;};
  },[origin,sitePermissions,siteData,blockerSettings]);

  async function update(kind:string,value:string) {
    setBusy(true);
    try {
      await sitePermissions(origin,{kind,value});
      setValues(await sitePermissions(origin));
      browser.notify(kind+" · "+value+". Reload to apply.");
    } catch(e) { setMessage(String(e)); }
    finally { setBusy(false); }
  }
  async function clear(site:string) {
    setBusy(true);
    try {
      await clearProfile({site,cookies:true,storage:false,history:false,cache:false});
      setData(await siteData());
      browser.notify("Cookies cleared for "+site);
    } catch(e) { setMessage(String(e)); }
    finally { setBusy(false); setTarget(undefined); }
  }
  const domains = Object.entries(data??{}).filter(([name,item])=>
    item.cookies>0 && (hostname===name || hostname.endsWith("."+name)));
  const exception=policy?.exceptions.find(host=>hostname===host || hostname.endsWith("."+host));
  const inherited=exception && exception!==hostname;
  async function changeProtection() {
    if(!policy || inherited)return;
    setBusy(true);
    try {
      const exceptions=exception ? policy.exceptions.filter(site=>site!==hostname) : [...policy.exceptions,hostname];
      setPolicy(await blockerSettings({...policy,exceptions}));
      browser.notify(exception?"Protection restored. Reload to apply.":"Site allowed. Reload to apply.");
    } catch(e) {setMessage(String(e));}
    finally {setBusy(false);}
  }
  return <div className="px-1 pb-2">
      <header className="flex items-center justify-between gap-1 py-2">
        <div className="min-w-0">
          <h2 className="truncate font-semibold" title={origin}>{hostname}</h2>
          <p className="text-[11px] opacity-65">{protocol==="https:"?"HTTPS connection":"Unencrypted HTTP"}</p>
        </div>
        <button type="button" className="size-6 shrink-0 rounded-lg text-base hover:bg-zinc-500/10" aria-label="Close site controls" onClick={close}>×</button>
      </header>
      {navigator.userAgent.includes("Windows") && !browser.active.private &&
        <label className="flex flex-wrap items-center justify-between gap-1 border-t border-zinc-500/20 py-2">
          Site colors
          <select className="rounded-lg bg-zinc-100 px-1 py-1 text-xs dark:bg-zinc-700"
            value={browser.settings.siteDarkening[origin] ?? "auto"}
            onChange={event => {
              const mode = event.target.value;
              browser.setSettings(current => {
                const siteDarkening = {...current.siteDarkening};
                if (mode === "site" || mode === "force") siteDarkening[origin] = mode;
                else delete siteDarkening[origin];
                return {...current, siteDarkening};
              });
            }}>
            <option value="auto">Follow settings</option>
            <option value="site">Use site colors</option>
            <option value="force">Always darken</option>
          </select>
        </label>}
      {policy && <div className="border-t border-zinc-500/20 py-2">
        <label className="flex items-center justify-between gap-1 font-medium">Ads &amp; trackers
          <input type="checkbox" role="switch" aria-label="Block ads and trackers on this site"
            className="h-4 w-7 shrink-0 appearance-none rounded-full bg-zinc-400 p-0.5 transition-colors before:block before:size-3 before:rounded-full before:bg-white before:transition-transform checked:bg-indigo-500 checked:before:translate-x-3 disabled:opacity-60"
            checked={!exception && (policy.ads || policy.trackers)} disabled={busy || !!inherited || !(policy.ads||policy.trackers)}
            onChange={()=>void changeProtection()}/>
        </label>
        <p className="text-[11px] opacity-65">{inherited?"Allowed by "+exception:exception?"Allowed on this site":!policy.ads&&!policy.trackers?"Off in Settings":policy.ads&&policy.trackers?"Blocking known networks":policy.ads?"Blocking ads only":"Blocking trackers only"}</p>
      </div>}
      <h3 className="border-t border-zinc-500/20 pt-2 text-xs font-medium opacity-70">Permissions</h3>
      {navigator.userAgent.includes("Windows")&&<PopupPermission browser={browser} origin={origin}/>}
      {permissionError || (values ? kinds.map(kind=><label key={kind} className="flex flex-wrap items-center justify-between gap-1 py-1">
        {kind}<select disabled={busy} value={values[kind]??"Ask"} onChange={e=>void update(kind,e.target.value)}
          className="rounded-lg bg-zinc-100 px-1 py-1 text-xs dark:bg-zinc-700">
          <option>Ask</option><option>Allow</option><option>Block</option>
        </select>
      </label>) : "Reading permissions…")}
      <h3 className="mt-1 border-t border-zinc-500/20 pt-2 text-xs font-medium opacity-70">Cookies</h3>
      {data && !domains.length && <p className="mt-2 text-xs opacity-70">No stored cookies for this site.</p>}
      {domains.map(([name,item])=><div key={name} className="mt-2 flex items-center justify-between gap-2">
        <span className="break-all">{name} ({item.cookies})</span>
        <button type="button" disabled={busy} className={button} onClick={()=>setTarget(name)}>Clear</button>
      </div>)}
      {target && <div className="mt-3 rounded-xl bg-zinc-500/10 p-3 text-xs">
        Clear cookies for {target}? You may be signed out on this domain and its subdomains.
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button type="button" className={button} disabled={busy} onClick={()=>setTarget(undefined)}>Cancel</button>
          <button type="button" className={button} disabled={busy} onClick={()=>void clear(target)}>Clear cookies</button>
        </div>
      </div>}
      {browser.notices&&<Notices inline notices={browser.notices}/>}
      {message && <p role="status" className="mt-3 text-xs">{message}</p>}
    </div>;
}
