import { ToolIcon, paths } from "./ToolIcon";
import Toggle from "./Toggle";
import { TexturePicker } from "./Wallpaper";
import ProviderForm from "./ProviderForm";
import SearchSites from "./SearchSites";
import { ChevronDownIcon, SearchIcon } from "./Icons";
import { zoomLevels, actions, actionNames, defaults, chord, loadShortcuts, type Action } from "../../browser/shortcuts";
import { Fragment, useEffect, useRef, useState } from "react";
import { DEFAULT_SETTINGS, SEARCH_LABELS, type BrowserSettings } from "../../browser/types";

import BlockingSettings from "./BlockingSettings";
import PerformanceSettings from "./Performance";
import Privacy, { type Profile } from "./Privacy";
import { FocusPreferences, type FocusControls } from "./Focus";

type Props = {
  focus: FocusControls;
  openNotes?: () => void;
  openTasks?: () => void;
  onClose:()=>void;
  profile: Profile & Pick<ReturnType<typeof import("../useBrowser").useBrowser>, "defaultBrowser"|"isDefaultBrowser"|"appVersion"|"manageDownloads"|"downloadList"|"blockerSettings"|"openEngineMenu"|"notify"|"openDownloads">;
  request: {page:"Downloads"|"General"|"Privacy"|"Time and Focus"};
  settings: BrowserSettings;
  onChange: (settings: BrowserSettings) => void;
  onNavigate: (url: string) => void;
};

const descriptions = {
  General: "Startup and address bar behavior.",
  Appearance: "Browser font, theme and default page zoom.",
  Tabs: "Arrange your tabs, sidebar and bookmarks bar.",
  "New tab": "Clock, greeting, logo, wallpaper, edge dithering and favorites.",
  "Time and Focus": "Set session length, breaks, daily goals, blocked sites and website time retention.",
  Notes: "Write and manage local Markdown notes.",
  Tasks: "Manage the Tasks feature and its new-tab summary.",
  Search: "Default search engine and search shortcuts.",
  Privacy: "Clear browsing data, manage site data, cookies, history, cache and pop-ups.",
  "Ads & trackers": "Block advertising and tracking requests, or allow specific websites.",
  Performance: "Keep the browser responsive with automatic tab sleep and site exceptions.",
  Downloads: "Choose a download folder and find saved files.",
  Bookmarks: "Search and manage saved pages.",
  Shortcuts: "Choose a shortcut, then press a combination with Ctrl or Alt. Escape cancels.",
  Notifications:"Website notifications, download alerts, bookmarks, protection confirmations and unread badges.",
  About:"Micro version, browser engine and open source license.",
};
const icons: Record<keyof typeof descriptions,string> = {
  Notifications:"M6 9a6 6 0 1 1 12 0v4l2 4H4l2-4V9M10 20a2 2 0 0 0 4 0",
  About:"M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6m0-10v1",
  General:"M3 6h4m4 0h10M3 18h10m4 0h4M7 3h4v6H7zM13 15h4v6h-4z",
  Appearance:"M12 3a9 9 0 1 0 9 9A9 9 0 0 1 12 3Z",
  Tabs:"M3 5h18v14H3zM3 10h18M10 5v5",
  "New tab":"M4 4h16v16H4zM8 12h8m-4-4v8",
  "Time and Focus":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2",
  Notes:"M5 3h14v12l-6 6H5zM13 21v-6h6M8 8h8M8 11h5",
  Tasks:"m3 6 1.5 1.5L7 5m-4 7 1.5 1.5L7 11m-4 7 1.5 1.5L7 17M11 6h10m-10 6h10m-10 6h10",
  Search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  Privacy:"M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3",
  "Ads & trackers":"M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8 12l3 3 5-6",
  Performance:"M3 18a10 10 0 1 1 18 0ZM12 15l5-6",
  Downloads:"M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  Bookmarks:"M6 3h12v18l-6-4-6 4Z",
  Shortcuts:"M2 5h20v14H2zM6 9h1m4 0h1m4 0h1M8 15h8",
};
const sections = Object.keys(descriptions) as (keyof typeof descriptions)[];
const field = "rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-zinc-800";
const row = "flex flex-wrap items-center justify-between gap-3 border-b border-black/10 py-4 text-sm last:border-0 dark:border-white/10 [&_input]:accent-indigo-500";

