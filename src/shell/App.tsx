import {FailureMessage} from "./components/FailureMessage";
import Capture from "./components/Capture";
import {Locale,resolveLocale,translator} from "./locale";
import DefaultPrompt from "./components/DefaultPrompt";
import AddMenu from "./components/AddMenu";
import ToolMenu from "./components/ToolMenu";
import ChromeMenu from "./components/ChromeMenu";
import { SEARCH_LABELS as SEARCH_LABEL } from "../browser/types";
import "./components/SearchOverlay.css";
import {Toolbar} from "./components/Toolbar";
import AddressInput,{ displayUrl } from "./components/AddressInput";
import { lazy, Suspense, useEffect, useCallback, useState, type MouseEvent } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { MinimizeIcon, MaximizeIcon, CloseWindowIcon } from "./components/WindowIcons";
import SplitGrip from "./components/SplitGrip";
import SidebarGrip from "./components/SidebarGrip";
import {TimerOverlay} from "./components/Focus";
import {Notices} from "./components/Notices";
import Library from "./components/Library";
import {ToolIcon} from "./components/ToolIcon";
import CopyLink from "./components/CopyLink";
import DownloadIndicator from "./components/DownloadIndicator";
import BookmarkButton from "./components/BookmarkButton";
import PrivateBar from "./components/PrivateBar";
import {activePalette} from "./components/Palette";
import SpaceBar from "./components/SpaceBar";
import PageZoom from "./components/PageZoom";
import SiteControls from "./components/SiteControls";
import SidebarMedia from "./components/SidebarMedia";
import {useSpaceSwipe} from "./useSpaceSwipe";
import Tabs, {LetterIcons, SiteIcons} from "./components/Tabs";
import { hasWallpaperImage, wallpaperStyle } from "./components/Wallpaper";
import Screen from "./components/Screen";
import { matchesFocusSite } from "../browser/focus";
import { FocusActions } from "./components/Focus";
import { dueSummary } from "../browser/tasks";
import {
  PlusIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  GlobeIcon,
  LockIcon,
  ReloadIcon,
  StopIcon,
  SearchIcon,
  SettingsIcon,
} from "./components/Icons";
import {IconRequests} from "./useSiteIcons";
import { useBrowser } from "./useBrowser";

const SiteStyleEditor = lazy(() => import("./components/SiteStyleEditor"));
const NoteSurface = lazy(() => import("./components/NoteSurface"));
const ClearSiteDialog = lazy(() => import("./components/ClearSiteDialog"));
const Peek = lazy(() => import("./components/Peek"));
const Organizer = lazy(() => import("./components/Organizer"));
const TimePage = lazy(() => import("./components/TimePage"));
const BookmarkShelf=lazy(()=>import("./components/BookmarkShelf"));
const Settings = lazy(() => import("./components/Settings"));
function prepareSettings() {
  void import("./components/Settings").catch(console.error);
}

function SettingsSurface() {
  return (
    <div aria-busy="true" className="settings-loading flex h-full rounded-xl bg-[var(--browser-chrome)]">
      <div aria-hidden="true" className="hidden w-60 shrink-0 px-4 pt-2 md:block">
        <img src="/micro-icon.png" alt="" className="m-1.5 size-5" />
        <div className="mt-5 h-7 rounded-lg bg-white/65 dark:bg-white/10" />
      </div>
      <div className="m-2 flex-1 rounded-2xl bg-[#f1f1f3] md:ml-0 dark:bg-[#17181b]" />
    </div>
  );
}
const RoamingPet = lazy(() => import("./components/RoamingPet"));
const CompanionDialog = lazy(() => import("./components/CompanionSearch"));
const NotesPage = lazy(() => import("./components/NotesPage"));
const TasksPage = lazy(() => import("./components/TasksPage"));

