import { useEffect, useRef, useState } from "react";
import type { SiteData } from "../../browser/api";
import type { useBrowser } from "../useBrowser";

const button = "rounded-lg bg-zinc-500/10 px-3 py-2 text-xs hover:bg-zinc-500/20 disabled:opacity-40";
const kinds = ["Camera", "Microphone", "Location", "Notifications"];

export default function SiteControls({browser}: {browser:ReturnType<typeof useBrowser>}) {
  const {origin,hostname,protocol} = new URL(browser.active.url);
  const {sitePermissions,siteData,clearProfile} = browser;
  const [values,setValues] = useState<Record<string,string>>();
  const [data,setData] = useState<SiteData>();
  const [target,setTarget] = useState<string>();
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [permissionError,setPermissionError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => browser.setPanel(null);
  useEffect(()=>{
    dialog.current?.showModal();
    let current = true;
    sitePermissions(origin).then(result=>{if(current)setValues(result);})
      .catch(e=>{if(current)setPermissionError(String(e));});
    siteData().then(result=>{if(current)setData(result);})
      .catch(e=>{if(current)setMessage(String(e));});
    return ()=>{current=false;};
  },[origin,sitePermissions,siteData]);

  async function update(kind:string,value:string) {
    setBusy(true);
    try {
      await sitePermissions(origin,{kind,value});
      setValues(await sitePermissions(origin));
      setMessage("Reload the page to apply permission changes.");
    } catch(e) { setMessage(String(e)); }
    finally { setBusy(false); }
  }
  async function clear(site:string) {
    setBusy(true);
    try {
      await clearProfile({site,cookies:true,storage:false,history:false,cache:false});
      setData(await siteData());
      setMessage("Cookies cleared. The page can set new cookies.");
    } catch(e) { setMessage(String(e)); }
    finally { setBusy(false); setTarget(undefined); }
  }
  const domains = Object.entries(data??{}).filter(([name,item])=>
    item.cookies>0 && (hostname===name || hostname.endsWith("."+name)));
  return <dialog ref={dialog} onCancel={close} aria-label="Site controls"
    onClick={event=>{if(event.target===event.currentTarget)close();}}
    className="m-auto max-h-[85vh] w-[min(390px,92vw)] rounded-2xl bg-white text-sm text-zinc-900 shadow-2xl backdrop:bg-black/30 dark:bg-zinc-800 dark:text-white">
    <div className="p-5">
      <header className="flex items-center justify-between gap-3">
        <h2 className="break-all font-semibold">{origin}</h2>
        <button className={button} aria-label="Close site controls" onClick={close}>×</button>
      </header>
      <p className="mb-4 text-xs opacity-70">{protocol==="https:"?"HTTPS connection":"Unencrypted HTTP connection"}</p>
      <h3 className="border-t border-zinc-500/20 py-3 font-medium">Permissions</h3>
      {permissionError || (values ? kinds.map(kind=><label key={kind} className="flex items-center justify-between py-1">
        {kind}<select disabled={busy} value={values[kind]??"Ask"} onChange={e=>void update(kind,e.target.value)}
          className="w-28 rounded-lg bg-zinc-100 px-3 py-2 dark:bg-zinc-700">
          <option>Ask</option><option>Allow</option><option>Block</option>
        </select>
      </label>) : "Reading permissions…")}
      <h3 className="mt-4 border-t border-zinc-500/20 pt-4 font-medium">Cookies</h3>
      {data && !domains.length && <p className="mt-2 text-xs opacity-70">No stored cookies for this site.</p>}
      {domains.map(([name,item])=><div key={name} className="mt-2 flex items-center justify-between gap-2">
        <span className="break-all">{name} ({item.cookies})</span>
        <button disabled={busy} className={button} onClick={()=>setTarget(name)}>Clear</button>
      </div>)}
      {target && <div className="mt-3 rounded-xl bg-zinc-500/10 p-3 text-xs">
        Clear cookies for {target}? You may be signed out on this domain and its subdomains.
        <div className="mt-3 flex justify-end gap-2">
          <button className={button} disabled={busy} onClick={()=>setTarget(undefined)}>Cancel</button>
          <button className={button} disabled={busy} onClick={()=>void clear(target)}>Clear cookies</button>
        </div>
      </div>}
      {message && <p role="status" className="mt-3 text-xs">{message}</p>}
    </div>
  </dialog>;
}