export default function Settings({ focus, openNotes, openTasks, onClose,request, profile, settings, onChange, onNavigate }: Props) {
    const scroller = useRef<HTMLDivElement>(null);
    const [category, setCategory] = useState<typeof sections[number]>(request.page);
    const [downloadError,setDownloadError] = useState("");
    const {downloadList,manageDownloads}=profile;
    useEffect(()=>{setCategory(request.page);setQuery("");scroller.current?.scrollTo(0,0);},[request]);
    useEffect(()=>{
      if (category==="Downloads") manageDownloads("list").catch(e=>setDownloadError(String(e)));
    },[category,manageDownloads]);
    function downloadAction(...args:Parameters<typeof manageDownloads>) {
      setDownloadError("");
      manageDownloads(...args).catch(e=>setDownloadError(String(e)));
    }
    const [query, setQuery] = useState("");
    const [recording, setRecording] = useState<Action | null>(null);
    const [error, setError] = useState("");
    const [filter, setFilter] = useState("");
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


    const matches = sections.filter(name => {
      const shortcuts = name === "Shortcuts" ? "hotkeys " + Object.values(actions).flat().join(" ") : "";
      return [name, descriptions[name], shortcuts].join(" ").toLowerCase().includes(query.trim().toLowerCase());
    });

    return (
      <div ref={scroller} className="@container h-full min-w-0 overflow-auto rounded-xl bg-[linear-gradient(110deg,#e1e1e4,#c4c4c8_256px)] dark:bg-[linear-gradient(110deg,#28292d,#1f2023_256px)]">
        <div className="flex min-h-full flex-col @3xl:flex-row">
          <nav aria-label="Settings categories" className="flex shrink-0 flex-wrap content-start gap-1 px-4 pb-4 pt-2 @3xl:sticky @3xl:top-0 @3xl:max-h-screen @3xl:overflow-auto @3xl:w-64 @3xl:flex-col @3xl:flex-nowrap @3xl:self-start">
            <h1 data-tauri-drag-region className="mb-0.5 flex h-8 w-full shrink-0 items-center gap-2 pl-1 text-sm font-semibold tracking-tight">
              <img src="/micro-icon.png" alt="" className="size-5" />Settings
              <button className="ml-auto grid size-7 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-500/15 dark:text-zinc-300"
                type="button" title="Close settings" aria-label="Close settings" onClick={onClose}>
                <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="m4 4 8 8m0-8-8 8"/></svg>
              </button>
            </h1>
            <label className="mt-2 mb-1.5 flex h-7 w-full shrink-0 items-center gap-2 rounded-lg bg-white/65 px-2.5 shadow-sm focus-within:ring-2 focus-within:ring-indigo-400 dark:bg-white/10">
              <SearchIcon className="size-3.5 opacity-60"/>
              <input type="search" placeholder="Search settings" aria-label="Search settings"
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" value={query} onChange={event => setQuery(event.target.value)} />
            </label>
            {!matches.length && <p className="px-2 text-sm opacity-70">No matching settings</p>}
            {matches.map(name => (
                <Fragment key={name}>
                {name==="About"&&<hr className="my-2 w-full border-black/10 dark:border-white/10"/>}
                <button aria-current={category === name ? "page" : undefined}
                  onClick={() => {
                    setCategory(name);
                    setQuery("");
                    setError("");
                    scroller.current?.scrollTo(0, 0);
                  }}
                  className="flex h-9 shrink-0 items-center gap-3 rounded-[10px] px-3 text-left text-sm transition-colors hover:bg-black/5 aria-[current=page]:bg-white aria-[current=page]:font-medium aria-[current=page]:shadow-sm dark:hover:bg-white/5 dark:aria-[current=page]:bg-white/10">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icons[name]}/></svg>
                  {name}
                </button></Fragment>
            ))}
          </nav>
          <div className="m-2 min-w-0 flex-1 rounded-2xl bg-[#f1f1f3] @3xl:ml-0 ring-1 ring-black/5 dark:ring-white/5 dark:bg-[#17181b] @container">
            <section className="mx-auto [&>label]:px-3 [&>label]:rounded-xl [&>label]:border-transparent [&>label]:hover:bg-black/[.035] dark:[&>label]:hover:bg-white/[.045] max-w-[850px] px-[clamp(22px,5cqi,60px)] pb-16 pt-[52px]">
              <h2 className="text-[27px] font-semibold tracking-tight">{category}</h2>
              <p className="mb-6 mt-2 text-sm text-zinc-600 dark:text-zinc-400">{descriptions[category]}</p>
              {category==="General" && navigator.userAgent.includes("Windows") && (
                <section aria-label="Default browser" className="mb-[26px] flex flex-wrap items-center gap-[18px] rounded-2xl border border-black/5 bg-white p-[22px] dark:border-white/5 dark:bg-white/[.04]">
                  <span className="relative size-12 shrink-0">
                    <img src="/micro-icon.png" alt="" className="size-full"/>
                    {isDefault&&<span className="absolute -bottom-[3px] -right-[3px] grid size-[18px] place-items-center rounded-full border-2 border-white bg-zinc-900 text-white dark:border-zinc-800 dark:bg-zinc-100 dark:text-zinc-900">
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden><path d="m2 6 2.5 2.5L10 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </span>}
                  </span>
                  <div className="min-w-0 flex-[1_1_180px]" role="status">
                    <h3 className="text-[15px] font-semibold">{isDefault?"Micro is your default browser":"Make Micro your default browser"}</h3>
                    <p className="mt-[5px] text-xs leading-relaxed opacity-70">{isDefault?"Links from other apps open here.":registration||"Open links from other apps in Micro."}</p>
                  </div>
                  {!isDefault&&<button disabled={pending} onClick={register} className="rounded-lg bg-zinc-900 px-3.5 py-2 text-[13px] font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900">Set as default</button>}
                </section>
              )}
              <div className="rounded-2xl border border-black/5 bg-white px-5 py-1 shadow-sm dark:border-white/5 dark:bg-white/[.04]">
              {category==="Notifications"&&<>
                <label className={row}><span>Block website notifications
                  <small className="mt-1 block max-w-sm opacity-70">Silence websites and new requests. Your individual site permissions stay saved.</small></span>
                  <Toggle checked={settings.blockNotifications} onChange={e=>update({blockNotifications:e.target.checked})}/>
                </label>
                <p className="py-3 text-xs opacity-75">For a single website, open site controls in the address bar and choose Ask, Allow or Block under Notifications.</p>
                {([["pinBadges","Unread counts on pinned tabs"],["downloadAlerts","Download completion and failure alerts"],["bookmarkAlerts","Bookmark confirmations with Undo"],["privacyFeedback","Protection and permission confirmations"]] as const).map(([key,label])=>
                  <label key={key} className={row}>{label}<Toggle checked={settings[key]} onChange={e=>update({[key]:e.target.checked})}/></label>)}
              </>}
              {category==="About"&&<section className="py-6">
                <div className="flex items-center gap-4"><img src="/micro-icon.png" alt="" className="size-12 rounded-xl"/>
                  <div><h3 className="text-xl font-semibold">Micro</h3><p className="text-sm opacity-70">Version {version||"…"}</p></div>
                </div>
                <dl className="mt-6 divide-y divide-zinc-500/15 text-sm">
                  <div className={row}><dt>Browser engine</dt><dd>Microsoft Edge WebView2</dd></div>
                  <div className={row}><dt>License</dt><dd>MPL-2.0</dd></div>
                </dl>
                <button className="mt-4 text-sm text-indigo-600 hover:underline dark:text-indigo-300" onClick={()=>onNavigate("https://github.com/MicroBrowser/Micro")}>View source on GitHub ↗</button>
              </section>}
              {category === "General" && <>
                <label className={row}>On startup
                  <select className={field} value={settings.startup} onChange={e => update({ startup: e.target.value === "new" ? "new" : "restore" })}>
                    <option value="new">Open a new tab</option><option value="restore">Continue where you left off</option>
                  </select>
                </label>
                <label className={row}>Float playing videos when switching tabs
                  <Toggle checked={settings.autoFloat} onChange={e=>update({autoFloat:e.target.checked})}/>
                </label>
                <label className={row}>Focus the address bar on new tabs
                  <Toggle checked={settings.focusAddressOnNewTab} onChange={(e) => update({focusAddressOnNewTab: e.target.checked})} />
                </label>
                <button className="my-5 text-left text-sm text-indigo-600 dark:text-indigo-300"
                  onClick={() => onChange({ ...DEFAULT_SETTINGS, bookmarks: settings.bookmarks, wallpaperImage: settings.wallpaperImage })}>
                  Reset preferences and keep bookmarks and wallpaper image
                </button>
              </>}
              {category === "Search" && <>
                <div className={row}>
                  <span id="default-engine">Default search engine</span>
                  <button type="button" aria-labelledby="default-engine engine-name" aria-haspopup="menu"
                    className={field+" flex items-center gap-2 hover:border-zinc-400"}
                    onClick={event=>profile.openEngineMenu(event.currentTarget)}>
                    <img alt="" src={settings.provider?.enabled?"/micro-icon.png":"/"+settings.searchEngine+".png"} className="size-4"/>
                    <span id="engine-name">{settings.provider?.enabled?settings.provider.name:SEARCH_LABELS[settings.searchEngine]}</span>
                    <ChevronDownIcon className="ml-1 size-3 opacity-65"/>
                  </button>
                </div>
                <ProviderForm provider={settings.provider} save={provider=>update({provider})}/>
                <SearchSites sites={settings.searchSites} save={searchSites=>update({searchSites})}/>
              </>}
              {category === "Appearance" && <>
                <label className={row}>Darken light websites in dark mode
                  <Toggle checked={settings.darkenPages} onChange={e=>update({darkenPages:e.target.checked})}/>
                </label>
                <label className={row}>Tint the browser with the space color<Toggle checked={settings.tintSpaces} onChange={e=>update({tintSpaces:e.target.checked})}/></label>
                <fieldset className="mb-5"><legend className="mb-3 text-sm font-medium">Theme</legend>
                  <div className="grid grid-cols-3 gap-3">
                    {(["system","light","dark"] as const).map(mode=>
                      <button key={mode} aria-pressed={settings.theme===mode} onClick={()=>update({theme:mode})}
                        className="rounded-2xl border border-zinc-500/20 p-2 text-sm capitalize aria-pressed:ring-2 aria-pressed:ring-indigo-500">
                        <span className="mb-2 flex h-16 gap-1 overflow-hidden rounded-xl p-2" style={{background:mode==="light"?"#e4e4e7":mode==="dark"?"#27272a":"linear-gradient(115deg,#e4e4e7 50%,#27272a 50%)"}}>
                          <span className="mt-1 h-2 w-1/4 rounded bg-indigo-400"/>
                          <span className="flex-1 rounded-md bg-white/40 p-2 shadow-sm"><span className="block h-1 w-2/3 rounded-full bg-zinc-500/50"/></span>
                        </span>{mode}
                      </button>)}
                  </div>
                </fieldset>
                <label className={row}>Default page zoom
                  <select className={field} value={settings.zoom} onChange={event => update({zoom: Number(event.target.value)})}>
                    {zoomLevels.map(zoom => <option key={zoom} value={zoom}>{zoom}%</option>)}
                  </select>
                </label>
                <label className={row}>Browser font
                  <select className={field} value={settings.font} onChange={e => update({font:e.target.value as BrowserSettings["font"]})}>
                    {["system-ui","Georgia","Verdana","Consolas"].map(font => <option key={font} value={font}>{font === "system-ui" ? "System" : font}</option>)}
                  </select>
                </label>

              </>}
              {category === "New tab" && <>
                <h3 className="text-sm font-semibold">Content</h3>
                {([["wordmark","Show logo and name","Display the Micro wordmark above search."],["greeting","Show greeting","Welcome you by time of day."],["showTime","Show the time","Display the clock and optional date."]] as const).map(([key,title,help])=>
                  <label key={key} className={row}><span>{title}<small className="block opacity-65">{help}</small></span>
                    <Toggle checked={settings[key]} onChange={e=>update({[key]:e.target.checked})}/></label>)}
                {settings.showTime && <>
                <label className={row}>Clock format
                  <select className={field} value={settings.clock} onChange={e => update({clock:e.target.value as BrowserSettings["clock"]})}>
                    <option value="system">System</option><option value="12">12-hour</option><option value="24">24-hour</option>
                  </select>
                </label>
                <label className={row}>Clock style
                  <select className={field} value={settings.clockStyle} onChange={e => update({clockStyle:e.target.value === "classic" ? "classic":"modern"})}>
                    <option value="modern">Modern</option><option value="classic">Classic</option>
                  </select>
                </label>
                <label className={row}>Show date<Toggle checked={settings.showDate} onChange={e=>update({showDate:e.target.checked})}/></label>
                </>}
                <label className={row}>Show favorites on new tabs
                  <Toggle checked={settings.showFavorites} onChange={e => update({showFavorites: e.target.checked})} />
                </label>
                <label className={row}>New tab background
                  <select className={field} value={settings.wallpaperMode} onChange={(e) => update({wallpaperMode: e.target.value as BrowserSettings["wallpaperMode"]})}>
                    <option value="theme">Match browser theme</option><option value="landscape">Alpine lake</option><option value="color">Solid color</option><option value="image">Custom image</option>
                  </select>
                </label>
                {settings.wallpaperMode === "color" ? <label className={row}>Background color
                  <input type="color" value={settings.wallpaperColor} onChange={(e) => update({wallpaperColor: e.target.value})} />
                </label> : <>
                  {settings.wallpaperMode === "image" && <label className={row}>Choose wallpaper
                    <input className="max-w-full" type="file" accept="image/*" onChange={(e) => void selectWallpaper(e.target.files?.[0])} />
                  </label>}
                  {wallpaperError && <p role="alert">{wallpaperError}</p>}
                </>}
                <TexturePicker settings={settings} update={update}/>
              </>}
              {category === "Tabs" && <>
                <label className={row}>Show site icons<Toggle checked={settings.siteIcons} onChange={e=>update({siteIcons:e.target.checked})}/></label>
                <label className={row}>Tab layout
                  <select className={field} value={settings.tabLayout} onChange={(e) => update({tabLayout: e.target.value as BrowserSettings["tabLayout"]})}>
                    <option value="horizontal">Horizontal</option><option value="expanded">Vertical</option><option value="compact">Vertical · Auto-hide</option>
                  </select>
                </label>
                {settings.tabLayout !== "horizontal" && <label className={row}>Sidebar width
                  <span className="flex items-center gap-3"><input type="range" min="176" max="360" value={settings.sidebarWidth}
                    onChange={e => update({sidebarWidth: Number(e.target.value)})} />{settings.sidebarWidth} px</span>
                </label>}
                {settings.tabLayout==="horizontal" ? <label className={row}>Show bookmarks bar
                  <Toggle checked={settings.bookmarkBar} onChange={e => update({bookmarkBar: e.target.checked})} />
                </label> : <label className={row}>Show bookmarks in sidebar
                  <Toggle checked={settings.sidebarBookmarks} onChange={e=>update({sidebarBookmarks:e.target.checked})}/>
                </label>}

              </>}
              {category === "Ads & trackers" && <div className="py-4"><BlockingSettings notify={profile.notify} configure={profile.blockerSettings}/></div>}
              {category === "Time and Focus" && <FocusPreferences focus={focus} settings={settings.focus} onChange={focus => update({ focus })} />}
              {category === "Notes" && <>
                <label className={row}>
                  <span>Enable Notes <span className="mt-1 block text-xs opacity-70">Keep Markdown files on this device. Turning off Notes keeps your files.</span></span>
                  <Toggle checked={settings.notesEnabled} onChange={event => update({ notesEnabled: event.target.checked })} />
                </label>
                {settings.notesEnabled && <label className={row}>
                  <span>Open Notes in <span className="mt-1 block text-xs opacity-70">Preview floats over the page as you switch tabs.</span></span>
                  <select className="rounded-lg bg-zinc-500/10 px-3 py-2" value={settings.notesView}
                    onChange={event => update({ notesView: event.target.value as BrowserSettings["notesView"] })}>
                    <option value="side">Left panel</option>
                    <option value="preview">Preview</option>
                    <option value="full">Full view</option>
                  </select>
                </label>}
                <button className={row + " w-full"} disabled={!settings.notesEnabled} onClick={openNotes}>Open Notes <span aria-hidden>&rsaquo;</span></button>
              </>}
              {category === "Tasks" && <>
                <label className={row}>
                  <span>Enable Tasks <span className="mt-1 block text-xs opacity-70">Keep tasks on this device. Turning this off keeps your saved tasks.</span></span>
                  <Toggle checked={settings.tasksEnabled} onChange={event => update({ tasksEnabled: event.target.checked })} />
                </label>
                <button className={row + " w-full"} disabled={!settings.tasksEnabled} onClick={openTasks}>Open Tasks <span aria-hidden>›</span></button>
              </>}
              {category === "New tab" && <label className={row}>
                <span>Show ads and trackers blocked <span className="mt-1 block text-xs opacity-70">Display today’s count at the bottom of the new tab.</span></span>
                <Toggle checked={settings.showBlockedCount} onChange={event => update({ showBlockedCount: event.target.checked })} />
              </label>}
              {category === "New tab" && <label className={row}>
                <span>Show focused time <span className="mt-1 block text-xs opacity-70">Display today’s focus time and daily goal progress.</span></span>
                <Toggle checked={settings.focus.showOnNewTab} onChange={event => update({ focus: { ...settings.focus, showOnNewTab: event.target.checked } })} />
              </label>}
              {category === "New tab" && settings.tasksEnabled && <label className={row}>
                <span>Show tasks due today <span className="mt-1 block text-xs opacity-70">Show due and overdue tasks in the new-tab footer.</span></span>
                <Toggle checked={settings.showDueToday} onChange={event => update({ showDueToday: event.target.checked })} />
              </label>}
              {category === "Performance" && <PerformanceSettings policy={settings.sleep ?? DEFAULT_SETTINGS.sleep} onChange={sleep=>update({sleep})} />}
              {category === "Privacy" && <>
                <label className={row}><span>Strict tracking prevention<small className="block opacity-70">Block more cross-site trackers. Some sign-ins and embedded content may break. Off uses balanced protection.</small></span>
                  <Toggle checked={settings.strictTracking} onChange={e=>update({strictTracking:e.target.checked})}/>
                </label>
                <Privacy profile={profile} />
                <button className={row+" w-full"} onClick={()=>setCategory("Notifications")}>Notification settings <span aria-hidden>›</span></button>
                <label className={row}>Open pop-up links in a new tab
                  <Toggle checked={settings.openLinksInNewTab} onChange={(e) => update({openLinksInNewTab: e.target.checked})} />
                </label>
              </>}
              {category === "Downloads" && <>
                <label className={row}>Save files to
                  <select value={downloadList.separate ? "separate":"default"} className={field}
                    onChange={e=>downloadAction(e.target.value==="separate"?"separate":"default")}>
                    <option value="default">Downloads</option><option value="separate">Downloads / Micro</option>
                  </select>
                </label>
                <div className={row}><button className={field} onClick={profile.openDownloads}>View downloads</button>
                  <button disabled={!downloadList.entries.length} className="text-xs disabled:opacity-50" onClick={()=>downloadAction("clear")}>Clear list and keep files</button>
                </div>
                {downloadError && <p role="alert" className={row}>{downloadError}</p>}
                {!downloadList.entries.length && <p className={row}>New downloads will appear here.</p>}
                {downloadList.entries.map(({path,status},index)=><div key={index} className={row}>
                  <span className="min-w-0 flex-1 truncate" title={path}>{path.split(/[\\/]/).pop()}<small className="block opacity-70">{status}</small></span>
                  {status==="Completed" && <button className={field} onClick={()=>downloadAction("show",index)}>Show in folder</button>}
                </div>)}
              </>}
              {category === "Bookmarks" && <div className="pb-4">
                <input type="search" aria-label="Search bookmarks" placeholder="Search bookmarks" className={field + " mt-4 w-full"}
                  value={filter} onChange={(e) => setFilter(e.target.value)} />
                {!settings.bookmarks.length && <p className="mt-5 text-sm">Right-click a tab and choose Bookmark tab to save a page.</p>}
                {settings.bookmarks.filter(({title,url}) => (title + " " + url).toLowerCase().includes(filter.toLowerCase())).map((item) => (
                  <div className={row} key={item.url}>
                    <button className="min-w-0 flex-1 text-left" onClick={() => onNavigate(item.url)}>
                      <span className="block truncate">{item.title}</span><span className="block truncate text-xs opacity-70">{item.url}</span>
                    </button>
                    <button className={field} onClick={() => update({bookmarks: settings.bookmarks.filter((b) => b.url !== item.url)})}>Remove</button>
                  </div>
                ))}
              </div>}
              {category === "Shortcuts" && <>
                {actionNames.map(id => <div key={id} className={row}>
                  <span className="flex items-center gap-2">{id in paths && <ToolIcon name={id as keyof typeof paths} />}{actions[id][0]}</span>
                  <div className="ml-auto flex items-center gap-2">
                    {settings.shortcuts[id]!==defaults[id]&&<button type="button" aria-label={"Reset "+actions[id][0]}
                      className="rounded-lg px-2 py-1.5 text-xs hover:bg-zinc-500/10"
                      onClick={()=>{
                        const conflict=actionNames.find(other=>other!==id&&settings.shortcuts[other]===defaults[id]);
                        if(conflict){setRecording(id);setError("Default shortcut is used by "+actions[conflict][0]);return;}
                        setRecording(null);setError("");
                        update({shortcuts:{...settings.shortcuts,[id]:defaults[id]}});
                      }}>Reset</button>}
                  <button className={field + " min-w-28 font-mono text-xs focus:ring-2 focus:ring-indigo-400"}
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
                <button className={field + " my-4"} onClick={() => update({ shortcuts: defaults })}>Restore default shortcuts</button>
              </>}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
}