function showDestination(event:React.SyntheticEvent<HTMLElement>){
  const el=(event.target as Element).closest<HTMLElement>("[data-href],a[href]");
  if(!el)return;
  const url=el.dataset.href||el.getAttribute("href")||"";
  if(!/^https?:\/\//.test(url))return;
  const output=event.currentTarget.querySelector("output.link-destination");
  if(output)output.textContent=url;
}
function clearDestination(event:React.SyntheticEvent<HTMLElement>){
  if(!(event.target as Element).closest("[data-href],a[href]"))return;
  const output=event.currentTarget.querySelector("output.link-destination");
  if(output)output.textContent="";
}

const BrowserTour=lazy(()=>import("./components/BrowserTour"));
const Welcome=lazy(()=>import("./components/Welcome"));

import TabJump from "./components/TabJump";
import CloseDialog from "./components/CloseDialog";

export default function App({initialView}:{initialView?:import("../browser/profiles").ProfileView}) {
  const browser = useBrowser(initialView);
  useEffect(()=>{
    const root=document.documentElement;
    let timer=0;
    let last=0;
    function reveal(){
      const now=performance.now();
      if(timer&&now-last<100)return;
      last=now;
      if(!timer)root.setAttribute("data-scroll-active","");
      clearTimeout(timer);
      timer=window.setTimeout(()=>{
        root.removeAttribute("data-scroll-active");
        timer=0;
      },950);
    }
    document.addEventListener("pointermove",reveal,{passive:true});
    document.addEventListener("scroll",reveal,true);
    return ()=>{
      document.removeEventListener("pointermove",reveal);
      document.removeEventListener("scroll",reveal,true);
      clearTimeout(timer);
      root.removeAttribute("data-scroll-active");
    };
  },[]);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number; failure?:number }>();
  const closeChromeMenu = useCallback(() => setMenuAt(undefined), []);
  const { active, settings, split } = browser;
  const owner=browser.identity?.id;
  useEffect(()=>{
    if(!owner||settings.font!=="MicroImported")return;
    let face:FontFace|undefined;
    let generation=0;
    async function load(){
      const ticket=++generation;
      try{
        const {fontStore,decodeFont}=await import("./components/fonts");
        const file=await fontStore(owner!);
        if(!file)throw Error();
        const next=await decodeFont(file);
        if(ticket!==generation)return;
        if(face)document.fonts.delete(face);
        document.fonts.add(next);
        face=next;
      }catch{
        if(ticket===generation)browser.notify("The imported font is unavailable. Using the system font.");
      }
    }
    void load();
    window.addEventListener("micro-font-changed",load);
    return ()=>{
      generation++;
      window.removeEventListener("micro-font-changed",load);
      if(face)document.fonts.delete(face);
    };
  },[owner,settings.font]);
  const swipe = useSpaceSwipe(browser);
  const locale = resolveLocale(settings.language);
  const t = translator(locale);

  const onPage = /^https?:/.test(active.url) && !browser.loading && !browser.failed.includes(active.id)
    && !browser.sleeping.includes(active.id) && browser.floating!==active.id && !browser.searchOpen && !browser.dropEdge;
  const largePet = !active.url && settings.pet.size>36 && !browser.settingsOpen && !browser.searchOpen;
  const buddy = settings.pet.enabled && !browser.companionSearch.view && !settings.pet.desktop && <Suspense fallback={null}><RoamingPet
    pageId={onPage ? active.id : undefined}
    listening={browser.companionSearch.listening}
    onMenu={browser.showPetMenu}
    onSearch={browser.companionSearch.enabled?rect=>browser.companionSearch.open("search",false,{x:rect.left+rect.width/2,y:rect.top}):undefined}
    pet={{...settings.pet,size:!active.url?settings.pet.size*2:onPage?settings.pet.size:Math.min(settings.pet.size,36)}}
    loading={browser.loading} sleeping={browser.petEvents.sleeping} event={browser.petEvents.event}/></Suspense>;
  const companion = !onPage && !largePet && buddy;
  const tabList = (
    <><Tabs
          bookmarks={browser.vertical&&!browser.iconRail&&!active.private&&settings.sidebarBookmarks&&<Suspense fallback={null}><BookmarkShelf browser={browser}/></Suspense>}
          onPinTabs={ids=>void browser.organize({kind:"pin",ids,pinned:true}).catch(e=>browser.notify(String(e)))}
          clearLoose={ids=>browser.organize({kind:"closeTabs",ids}).catch(e=>browser.notify(String(e)))}
          iconRail={browser.iconRail} readingProgress={settings.readingProgress}
          numbered={browser.orderedTabs}
          numberBindings={settings.tabNumbers && browser.ctrlHeld ? settings.shortcuts : undefined}
          smartTabs={settings.smartTabs} pinBadges={settings.pinBadges} onMute={browser.muteTabs} failed={browser.failed} splitDrag={browser.splitDrag} groups={browser.groups}
          companion={active.url ? companion : null}
          onAssign={(ids,group)=>void browser.organize({kind:"assign",ids,group}).catch(console.error)}
          onNewInGroup={id=>void browser.organize({kind:"newInGroup",id}).catch(console.error)}
          onGroup={(id,edit)=>edit ? browser.setPanel({kind:"edit",id,ids:[]}) : void browser.organize({kind:"toggle",id}).catch(console.error)} sleeping={browser.sleeping} siteIcons={settings.siteIcons} newTabKey={settings.shortcuts.newTab} vertical={browser.vertical} hidden={browser.sidebarHidden && !browser.overlay}
          tabs={browser.tabs}
          activeId={browser.activeId}
          onSelect={browser.selectTab}
          onClose={browser.closeTab}
          onAdd={browser.addTab}
          onReorder={(ids,target,after,outside)=>void browser.organize({kind:"move",ids,target,after,outside}).catch(console.error)}
          split={browser.split}
          onOpenSplitMenu={browser.openSplitMenu}
    />
    {(browser.panel?.kind==="group"||browser.panel?.kind==="edit") &&
      <Suspense fallback={null}><Organizer browser={browser} panel={browser.panel}/></Suspense>}</>
  );
  const right = settings.sidebarRight;
  const glass = browser.glassStatus === "ready" && settings.glass !== "off" ? settings.glass : undefined;
  const { vertical, collapsed, iconRail, sidebarHidden, caption, settingsOpen, sidebarReveal, overlay } = browser;
  const zoomToast=vertical && browser.panel?.kind==="zoom" && browser.panel.id!=null;
  const showCaption=caption.shown || (vertical && browser.panel?.kind==="zoom" && !zoomToast);
  const add = settings.showAddButton && !browser.split && !settingsOpen &&
    <AddMenu key={active.id} browser={browser} compact={!vertical && browser.narrow}/>;
  const sidebarAction = collapsed ? t("Show sidebar") :
    settings.sidebarCollapse === "icons" ? t("Show icons only") : t("Hide sidebar");
  const taskCounts = dueSummary(browser.tasks.store.tasks, browser.tasks.today);
  const page = Boolean(active.url) && !active.url.startsWith("micro://");
  const button = "grid size-8 shrink-0 place-items-center rounded-lg text-zinc-600 hover:bg-black/5 disabled:opacity-35 dark:text-zinc-300 dark:hover:bg-white/10";
  function contextMenu(event: MouseEvent) {
    if (event.defaultPrevented || (event.target as HTMLElement).closest("input,textarea,[contenteditable]")) return;
    event.preventDefault();
    browser.setToolsOpen(false);
    browser.setPanel(null);
    if (browser.searchOpen) browser.dismissSearch();
    setMenuAt({ x: event.clientX, y: event.clientY });
  }
  const sessionBar = <PrivateBar browser={browser} onClose={()=>browser.canReturn?browser.switchSession(true):void getCurrentWindow().close()}/>;
  const palette = activePalette(settings.palette,browser.space,browser.palettePreview);
  const spaces = active.private ? null : <SpaceBar browser={browser}/>;
  const navigation = (
    <>
      <button title={t("Back")} aria-label={t("Back")} className={button+" nav-action nav-back"} disabled={!page||!browser.navigation[0]} onClick={() => browser.goHistory(-1)}><ArrowLeftIcon className="size-4" /></button>
      <button title={t("Forward")} aria-label={t("Forward")} className={button+" nav-action nav-forward"} disabled={!page||!browser.navigation[1]} onClick={() => browser.goHistory(1)}><ArrowRightIcon className="size-4" /></button>
      <button title={browser.failed.includes(active.id)?"Page failed to load. Retry":browser.loading ? "Stop loading" : "Reload"} aria-label={browser.loading ? "Stop loading" : "Reload"}
        className={button+" nav-action "+(browser.loading?"nav-stop":"nav-reload")} disabled={!page} onClick={browser.loading ? browser.stopLoading : () => browser.reload()}>
        {browser.loading ? <StopIcon className="size-4" /> : <ReloadIcon className="size-4" />}
      </button>
    </>
  );
  const picker = (
    <button type="button" aria-haspopup="menu" aria-label={"Search engine: " + (settings.provider?.enabled?settings.provider.name:SEARCH_LABEL[settings.searchEngine])}
      title={"Change search engine (" + (settings.provider?.enabled?settings.provider.name:SEARCH_LABEL[settings.searchEngine]) + ")"}
      className="engine-toggle shrink-0 rounded-md hover:bg-black/10 dark:hover:bg-white/10"
      onClick={event => browser.openEngineMenu(event.currentTarget)}>
      <SearchIcon className="engine-rest size-4 opacity-70" />
      <img alt="" className="engine-choice size-4" src={settings.provider?.enabled?"/micro-icon.png":"/" + settings.searchEngine + ".png"} />
      <svg className="engine-choice" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>
    </button>
  );
  const progress = <span aria-hidden className="navigation-progress" data-loading={browser.loading} />;
  const address = (
    <form onSubmit={(event) => { event.preventDefault(); browser.navigate(browser.address); }}
      className="engine-picker address-field relative z-40 flex h-[34px] min-w-0 flex-1 items-center gap-2 rounded-lg border border-transparent bg-black/5 pl-2.5 pr-1 focus-within:border-indigo-400 focus-within:bg-white dark:bg-white/10 dark:focus-within:bg-zinc-900">
      {progress}
      {picker}

      {active.url && (active.url.startsWith("https://") ? <LockIcon className="size-3.5 shrink-0 opacity-60" /> : <GlobeIcon className="size-4 shrink-0 opacity-60" />)}
      <AddressInput sources={browser.suggestions} inputRef={browser.addressRef} address={browser.address}
        current={active.url} setAddress={browser.setAddress} onNavigate={browser.navigate}
        dismiss={browser.searchOpen ? browser.dismissSearch : undefined}
        placeholder={vertical ? t("Search or enter URL") : t("Search with")+" " + (settings.provider?.enabled?settings.provider.name:SEARCH_LABEL[settings.searchEngine]) + " "+t("or type a URL")} />
      {!browser.searchOpen&&<PageZoom browser={browser}/>}
      {!browser.searchOpen&&<CopyLink url={active.url}/>}
      <SiteControls browser={browser} editor={browser.searchOpen}/>
    </form>
  );
  const transfer=!active.private&&browser.downloadList.entries.some(e=>e.status==="Downloading")
    ? <DownloadIndicator browser={browser}/> : null;
  const tools = active.private ? null : (
    <>
      {vertical && <ToolMenu browser={browser}/>}
      <div className="ml-auto flex items-center gap-1">
        {!vertical && add}
        <Toolbar browser={browser} actions={{
        history:<button className={button} title={"History ("+settings.shortcuts.history+")"} aria-label="History" onClick={()=>browser.openLibrary("history")}><ToolIcon name="history"/></button>,
        downloads:transfer||<button className={button} title={"Downloads ("+settings.shortcuts.downloads+")"} aria-label="Downloads" onClick={browser.openDownloads}><ToolIcon name="downloads"/></button>,
        bookmarks:<BookmarkButton browser={browser}/>,
        find:<button title={"Find in page (" + settings.shortcuts.find + ")"} aria-label={t("Find in page")} className={button} disabled={!page} onClick={browser.openFind}><SearchIcon className="size-4" /></button>,
        settings:<button className={button} title={t("Settings")+" ("+settings.shortcuts.settings+")"} aria-label={t("Settings")}
          onPointerEnter={prepareSettings} onFocus={prepareSettings}
          onClick={()=>{browser.closeNotes();browser.openSettings()}}><SettingsIcon className="size-4"/></button>
        }}/>
        {!vertical && <ToolMenu browser={browser}/>}
      </div>
    </>
  );
  const findBar = (
          <div className={"ml-auto flex min-w-0 max-w-lg flex-1 items-center gap-2 px-2" + (vertical ? " pr-56" : "")}>
            <SearchIcon className="size-4 shrink-0 text-zinc-500" />
            <input
              ref={browser.findRef}
              value={browser.findQuery}
              onChange={(event) => browser.searchPage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") { event.preventDefault(); browser.closeFind(); }
                if (event.key === "Enter") { event.preventDefault(); browser.searchPage(browser.findQuery, event.shiftKey); }
              }}
              placeholder={t("Find in page")}
              aria-label={t("Find in page")}
              className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-500"
            />
            <button type="button" title="Previous match" aria-label="Previous match" onClick={() => browser.searchPage(browser.findQuery, true)} className="grid size-7 place-items-center rounded-md text-zinc-500 hover:bg-zinc-300 dark:hover:bg-zinc-700">↑</button>
            <button type="button" title="Next match" aria-label="Next match" onClick={() => browser.searchPage(browser.findQuery)} className="grid size-7 place-items-center rounded-md text-zinc-500 hover:bg-zinc-300 dark:hover:bg-zinc-700">↓</button>
            <button type="button" title="Close find" aria-label="Close find" onClick={browser.closeFind} className="grid size-7 place-items-center rounded-md text-zinc-500 hover:bg-zinc-300 dark:hover:bg-zinc-700">×</button>
          </div>
  );

  return (
    <Locale.Provider value={locale}><IconRequests.Provider value={browser.requestIcon}><LetterIcons.Provider value={settings.letterIcons}><SiteIcons.Provider value={settings.siteIcons && !settings.letterIcons ? browser.icons : {}}><div lang={locale} data-glass={glass} data-palette={palette||undefined} style={{fontFamily:settings.font+", system-ui", "--ui-size":settings.fontSize+"px","--space-tone":palette??undefined} as React.CSSProperties} onContextMenu={event => {
      if (!(event.target as HTMLElement).closest("input,textarea,[contenteditable]")) event.preventDefault();
    }} onPointerOver={showDestination} onPointerOut={clearDestination} onFocus={showDestination} onBlur={clearDestination} className="flex h-screen overflow-hidden browser-chrome text-zinc-900 dark:text-zinc-100">
      <output key={active.id} className="link-destination" aria-hidden/>
      {!browser.setup&&!active.private&&!active.url&&!browser.split&&!settingsOpen&&<DefaultPrompt browser={browser}/>}
      {browser.setup==="tour"&&<Suspense fallback={null}><BrowserTour browser={browser}/></Suspense>}
      {browser.setup===true&&!active.private&&(!active.url||settingsOpen)&&!browser.split&&<Suspense fallback={null}><Welcome browser={browser}/></Suspense>}
      {browser.tone>0&&<div aria-hidden className="pointer-events-none fixed inset-0 z-[9999] mix-blend-multiply" style={{backgroundColor:"rgb(255 157 54 / "+browser.tone+"%)"}}/>}
      {browser.sessionMotion&&<div key={active.private?"private":"regular"} aria-hidden className="session-curtain"/>}
      {browser.clearSite && !browser.active.private && <Suspense fallback={null}><ClearSiteDialog site={browser.clearSite}
        close={() => browser.setClearSite(undefined)}
        clear={async site => {
          await browser.clearProfile({site, cookies:true, storage:true, history:false, cache:false});
          browser.notify("Cleared data for " + site);
        }}/></Suspense>}
      {menuAt && <ChromeMenu point={menuAt} groups={browser.chromeMenuItems(menuAt.failure)} close={closeChromeMenu}/>}
      {browser.preview&&<Suspense fallback={null}><Peek browser={browser}/></Suspense>}
      {browser.capture && <Capture image={browser.capture} close={message=>{
        browser.setCapture(undefined);
        if(message)browser.notify(message);
      }}/>}
      {browser.panel?.kind!=="site"&&<Notices notices={browser.notices}
        timer={browser.focus.session && !browser.focus.timerHidden && settings.timeEnabled && active.url!=="micro://time" && !browser.searchOpen ?
          <TimerOverlay focus={browser.focus} onOpen={()=>{
            const time=browser.tabs.find(tab=>tab.url==="micro://time");
            if(time) browser.selectTab(time.id);
            else browser.openLibrary("time");
          }}/> : null}/>}
      {vertical && !settingsOpen && (
        <aside aria-label={t("Tabs")} onContextMenu={contextMenu} style={{ width: browser.sidebarWidth, order:right ? 1 : 0 }}
          onPointerEnter={sidebarHidden ? event => { if (event.pointerType !== "touch") sidebarReveal.onPointerEnter(); } : undefined}
          onPointerLeave={sidebarHidden ? event => {
            if (!event.currentTarget.querySelector(":focus-visible")) sidebarReveal.onPointerLeave();
          } : undefined}
          onFocus={sidebarHidden ? event => {
            if (event.target.matches(":focus-visible")) sidebarReveal.onPointerEnter();
          } : undefined}
          onBlur={sidebarHidden ? event => {
            if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(":hover")) sidebarReveal.onPointerLeave();
          } : undefined}
          onKeyDown={event => {
            if (overlay && event.key === "Escape" && !event.defaultPrevented && !browser.panel) {
              event.currentTarget.querySelector<HTMLButtonElement>(".sidebar-restore")?.focus();
              sidebarReveal.hide();
            }
          }}
          className="sidebar-track relative z-30 flex shrink-0 flex-col">
          {sidebarHidden && <button aria-label={t("Show sidebar")} title={t("Show sidebar")+" ("+settings.shortcuts.sidebar+")"}
            className="sidebar-restore absolute inset-0 cursor-pointer" onClick={browser.toggleSidebar}/>}
          <div {...swipe} ref={browser.railRef} inert={sidebarHidden && !overlay} data-icon-rail={iconRail || undefined} data-expanded
            data-overlay={sidebarHidden ? (right ? "right" : "left") : undefined}
            style={{...swipe.style, width: sidebarHidden ? (browser.narrow ? 176 : settings.sidebarWidth) : browser.sidebarWidth - 16,
              left: right ? "auto" : 8, right: right ? 8 : "auto"}}
            className="absolute inset-2 flex flex-col rounded-xl browser-chrome sidebar-glass">
          {!glass && !iconRail && !active.url && !active.private && hasWallpaperImage(settings) &&
            <div className="rail-reflection" aria-hidden><div style={wallpaperStyle(settings)}/></div>}
          <div data-tauri-drag-region className="flex h-10 shrink-0 items-center px-2">
            <button aria-label={sidebarAction} aria-expanded={!collapsed} title={sidebarAction+" ("+settings.shortcuts.sidebar+")"}
              className={button} onClick={browser.toggleSidebar}>
              <svg viewBox="0 0 20 20" className="size-4" style={{transform:right?"scaleX(-1)":undefined}} fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="1" y="2" width="18" height="16" rx="3" /><path d="M7 2v16" />
              </svg>
            </button>
            {!iconRail && <><div className="h-full flex-1" data-tauri-drag-region />{navigation}</>}
          </div>
          {iconRail ? <div className="flex shrink-0 flex-col items-center gap-0.5">
            <button className={button} aria-label={t("Search or edit address")} title={t("Search or edit address")} onClick={browser.focusSearch}><SearchIcon className="size-4"/></button>
            <button className={button} aria-label={t("New tab")} title={t("New tab")+" ("+settings.shortcuts.newTab+")"} onClick={browser.addTab}><PlusIcon className="size-4"/></button>
          </div> : <div className="address-field relative z-40 mx-2 mb-2 mt-1 flex h-[34px] shrink-0 items-center gap-1 rounded-[10px] bg-black/5 pl-2.5 pr-1 shadow-[inset_0_0_0_1px_#80808012] hover:bg-black/[.08] dark:bg-white/10 dark:hover:bg-white/15">
          <button className="flex h-full min-w-0 flex-1 items-center gap-2 text-[13px] text-zinc-600 dark:text-zinc-300"
            title={active.url || t("Search or enter URL")} aria-label={t("Search or edit address")} onClick={browser.focusSearch}>
            <SearchIcon className="size-4 shrink-0 opacity-60" />

            <span className="truncate">{displayUrl(active.url) || t("Search or enter URL")}</span>
          </button>
          {progress}<CopyLink url={active.url}/><SiteControls browser={browser}/></div>}

          {spaces}{tabList}
          {!iconRail && active.url && companion && <div className="mx-3 shrink-0">{companion}</div>}
          <footer className="mt-auto flex shrink-0 flex-col">
          {iconRail&&transfer&&<div className="mx-auto">{transfer}</div>}
          {iconRail ? !active.private && <button className={button+" mx-auto my-1"} aria-label={t("Settings")} title={t("Settings")}
            onPointerEnter={prepareSettings} onFocus={prepareSettings}
            onClick={()=>{browser.closeNotes();browser.openSettings()}}><SettingsIcon className="size-4"/></button> : <>
          {settings.sidebarMedia && <SidebarMedia browser={browser}/>}
          {sessionBar}
          {!active.private&&<div className="sidebar-tools relative mx-2 flex shrink-0 items-center justify-between gap-0.5 border-t border-black/10 py-1.5 dark:border-white/10">
            {tools}
          </div>}</>}</footer>
          {!sidebarHidden && !iconRail && !browser.narrow && <SidebarGrip right={right} width={settings.sidebarWidth} onResize={(sidebarWidth) => browser.setSettings({ ...settings, sidebarWidth })} />}
          </div>
        </aside>
      )}
      <div className={vertical && !settingsOpen ? "relative flex min-w-0 flex-1 flex-col pb-2 "+(right?"pl-2":"pr-2") : "relative flex min-w-0 flex-1 flex-col"}>
        <header data-tab-strip={!vertical && !settingsOpen || undefined} ref={browser.headerRef} onContextMenu={settingsOpen?undefined:contextMenu} data-tauri-drag-region
          onPointerEnter={caption.onPointerEnter} onPointerLeave={event => {
            if (!event.currentTarget.querySelector(".split-add-menu:popover-open")) caption.onPointerLeave();
          }}
          onPointerDown={caption.onPointerDown} onFocus={caption.onPointerEnter}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(":hover")) caption.onPointerLeave(); }}
          style={{ height: settingsOpen ? 6 : vertical ? browser.headerHeight : 40, marginRight: vertical && !settingsOpen && !right ? -8 : 0, transition: browser.animateCaption ? "height 180ms ease-out" : undefined }}
          className={"group flex shrink-0 items-center bg-transparent pl-2 "+(settingsOpen?"absolute inset-x-0 top-0 ":"relative ")+(browser.panel&&!vertical?"z-50":"z-20")}>
          {settingsOpen ? null : !vertical ? <>{sessionBar}{spaces}{tabList}</> : browser.findOpen ? findBar : null}
          <div className={"h-full min-w-8 " + (vertical || settingsOpen ? "flex-1" : "w-8 shrink-0")} data-tauri-drag-region />
        <div inert={(vertical || settingsOpen) && !showCaption}
          className={"window-actions flex h-10 shrink-0 overflow-hidden rounded-bl-lg bg-transparent " +
            (vertical || settingsOpen ? "absolute right-0 top-0 "+(showCaption?"":"concealed"):"relative")}>
          {vertical && !zoomToast && !settingsOpen && !!active.url && <PageZoom browser={browser}/>}
          {vertical && !!active.url && add && <div className="caption-add">{add}</div>}
          <button
            aria-label={t("Minimize")} title={t("Minimize")}
            onClick={() => getCurrentWindow().minimize()}
            className="grid w-11 place-items-center text-zinc-700 hover:bg-black/10 dark:text-zinc-200 dark:hover:bg-white/15"
          >
            <MinimizeIcon className="size-3.5" />
          </button>
          <button
            aria-label={t("Maximize or restore")} title={t("Maximize or restore")}
            onClick={() => getCurrentWindow().toggleMaximize()}
            className="grid w-11 place-items-center text-zinc-700 hover:bg-black/10 dark:text-zinc-200 dark:hover:bg-white/15"
          >
            <MaximizeIcon className="size-3.5" />
          </button>
          <button
            aria-label={t("Close window")} title={t("Close window")}
            onClick={() => getCurrentWindow().close()}
            style={{ width: vertical ? 50 : 44 }}
            className="grid place-items-center text-zinc-700 dark:text-zinc-200 hover:bg-red-600 hover:text-white"
          >
            <CloseWindowIcon className="size-3.5" />
          </button>
        </div>
        </header>
        {zoomToast && <div className="absolute right-4 top-3 z-50"><PageZoom browser={browser}/></div>}
        {!vertical && !settingsOpen && <>
          <div className="horizontal-toolbar relative flex h-10 shrink-0 items-center gap-1 px-2" onContextMenu={contextMenu}>
            {browser.findOpen ? findBar : <>
              <div className="flex flex-1 items-center gap-1">{navigation}</div>
              <div className="horizontal-address flex min-w-0">{browser.searchOpen
              ? <div className="min-w-0 flex-1 truncate rounded-lg bg-black/5 px-3 py-2 text-[13px] dark:bg-white/10">{displayUrl(active.url)}</div>
              : address}</div>
              <div className="relative flex flex-1 items-center justify-end gap-1">{active.private && add}{tools}</div>
            </>}
          </div>
          {!active.private && settings.bookmarkBar && <Suspense fallback={<div className="h-7 shrink-0"/>}><BookmarkShelf browser={browser} onContextMenu={contextMenu}/></Suspense>}
        </>}
        <main className={`relative grid min-h-0 flex-1 gap-[6px] overflow-hidden rounded-lg ${(onPage && !browser.split) || (glass && (settingsOpen || browser.loading)) ? "" : "bg-white dark:bg-[#151517]"}`}
          style={{
            marginLeft: (browser.dockRight ? 0 : browser.dockWidth) + (!vertical && !settingsOpen ? 8 : 0),
            marginRight: (browser.dockRight ? browser.dockWidth : 0) + (!vertical && !settingsOpen ? 8 : 0),
            outline: !settingsOpen ? "1px solid color-mix(in srgb,var(--frame) 70%,transparent)" : undefined,
            marginBottom: browser.slidePage ? 8 - browser.headerHeight : !vertical && !settingsOpen ? 8 : 0, transition: browser.animateCaption ? "margin-bottom 180ms ease-out" : undefined,
            ...(browser.split && {
              "--ratio": browser.split.ratio,
              [browser.split.orientation === "stacked" ? "gridTemplateRows" : "gridTemplateColumns"]:
                "calc((100% - 6px) * var(--preview, var(--ratio))) minmax(0,1fr)",
            }),
          }}>
          {vertical && !active.url && add && <div className={"absolute right-3 z-20 motion-safe:transition-[top] motion-safe:duration-[180ms] motion-safe:ease-out " +
            (showCaption && browser.headerHeight < 40 ? "top-11" : "top-3")}>{add}</div>}
          {settingsOpen && <Suspense fallback={<SettingsSurface />}><Settings focus={browser.focus} openTasks={() => browser.openTasks()} onClose={()=>browser.closeTab(active.id)} request={browser.settingsRequest} profile={browser} settings={settings} onChange={browser.setSettings} onNavigate={browser.openBookmark} /></Suspense>}
          {!settingsOpen && (browser.split ? [browser.split.firstId, browser.split.secondId] : [active.id]).map(id => {
            const tab = browser.tabs.find(item => item.id === id);
            if (!tab) return null;
            const notesPage = tab.url === "micro://notes";
            const tasksPage = tab.url === "micro://tasks";
            const timePage = tab.url === "micro://time";
            const library = /^micro:\/\/(history|bookmarks|downloads)$/.test(tab.url);
            const partner = split && (notesPage || tasksPage) ? browser.tabs.find(item =>
              item.id === (id === split.firstId ? split.secondId : split.firstId)) : null;
            const source = partner && /^https?:/.test(partner.url) ? {title:partner.title, url:partner.url} : null;
            return <div key={id} data-content-id={id} data-leaving-home={!tab.url && browser.loadingTabs[id] || undefined}
              className={"min-h-0 min-w-0 overflow-hidden rounded-lg" + (library || timePage ? " grid" : "")}
              onPointerDown={() => { if (id !== active.id) browser.selectTab(id); }}>
              {library && <Library browser={browser} tab={tab} key={id}/>}
              {timePage && !settings.timeEnabled && <p className="m-auto text-sm">{t("Time is turned off in Settings > Time.")}</p>}
              {timePage && settings.timeEnabled && <Suspense fallback={null}><TimePage focus={browser.focus} settings={settings.focus} isPrivate={!!tab.private}
                openSettings={browser.openTimeSettings} updateFocus={patch => browser.setSettings(current => ({
                  ...current, focus: { ...current.focus, ...patch },
                }))} /></Suspense>}
              {notesPage && (settings.notesEnabled && !tab.private
                ? <Suspense fallback={null}>
                    <NotesPage requestNew={browser.newNote} consumed={() => browser.requestNote(false)} shortcut={settings.shortcuts.newNote}
                      source={source} close={() => browser.closeTab(id)} openLink={browser.openBookmark} />
                  </Suspense>
                : <div className="grid h-full place-content-center justify-items-center gap-3 text-sm">
                    <p>{tab.private ? "Notes are unavailable in private browsing." : "Notes are turned off."}</p>
                    {!tab.private && <button className="rounded-lg bg-zinc-500/10 px-3 py-2" onClick={browser.openSettings}>Open Settings</button>}
                  </div>)}
              {tasksPage && (settings.tasksEnabled && !tab.private
                ? <Suspense fallback={null}>
                    <TasksPage key={browser.taskStartScope} startScope={browser.taskStartScope} workspace={browser.tasks}
                      captured={browser.split ? source : browser.capturedTaskPage} close={() => browser.closeTab(id)} openLink={browser.openBookmark} />
                  </Suspense>
                : <div className="grid h-full place-content-center justify-items-center gap-3 text-sm">
                    <p>{tab.private ? "Tasks are unavailable in private browsing." : "Tasks are turned off."}</p>
                    {!tab.private && <button className="rounded-lg bg-zinc-500/10 px-3 py-2" onClick={browser.openSettings}>Open Settings</button>}
                  </div>)}
              {browser.searchOpen && browser.backdrop[id] && <img alt="" draggable={false}
                className="pointer-events-none size-full select-none object-fill" src={browser.backdrop[id]}/>}
              {browser.floating===id&&<div className="grid h-full place-content-center gap-3 text-center text-sm"><p>Playing in a floating window</p>
                <button className="rounded-lg bg-zinc-500/15 px-4 py-2 hover:bg-zinc-500/25" onClick={browser.returnVideo}>Bring video back</button></div>}
              {matchesFocusSite(tab.url, browser.focus.session) ? (
                <div className="grid h-full place-content-center justify-items-center gap-3 px-6 text-center">
                  <h2 className="text-lg font-semibold">Site blocked during Focus</h2>
                  <p className="text-sm opacity-70">{new URL(tab.url).hostname} is available again when this focus round ends.</p>
                  <FocusActions focus={browser.focus} settings={settings.focus} />
                </div>
              ) : browser.failed.includes(id)&&<div onContextMenu={e=>{
                e.preventDefault();e.stopPropagation();browser.setToolsOpen(false);browser.setPanel(null);
                setMenuAt({x:e.clientX,y:e.clientY,failure:id});
              }} className="grid h-full place-items-center overflow-auto bg-zinc-50 px-6 dark:bg-zinc-900">
                <div className="failure-panel grid justify-items-center gap-3 text-center">
                <img src="/micro-icon.png" alt="Micro" className="mb-1 size-10" />
                <FailureMessage url={tab.url} reason={browser.failureReasons?.[id]}/>
                <button type="button" disabled={!!browser.loadingTabs[id]}
                  className="mt-1 inline-flex h-8 items-center gap-2 rounded-lg bg-zinc-900 px-3 text-[13px] font-medium text-white transition-colors hover:bg-zinc-700 active:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                  onClick={()=>browser.reload(false,tab)}>
                  <ReloadIcon className="size-3.5"/>{browser.loadingTabs[id]?"Retrying…":"Try again"}
                </button>
                </div>
              </div>}
              {!tab.url && <Screen focus={browser.focus} openTime={() => browser.openLibrary("time")} openTasks={() => browser.openTasks("today")} taskCounts={taskCounts}
                splitPane={browser.split ? {
                  blank: tab, tabs: browser.tabs, choose: browser.bringIntoSplit,
                  partnerId: id === browser.split.firstId ? browser.split.secondId : browser.split.firstId,
                } : undefined}
                companion={id===active.id ? companion : null}
                isPrivate={tab.private} blocked={browser.blocked} sources={browser.suggestions} preferences={settings} siteIcons={!tab.private&&settings.siteIcons} inputRef={id === active.id ? browser.homeRef : undefined} picker={picker}
                wallpaperMode={settings.wallpaperMode} wallpaperColor={settings.wallpaperColor}
                wallpaperImage={settings.wallpaperImage} showFavorites={!tab.private&&settings.showFavorites} bookmarks={browser.bookmarks}
                onNavigate={raw => browser.navigate(raw, id)} />}
            </div>;
          })}
          {browser.split && !settingsOpen && <SplitGrip
            key={[browser.split.firstId,browser.split.secondId,browser.split.orientation].join("/")}
            split={browser.split} resize={browser.resizeSplit} notify={browser.notify}/>}
          {browser.dropEdge && (!active.url||browser.failed.includes(active.id)) && <div className="split-guide" data-edge={browser.dropEdge}>
            <div><span>{browser.dropEdge==="center"?"Move to an edge to split":"Split "+browser.dropEdge}</span></div>
          </div>}
        </main>
        {browser.styleTarget && <Suspense fallback={null}>
          <NoteSurface browser={browser} pageId={active.id} tool="Site style">
            <SiteStyleEditor target={browser.styleTarget} edit={browser.siteStyle}
              loading={browser.loading} close={browser.closeStyle} />
          </NoteSurface>
        </Suspense>}
        {browser.notesView && <Suspense fallback={null}><NoteSurface browser={browser} pageId={active.id}>
          <Suspense fallback={null}>
            <NotesPage source={page ? { title: active.title, url: active.url } : null} close={browser.closeNotes}
              mode={browser.notesView} setMode={browser.setNoteMode} canDock={browser.canDock}
              requestNew={browser.newNote} consumed={() => browser.requestNote(false)}
              shortcut={settings.shortcuts.newNote} openLink={browser.openBookmark} />
          </Suspense>
        </NoteSurface></Suspense>}
        {!browser.closePrompt && browser.tabSearch && <TabJump browser={browser} />}
        {browser.closePrompt && <CloseDialog prompt={browser.closePrompt}
          canRemember={!active.private} cancel={() => browser.setClosePrompt(null)}
          confirm={browser.confirmClosing} />}
        {onPage && buddy}
        {largePet && buddy && <div className="pointer-events-none absolute inset-x-4 bottom-4 z-20">{buddy}</div>}
        {browser.companionSearch.view ? <Suspense fallback={null}>
          <CompanionDialog settings={settings} search={browser.companionSearch} submit={browser.submitCompanion}/>
        </Suspense> : browser.searchOpen && (
          <div className="search-shade"
            onMouseDown={(event) => { if (event.target === event.currentTarget) browser.dismissSearch(); }}
            onKeyDown={(event) => { if (!event.defaultPrevented && event.key === "Tab" && !event.ctrlKey) browser.dismissSearch(); }}>
            <div role="dialog" aria-modal="true" aria-label={t("Search or enter URL")}
              className="search-surface">
              {address}
            </div>
          </div>
        )}

      </div>
    </div></SiteIcons.Provider></LetterIcons.Provider></IconRequests.Provider></Locale.Provider>
  );
}
