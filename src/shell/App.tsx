import { getCurrentWindow } from "@tauri-apps/api/window";
import { MinimizeIcon, MaximizeIcon, CloseWindowIcon } from "./components/WindowIcons";
import SidebarGrip from "./components/SidebarGrip";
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

const SEARCH_LABEL: Record<string, string> = {
  duckduckgo: "DuckDuckGo",
  google: "Google",
  bing: "Bing",
  brave: "Brave",
  startpage: "Startpage",
};

export default function App() {
  const browser = useBrowser();
  const { active, settings } = browser;

  const tabList = (
    <Tabs vertical={browser.vertical} compact={browser.compact}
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

  return (
    <div className="flex h-screen overflow-hidden bg-zinc-100 text-zinc-900 dark:bg-[#1f1f22] dark:text-zinc-100">
      {browser.vertical && (
        <aside aria-label="Tabs" style={{ width: browser.sidebarWidth }}
          className="relative flex shrink-0 flex-col border-r border-zinc-200 dark:border-white/10">
          <div data-tauri-drag-region className="flex h-12 shrink-0 items-center gap-2 px-2">
            {!browser.compact && <>
              <img src="/micro-logo.png" className="ml-1 size-5 rounded-md" alt="" />
              <strong data-tauri-drag-region className="flex-1 text-sm font-semibold">Micro</strong>
            </>}
            <button type="button" disabled={browser.narrow}
              title={browser.narrow ? "Widen window to expand tabs" : browser.compact ? "Expand tabs" : "Collapse tabs"}
              aria-label={browser.compact ? "Expand tabs" : "Collapse tabs"}
              onClick={() => changeLayout(browser.compact ? "expanded" : "compact")}
              className="grid size-9 place-items-center rounded-lg hover:bg-zinc-200 dark:hover:bg-white/10">
              {browser.narrow ? <img src="/micro-logo.png" alt="" className="size-5 rounded-md" /> :
                browser.compact ? <ArrowRightIcon className="size-4" /> : <ArrowLeftIcon className="size-4" />}
            </button>
          </div>
          {tabList}
          <div className="mx-2 flex h-11 shrink-0 items-center justify-center gap-2 border-t border-zinc-200 text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
            <span title="Open tabs">{browser.tabs.length}</span>
            {!browser.compact && <span>{browser.tabs.length === 1 ? "open tab" : "open tabs"}</span>}
          </div>
          {!browser.compact && <SidebarGrip width={settings.sidebarWidth}
            onResize={(sidebarWidth) => browser.setSettings({ ...settings, sidebarWidth })} />}
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-zinc-100 text-zinc-900 dark:bg-[#1f1f22] dark:text-zinc-100">
      <div
        className="flex h-10 shrink-0 items-center bg-zinc-100 dark:bg-[#202124]"
        data-tauri-drag-region
      >
        <button type="button" title={browser.vertical ? "Use horizontal tabs" : "Use vertical tabs"}
          aria-label="Vertical tabs" aria-pressed={browser.vertical}
          onClick={() => changeLayout(browser.vertical ? "horizontal" : "expanded")}
          className="mx-1 grid size-8 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-white/10">
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="1" y="2" width="18" height="16" rx="3" /><path d="M7 2v16" />
          </svg>
        </button>
        {browser.vertical ? <span data-tauri-drag-region className="min-w-0 truncate text-xs text-zinc-500 dark:text-zinc-400">{active.title}</span> : tabList}
        <div data-tauri-drag-region className="h-full min-w-6 flex-1" />
        <div className="flex h-10 shrink-0" data-tauri-drag-region>
          <button
            aria-label="Minimize"
            onClick={() => getCurrentWindow().minimize()}
            className="grid w-11 place-items-center text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
          >
            <MinimizeIcon className="size-3.5" />
          </button>
          <button
            aria-label="Maximize"
            onClick={() => getCurrentWindow().toggleMaximize()}
            className="grid w-11 place-items-center text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
          >
            <MaximizeIcon className="size-3.5" />
          </button>
          <button
            aria-label="Close window"
            onClick={() => getCurrentWindow().close()}
            className="grid w-11 place-items-center text-zinc-500 hover:bg-red-600 hover:text-white"
          >
            <CloseWindowIcon className="size-3.5" />
          </button>
        </div>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (browser.findOpen) browser.searchPage(browser.findQuery);
          else browser.navigate(browser.address);
        }}
        className="flex h-10 shrink-0 items-center gap-2 rounded-tl-[10px] bg-zinc-200 px-2 dark:bg-[#303034]"
      >
        {browser.findOpen ? (
          <div className="flex min-w-0 flex-1 items-center gap-2 px-2">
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
        ) : <>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Back"
            disabled={!active.url}
            onClick={() => browser.goHistory(-1)}
            title="Back"
            className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-500 transition-colors duration-150 hover:bg-zinc-200 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:pointer-events-none disabled:text-zinc-400 dark:text-[#b8b8bd] dark:hover:bg-zinc-800 dark:hover:text-white dark:disabled:text-zinc-700"
          >
            <ArrowLeftIcon className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Forward"
            disabled={!active.url}
            onClick={() => browser.goHistory(1)}
            title="Forward"
            className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-500 transition-colors duration-150 hover:bg-zinc-200 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:pointer-events-none disabled:text-zinc-400 dark:text-[#b8b8bd] dark:hover:bg-zinc-800 dark:hover:text-white dark:disabled:text-zinc-700"
          >
            <ArrowRightIcon className="size-4" />
          </button>
        </div>

        <div className="flex min-w-0 flex-1 justify-center px-2">
          <div className="relative w-full max-w-6xl">
            {active.url.startsWith("https://") ? (
              <LockIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-zinc-500" />
            ) : (
              <GlobeIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-500" />
            )}
            <input
              ref={browser.addressRef}
              value={browser.address}
              onChange={(event) => browser.setAddress(event.target.value)}
              placeholder={`Search ${SEARCH_LABEL[settings.searchEngine]} or type a URL`}
              aria-label="Address bar"
              className="h-9 w-full rounded-[10px] border border-transparent bg-zinc-100 pr-10 pl-9 text-[15px] font-medium text-zinc-900 placeholder:font-normal placeholder:text-zinc-500 outline-none transition-colors duration-150 focus:bg-white dark:bg-[#1f1f21] dark:text-zinc-100 dark:placeholder:text-zinc-300 dark:focus:bg-[#1f1f21]"
            />
            <button
              type="button"
              aria-label={browser.loading ? "Stop loading" : "Reload"}
              disabled={!active.url}
              onClick={browser.loading ? browser.stopLoading : browser.reload}
              title={browser.loading ? "Stop loading" : "Reload"}
              className="absolute top-1/2 right-1 grid size-7 -translate-y-1/2 place-items-center rounded-full text-zinc-500 transition-colors duration-150 hover:bg-zinc-300 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:pointer-events-none disabled:text-zinc-400 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100 dark:disabled:text-zinc-700"
            >
              {browser.loading ? <StopIcon className="size-3.5" /> : <ReloadIcon className="size-3.5" />}
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 pr-1">
          <button type="button" aria-label={browser.isBookmarked ? "Remove bookmark" : "Bookmark page"} title={browser.isBookmarked ? "Remove bookmark" : "Bookmark page"} disabled={!active.url} onClick={browser.toggleBookmark} className={`grid size-8 shrink-0 place-items-center rounded-full transition-colors hover:bg-zinc-200 dark:hover:bg-zinc-800 ${browser.isBookmarked ? "text-amber-500" : "text-zinc-500 dark:text-zinc-400"}`}>
            <BookmarkIcon className="size-4" />
          </button>
          <button type="button" aria-label="Find in page" title="Find in page (Ctrl+F)" disabled={!active.url} onClick={browser.openFind} className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-200 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800">
            <SearchIcon className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Settings"
            onClick={() => browser.setSettingsOpen(true)}
            className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <SettingsIcon className="size-4" />
          </button>
        </div>
        </>}
      </form>

      <div className="flex h-7 shrink-0 items-center gap-1 border-b border-zinc-200 bg-zinc-100 px-3 dark:border-[#303034] dark:bg-[#202124]">
        {browser.bookmarks.length === 0 ? <button type="button" disabled={!active.url} onClick={browser.toggleBookmark} className="rounded px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-200 hover:text-zinc-700 disabled:cursor-default dark:hover:bg-zinc-800 dark:hover:text-zinc-200">{active.url ? "Add this page to bookmarks" : "Bookmarks"}</button> : browser.bookmarks.slice(0, 12).map((bookmark) => <button key={bookmark.url} type="button" title={bookmark.url} onClick={() => browser.openBookmark(bookmark.url)} className="max-w-40 truncate rounded-md px-2 py-1 text-[11px] text-zinc-600 transition hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white">{bookmark.title}</button>)}
        {browser.bookmarks.length > 12 && <span className="px-1 text-[10px] text-zinc-400">+{browser.bookmarks.length - 12}</span>}
      </div>

      <main className="min-h-0 flex-1 bg-zinc-200 p-[6px] dark:bg-[#303034]">
        <div className="size-full overflow-hidden rounded-[8px] border border-zinc-300 bg-white dark:border-[#49494d] dark:bg-[#111113]">
          {!active.url && (
            <Screen
              wallpaperMode={settings.wallpaperMode}
              wallpaperColor={settings.wallpaperColor}
              wallpaperImage={settings.wallpaperImage}
              bookmarks={browser.bookmarks}
              onNavigate={browser.navigate}
            />
          )}
        </div>
      </main>

      </div>
      <Settings
        open={browser.settingsOpen}
        settings={settings}
        onChange={browser.setSettings}
        onClose={() => {
          browser.setSettingsOpen(false);
          if (!active.url) requestAnimationFrame(browser.focusSearch);
        }}
      />
    </div>
  );
}
