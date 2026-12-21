import { useEffect, useState } from "react";
import type { useBrowser } from "../useBrowser";
import type { BrowserSettings } from "../../browser/types";
import type { MigrationProfile } from "../../browser/api";
import Toggle from "./Toggle";
import "./Migration.css";

type Props = {
  profile: Pick<ReturnType<typeof useBrowser>, "migrationProfiles" | "bringData" | "exportData" | "openLibrary">;
  settings: BrowserSettings;
  setLanguage: (value: "system" | "en") => void;
};

export default function Migration({profile,settings,setLanguage}: Props) {
  const [sources,setSources] = useState<MigrationProfile[]>([]);
  const [selected,select] = useState("");
  const [bookmarks,setBookmarks] = useState(true);
  const [history,setHistory] = useState(false);
  const [file,setFile] = useState<File>();
  const [busy,setBusy] = useState(false);
  const [message,status] = useState("");
  const [version,refresh] = useState(0);
  const { migrationProfiles } = profile;
  useEffect(() => {
    let active=true;
    migrationProfiles().then(items=>{
      if (!active) return;
      setSources(items);
      select(items[0]?.id ?? "");
    }).catch(error=>{if(active)status(String(error))});
    return ()=>{active=false};
  },[migrationProfiles,version]);
  const source=sources.find(s=>s.id===selected);
  const browserProfiles=sources.filter(s=>s.browser===source?.browser);
  const canImport=source ? (source.history && history) || (source.bookmarks && bookmarks) : !!file;
  async function run(action:()=>Promise<string>) {
    setBusy(true); status("");
    try {status(await action());}
    catch(error){status(error instanceof Error ? error.message : String(error));}
    finally {setBusy(false);}
  }
  function choose(id:string) {select(id);status("");setFile(undefined);setHistory(false);setBookmarks(true);}
  return <>
    <h3 className="general-heading">Languages</h3>
    <div className="general-card">
      <label><span>Interface language<small>Micro is available in English. Websites use your system preferences.</small></span>
        <select value={settings.language} onChange={e=>setLanguage(e.target.value==="en"?"en":"system")}>
          <option value="system">Match system (English)</option><option value="en">English</option>
        </select>
      </label>
    </div>
    <h3 className="general-heading">Bring your browser with you</h3>
    <section className="general-card" aria-label="Browser data">
      <div><span>Import browser data<small>Bring bookmarks and recent history into this profile.</small></span>
        <button className="primary" disabled={busy||!canImport} onClick={()=>run(()=>profile.bringData(source,bookmarks,history,file))}>Import</button>
        <div className="browser-choices">
          {[...new Set(sources.map(item=>item.browser))].map(name=>
            <button key={name} disabled={busy} aria-pressed={source?.browser===name} onClick={()=>choose(sources.find(s=>s.browser===name)!.id)}>{name}</button>)}
          <button disabled={busy} aria-pressed={!source} onClick={()=>{if(source)choose("")}}>Bookmarks HTML</button>
          <button disabled={busy} onClick={()=>{choose("");refresh(n=>n+1)}}>Refresh</button>
        </div>
        {source ? <label>Profile
          <select disabled={busy} value={selected} onChange={e=>choose(e.target.value)}>
            {browserProfiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label> :
          <input type="file" aria-label="Bookmarks HTML file" disabled={busy} accept=".html,.htm" onChange={e=>setFile(e.target.files?.[0])}/>}
      </div>
      {source && <div><span>What to bring</span>
        {source.bookmarks && <label><Toggle disabled={busy} checked={bookmarks} onChange={e=>setBookmarks(e.target.checked)}/>Bookmarks</label>}
        {source.history && <label><Toggle disabled={busy} checked={history} onChange={e=>setHistory(e.target.checked)}/>History</label>}
        <small>Existing entries stay. Folders become individual bookmarks. History has room for 250 unique addresses in total.</small>
      </div>}
      {busy && <p role="status">Working…</p>}
      {message && <p role="status">{message}</p>}
      <div><span>Export bookmarks<small>Save an HTML file other browsers can import.</small></span>
        <button disabled={busy||!settings.bookmarks.length} onClick={()=>run(()=>profile.exportData("bookmarks"))}>Export HTML…</button></div>
      <div><span>Export history<small>Save each retained address, title, last visit and visit count.</small></span>
        <button disabled={busy} onClick={()=>run(()=>profile.exportData("history"))}>Export CSV…</button></div>
      <div><button onClick={()=>profile.openLibrary("bookmarks")}>Manage bookmarks</button>
        <button onClick={()=>profile.openLibrary("history")}>View history</button></div>
    </section>
  </>;
}
