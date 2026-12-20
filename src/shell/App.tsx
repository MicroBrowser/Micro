import { SEARCH_LABELS as SEARCH_LABEL } from "../browser/types";
import { useState, type MouseEvent } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { MinimizeIcon, MaximizeIcon, CloseWindowIcon } from "./components/WindowIcons";
import SidebarGrip from "./components/SidebarGrip";
import SiteControls from "./components/SiteControls";
import Organizer from "./components/Organizer";
import Tabs from "./components/Tabs";
import Screen from "./components/Screen";
import Settings from "./components/Settings";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  GlobeIcon,
  LockIcon,
  ReloadIcon,
  StopIcon,
  BookmarkIcon,
  SearchIcon,
  SettingsIcon,
} from "./components/Icons";
import { useBrowser } from "./useBrowser";

export default function App() {
  const browser = useBrowser();
  const { active, settings } = browser;

  const tabList = (
    <Tabs groups={browser.groups} onGroup={(id,edit)=>edit ? browser.setPanel({kind:"edit",id,ids:[]}) : void browser.organize({kind:"toggle",id}).catch(console.error)} sleeping={browser.sleeping} siteIcons={settings.siteIcons} newTabKey={settings.shortcuts.newTab} vertical={browser.vertical} hidden={browser.sidebarHidden}
          tabs={browser.tabs}
          activeId={browser.activeId}
          onSelect={browser.selectTab}
          onClose={browser.closeTab}
          onAdd={browser.addTab}
          onReorder={browser.reorderTabs}
          split={browser.split}
          onOpenSplitMenu={browser.openSplitMenu}
    />
  );
  const changeLayout = (tabLayout: typeof settings.tabLayout) =>
    browser.setSettings({ ...settings, tabLayout });


  const { vertical, autoHide, sidebarHidden, sidebar, caption, settingsOpen } = browser;
  const page = Boolean(active.url) && !settingsOpen;
  const button = "grid size-8 shrink-0 place-items-center rounded-lg text-zinc-600 hover:bg-black/5 disabled:opacity-35 dark:text-zinc-300 dark:hover:bg-white/10";
  function contextMenu(event: MouseEvent) {
    if ((event.target as HTMLElement).closest("input")) return;
    event.preventDefault();
    browser.openSplitMenu(event.clientX, event.clientY, [active.id]);
  }
  const spaces = <button title="Manage spaces" aria-label={"Spaces, "+browser.space?.name}
    onClick={()=>browser.setPanel({kind:"spaces",ids:[]})}
    className={"flex h-8 shrink-0 items-center gap-2 rounded-lg px-2 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 "+(vertical?"mx-2":"max-w-32")}>
    <svg className="size-4 shrink-0" viewBox="0 0 18 18" fill="none" stroke={browser.space?.color} strokeWidth="1.7">
      <rect x="2" y="2" width="6" height="6" rx="2"/><rect x="11" y="2" width="5" height="6" rx="2"/>
      <rect x="2" y="11" width="6" height="5" rx="2"/><path d="M11 13.5h5m-2.5-2.5v5"/>
    </svg>
    <span className="truncate">{browser.space?.name}</span><span className="ml-auto opacity-60">⌄</span>
  </button>;
  const navigation = (
    <>
      <button title="Back" aria-label="Back" className={button} disabled={!page} onClick={() => browser.goHistory(-1)}><ArrowLeftIcon className="size-4" /></button>
      <button title="Forward" aria-label="Forward" className={button} disabled={!page} onClick={() => browser.goHistory(1)}><ArrowRightIcon className="size-4" /></button>
      <button title={browser.loading ? "Stop loading" : "Reload"} aria-label={browser.loading ? "Stop loading" : "Reload"}
        className={button} disabled={!page} onClick={browser.loading ? browser.stopLoading : browser.reload}>
        {browser.loading ? <StopIcon className="size-4" /> : <ReloadIcon className="size-4" />}
      </button>
    </>
  );
  const picker = (
    <button type="button" aria-haspopup="menu" aria-label={"Search engine: " + SEARCH_LABEL[settings.searchEngine]}
      title={"Change search engine (" + SEARCH_LABEL[settings.searchEngine] + ")"}
      className="flex shrink-0 items-center gap-1 rounded-md p-1 hover:bg-black/10 dark:hover:bg-white/10"
      onClick={event => browser.openEngineMenu(event.currentTarget)}>
      <SearchIcon className="engine-rest size-4 opacity-70" />
      <img alt="" className="engine-choice size-4" src={"/" + settings.searchEngine + ".png"} />
      <svg className="engine-choice" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>
    </button>
  );
  const [focused, setFocused] = useState(false);
  const display = (url:string) => url.replace(/^https?:\/\//i, "");
  const address = (
    <form onSubmit={(event) => { event.preventDefault(); browser.navigate(browser.address); }}
      className="engine-picker flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg border border-transparent bg-black/5 px-2.5 focus-within:border-indigo-400 focus-within:bg-white dark:bg-white/10 dark:focus-within:bg-zinc-900">
      {picker}
      {active.url && (active.url.startsWith("https://") ? <LockIcon className="size-3.5 shrink-0 opacity-60" /> : <GlobeIcon className="size-4 shrink-0 opacity-60" />)}
      <input ref={browser.addressRef} value={focused ? browser.address : display(browser.address)} title={active.url}
        onChange={(event) => browser.setAddress(event.target.value)}
        onBlur={() => setFocused(false)} onFocus={() => { setFocused(true); requestAnimationFrame(() => browser.addressRef.current?.select()); }}
        onKeyDown={(event) => { if (event.key === "Escape") { browser.dismissSearch(); event.currentTarget.blur(); } }}
        placeholder={vertical ? "Search or enter URL" : "Search " + SEARCH_LABEL[settings.searchEngine] + " or type a URL"}
        aria-label="Address bar" className="min-w-0 flex-1 truncate bg-transparent text-[13px] outline-none" />
    </form>
  );
  const siteControls = page && /^https?:/.test(active.url) && <button type="button" className={button}
    onClick={()=>{ browser.dismissSearch();browser.setPanel({kind:"site",ids:[active.id]}); }}
    title="Site controls and cookies" aria-label="Site controls">
    <svg viewBox="0 0 20 20" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M2 6h3m4 0h9M2 14h9m4 0h3"/><circle cx="7" cy="6" r="2"/><circle cx="13" cy="14" r="2"/>
    </svg>
  </button>;
  const tools = (
    <>
      {!vertical && <button title={browser.isBookmarked ? "Remove bookmark" : "Bookmark page"} aria-label="Bookmark page"
        className={button} disabled={!page} aria-pressed={browser.isBookmarked} onClick={browser.toggleBookmark}>
        <BookmarkIcon className={browser.isBookmarked ? "size-4 text-amber-500" : "size-4"} />
      </button>}
      <button title={"Find in page (" + settings.shortcuts.find + ")"} aria-label="Find in page" className={button} disabled={!page} onClick={browser.openFind}><SearchIcon className="size-4" /></button>
      <button title={"Downloads (" + settings.shortcuts.downloads + ")"} aria-label="Downloads" className={button} onClick={browser.openDownloads}>
        <svg viewBox="0 0 20 20" className="size-4" stroke="currentColor" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 2v10m-4-4 4 4 4-4M3 13v4h14v-4" />
        </svg>
      </button>
      <button title="Settings" aria-label="Settings" className={button} onClick={browser.openSettings}><SettingsIcon className="size-4" /></button>
    </>
  );
  const bookmarks = browser.bookmarks.map((item) => (
    <button key={item.url} type="button" title={item.url} onClick={() => browser.openBookmark(item.url)}
      className="max-w-36 shrink-0 truncate rounded-md px-2 py-1 text-xs hover:bg-black/5 dark:hover:bg-white/10">{item.title}</button>
  ));
  const findBar = (
          <div className={"flex min-w-0 flex-1 items-center gap-2 px-2" + (vertical ? " pr-36" : "")}>
            <SearchIcon className="size-4 shrink-0 text-zinc-500" />
            <input
              ref={browser.findRef}
              value={browser.findQuery}
              onChange={(event) => browser.searchPage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") { event.preventDefault(); browser.closeFind(); }
                if (event.key === "Enter") { event.preventDefault(); browser.searchPage(browser.findQuery, event.shiftKey); }
              }}
              placeholder="Find in page"
              aria-label="Find in page"
              className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-500"
            />
            <button type="button" title="Previous match" aria-label="Previous match" onClick={() => browser.searchPage(browser.findQuery, true)} className="grid size-7 place-items-center rounded-md text-zinc-500 hover:bg-zinc-300 dark:hover:bg-zinc-700">↑</button>
            <button type="button" title="Next match" aria-label="Next match" onClick={() => browser.searchPage(browser.findQuery)} className="grid size-7 place-items-center rounded-md text-zinc-500 hover:bg-zinc-300 dark:hover:bg-zinc-700">↓</button>
            <button type="button" title="Close find" aria-label="Close find" onClick={browser.closeFind} className="grid size-7 place-items-center rounded-md text-zinc-500 hover:bg-zinc-300 dark:hover:bg-zinc-700">×</button>
          </div>
  );

  return (
    <div data-compact={autoHide && !settingsOpen || undefined} style={{fontFamily: settings.font}} onContextMenu={event => {
      if (!(event.target as HTMLElement).closest("input,textarea,[contenteditable]")) event.preventDefault();
    }} className="flex h-screen overflow-hidden bg-zinc-100 text-zinc-900 dark:bg-[#202124] dark:text-zinc-100">
      {vertical && !settingsOpen && (
        <aside aria-label="Tabs" onContextMenu={contextMenu} style={{ width: browser.sidebarWidth }}
          onPointerEnter={autoHide ? sidebar.onPointerEnter : undefined}
          onPointerDown={autoHide ? sidebar.onPointerDown : undefined}
          onPointerLeave={sidebar.onPointerLeave}
          onFocus={autoHide ? sidebar.onPointerEnter : undefined}
          onBlur={(event) => { if (!event.currentTarget.matches(":hover")) sidebar.onPointerLeave(); }}
          className="relative z-30 flex shrink-0 flex-col transition-[width] duration-200 ease-out motion-reduce:transition-none">
          {autoHide && <button aria-label="Show sidebar" tabIndex={sidebarHidden ? 0 : -1} className="absolute inset-0 cursor-e-resize" onClick={sidebar.onPointerEnter} />}
          <div ref={browser.cardRef} inert={sidebarHidden}
            style={{ width: settings.sidebarWidth, transform: sidebarHidden ? "translateX(calc(-100% - 6px))" : "translateX(0)" }}
            className="absolute inset-y-[6px] left-[6px] flex flex-col rounded-xl bg-zinc-100 transition-transform duration-200 ease-out data-[overlay]:shadow-xl motion-reduce:transition-none dark:bg-[#202124]"
            data-overlay={(autoHide && !sidebarHidden) || undefined}>
          <div data-tauri-drag-region className="flex h-10 shrink-0 items-center px-2">
            <button disabled={browser.narrow} aria-label={autoHide ? "Pin sidebar" : "Hide sidebar"}
              title={browser.narrow ? "Widen window to expand tabs" : autoHide ? "Pin sidebar" : "Hide sidebar"}
              className={button} onClick={() => { sidebar.hide(); changeLayout(autoHide ? "expanded" : "compact"); }}>
              <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="1" y="2" width="18" height="16" rx="3" /><path d="M7 2v16" />
              </svg>
            </button>
            <div className="h-full flex-1" data-tauri-drag-region />
            {navigation}
          </div>
          <div className="mx-2 mb-2 mt-1 flex shrink-0 items-center gap-1">
          <button className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg bg-black/5 px-2.5 text-[13px] hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15"
            title={active.url || "Search or enter URL"} aria-label="Search or edit address" onClick={browser.focusSearch}>
            <SearchIcon className="size-4 shrink-0 opacity-60" />
            <span className="truncate">{display(active.url) || "Search or enter URL"}</span>
          </button>
          {siteControls}</div>
          {spaces}{tabList}
          <div className="mx-2 flex shrink-0 items-center gap-1 border-t border-black/10 py-2 dark:border-white/10">
            <span className="mr-auto pl-1 text-xs text-zinc-500">{browser.tabs.length} {browser.tabs.length === 1 ? "tab" : "tabs"}</span>
            {tools}
          </div>
          {!autoHide && <SidebarGrip width={settings.sidebarWidth} onResize={(sidebarWidth) => browser.setSettings({ ...settings, sidebarWidth })} />}
          </div>
        </aside>
      )}
      <div className={vertical && !settingsOpen ? "relative flex min-w-0 flex-1 flex-col pb-[6px] pr-[6px]" : "flex min-w-0 flex-1 flex-col"}>
        <header ref={browser.headerRef} onContextMenu={settingsOpen?undefined:contextMenu} data-tauri-drag-region
          onPointerEnter={caption.onPointerEnter} onPointerLeave={caption.onPointerLeave}
          onPointerDown={caption.onPointerDown} onFocus={caption.onPointerEnter}
          onBlur={(event) => { if (!event.currentTarget.matches(":hover")) caption.onPointerLeave(); }}
          style={{ height: vertical && !settingsOpen ? browser.headerHeight : 40, marginRight: vertical && !settingsOpen ? -6 : 0, transition: browser.slidePage ? "height 180ms ease-out" : undefined }}
          className="group relative z-20 flex shrink-0 items-center bg-transparent pl-2">
          {settingsOpen ? <button aria-label="Close settings" title="Close settings" className={button} onClick={()=>browser.closeTab(active.id)}>
            <CloseWindowIcon className="size-3.5"/>
          </button> : !vertical ? <>{spaces}{tabList}</> : browser.findOpen ? findBar : null}
          <div className="h-full min-w-8 flex-1" data-tauri-drag-region />
        <div inert={vertical && !settingsOpen && !caption.shown}
          className={"window-actions flex h-10 shrink-0 overflow-hidden rounded-bl-lg bg-transparent " +
            (vertical && !settingsOpen ? "absolute right-0 top-0 "+(caption.shown?"":"concealed"):"relative")}>
          <button
            aria-label="Minimize" title="Minimize"
            onClick={() => getCurrentWindow().minimize()}
            className="grid w-11 place-items-center text-zinc-700 hover:bg-black/10 dark:text-zinc-200 dark:hover:bg-white/15"
          >
            <MinimizeIcon className="size-3.5" />
          </button>
          <button
            aria-label="Maximize or restore" title="Maximize or restore"
            onClick={() => getCurrentWindow().toggleMaximize()}
            className="grid w-11 place-items-center text-zinc-700 hover:bg-black/10 dark:text-zinc-200 dark:hover:bg-white/15"
          >
            <MaximizeIcon className="size-3.5" />
          </button>
          <button
            aria-label="Close window" title="Close window"
            onClick={() => getCurrentWindow().close()}
            style={{ width: vertical ? 50 : 44 }}
            className="grid place-items-center text-zinc-700 dark:text-zinc-200 hover:bg-red-600 hover:text-white"
          >
            <CloseWindowIcon className="size-3.5" />
          </button>
        </div>
        </header>
        {!vertical && !settingsOpen && <>
          <div className="flex h-10 shrink-0 items-center gap-1 px-2" onContextMenu={contextMenu}>
            {browser.findOpen ? findBar : <>{navigation}{address}{siteControls}{tools}</>}
          </div>
          {settings.bookmarkBar && bookmarks.length > 0 && <div onContextMenu={contextMenu} className="flex h-7 shrink-0 items-center overflow-x-auto px-2 [scrollbar-width:none]">{bookmarks}</div>}
        </>}
        <main className="grid min-h-0 flex-1 gap-[6px] overflow-hidden rounded-[9px] bg-white dark:bg-[#151517]"
          style={{
            marginBottom: browser.slidePage ? 6 - browser.headerHeight : 0, transition: browser.slidePage ? "margin-bottom 180ms ease-out" : undefined,
            ...(browser.split && {
              [browser.split.orientation === "stacked" ? "gridTemplateRows" : "gridTemplateColumns"]:
                browser.split.ratio + "fr " + (1 - browser.split.ratio) + "fr",
            }),
          }}>
          {settingsOpen && <Settings request={browser.settingsRequest} profile={browser} settings={settings} onChange={browser.setSettings} onNavigate={browser.openBookmark} />}
          {!settingsOpen && (browser.split ? [browser.split.firstId, browser.split.secondId] : [active.id]).map(id => {
            const tab = browser.tabs.find(item => item.id === id);
            return <div key={id} className="min-h-0 min-w-0 overflow-hidden rounded-[9px]"
              onPointerDown={() => { if (id !== active.id) browser.selectTab(id); }}>
              {tab && !tab.url && <Screen preferences={settings} siteIcons={settings.siteIcons} inputRef={id === active.id ? browser.homeRef : undefined} picker={picker}
                wallpaperMode={settings.wallpaperMode} wallpaperColor={settings.wallpaperColor}
                wallpaperImage={settings.wallpaperImage} showFavorites={settings.showFavorites} bookmarks={browser.bookmarks}
                onNavigate={raw => browser.navigate(raw, id)} />}
            </div>;
          })}
        </main>
        {browser.panel?.kind==="site" && page ? <SiteControls browser={browser}/> : browser.panel && <Organizer browser={browser} panel={browser.panel} />}
        {browser.searchOpen && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/35 p-5 backdrop-blur-sm"
            onMouseDown={(event) => { if (event.target === event.currentTarget) browser.dismissSearch(); }}
            onKeyDown={(event) => { if (event.key === "Tab" && !event.ctrlKey) browser.dismissSearch(); }}>
            <div role="dialog" aria-modal="true" aria-label="Search or enter URL"
              className="w-full max-w-xl rounded-2xl border border-black/10 bg-white p-3 shadow-2xl dark:border-white/10 dark:bg-zinc-800 [&_form]:h-12 [&_input]:text-base">
              {address}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
