import {backupSections, minimumPassword, type BackupSection} from "../../browser/backup";
import {readArchive} from "../../browser/migration";
import {useTranslate} from "../locale";
import {resolveLocale} from "../locale";
import { useEffect, useState } from "react";
import type { useBrowser } from "../useBrowser";
import type { BrowserSettings } from "../../browser/types";
import type { MigrationProfile } from "../../browser/api";
import {languageNames,readLanguage,type InterfaceLanguage} from "../../browser/languages";
import "./Migration.css";

const sectionLabels:Record<BackupSection,string>={
  tabs:"Tabs, spaces and groups",bookmarks:"Bookmarks",history:"Browsing history",
  tasks:"Tasks and lists",notes:"Saved notes",settings:"Settings and profile appearance",wallpaper:"New tab wallpaper",
};

type Props = {
  profile: Pick<ReturnType<typeof useBrowser>, "identity" | "roster" | "exportBackup" | "restoreBackup" | "migrationProfiles" | "bringData" | "exportData" | "openLibrary">;
  settings: BrowserSettings;
  setLanguage: (value: InterfaceLanguage) => void;
};

export function LanguageSetting({settings,setLanguage}: Pick<Props,"settings"|"setLanguage">) {
  const t=useTranslate();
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
  </>;
}

export default function Migration({profile,settings}: Omit<Props,"setLanguage">) {
  const [view,setView] = useState<"import"|"export">("import");
  const [encrypted,setEncrypted] = useState(true);
  const t=useTranslate();
  const [sources,setSources] = useState<MigrationProfile[]>([]);
  const [selected,select] = useState<string>();
  const [bookmarks,setBookmarks] = useState(true);
  const [history,setHistory] = useState(false);
  const [file,setFile] = useState<File>();
  const [password,setPassword]=useState("");
  const [confirmation,setConfirmation]=useState("");
  const [unlock,setUnlock]=useState("");
  const validLength=Array.from(password.trim()).length>=minimumPassword;
  const [sections,setSections]=useState<readonly BackupSection[]>(backupSections);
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
  const [operation,setOperation]=useState<"import"|"backup"|"export">("import");
  const result=(busy||message) && <p role="status">{busy?t("Working…"):message}</p>;
  async function run(action:()=>Promise<string>,section:typeof operation="import") {
    setOperation(section);
    setBusy(true); status("");
    try {status(await action());}
    catch(error){status(error instanceof Error ? error.message : String(error));}
    finally {setBusy(false);}
  }
  function choose(id:string) {setOperation("import");setUnlock("");setFileKey(n=>n+1);select(id);status("");setFile(undefined);setSelection("");setArchive(undefined);setHistory(false);setBookmarks(true);}
  async function importSelected(){
    if(!archive)return profile.bringData(source,bookmarks,history,file);
    const result=await profile.restoreBackup(archive.text,selection===""?null:Number(selection));
    choose("micro");
    return result;
  }
  return <>
    <section aria-label={t("Browser data")}>
      <div className="transfer-switch" role="group" aria-label={t("Import and export")}>
        {(["import","export"] as const).map(value=><button key={value} type="button" disabled={busy}
          aria-pressed={view===value} onClick={()=>{
            if (value===view) return;
            setView(value); choose(sources[0]?.id??""); setPassword(""); setConfirmation("");
          }}>{t(value==="import"?"Import":"Export")}</button>)}
      </div>
      {view==="import" ? <>
      <h3 className="general-heading">{t("Import or restore")}</h3>
      <div className="general-card">
        <div><span>{backup?t("Restore a Micro backup"):t("Import browser data")}{!backup && profile.identity && " ("+profile.identity.name+")"}<small>{backup?t("Unlock a backup to choose which profiles to restore."):t("Bring bookmarks and recent history into this profile.")}</small></span>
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
              accept={backup?".micro":".html,.htm,.csv"} onChange={e=>{
                const f=e.target.files?.[0];
                setFile(undefined);setArchive(undefined);setSelection("");setUnlock("");status("");
                if(!f)return;
                if (!(backup ? /\.micro$/i : /\.(html?|csv)$/i).test(f.name)) {
                  setOperation("import");
                  status(t(backup?"Choose a .micro backup.":"Choose an HTML bookmarks or CSV history file."));
                  return;
                }
                setFile(f);
              }}/>}
          {backup && <small>Choose a trusted .micro file. Restoring creates new profiles and keeps existing profiles unchanged.</small>}
          {backup && file && !archive && <form className="backup-fields" onSubmit={event=>{
            event.preventDefault();
            if(!busy && unlock) void run(async()=>{
              try {setArchive(await readArchive(file,unlock));return "";}
              finally {setUnlock("");}
            });
          }}>
            <label>Backup password<input type="password" autoComplete="off" value={unlock} disabled={busy}
              onChange={e=>setUnlock(e.target.value)}/></label>
            <button type="submit" disabled={busy||!unlock}>Unlock</button>
          </form>}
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
        {operation==="import" && result}
      </div>
      </> : <>
      <h3 className="general-heading">{t("Choose a format")}</h3>
      <div className="general-card">
        {([true,false] as const).map(locked=><label key={String(locked)}>
          <input type="radio" name="transfer-format" checked={encrypted===locked} disabled={busy}
            onChange={()=>{setEncrypted(locked);status("");setPassword("");setConfirmation("");}}/>
          <span>{t(locked?"Encrypted backup":"Unencrypted files")}
            <small>{t(locked?"Move selected data and profiles to Micro with a password-protected .micro file.":"Share bookmarks as HTML or history as CSV. Anyone with the file can read it.")}</small>
          </span>
        </label>)}
      </div>
      {encrypted ? <div className="mt-4">
      <div className="general-card">
        <div><span>Back up Micro<small>Choose what to include for each selected profile. Profile names are always included.</small></span>
          <select className="preference-select" aria-label="Profiles to back up" value={backupId} onChange={e=>setBackupId(e.target.value)} disabled={busy}>
            <option value="">All profiles</option>
            {profile.roster?.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <fieldset className="backup-choices" disabled={busy}>
            <legend className="sr-only">{t("What to back up")}</legend>
            <div><strong>{t("What to back up")} ({sections.length}/{backupSections.length})</strong>
              <button type="button" onClick={()=>setSections(sections.length===backupSections.length?[]:backupSections)}>
                {t(sections.length===backupSections.length?"Deselect all":"Select all")}
              </button>
            </div>
            <div>{backupSections.map(key=><label key={key}>
              <input type="checkbox" className="import-check" value={key} checked={sections.includes(key)}
                onChange={()=>setSections(previous=>previous.includes(key)?previous.filter(item=>item!==key):[...previous,key])}/>
              {t(sectionLabels[key])}
            </label>)}</div>
            {!sections.length && <small role="status">{t("Select at least one category to export.")}</small>}
            {sections.includes("tabs")&&!sections.includes("history")&&<small>Open tabs keep their current addresses. Back and Forward history stays on this device.</small>}
          </fieldset>
          <small>Sign in again after restoring. Cookies, private tabs and deleted notes are excluded.</small>
          <div className="backup-fields">
            <label>New backup password<input type="password" autoComplete="new-password" value={password} disabled={busy}
              onChange={e=>setPassword(e.target.value)} placeholder="At least 12 characters"/></label>
            <label>Confirm password<input type="password" autoComplete="new-password" value={confirmation} disabled={busy}
              onChange={e=>setConfirmation(e.target.value)}/></label>
            <button disabled={busy||!profile.roster||!sections.length||!validLength||confirmation!==password} onClick={()=>run(async()=>{
              try {return await profile.exportBackup(backupId||null,password,sections);}
              finally {setPassword("");setConfirmation("");}
            },"backup")}>Export .micro…</button>
            {password && !validLength && <small>Use at least {minimumPassword} characters.</small>}
            {confirmation && confirmation!==password && <small role="alert">Passwords do not match.</small>}
            <small>Keep the password somewhere safe. Micro cannot reset it or restore the backup without it.</small>
          </div>
        </div>
        {operation==="backup" && result}
      </div>
      </div> : <div className="general-card mt-4">
        <div><span>{t("Export bookmarks")}<small>{t("Links and titles from this profile.")}</small></span>
          <button disabled={busy||!settings.bookmarks.length} onClick={()=>run(()=>profile.exportData("bookmarks"),"export")}>{t("Export HTML…")}</button></div>
        <div><span>{t("Export history")}<small>{t("Addresses, titles, dates and visit counts from this profile.")}</small></span>
          <button disabled={busy} onClick={()=>run(()=>profile.exportData("history"),"export")}>{t("Export CSV…")}</button></div>
        {operation==="export" && result}
        <div><button onClick={()=>profile.openLibrary("bookmarks")}>{t("Manage bookmarks")}</button>
          <button onClick={()=>profile.openLibrary("history")}>{t("View history")}</button></div>
      </div>}
      </>}
    </section>
  </>;
}
