import { getCurrentWindow } from "@tauri-apps/api/window";
import { MinimizeIcon, MaximizeIcon, CloseWindowIcon } from "./components/WindowIcons";
import Tabs from "./components/Tabs";
import Screen from "./components/Screen";
import Settings from "./components/Settings";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  GlobeIcon,
  LockIcon,
  ReloadIcon,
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

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-zinc-100 text-zinc-900 dark:bg-[#1f1f22] dark:text-zinc-100">
      <div
        className="flex h-10 shrink-0 items-center bg-zinc-100 dark:bg-[#202124]"
        data-tauri-drag-region
      >
        <Tabs
          tabs={browser.tabs}
          activeId={browser.activeId}
          onSelect={browser.selectTab}
          onClose={browser.closeTab}
          onAdd={browser.addTab}
          onReorder={browser.reorderTabs}
          split={browser.split}
          onSplitSelected={browser.splitSelectedTabs}
          onUnsplit={browser.unsplit}
          onReverseSplit={browser.reverseSplitView}
          onArrangeSplit={browser.arrangeSplitView}
        />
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
          browser.navigate(browser.address);
        }}
        className="flex h-10 shrink-0 items-center gap-2 rounded-tl-[10px] bg-zinc-200 px-2 dark:bg-[#303034]"
      >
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
              aria-label="Reload"
              disabled={!active.url}
              onClick={browser.reload}
              title="Reload"
              className="absolute top-1/2 right-1 grid size-7 -translate-y-1/2 place-items-center rounded-full text-zinc-500 transition-colors duration-150 hover:bg-zinc-300 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:pointer-events-none disabled:text-zinc-400 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100 dark:disabled:text-zinc-700"
            >
              <ReloadIcon className="size-3.5" />
            </button>
          </div>
        </div>

        <div className="flex w-[4.25rem] shrink-0 justify-end">
          <button
            type="button"
            aria-label="Settings"
            onClick={() => browser.setSettingsOpen(true)}
            className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <SettingsIcon className="size-4" />
          </button>
        </div>
      </form>

      <main className="min-h-0 flex-1 bg-zinc-200 p-[6px] dark:bg-[#303034]">
        <div className="size-full overflow-hidden rounded-[8px] border border-zinc-300 bg-white dark:border-[#49494d] dark:bg-[#111113]">
          {!active.url && (
            <Screen
              wallpaperMode={settings.wallpaperMode}
              wallpaperColor={settings.wallpaperColor}
              wallpaperImage={settings.wallpaperImage}
            />
          )}
        </div>
      </main>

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
