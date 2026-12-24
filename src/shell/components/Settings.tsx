import {Glyph as UiMark} from "./Glyph";
import { PetGallery } from "./Pets";
import { CompanionPreferences } from "./CompanionSearch";
import {ToolbarSettings} from "./Toolbar";
import Palette, {spacePalette} from "./Palette";
import Startup from "./Startup";
import {resolveLocale,useTranslate} from "../locale";
import Migration, { LanguageSetting } from "./Migration";
import ShortcutIcon from "./ShortcutIcon";
import FontPicker from "./FontPicker";
import {icons as glyphs} from "./Glyph";
import NightSettings from "./Night";
import UpdateSettings from "./UpdateSettings";
import Toggle from "./Toggle";
import { hasWallpaperImage, TexturePicker } from "./Wallpaper";
import ProviderForm from "./ProviderForm";
import SearchSites from "./SearchSites";
import { ChevronDownIcon, SearchIcon } from "./Icons";
import { zoomLevels, actions, actionNames, defaults, chord, loadShortcuts, type Action } from "../../browser/shortcuts";
import { lazy, Suspense, Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { DEFAULT_SETTINGS, SEARCH_LABELS, WALLPAPERS, type BrowserSettings } from "../../browser/types";

import PerformanceSettings from "./Performance";
import { type Profile } from "./Privacy";
import { FocusPreferences, type FocusControls } from "./Focus";

const sectionsToLoad={
  Profiles:()=>import("./Profiles"),
  Privacy:()=>import("./Privacy"),
  "Site customizations":()=>import("./SiteCustomizations"),
};
const Profiles=lazy(sectionsToLoad.Profiles);
const Privacy=lazy(sectionsToLoad.Privacy);
const SiteCustomizations=lazy(sectionsToLoad["Site customizations"]);
const BlockingSettings=lazy(()=>import("./BlockingSettings"));
function prepareSection(name:string){
  if(name==="Profiles"||name==="Privacy"||name==="Site customizations")
    void sectionsToLoad[name]().catch(console.error);
}

type Props = {
  focus: FocusControls;
  openTasks?: () => void;
  onClose:()=>void;
  profile: Profile & Pick<ReturnType<typeof import("../useBrowser").useBrowser>, "setSetup"|"startTour"|"glassStatus"|"companionSearch"|"refreshProfiles"|"space"|"identity"|"roster"|"profileError"|"changeProfile"|"defaultBrowser"|"isDefaultBrowser"|"appVersion"|"browserUpdates"|"siteCustomizations"|"manageDownloads"|"downloadList"|"blockerSettings"|"openEngineMenu"|"notify"|"openDownloads"|"openLibrary"|"loginStart"|"migrationProfiles"|"bringData"|"exportData"|"exportBackup"|"restoreBackup">;
  request: {page:Section;checkUpdates?:boolean};
  settings: BrowserSettings;
  onChange: (settings: BrowserSettings) => void;
  onNavigate: (url: string) => void;
};

const descriptions = {
  General: "Startup, quitting, confirmations, language, downloads and reset.",
  "Backup & transfer": "Bring in browser data, restore a backup or save a copy of your data.",
  Notes: "Notes, folders, tags and statuses stay on this device. Micro never uploads or syncs them.",
  Tasks: "Organize lists and see what’s due today.",
  Profiles: "Keep sign-ins, tabs, bookmarks, history, notes and tasks separate on this device.",
  Pets: "Choose a companion, preview its reactions and decide where it appears.",
  Appearance: "Theme, browser palette, layout, glass, fonts and page zoom.",
  Tabs: "Tab behavior, media and clean-up.",
  "New tab": "Clock, greeting, wordmark, wallpaper, bookmarks and open tabs in split view.",
  Search: "Default search engine and search shortcuts.",
  "Site customizations": "Choose a website to restore elements or edit its styles.",
  Privacy: "Manage ad and tracker protection, site settings and browsing data.",
  Performance: "Keep the browser responsive with automatic tab sleep and site exceptions.",
  Shortcuts: "Choose a shortcut, then press a combination with Ctrl or Alt. Escape cancels.",
  Notifications:"Website notifications, download alerts, bookmarks, protection confirmations and unread badges.",
  "Time and Focus": "Set session length, breaks, daily goals, blocked sites and website time retention.",
  Help:"Get started, troubleshoot Micro or report an issue.",
  About:"Version, updates and project information.",
};
const icons: Record<keyof typeof descriptions,string> = {
  Notifications:"M6 9a6 6 0 1 1 12 0v4l2 4H4l2-4V9M10 20a2 2 0 0 0 4 0",
  "Backup & transfer":"M5 3v15m-3-3 3 3 3-3M17 21V6m-3 3 3-3 3 3",
  Notes: glyphs.notes,
  Tasks: glyphs.tasks,
  Help:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3l-1 1v1M12 17v1",
  About:"M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6m0-10v1",
  Profiles:"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M17 4a4 4 0 0 1 0 7m5 10v-2a4 4 0 0 0-3-4",
  General:"M3 6h4m4 0h10M3 18h10m4 0h4M7 3h4v6H7zM13 15h4v6h-4z",
  Pets:"M5 17Q5 14 12 9Q19 14 19 17Q19 22 12 20Q5 22 5 17ZM5 9a2 2 0 1 1-4 0a2 2 0 1 1 4 0M11 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0M17 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0M23 9a2 2 0 1 1-4 0a2 2 0 1 1 4 0",
  Appearance:glyphs.moon,
  Tabs:"M3 5h18v14H3zM3 10h18M10 5v5",
  "New tab":"M4 4h16v16H4zM8 12h8m-4-4v8",
  "Time and Focus":glyphs.clock,
  Search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  "Site customizations":"M11 20H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v5M3 9h18M13 21l1-4 6-6 3 3-6 6z",
  Privacy:"M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3",
  Performance:"M3 18a10 10 0 1 1 18 0ZM12 15l5-6",
  Shortcuts:"M2 5h20v14H2zM6 9h1m4 0h1m4 0h1M8 15h8",
};
type Section = keyof typeof descriptions;
const sections: Section[] = [
  "General", "Appearance", "Tabs", "New tab", "Search", "Shortcuts", "Pets",
  "Profiles", "Backup & transfer", "Privacy", "Site customizations", "Performance", "Notifications",
  "Notes", "Tasks", "Time and Focus", "Help", "About"
];
const shortcutGroups: [string, Action[]][] = [
  ["Tabs and windows", ["newTab","close","quit","reopenTab","privateWindow","next","previous","sidebar","split","swap"]],
  ["Jump to a tab", ["tab1","tab2","tab3","tab4","tab5","tab6","tab7","tab8","tab9","lastTab","searchTabs"]],
  ["Navigation", ["address","home","back","forward","reload","hardReload","find","copyLink"]],
  ["Page tools", ["zoomIn","zoomOut","zoomReset","capture","floatVideo","keepAwake","hideElements","showHidden","siteStyle","inspect"]],
  ["Bookmarks and history", ["bookmark","bookmarkAll","bookmarkBar","bookmarks","history","downloads","downloadPanel"]],
  ["Notes, tasks and focus", ["notes","newNote","tasks","time"]],
  ["Pets", ["petSearch","petVoice","petHistory","petListening"]],
  ["Settings", ["settings"]],
];
const keywords: Partial<Record<Section,string>> = {
  Appearance: "font typeface import night light eye care warmth schedule space colors palette light dark system color tab layout sidebar position width collapse playing media favicons reading progress tab numbers",
  Shortcuts: "keyboard & mouse hotkeys",
  Search: "browsing autocomplete suggestions history address bar",
  "Site customizations": "website page style css hide restore reset move positions",
  "Backup & transfer": "encrypted restore backup csv html bookmarks history transfer password",
  Tabs: "pinned tabs unread badges sleep close unused clean up automatic picture in picture media playing profiles",
  About: "upgrade automatic updates releases",
  Pets: "desktop mode nickname voice input listening history suggestions companion search",
};
const field = "rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-zinc-800";
const row = "flex flex-wrap items-center justify-between gap-3 border-b border-black/10 py-4 text-sm last:border-0 dark:border-white/10 [&_input]:accent-indigo-500";

export default function Settings({ focus, openTasks, onClose,request, profile, settings, onChange, onNavigate }: Props) {
  const t=useTranslate();
  const direction=resolveLocale(settings.language)==="ar"?"rtl":"ltr";
    const scroller = useRef<HTMLDivElement>(null);
    const checkedRequest=useRef<Props["request"]|null>(null);
    const [category, setCategory] = useState<Section>(request.page);
    const heading = useRef<HTMLHeadingElement>(null);
    const [confirmReset,setConfirmReset]=useState(false);
    useEffect(()=>setConfirmReset(false),[category]);
    const [downloadError,setDownloadError] = useState("");
    const {downloadList,manageDownloads}=profile;
    useLayoutEffect(()=>{setCategory(request.page);setQuery("");scroller.current?.scrollTo(0,0);},[request]);
    useEffect(()=>{
      if (category==="General") manageDownloads("list").catch(e=>setDownloadError(String(e)));
    },[category,manageDownloads]);
    function downloadAction(...args:Parameters<typeof manageDownloads>) {
      setDownloadError("");
      manageDownloads(...args).catch(e=>setDownloadError(String(e)));
    }
    const [query, setQuery] = useState("");

    const [shortcutQuery, setShortcutQuery] = useState("");
    const [recording, setRecording] = useState<Action | null>(null);
    const [error, setError] = useState("");
    const [registration,setRegistration]=useState("");
    const [pending,setPending]=useState(false);
    const [isDefault,setDefault]=useState(false);
    useEffect(()=>{
      if(category!=="General" || !navigator.userAgent.includes("Windows"))return;
      let current=true;
      const refresh=()=>profile.isDefaultBrowser().then(value=>{
        if(!current)return;
        setDefault(value);
        if(value)setRegistration("");
      }).catch(()=>{if(current)setDefault(false)});
      void refresh();
      window.addEventListener("focus",refresh);
      return ()=>{current=false;window.removeEventListener("focus",refresh)};
    },[category,profile.isDefaultBrowser]);
    const [version,setVersion]=useState("");
    useEffect(()=>{if(category==="About")profile.appVersion().then(setVersion).catch(()=>setVersion("Unavailable"))},[category,profile.appVersion]);
    const register=async ()=>{
      setPending(true);
      setRegistration("Opening Windows Settings…");
      try{
        await profile.defaultBrowser();
        setRegistration("Select Micro in Windows Settings and choose Set default.");
      }catch(error){setRegistration(String(error))}finally{setPending(false)}
    };
    const update = (patch: Partial<BrowserSettings>) => onChange({ ...settings, ...patch });
    const wallpaperInput = useRef<HTMLInputElement>(null);
    const [wallpaperError, setWallpaperError] = useState("");

    async function selectWallpaper(file?: File) {
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            setWallpaperError("Choose an image file.");
            return;
        }
        const image = new Image();
        const objectUrl = URL.createObjectURL(file);
        image.src = objectUrl;
        try {
            await image.decode();
            const scale = Math.min(1, 1920 / image.width, 1080 / image.height);
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(image.width * scale);
            canvas.height = Math.round(image.height * scale);
            canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
            const data = canvas.toDataURL("image/jpeg", 0.82);
            onChange({ ...settings, wallpaperMode: "image", wallpaperImage: data });
            setWallpaperError("");
        } catch {
            setWallpaperError("That image could not be loaded.");
        } finally {
            URL.revokeObjectURL(objectUrl);
        }
    }


    const [drawer,setDrawer]=useState(false);
    function selectSection(name: Section) {
      setDrawer(false);
      setCategory(name);
      setQuery("");
      setError("");
      scroller.current?.scrollTo(0, 0);
      setRecording(null);
      heading.current?.focus({ preventScroll:true });
    }
    const layout = settings.tabLayout === "horizontal" ? "top" : settings.sidebarRight ? "right" : "left";
    const filter = shortcutQuery.trim().toLocaleLowerCase();
    const shortcutRows = category === "Shortcuts" ? actionNames.filter(id => {
      if (id === "time" && !settings.timeEnabled || id === "tasks" && !settings.tasksEnabled ||
          (id === "notes" || id === "newNote") && !settings.notesEnabled) return false;
      if(filter==="pets" || filter==="companion")return id.startsWith("pet");
      const label = actions[id][0];
      return !filter || [label, t(label), settings.shortcuts[id]].some(value =>
        value.toLocaleLowerCase().includes(filter)) ||
        settings.shortcuts[id].toLowerCase().includes(filter.replace(/\s*\+\s*|\s+/g, "+"));
    }) : [];
    const search = query.trim().toLocaleLowerCase();
    const matches = sections.flatMap(name => {
      if (!search) return [{name, rank: 0}];
      const titles = [name, t(name)].map(title=>title.toLocaleLowerCase());
      const extra = name === "Shortcuts" ? Object.values(actions).flat().join(" ")
        : name === "Appearance" ? [t("Theme"), t("Light"), t("Dark"), t("System"), t("Browser palette"),"Toolbar buttons downloads history show bookmarks bar show bookmarks in sidebar find in page"].join(" ") : "";
      const details = [descriptions[name], t(descriptions[name]), keywords[name], extra].join(" ").toLocaleLowerCase();
      if (titles.includes(search)) return [{name, rank: 0}];
      if (titles.some(title=>title.startsWith(search))) return [{name, rank: 1}];
      if (titles.some(title=>title.includes(search))) return [{name, rank: 2}];
      return details.includes(search) ? [{name, rank: 3}] : [];
    }).sort((a,b)=>a.rank-b.rank).map(({name})=>name);

    const tasksOnNewTab = settings.tasksEnabled && (
      <label className={row}>
        <span>{t("Show tasks due today")} <span className="mt-1 block text-xs opacity-70">{t("Show due and overdue tasks in the new-tab footer.")}</span></span>
        <Toggle checked={settings.showDueToday} onChange={event => update({ showDueToday: event.target.checked })} />
      </label>
    );

    return (
      <div onKeyDown={event=>{if(event.key==="Escape")setDrawer(false)}} className="settings-root @container h-full min-w-0 overflow-hidden rounded-xl">
        <div className="settings-frame flex h-full" data-drawer={drawer||undefined}>
          {drawer && <button aria-label="Dismiss categories" className="settings-shade" onClick={()=>setDrawer(false)} />}
          <nav dir={direction} aria-label={t("Settings categories")} className="settings-nav flex shrink-0 flex-col gap-1 px-4 pb-4 pt-2">
            <h1 data-tauri-drag-region className="mb-0.5 flex h-8 w-full shrink-0 items-center gap-2 pl-1 text-sm font-semibold tracking-tight">
              <img src="/micro-icon.png" alt="" className="size-5" />{t("Settings")}
              <button className="ms-auto grid size-7 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-500/15 dark:text-zinc-300"
                type="button" title={t("Close settings")} aria-label={t("Close settings")} onClick={onClose}>
                <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="m4 4 8 8m0-8-8 8"/></svg>
              </button>
            </h1>
            <label className="mt-5 mb-2 flex h-7 w-full shrink-0 items-center gap-2 rounded-lg bg-white/65 px-2.5 shadow-sm focus-within:ring-2 focus-within:ring-indigo-400 dark:bg-white/10">
              <SearchIcon className="size-3.5 opacity-60"/>
              <input type="search" placeholder={t("Search settings")} aria-label={t("Search settings")}
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" value={query} onChange={event => setQuery(event.target.value)} />
            </label>
            <div className="settings-categories" key={search}>
              {!matches.length && <p className="px-2 text-sm opacity-70">{t("No matching settings")}</p>}
              {matches.map(name => (
                  <Fragment key={name}>
                  {!search && name === "Notes" && <h2 className="settings-nav-heading">{t("Features")}</h2>}
                  {!search && (name === "Profiles" || name === "Help") && <hr className="my-2 w-full border-black/10 dark:border-white/10"/>}
                  <button aria-current={category === name ? "page" : undefined}
                    onPointerEnter={()=>prepareSection(name)} onFocus={()=>prepareSection(name)} onClick={() => selectSection(name)}
                    className="flex h-9 shrink-0 items-center gap-3 rounded-[10px] px-3 text-start text-sm settings-category transition-colors aria-[current=page]:font-medium">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icons[name]}/></svg>
                    {t(name)}
                  </button></Fragment>
              ))}
            </div>
          </nav>
          <div ref={scroller} className="settings-body overflow-auto m-2 min-w-0 flex-1 rounded-2xl bg-[#f1f1f3] @3xl:ml-0 dark:bg-[#17181b] @container">
            <div className="settings-compact">
              <button aria-label={t("Settings categories")} aria-expanded={drawer} onClick={()=>setDrawer(!drawer)}>
                <svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor"><path d="M2 4h14M2 9h14M2 14h14"/></svg>
              </button>
              <button aria-label={t("Close settings panel")} onClick={onClose}>&times;</button>
            </div>
            <section dir={direction} className="settings-content mx-auto [&>label]:px-3 [&>label]:rounded-xl [&>label]:border-transparent [&>label]:hover:bg-black/[.035] dark:[&>label]:hover:bg-white/[.045] max-w-[850px] px-[clamp(22px,5cqi,60px)] pt-[64px]">
              <h2 ref={heading} tabIndex={-1} className="text-[27px] font-semibold tracking-tight outline-none">{t(category)}</h2>
              <p className="mb-6 mt-2 text-sm text-zinc-600 dark:text-zinc-400">{t(descriptions[category])}</p>
              {category==="General" && navigator.userAgent.includes("Windows") && (
                <section aria-label="Default browser" className="mb-[26px] flex flex-wrap items-center gap-[18px] rounded-2xl border border-black/5 bg-white p-[22px] dark:border-white/5 dark:bg-white/[.04]">
                  <span className="relative size-12 shrink-0">
                    <img src="/micro-icon.png" alt="" className="size-full"/>
                    {isDefault&&<span className="absolute -bottom-[3px] -right-[3px] grid size-[18px] place-items-center rounded-full border-2 border-white bg-zinc-900 text-white dark:border-zinc-800 dark:bg-zinc-100 dark:text-zinc-900">
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden><path d="m2 6 2.5 2.5L10 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </span>}
                  </span>
                  <div className="min-w-0 flex-[1_1_180px]" role="status">
                    <h3 className="text-[15px] font-semibold">{isDefault?t("Micro is your default browser"):t("Make Micro your default browser")}</h3>
                    <p className="mt-[5px] text-xs leading-relaxed opacity-70">{isDefault?t("Links from other apps open here."):registration||t("Open links from other apps in Micro.")}</p>
                  </div>
                  {!isDefault&&<button disabled={pending} onClick={register} className="rounded-lg bg-zinc-900 px-3.5 py-2 text-[13px] font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900">{t("Set as default")}</button>}
                </section>
              )}
              <Suspense fallback={null}><div key={category} className="settings-groups">
              {category==="Profiles"&&<Profiles profile={profile}/>}
              {category==="Notifications"&&<>
                <h3 className="general-heading">{t("Website notifications")}</h3>
                <div className="settings-card">
                <label className={row}><span>{t("Block website notifications")}
                  <small className="mt-1 block max-w-sm opacity-70">{t("Silence websites and new requests. Your individual site permissions stay saved.")}</small></span>
                  <Toggle checked={settings.blockNotifications} onChange={e=>update({blockNotifications:e.target.checked})}/>
                </label>
                <p className="py-3 text-xs opacity-75">{t("For a single website, open site controls in the address bar and choose Ask, Allow or Block under Notifications.")}</p>
                </div>
                <h3 className="general-heading">{t("Browser notifications")}</h3>
                <div className="settings-card">
                {([["downloadAlerts","Download completion and failure alerts"],["bookmarkAlerts","Bookmark confirmations with Undo"],["privacyFeedback","Protection and permission confirmations"]] as const).map(([key,label])=>
                  <label key={key} className={row}>{t(label)}<Toggle checked={settings[key]} onChange={e=>update({[key]:e.target.checked})}/></label>)}
                </div>
              </>}
              {category==="Help"&&<HelpPage replay={tour=>tour?void profile.startTour():profile.setSetup(true)} open={selectSection} navigate={onNavigate} version={profile.appVersion} settings={settings}/>}
              {category==="Appearance"&&<>
                <h3 className="general-heading">Night light</h3>
                <NightSettings night={settings.night} save={night=>update({night})}/>
              </>}
              {category==="About"&&<section className="py-6">
                <div className="flex items-center gap-4"><img src="/micro-icon.png" alt="" className="size-12 rounded-xl"/>
                  <div><h3 className="text-xl font-semibold">Micro</h3><p className="text-sm opacity-70">{t("Version")} {version||"…"}</p></div>
                </div>
                <UpdateSettings checkOnOpen={request.checkUpdates&&checkedRequest.current!==request} consumed={()=>{checkedRequest.current=request}} updates={profile.browserUpdates} releases={()=>onNavigate("https://github.com/MicroBrowser/Micro/releases")}/>
                <dl className="mt-6 divide-y divide-zinc-500/15 text-sm">
                  <div className={row}><dt>{t("Browser engine")}</dt><dd>Microsoft Edge WebView2</dd></div>
                  <div className={row}><dt>{t("License")}</dt><dd>MPL-2.0</dd></div>
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="project-link" data-href="https://microbrowser.app" onClick={()=>onNavigate("https://microbrowser.app")}>
                    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg>
                    microbrowser.app<UiMark name="external"/>
                  </button>
                  <button className="project-link" title="View source on GitHub" data-href="https://github.com/MicroBrowser/Micro" onClick={()=>onNavigate("https://github.com/MicroBrowser/Micro")}>
                    <img src="/pins/github-light.png" alt="" className="size-5 rounded-full bg-white"/>GitHub<UiMark name="external"/>
                  </button>
                  <button className="project-link" title="Micro on Telegram" data-href="https://t.me/microbrowser" onClick={()=>onNavigate("https://t.me/microbrowser")}>
                    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#249ed9"/><path fill="white" d="M5 11.6 18.2 6q1-.3.8 1l-2 11q-.2 1-1.3.4l-5-3.6q-.7-.5.1-1.2l5-4.6q.3-.5-.3-.2l-7 4.5-3.4-1q-1-.3-.1-.7"/></svg>
                    Telegram<UiMark name="external"/>
                  </button>
                </div>
                <h3 className="general-heading">{t("Project resources")}</h3>
                <div className="settings-card">
                  <button className={row+" w-full"} data-href="https://github.com/MicroBrowser/Micro/releases" onClick={()=>onNavigate("https://github.com/MicroBrowser/Micro/releases")}>{t("Release notes")} <span aria-hidden>↗</span></button>
                  <button className={row+" w-full"} data-href="https://github.com/MicroBrowser/Micro/issues" onClick={()=>onNavigate("https://github.com/MicroBrowser/Micro/issues")}>{t("Report an issue")} <span aria-hidden>↗</span></button>
                </div>
              </section>}
              {category === "Backup & transfer" && <Migration profile={profile} settings={settings}/>}
              {category === "General" && <>
                <Startup settings={settings} update={update} login={profile.loginStart}/>
                <h3 className="general-heading">{t("Downloads")}</h3>
                <section className="general-card" aria-label={t("Downloads")}>
                  <div><span className="break-all">{t("Download location")}<small>{downloadList.folder || (downloadList.separate ? t("Downloads / Micro") : t("System Downloads folder"))}</small></span>
                    {(downloadList.folder||downloadList.separate)&&<button onClick={()=>downloadAction("default")}>{t("Reset")}</button>}
                    <button onClick={()=>downloadAction("choose")}>{t("Choose folder...")}</button></div>
                  <label><span>{t("Ask where to save each file")}<small>{t("Choose a destination for each download.")}</small></span>
                    <Toggle checked={!!downloadList.ask} onChange={event=>downloadAction(event.target.checked?"ask":"automatic")}/></label>
                  <div><button onClick={profile.openDownloads}>{t("View downloads")}</button></div>
                  {downloadError && <p role="alert">{downloadError}</p>}
                </section>
                <LanguageSetting settings={settings} setLanguage={language=>update({language})}/>
                <h3 className="general-heading">{t("Reset preferences")}</h3>
                <section className="general-card">
                  <div><span>{t("Restore default settings")}<small>{t("Your bookmarks, custom wallpaper file and browsing data will stay on this device.")}</small></span>
                    {confirmReset ? <>
                      <button onClick={()=>setConfirmReset(false)}>{t("Cancel")}</button>
                      <button className="primary" onClick={()=>{
                        setConfirmReset(false);
                        onChange({ ...DEFAULT_SETTINGS, bookmarks: settings.bookmarks, wallpaperImage: settings.wallpaperImage });
                      }}>{t("Confirm reset")}</button>
                    </> : <button onClick={()=>setConfirmReset(true)}>{t("Reset…")}</button>}
                  </div>
                </section>
              </>}
              {category === "Search" && <>
                <h3 className="general-heading">{t("Search engine")}</h3>
                <div className="settings-card">
                <div className={row}>
                  <span id="default-engine">{t("Default search engine")}
                    <small className="mt-1 block opacity-70">{t("Used for searches from the address bar and new tabs.")}</small>
                  </span>
                  <button type="button" aria-labelledby="default-engine engine-name" aria-haspopup="menu"
                    className={field+" flex items-center gap-2 hover:border-zinc-400"}
                    onClick={event=>profile.openEngineMenu(event.currentTarget)}>
                    <img alt="" src={settings.provider?.enabled?"/micro-icon.png":"/"+settings.searchEngine+".png"} className="size-4"/>
                    <span id="engine-name">{settings.provider?.enabled?settings.provider.name:SEARCH_LABELS[settings.searchEngine]}</span>
                    <ChevronDownIcon className="ml-1 size-3 opacity-65"/>
                  </button>
                </div>
                  <label className={row}>
                    <span>Autocomplete searches and addresses<small className="mt-1 block opacity-70">Use open tabs, bookmarks and history. Press Tab to complete a search or address. Turning this off also hides companion query suggestions.</small></span>
                    <Toggle checked={settings.autocomplete} onChange={e=>update({autocomplete:e.target.checked})}/>
                  </label>
                </div>
                <SearchSites sites={settings.searchSites} save={searchSites=>update({searchSites})}/>
                <section className="settings-card mt-6">
                  <ProviderForm provider={settings.provider} save={provider=>update({provider})}/>
                </section>
              </>}
              {category === "Pets" && <>
                <PetGallery pet={settings.pet} onChange={pet=>update({pet})}/>
                <CompanionPreferences editKeys={()=>{selectSection("Shortcuts");setShortcutQuery("Companion")}} settings={settings} search={profile.companionSearch}
                  update={patch=>update({companion:{...settings.companion,...patch}})}/>
                <p className="mt-8 text-center text-xs text-zinc-600 dark:text-zinc-400">Pets were first suggested by SimretHW.</p>
              </>}
              {category === "Appearance" && <>
                <h3 className="general-heading" id="browser-theme">{t("Theme")}</h3>
                <div className="settings-card theme-previews grid grid-cols-3 gap-3" role="radiogroup" aria-labelledby="browser-theme">
                  {(["light","dark","system"] as const).map(mode=>
                    <label key={mode} className="relative cursor-pointer text-center text-sm">
                      <input type="radio" name="browserTheme" value={mode} checked={settings.theme===mode}
                        onChange={()=>update({theme:mode})} className="peer sr-only"/>
                      <span aria-hidden className="theme-scene" data-mode={mode}>
                        {(mode==="system"?["light","dark"]:[mode]).map(tone=>
                          <span key={tone} className="theme-window" data-tone={tone}>
                            <span className="theme-rail"><i/><i/><i/><i/></span>
                            <span className="theme-document"><i/><i/><i/></span>
                          </span>)}
                      </span>
                      <span className="theme-label">{t(mode[0].toUpperCase()+mode.slice(1))}</span>
                    </label>)}
                </div>
                <div className="settings-card collection-editor browser-palette mt-2">
                  <Palette value={settings.palette} onChange={palette=>update({palette})}/>
                <label className={row}>{t("Use each space’s palette across the window")}
                    <Toggle checked={settings.tintSpaces} onChange={e=>update({tintSpaces:e.target.checked})}/>
                  </label>
                  {settings.tintSpaces && profile.space && spacePalette(profile.space) &&
                    <p className="text-xs opacity-75">{profile.space.name} {t("has its own palette. Choose Follow browser in Edit space to use this palette here.")}</p>}
                </div>
                <h3 className="general-heading" id="tab-layout">{t("Layout")}</h3>
                <div className="settings-card">
                  <div role="radiogroup" aria-labelledby="tab-layout" className="grid grid-cols-3 gap-2 py-4">
                    {([["left","Left","M8 4v16"],["top","Top","M2 9h20"],["right","Right","M16 4v16"]] as const).map(([value,label,line]) =>
                      <label key={value} className="relative flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-zinc-500/20 py-3 hover:bg-zinc-500/5 has-checked:border-indigo-500 has-checked:bg-indigo-500/10 has-focus-visible:outline-2 has-focus-visible:outline-indigo-500">
                        <input type="radio" className="sr-only" name="tab-layout" value={value} checked={layout===value}
                          onChange={()=>update(value==="top" ? {tabLayout:"horizontal"} : {tabLayout:"expanded",sidebarRight:value==="right"})}/>
                        <svg aria-hidden width="28" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <rect x="2" y="4" width="20" height="16" rx="3"/>
                          <path d={line}/>
                          <rect x={value==="right"?16:2} y="4" width={value==="top"?20:6} height={value==="top"?5:16} rx="2" fill="currentColor" stroke="none" opacity=".2"/>
                        </svg>
                        {t(label)}
                      </label>)}
                  </div>
                  {layout!=="top" && <label className={row}>
                    <span>{t("When the sidebar collapses")}<small className="block opacity-70">{t("Toggle sidebar")} · {settings.shortcuts.sidebar}</small></span>
                    <select className={field} value={settings.sidebarCollapse}
                      onChange={e=>update({sidebarCollapse:e.target.value==="icons"?"icons":"hidden"})}>
                      <option value="hidden">{t("Hide completely")}</option>
                      <option value="icons">{t("Show icons only")}</option>
                    </select>
                  </label>}
                  {layout!=="top" && <label className={row}>{t("Sidebar width")}
                    <span className="flex items-center gap-3"><input type="range" min="176" max="360" value={settings.sidebarWidth}
                      onChange={e => update({sidebarWidth: Number(e.target.value)})} />{settings.sidebarWidth} px</span>
                  </label>}
                </div>
                <h3 className="general-heading">{t("Bookmarks")}</h3>
                <div className="settings-card">
                {settings.tabLayout==="horizontal" ? <label className={row}><span>{t("Show bookmarks bar")}
                  <small className="block opacity-70">{t("Keep saved pages below the address bar.")}</small></span>
                  <Toggle checked={settings.bookmarkBar} onChange={e => update({bookmarkBar: e.target.checked})} />
                </label> : <label className={row}><span>{t("Show bookmarks in sidebar")}
                  <small className="block opacity-70">{t("Keep saved pages in the expanded sidebar.")}</small></span>
                  <Toggle checked={settings.sidebarBookmarks} onChange={e=>update({sidebarBookmarks:e.target.checked})}/>
                </label>}
                </div>
                <ToolbarSettings layout={layout} order={settings.toolbar} save={toolbar=>update({toolbar})}/>
                <h3 className="general-heading">{t("Browser appearance")}</h3>
                <div className="settings-card">
                  <label className={row}><span>{t("Glass")}<small className="block opacity-70">{settings.glass !== "off" && profile.glassStatus === "reduced"
                    ? t("Windows transparency is reduced. Check Transparency effects and Contrast themes in Accessibility.")
                    : settings.glass !== "off" && profile.glassStatus === "unavailable"
                    ? t("Glass is unavailable. Use Windows 11 22H2 or later with Transparency effects on.")
                    : t("Blur windows behind the tabs and frame. Frosted adds more tint than Liquid.")}</small></span>
                    <select className={field} value={settings.glass} onChange={e=>update({glass:e.target.value as BrowserSettings["glass"]})}>
                      <option value="off">{t("Off")}</option><option value="frosted">{t("Frosted")}</option><option value="liquid">{t("Liquid")}</option>
                    </select>
                  </label>
                  {settings.tabLayout !== "horizontal" && <label className={row}>{t("Show what’s playing in other tabs")}
                    <Toggle checked={settings.sidebarMedia} onChange={e=>update({sidebarMedia:e.target.checked})}/>
                  </label>}
                </div>
                <h3 className="general-heading">{t("Tabs show")}</h3>
                <div className="settings-card">
                  <label className={row}><span>{t("Favicons")}<small className="block opacity-70">{t("Tabs, pins, bookmarks and history")}</small></span>
                    <select className={field} value={!settings.siteIcons ? "off" : settings.letterIcons ? "letters" : "site"}
                      onChange={e=>update({siteIcons:e.target.value!=="off",letterIcons:e.target.value==="letters"})}>
                      <option value="site">{t("Site icons")}</option>
                      <option value="letters">{t("Letters")}</option>
                      <option value="off">{t("Off")}</option>
                    </select>
                  </label>
                  <label className={row}>{t("Show the Add button for split view")}
                    <Toggle checked={settings.showAddButton} onChange={e=>update({showAddButton:e.target.checked})}/>
                  </label>
                  <label className={row}>{t("Show how far you’ve read")}
                    <Toggle checked={settings.readingProgress} onChange={e=>update({readingProgress:e.target.checked})}/>
                  </label>
                  <label className={row}><span>{t("Show tab numbers while holding Ctrl")}<small className="block opacity-70">{t("Show a number on each available tab.")}</small></span>
                    <Toggle checked={settings.tabNumbers} onChange={e=>update({tabNumbers:e.target.checked})}/></label>
                  <label className={row}><span>{t("Number shortcuts")}<small className="block opacity-70">
                    {settings.extendedNumbers ? t("Hold Ctrl, type a tab number, then release Ctrl. Press Esc to cancel.") : t("Ctrl+1 to Ctrl+8 select a tab. Ctrl+9 selects the last tab.")}
                  </small></span>
                    <select className={field} value={settings.extendedNumbers?"extended":"standard"}
                      onChange={e=>update({extendedNumbers:e.target.value==="extended"})}>
                      <option value="extended">{t("Extended")}</option><option value="standard">{t("Standard")}</option>
                    </select>
                  </label>
                </div>
                <h3 className="general-heading">{t("Interface text")}</h3>
                <div className="settings-card">
                <FontPicker owner={profile.identity?.id} value={settings.font} change={font=>update({font})} row={row} field={field}/>
                  <label className={row}>{t("Font size")}
                    <select aria-label={t("Font size")} className={field} value={settings.fontSize}
                      onChange={e=>update({fontSize:Number(e.target.value)})}>
                      {[12,13,14,15,16,17,18].map(size=><option key={size} value={size}>{size}px{size===14?" (default)":""}</option>)}
                    </select>
                  </label>
                  <div className={row}>
                    <span style={{fontSize:settings.fontSize}}>{t("The quick brown fox jumps over the lazy dog.")}</span>
                    <button className="rounded-lg bg-zinc-500/10 px-3 py-1" onClick={()=>update({font:"system-ui",fontSize:14})}>{t("Reset")}</button>
                  </div>
                </div>
                <h3 className="general-heading">{t("Web pages")}</h3>
                <div className="settings-card">
                <label className={row}>{t("Darken light websites in dark mode")}
                  <Toggle checked={settings.darkenPages} onChange={e=>update({darkenPages:e.target.checked})}/>
                </label>
                <label className={row}>{t("Default page zoom")}
                  <select className={field} value={settings.zoom} onChange={event => update({zoom: Number(event.target.value)})}>
                    {zoomLevels.map(zoom => <option key={zoom} value={zoom}>{zoom}%</option>)}
                  </select>
                </label>


                </div>
              </>}
              {category === "New tab" && <>
                <h3 className="general-heading">{t("Background")}</h3>
                <div className="settings-card">
                <label className={row}>{t("New tab background")}
                  <select className={field} value={settings.wallpaperMode} onChange={(e) => update({wallpaperMode: e.target.value as BrowserSettings["wallpaperMode"]})}>
                    <option value="theme">{t("Match browser theme")}</option><option value="color">{t("Solid color")}</option><option value="gallery">{t("Micro wallpapers")}</option><option value="image">{t("Custom image")}</option>
                  </select>
                </label>
                {settings.wallpaperMode === "color" ? <label className={row}>{t("Background color")}
                  <input type="color" value={settings.wallpaperColor} onChange={(e) => update({wallpaperColor: e.target.value})} />
                </label> : <>
                  {settings.wallpaperMode === "image" && <div className={row}>
                    <div className="flex min-w-0 items-center gap-3">
                      {settings.wallpaperImage && <img className="h-10 w-16 rounded-lg object-cover" src={settings.wallpaperImage} alt="" />}
                      <span>{t("Custom image")}</span>
                    </div>
                    <button type="button" className="rounded-lg bg-black/5 px-3 py-1.5 font-medium hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15"
                      onClick={() => wallpaperInput.current?.click()}>
                      {t(settings.wallpaperImage ? "Change wallpaper" : "Choose wallpaper")}
                    </button>
                    <input ref={wallpaperInput} type="file" accept="image/*" hidden
                      onChange={e => { void selectWallpaper(e.target.files?.[0]); e.currentTarget.value = ""; }} />
                  </div>}
                  {wallpaperError && <p role="alert">{wallpaperError}</p>}
                </>}
                <div role="group" aria-label={t("Micro wallpapers")} className="grid grid-cols-2 @lg:grid-cols-4 gap-3 py-4">
                  {(Object.keys(WALLPAPERS) as Array<keyof typeof WALLPAPERS>).map(id => (
                    <button type="button" key={id} aria-pressed={settings.wallpaperMode === "gallery" && settings.wallpaperPreset === id}
                      className="group relative overflow-hidden rounded-xl text-left outline-offset-2 aria-pressed:outline-2 focus-visible:ring-2 focus-visible:ring-blue-500"
                      onClick={() => update({wallpaperMode:"gallery",wallpaperPreset:id})}>
                      <img className="aspect-video w-full object-cover motion-safe:transition-transform group-hover:scale-105"
                        src={`/wallpapers/${id}-preview.jpg`} alt="" />
                      <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent px-2.5 pt-5 pb-2 text-xs font-medium text-white">
                        {WALLPAPERS[id]}
                      </span>
                      {settings.wallpaperMode === "gallery" && settings.wallpaperPreset === id && <span aria-hidden className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-white text-xs font-bold text-black"><UiMark name="check"/></span>}
                    </button>
                  ))}
                </div>
                {hasWallpaperImage(settings) && <TexturePicker settings={settings} update={update}/>}
                </div>
                <h3 className="general-heading">{t("Content")}</h3>
                <div className="settings-card">
                <label className={row}>{t("Focus the address bar on new tabs")}
                  <Toggle checked={settings.focusAddressOnNewTab} onChange={(e) => update({focusAddressOnNewTab: e.target.checked})} />
                </label>

                {([["wordmark","Show wordmark","Display the Micro wordmark above search."],["greeting","Show greeting","Welcome you by time of day."],["showTime","Show the time","Display the clock and optional date."]] as const).map(([key,title,help])=>
                  <label key={key} className={row}><span>{t(title)}<small className="block opacity-65">{t(help)}</small></span>
                    <Toggle checked={settings[key]} onChange={e=>update({[key]:e.target.checked})}/></label>)}
                {settings.greeting && <label className={row}>
                  <span>{t("Greeting name (optional)")}<small className="block opacity-65">{t("Leave blank for a simple greeting.")}</small></span>
                  <input className={field} maxLength={60} autoComplete="off" placeholder={t("Your name")}
                    value={settings.greetingName} onChange={event=>update({greetingName:event.target.value})}/>
                </label>}
                {settings.showTime && <>
                <label className={row}>{t("Clock format")}
                  <select className={field} value={settings.clock} onChange={e => update({clock:e.target.value as BrowserSettings["clock"]})}>
                    <option value="system">{t("System")}</option><option value="12">12-hour</option><option value="24">24-hour</option>
                  </select>
                </label>
                <label className={row}>{t("Clock style")}
                  <select className={field} value={settings.clockStyle} onChange={e => update({clockStyle:e.target.value === "classic" ? "classic":"modern"})}>
                    <option value="modern">{t("Modern")}</option><option value="classic">{t("Classic")}</option>
                  </select>
                </label>
                <label className={row}>{t("Show date")}<Toggle checked={settings.showDate} onChange={e=>update({showDate:e.target.checked})}/></label>
                </>}
                <label className={row}>{t("Show bookmarks on new tabs")}
                  <Toggle checked={settings.showFavorites} onChange={e => update({showFavorites: e.target.checked})} />
                </label>
                <label className={row}>{t("Show open tabs in split view")}
                  <Toggle checked={settings.showSplitTabs} onChange={e => update({showSplitTabs: e.target.checked})} />
                </label>
                </div>
              </>}
              {category === "Tabs" && <>
                <h3 className="general-heading">{t("Tabs across the top")}</h3>
                <div className="tab-styles" role="group" aria-label={t("Tabs across the top")}>
                  {[false,true].map(smart=><button key={String(smart)} aria-pressed={settings.smartTabs===smart} onClick={()=>update({smartTabs:smart})}>
                    <span aria-hidden className="tab-example">{[0,1,2,3,4,5].map(i=><i key={i} data-small={smart&&i>2||undefined}/>)}</span>
                    <strong>{settings.smartTabs===smart&&<UiMark name="check" className="inline-block me-1"/>}{t(smart?"Smart":"Standard")}</strong>
                    <small>{t(smart?"Open new tabs beside the current tab and fold sleeping tabs into icons.":"Keep the current tab order and show titles while there’s room.")}</small>
                  </button>)}
                </div>
                <h3 className="general-heading">{t("Tab behavior")}</h3>
                <div className="settings-card">
                <label className={row}>{t("Unread counts on pinned tabs")}
                  <Toggle checked={settings.pinBadges} onChange={e=>update({pinBadges:e.target.checked})}/>
                </label>

                </div>
                <h3 className="general-heading">{t("Media")}</h3>
                <div className="settings-card">
                <label className={row}><span>{t("Automatic Picture in Picture")}<small className="block opacity-70">{t("Float playing videos when switching tabs")}</small></span>
                  <Toggle checked={settings.autoFloat} onChange={e=>update({autoFloat:e.target.checked})}/>
                </label>
                <label className={row}><span>{t("Keep Playing now across profiles")}
                  <small className="block opacity-70">Keep one audible tab running when you switch profiles. Its title and controls appear in other profiles’ sidebars until you stop it or return. Private tabs are excluded.</small></span>
                  <Toggle checked={settings.sharePlaying} onChange={e=>update({sharePlaying:e.target.checked})}/>
                </label>
                </div>
                <h3 className="general-heading">{t("Clean up")}</h3>
                <div className="settings-card">
                  <CleanupTime hours={settings.cleanupHours} save={cleanupHours=>update({cleanupHours})}/>
                  <label className={row}><span>{t("Suggest a clean-up")}<small className="block opacity-70">Offer to review tabs unused for a day in this session.</small></span>
                    <Toggle checked={settings.suggestCleanup} onChange={e=>update({suggestCleanup:e.target.checked})}/>
                  </label>
                </div>
              </>}
              {category === "Time and Focus" && <>
                <div className="settings-card">
                  <label className={row}>
                    <span>{t("Enable Time and Focus")}<small className="block opacity-70">{t("Track browsing time and run focus sessions. Turning off ends active sessions.")}</small></span>
                    <Toggle checked={settings.timeEnabled} onChange={event=>update({timeEnabled:event.target.checked})}/>
                  </label>
                </div>
                {settings.timeEnabled && <FocusPreferences focus={focus} settings={settings.focus} onChange={focus => update({ focus })} />}
              </>}
              {category === "New tab" && <>
                <h3 className="general-heading">{t("New tab footer")}</h3>
                <div className="settings-card">
              <label className={row}>
                <span>{t("Show ads and trackers blocked")} <span className="mt-1 block text-xs opacity-70">{t("Display today’s count at the bottom of the new tab.")}</span></span>
                <Toggle checked={settings.showBlockedCount} onChange={event => update({ showBlockedCount: event.target.checked })} />
              </label>
              {settings.timeEnabled && <label className={row}>
                <span>{t("Show focused time")} <span className="mt-1 block text-xs opacity-70">{t("Display today’s focus time and daily goal progress.")}</span></span>
                <Toggle checked={settings.focus.showOnNewTab} onChange={event => update({ focus: { ...settings.focus, showOnNewTab: event.target.checked } })} />
              </label>}
              {tasksOnNewTab}
                </div>
              </>}
              {category === "Performance" && <PerformanceSettings policy={settings.sleep ?? DEFAULT_SETTINGS.sleep} onChange={sleep=>update({sleep})} />}
              {category === "Notes" && <div className="settings-card">
                  <label className={row}><span>{t("Enable Notes")}<small className="block opacity-70">{t("Write notes beside any page.")}</small></span>
                    <Toggle checked={settings.notesEnabled} onChange={event=>update({notesEnabled:event.target.checked})}/>
                  </label>
                  {settings.notesEnabled && <label className={row}>
                    <span>{t("Open Notes in")} <span className="mt-1 block text-xs opacity-70">{t("Preview floats over the page as you switch tabs.")}</span></span>
                    <select className="rounded-lg bg-zinc-500/10 px-3 py-2" value={settings.notesView}
                      onChange={event => update({ notesView: event.target.value as BrowserSettings["notesView"] })}>
                      <option value="side">{t("Left panel")}</option>
                      <option value="right">{t("Right panel")}</option>
                      <option value="full">{t("Full view")}</option>
                      <option value="preview">{t("Floating preview")}</option>
                    </select>
                  </label>}
                </div>}
              {category === "Tasks" && <div className="settings-card">
                  <label className={row}><span>{t("Enable Tasks")}<small className="block opacity-70">{t("Plan your day and organize lists.")}</small></span>
                    <Toggle checked={settings.tasksEnabled} onChange={event=>update({tasksEnabled:event.target.checked})}/>
                  </label>
                  {settings.tasksEnabled && <>
                    {tasksOnNewTab}
                    <button className={row+" w-full"} onClick={openTasks}>{t("Open Tasks")} <span aria-hidden>&rsaquo;</span></button>
                  </>}
                </div>}
              {category==="Site customizations" && (profile.identity ?
                <SiteCustomizations openPage={onNavigate} key={profile.identity.id} owner={profile.identity.id} run={profile.siteCustomizations} shortcuts={settings.shortcuts}/> :
                profile.profileError && <p role="alert">{profile.profileError}</p>)}
              {category === "Privacy" && <>
                <h3 className="general-heading">{t("Ad and tracker protection")}</h3>
                <div className="settings-card">
                  <BlockingSettings notify={profile.notify} configure={profile.blockerSettings}/>
                </div>
                <h3 className="general-heading">{t("Tracking and pop-ups")}</h3>
                <div className="settings-card">
                <label className={row}><span>{t("Strict tracking prevention")}<small className="block opacity-70">{t("Block more cross-site trackers. Some sign-ins and embedded content may break. Off uses balanced protection.")}</small></span>
                  <Toggle checked={settings.strictTracking} onChange={e=>update({strictTracking:e.target.checked})}/>
                </label>
                <label className={row}>{t("Open pop-up links in a new tab")}
                  <Toggle checked={settings.openLinksInNewTab} onChange={(e) => update({openLinksInNewTab: e.target.checked})} />
                </label>
                </div>
                <h3 className="general-heading">{t("Browsing data")}</h3>
                <div className="settings-card"><Privacy profile={profile} /></div>
              </>}
              {category === "Shortcuts" && <>
                <label className="shortcut-filter">
                  <SearchIcon className="size-4 opacity-60" />
                  <input type="search" aria-label={t("Search shortcuts")} placeholder={t("Search shortcuts")}
                    className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-1 text-sm focus-visible:ring-2 focus-visible:ring-indigo-400"
                    value={shortcutQuery} onChange={event => setShortcutQuery(event.target.value)} />
                </label>
                {!shortcutRows.length && <p role="status" className="py-4 text-sm opacity-70">{t("No matching settings")}</p>}
                {shortcutGroups.map(([name,ids]) => {
                  const matches = ids.filter(id=>shortcutRows.includes(id));
                  if (!matches.length) return null;
                  return <section key={name} className="shortcut-group settings-card">
                  <h3 className="flex items-center gap-2">{t(name)} <span className="ms-auto opacity-60">{matches.length}</span></h3>
                  {matches.map(id => <div key={id} className="shortcut-row">
                  <span className="flex items-center gap-2"><ShortcutIcon id={id} />{t(id==="tab9"&&!settings.extendedNumbers?"Last tab (standard)":actions[id][0])}</span>
                  <div className="ml-auto flex items-center gap-2">
                    {settings.shortcuts[id]!==defaults[id]&&<button type="button" aria-label={"Reset "+actions[id][0]}
                      className="rounded-lg px-2 py-1.5 text-xs hover:bg-zinc-500/10"
                      onClick={()=>{
                        const conflict=actionNames.find(other=>other!==id&&settings.shortcuts[other]===defaults[id]);
                        if(conflict){setRecording(id);setError("Default shortcut is used by "+actions[conflict][0]);return;}
                        setRecording(null);setError("");
                        update({shortcuts:{...settings.shortcuts,[id]:defaults[id]}});
                      }}>{t("Reset")}</button>}
                  <button className="shortcut-key"
                    aria-label={"Edit " + actions[id][0]} aria-pressed={recording === id}
                    onClick={() => { setRecording(id); setError(""); }}
                    onBlur={() => setRecording(null)}
                    onKeyDown={event => {
                      if (recording !== id) return;
                      event.stopPropagation();
                      if (event.key === "Tab" && !event.ctrlKey && !event.altKey) return;
                      event.preventDefault();
                      if (event.key === "Escape") { setRecording(null); setError(""); return; }
                      if (["Control","Meta","Alt","Shift"].includes(event.key)) return;
                      const value = chord(event.nativeEvent);
                      const conflict = actionNames.find(other => other !== id && settings.shortcuts[other] === value);
                      if (conflict) { setError("Already used by " + actions[conflict][0]); return; }
                      const shortcuts = { ...settings.shortcuts, [id]: value };
                      if (loadShortcuts(shortcuts)[id] !== value || event.getModifierState("AltGraph")) {
                        setError("Use Ctrl or Alt with a letter, number, comma, Tab or left/right arrow."); return;
                      }
                      update({shortcuts});
                      setRecording(null);
                      setError("");
                    }}>{recording === id ? "Press keys..." : settings.shortcuts[id]}</button></div>
                  {recording === id && error && <span role="alert" className="w-full text-xs text-red-500">{error}</span>}
                </div>)}
                  </section>;
                })}
                <button className={field + " mt-5"} onClick={() => update({ shortcuts: defaults })}>{t("Restore default shortcuts")}</button>
              </>}
              </div></Suspense>
            </section>
          </div>
        </div>
      </div>
    );
}

function HelpPage({replay,open,navigate,version,settings}:{
  replay:(tour:boolean)=>void;
  open:(section:Section)=>void;navigate:Props["onNavigate"];version:Props["profile"]["appVersion"];
  settings:BrowserSettings;
}){
  const [feedback,setFeedback]=useState("");
  const [report,setReport]=useState("");
  const [busy,setBusy]=useState(false);
  async function review(){
    setFeedback("");
    if(report){setReport("");return}
    setBusy(true);
    try{
      const layout=settings.tabLayout==="horizontal"?"top":settings.sidebarRight?"right":"left";
      setReport(["Micro "+await version(),"Engine: WebView2","Layout: "+layout,"Language: "+settings.language,"Theme: "+settings.theme].join("\n"));
    }catch{setFeedback("Could not load diagnostics. Try again.")}
    finally{setBusy(false)}
  }
  async function copy(){
    try{
      await navigator.clipboard.writeText(report);
      setFeedback("Diagnostics copied.");
    }catch{setFeedback("Select the report and press Ctrl+C to copy it.")}
  }
  return <>
    <h3 className="general-heading">Getting started</h3>
    <div className="settings-card">
      <button className={row+" w-full gap-3 text-start"} onClick={()=>replay(true)}>
        <UiMark name="play"/><span className="flex-1">Take the Micro tour<small className="mt-1 block opacity-70">Find profiles, spaces and tab groups in your browser.</small></span><UiMark name="right"/>
      </button>
      <button className={row+" w-full gap-3 text-start"} onClick={()=>open("Shortcuts")}>
        <UiMark name="tasks"/><span className="flex-1">Keyboard shortcuts<small className="mt-1 block opacity-70">Look up a command or change its keys.</small></span><UiMark name="right"/>
      </button>
      <button className={row+" w-full gap-3 text-start"} onClick={()=>replay(false)}>
        <UiMark name="refresh"/><span className="flex-1">Run setup again<small className="mt-1 block opacity-70">Revisit your layout, search engine and pinned sites.</small></span><UiMark name="right"/>
      </button>
    </div>
    <h3 className="general-heading">Troubleshooting</h3>
    <div className="settings-card">
      <button className={row+" w-full text-start"} disabled={busy} aria-expanded={!!report} aria-controls="diagnostics" onClick={review}>
        <span>Diagnostics<small className="block opacity-70">Review what you can share with a bug report. Nothing is sent automatically.</small></span>
        <span className="shrink-0">{report?"Hide":"Review"}</span>
      </button>
      <div id="diagnostics" hidden={!report}>
        <textarea className="mt-3 w-full resize-y rounded-xl bg-zinc-500/10 p-3 font-mono text-sm" aria-label="Diagnostics report" readOnly spellCheck={false} rows={5} value={report}/>
        <button className="project-link my-3" onClick={copy}>Copy diagnostics</button>
      </div>
      {feedback&&<p role="status" className="pb-3 text-xs">{feedback}</p>}
      <button className={row+" w-full"} data-href="https://github.com/MicroBrowser/Micro/issues/new" onClick={()=>navigate("https://github.com/MicroBrowser/Micro/issues/new")}>Report a problem on GitHub <UiMark name="external"/></button>
      <button className={row+" w-full"} onClick={()=>open("About")}>About Micro and updates <UiMark name="right"/></button>
    </div>
  </>;
}

function CleanupTime({hours,save}:{hours:number;save:(hours:number)=>void}){
  const presets=[0,12,24,168,720];
  const [editing,edit]=useState(false);
  const [custom,setCustom]=useState("");
  const valid=Number.isInteger(+custom)&&+custom>=1&&+custom<=8760;
  return <>
    <label className={row}><span>Close unused tabs after
      <small className="block opacity-70">Counts time in this session. Keeps pins, groups, split views and playing tabs.</small></span>
      <select className={field} value={editing?"custom":hours} onChange={e=>{
        if(e.target.value==="custom"){edit(true);setCustom(String(hours||48))}
        else {edit(false);save(Number(e.target.value))}
      }}>
        {presets.map((n,i)=><option key={n} value={n}>{["Never","12 hours","24 hours","7 days","30 days"][i]}</option>)}
        {!presets.includes(hours)&&<option value={hours}>{hours} hours</option>}
        <option value="custom">Custom…</option>
      </select>
    </label>
    {editing&&<form className={row} onSubmit={e=>{e.preventDefault();if(valid){save(+custom);edit(false)}}}>
      <label>Hours <input autoFocus className={field+" w-24"} type="number" min={1} max={8760} required value={custom} onChange={e=>setCustom(e.target.value)}/></label>
      <button type="button" onClick={()=>edit(false)}>Cancel</button>
      <button className={field} disabled={!valid}>Save</button>
    </form>}
  </>
}
