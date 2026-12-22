import {readArchive} from "../../browser/migration";
import {useTranslate} from "../locale";
import {resolveLocale} from "../locale";
import { useEffect, useState } from "react";
import type { useBrowser } from "../useBrowser";
import type { BrowserSettings } from "../../browser/types";
import type { MigrationProfile } from "../../browser/api";
import {languageNames,readLanguage,type InterfaceLanguage} from "../../browser/languages";
import "./Migration.css";

type Props = {
  profile: Pick<ReturnType<typeof useBrowser>, "identity" | "roster" | "exportBackup" | "restoreBackup" | "migrationProfiles" | "bringData" | "exportData" | "openLibrary">;
  settings: BrowserSettings;
  setLanguage: (value: InterfaceLanguage) => void;
};

export default function Migration({profile,settings,setLanguage}: Props) {
  const t=useTranslate();
  const [sources,setSources] = useState<MigrationProfile[]>([]);
  const [selected,select] = useState<string>();
  const [bookmarks,setBookmarks] = useState(true);
  const [history,setHistory] = useState(false);
  const [file,setFile] = useState<File>();
  const [backupId,setBackupId]=useState("");
  const [archive,setArchive]=useState<Awaited<ReturnType<typeof readArchive>>>();
  const [selection,setSelection]=useState("");
  const [fileKey,setFileKey]=useState(0);
  const [busy,setBusy] = useState(false);
  const [message,status] = useState("");
  const { migrationProfiles } = profile;
  useEffect(() => {
    let active=true;
    migrationProfiles().then(items=>{
      if (!active) return;
      setSources(items);
      select(current=>current??items[0]?.id??"");
    }).catch(error=>{if(active)status(String(error))});
    return ()=>{active=false};
  },[migrationProfiles]);
  const source=sources.find(s=>s.id===selected);
  const browserProfiles=sources.filter(s=>s.browser===source?.browser);
  const backup=selected==="micro";
  const canImport=backup ? !!archive : source ? (source.history && history) || (source.bookmarks && bookmarks) : !!file;
  async function run(action:()=>Promise<string>) {
    setBusy(true); status("");
    try {status(await action());}
    catch(error){status(error instanceof Error ? error.message : String(error));}
    finally {setBusy(false);}
  }
  function choose(id:string) {setFileKey(n=>n+1);select(id);status("");setFile(undefined);setSelection("");setArchive(undefined);setHistory(false);setBookmarks(true);}
  async function importSelected(){
    if(!archive)return profile.bringData(source,bookmarks,history,file);
    const result=await profile.restoreBackup(archive.text,selection===""?null:Number(selection));
    choose("micro");
    return result;
  }
  return <>
    <h3 className="general-heading">{t("Languages")}</h3>
    <div className="general-card">
      <label><span>{t("Interface language")}<small>{t("Websites still use your system preferences.")}</small></span>
        <select className="preference-select language-select" aria-label={t("Interface language")}
          value={settings.language} onChange={e=>setLanguage(readLanguage(e.target.value))}>
          <option value="system">{t("Match system")} ({languageNames[resolveLocale("system")]})</option>
          {Object.entries(languageNames).map(([code,label])=><option key={code} lang={code} value={code}>{label}</option>)}
        </select>
      </label>
    </div>
    <h3 className="general-heading">{t("Bring your browser with you")}</h3>
    <section className="general-card" aria-label={t("Browser data")}>
      <div><span>{t("Import browser data")}{profile.identity && " ("+profile.identity.name+")"}<small>{t("Bring bookmarks and recent history into this profile.")}</small></span>
        <button className="primary" disabled={busy||!canImport} onClick={()=>run(importSelected)}>{t(backup?"Restore":"Import")}</button>
        <div className="browser-choices">
          {[...new Set(sources.map(item=>item.browser))].map(name=>
            <button key={name} disabled={busy} aria-pressed={source?.browser===name} onClick={()=>choose(sources.find(s=>s.browser===name)!.id)}><img src={"/browsers/"+name.toLowerCase().replace(" ","-")+".png"} alt="" />{name}</button>)}
          <button disabled={busy} aria-pressed={backup} onClick={()=>choose("micro")}><img src="/micro-icon.png" alt=""/>Micro</button>
          <button disabled={busy} aria-pressed={!selected} onClick={()=>choose("")}>{t("HTML or CSV")}</button>
        </div>
        {source ? browserProfiles.length>1 && <label>{t("Profile")}
          <select disabled={busy} value={selected} onChange={e=>choose(e.target.value)}>
            {browserProfiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label> :
          <input key={fileKey} type="file" aria-label={backup?"Micro backup":"Bookmarks HTML or history CSV"} disabled={busy}
            accept={backup?".micro":".html,.htm,.csv,.micro"} onChange={e=>{
              const f=e.target.files?.[0];
              setFile(undefined);setArchive(undefined);setSelection("");status("");
              if(!f)return;
              if(f.name.toLowerCase().endsWith(".micro")){
                select("micro");
                void run(async()=>{setArchive(await readArchive(f));return "";});
              }else if(!backup)setFile(f);
            }}/>}
        {backup && <small>Choose a trusted .micro file. Restoring creates new profiles and keeps existing profiles unchanged.</small>}
        {archive && <label>Restore profiles
          <select disabled={busy} value={selection} onChange={e=>setSelection(e.target.value)}>
            <option value="">All profiles ({archive.names.length})</option>
            {archive.names.map((name,i)=><option key={i} value={i}>{name}</option>)}
          </select>
        </label>}
        {!source&&!backup&&<small>Import bookmarks HTML or history CSV into this profile. Existing data stays. History holds 250 unique addresses.</small>}
      </div>
      {source && <div><span>{t("What to bring")}</span>
        {source.bookmarks && <label><input type="checkbox" className="import-check" disabled={busy} checked={bookmarks} onChange={e=>setBookmarks(e.target.checked)}/>{t("Bookmarks")}</label>}
        {source.history && <label><input type="checkbox" className="import-check" disabled={busy} checked={history} onChange={e=>setHistory(e.target.checked)}/>{t("History")}</label>}
        <small>{t("Existing entries stay. Folders become individual bookmarks. History has room for 250 unique addresses in total.")}</small>
      </div>}
      {busy && <p role="status">{t("Working…")}</p>}
      {message && <p role="status">{message}</p>}
      <div><span>Micro backup<small>Include tabs, spaces, bookmarks, history, tasks and preferences. Cookies, sign-ins, private tabs and Notes are excluded. Anyone with this unencrypted file can read it.</small></span>
        <select aria-label="Profiles to back up" value={backupId} onChange={e=>setBackupId(e.target.value)} disabled={busy}>
          <option value="">All profiles</option>
          {profile.roster?.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button disabled={busy||!profile.roster} onClick={()=>run(()=>profile.exportBackup(backupId||null))}>Export .micro…</button>
      </div>
      <div><span>{t("Export bookmarks")}<small>{t("Save an HTML file other browsers can import.")}</small></span>
        <button disabled={busy||!settings.bookmarks.length} onClick={()=>run(()=>profile.exportData("bookmarks"))}>{t("Export HTML…")}</button></div>
      <div><span>{t("Export history")}<small>{t("Save each retained address, title, last visit and visit count.")}</small></span>
        <button disabled={busy} onClick={()=>run(()=>profile.exportData("history"))}>{t("Export CSV…")}</button></div>
      <div><button onClick={()=>profile.openLibrary("bookmarks")}>{t("Manage bookmarks")}</button>
        <button onClick={()=>profile.openLibrary("history")}>{t("View history")}</button></div>
    </section>
  </>;
}
