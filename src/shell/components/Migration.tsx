import {backupSections, minimumPassword, type BackupSection} from "../../browser/backup";
import {readArchive,approvedArchive,reviewSites} from "../../browser/migration";
import {useTranslate} from "../locale";
import {resolveLocale} from "../locale";
import { useEffect, useState, useMemo } from "react";
import type { useBrowser } from "../useBrowser";
import type { BrowserSettings } from "../../browser/types";
import type { MigrationProfile } from "../../browser/api";
import {languageNames,readLanguage,type InterfaceLanguage} from "../../browser/languages";
import "./Migration.css";

const sectionLabels:Record<BackupSection,string>={
  tabs:"Tabs, spaces and groups",bookmarks:"Bookmarks",history:"Browsing history",
  tasks:"Tasks and lists",notes:"Saved notes",settings:"Settings and profile appearance",wallpaper:"New tab wallpaper",customizations:"Site customizations",
};

type Props = {
  profile: Pick<ReturnType<typeof useBrowser>, "identity" | "roster" | "exportBackup" | "restoreBackup" | "migrationProfiles" | "bringData" | "exportData" | "openLibrary">;
  settings: BrowserSettings;
  setLanguage: (value: InterfaceLanguage) => void;
};

// Country marks are decorative. The native name identifies the language.
const flags:Record<keyof typeof languageNames,string>={
  de:"de",en:"us",es:"es",fr:"fr",it:"it","pt-BR":"br",tr:"tr",ru:"ru",uk:"ua",ko:"kr",
  "zh-CN":"cn","zh-TW":"tw",ja:"jp",am:"et",ar:"eg",hi:"in",nl:"nl",pl:"pl",
};
const codes=(Object.keys(languageNames) as (keyof typeof languageNames)[])
  .sort((a,b)=>languageNames[a].localeCompare(languageNames[b],"en"));

export function LanguageSetting({settings,setLanguage}: Pick<Props,"settings"|"setLanguage">) {
  const t=useTranslate();
  return <>
    <h3 className="general-heading">{t("Languages")}</h3>
    <div className="general-card">
      <label><span>{t("Interface language")}<small>{t("Websites still use your system preferences.")}</small></span>
        <select className="preference-select language-select"
          style={{backgroundImage:"url(/flags/"+flags[resolveLocale(settings.language)]+".svg)",backgroundSize:"18px 14px",
            backgroundRepeat:"no-repeat",backgroundPosition:"left 10px center",paddingLeft:38}} aria-label={t("Interface language")}
          value={settings.language} onChange={e=>setLanguage(readLanguage(e.target.value))}>
          <option value="system">{t("Match system")} ({languageNames[resolveLocale("system")]})</option>
          {codes.map(code=><option key={code} lang={code} value={code}
            style={{"--flag":"url(/flags/"+flags[code]+".svg)"} as React.CSSProperties}>{languageNames[code]}</option>)}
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
  const [sections,setSections]=useState<readonly BackupSection[]>(()=>backupSections.filter(key=>key!=="customizations"));
  const [backupId,setBackupId]=useState("");
  const [archive,setArchive]=useState<Awaited<ReturnType<typeof readArchive>>>();
  const [selection,setSelection]=useState("");
  const [approved,setApproved]=useState<string[]>([]);
  const review=useMemo(()=>archive?reviewSites(archive.text,selection):[],[archive,selection]);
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
  const micro=selected==="micro";
  const backup=micro&&(!file||/\.micro$/i.test(file.name));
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
    const result=await profile.restoreBackup(review.length?approvedArchive(archive.text,approved):archive.text,selection===""?null:Number(selection));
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
            <button disabled={busy} aria-pressed={micro} onClick={()=>choose("micro")}><img src="/micro-icon.png" alt=""/>Micro</button>
            <button disabled={busy} aria-pressed={!selected} onClick={()=>choose("")}>{t("HTML or CSV")}</button>
          </div>
          {source ? browserProfiles.length>1 && <label>{t("Profile")}
            <select disabled={busy} value={selected} onChange={e=>choose(e.target.value)}>
              {browserProfiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label> :
            <input key={fileKey} type="file" aria-label={micro?"Micro backup, bookmarks or history":"Bookmarks HTML or history CSV"} disabled={busy}
              accept={micro?".micro,.html,.htm,.csv":".html,.htm,.csv"} onChange={e=>{
                const f=e.target.files?.[0];
                setFile(undefined);setArchive(undefined);setSelection("");setUnlock("");status("");
                if(!f)return;
                if (!(micro ? /\.(micro|html?|csv)$/i : /\.(html?|csv)$/i).test(f.name)) {
                  setOperation("import");
                  status(t(micro?"Choose a .micro backup, HTML bookmarks or CSV history.":"Choose an HTML bookmarks or CSV history file."));
                  return;
                }
                setFile(f);
              }}/>}
          {backup && <small>Choose a .micro backup to restore new profiles, or HTML bookmarks or CSV history to add to this profile.</small>}
          {backup && file && !archive && <form className="backup-fields" onSubmit={event=>{
            event.preventDefault();
            if(!busy && unlock) void run(async()=>{
              try {setApproved([]);setArchive(await readArchive(file,unlock));return "";}
              finally {setUnlock("");}
            });
          }}>
            <label>Backup password<input type="password" autoComplete="off" value={unlock} disabled={busy}
              onChange={e=>setUnlock(e.target.value)}/></label>
            <button type="submit" disabled={busy||!unlock}>Unlock</button>
          </form>}
          {archive && <label>Restore profiles
            <select disabled={busy} value={selection} onChange={e=>{setApproved([]);setSelection(e.target.value)}}>
              <option value="">All profiles ({archive.names.length})</option>
              {archive.names.map((name,i)=><option key={i} value={i}>{name}</option>)}
            </select>
          </label>}
          {archive&&review.length>0&&<fieldset className="my-3 min-w-0" disabled={busy}>
            <legend>{t("Site customizations")}</legend>
            <small>Choose only websites you trust. Custom CSS can load external resources. Unchecked sites stay out of the restored profile.</small>
            <div className="mt-2 max-h-52 overflow-y-auto">
              {review.map(({key,index,site,css,pages})=><label key={key} className="flex gap-2 py-2">
                <input type="checkbox" className="import-check" checked={approved.includes(key)}
                  onChange={e=>setApproved(e.target.checked?[...approved,key]:approved.filter(k=>k!==key))}/>
                <span className="min-w-0 break-all"><bdi>{site}</bdi><small>{archive.names[index]} · {pages} {t("pages")}{css?" · CSS":""}</small></span>
              </label>)}
            </div>
          </fieldset>}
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
            {sections.includes("customizations")&&<small>Includes hidden and moved elements and custom CSS. Choose which sites to restore after unlocking.</small>}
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
