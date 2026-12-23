import {useTranslate,resolveLocale} from "../locale";
import { Favicon } from "./Tabs";
import { hasWallpaperImage, solidInk, wallpaperStyle, EdgeDither } from "./Wallpaper";
import AddressInput,{type Sources} from "./AddressInput";
import { memo, useEffect, useState } from "react";
import type { FocusControls } from "./Focus";
import { formatTime, useTimeOverview } from "../useTimeOverview";
import { TasksIcon } from "./Icons";
import type { Bookmark, WallpaperMode, BrowserSettings, Tab } from "../../browser/types";

const Clock = memo(function Clock({ language, wordmark,greeting,greetingName,showTime,clock, clockStyle, showDate }: BrowserSettings) {
  const t=useTranslate();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const tick = () => {
      setNow(new Date());
      timer = window.setTimeout(tick, 60000 - Date.now() % 60000);
    };
    timer = window.setTimeout(tick, 60000 - Date.now() % 60000);
    return () => clearTimeout(timer);
  }, []);
  return <div className="wallpaper-ink">
    {wordmark && <h1 className="mb-2 text-[clamp(3rem,8cqw,6rem)] font-semibold leading-none tracking-[-0.065em]">Micro</h1>}
    {greeting && <p className="mb-2 break-words text-sm font-medium opacity-85">
      {t(now.getHours()<12?"Good morning":now.getHours()<18?"Good afternoon":"Good evening")}{greetingName?.trim() && <>, <bdi>{greetingName.trim()}</bdi></>}
    </p>}
    {showTime && <div className="home-clock flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1 text-base leading-5">
      <time className={"font-semibold tracking-[.01em] tabular-nums "+(clockStyle==="classic"?"font-serif":"")}>
        {new Intl.DateTimeFormat(resolveLocale(language),{hour:"numeric",minute:"2-digit",hour12:clock==="system"?undefined:clock==="12"})
          .formatToParts(now).map(({type,value},i)=>type==="dayPeriod"
            ? <span key={i} className="text-[11px] tracking-[.08em] opacity-85">{value}</span>:value)}
      </time>
      {showDate && <span className="opacity-85 before:mr-2 before:inline-block before:size-[3px] before:rounded-full before:bg-current before:align-middle before:opacity-60">
        {now.toLocaleDateString(resolveLocale(language),{weekday:"long", month:"long", day:"numeric"})}
      </span>}
    </div>}
  </div>;
});

type SplitPane = {
  blank: Tab;
  partnerId: number;
  tabs: Tab[];
  choose: (blankId: number, partnerId: number, id: number) => void;
};

function openTabs({ blank, partnerId, tabs }: SplitPane) {
  if (!tabs.some(tab => tab.id === partnerId && tab.url)) return [];
  return tabs.filter(tab => tab.id !== partnerId && tab.id !== blank.id && tab.url &&
    !tab.url.startsWith("micro://") && tab.space === blank.space && tab.group === blank.group &&
    tab.pinned === blank.pinned && !!tab.private === !!blank.private);
}

type Props = {
  splitPane?: SplitPane;
  companion?: React.ReactNode;
  focus: FocusControls;
  openTime: () => void;
  openTasks?: () => void;
  taskCounts?: { today: number; overdue: number };
  blocked:number;
  sources:Sources;
  preferences: BrowserSettings;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  isPrivate?: boolean;
  siteIcons: boolean;
  showFavorites: boolean;
  picker: React.ReactNode;
  wallpaperMode: WallpaperMode;
  wallpaperColor: string;
  wallpaperImage: string;
  bookmarks: Bookmark[];
  onNavigate: (url: string) => void;
};

export default function Screen({ splitPane, companion, focus, openTime, openTasks, taskCounts, isPrivate, blocked=0,sources,preferences, showFavorites, siteIcons, picker, inputRef, wallpaperMode, wallpaperColor, wallpaperImage, bookmarks, onNavigate }: Props) {
  const t=useTranslate();
  const image = hasWallpaperImage({wallpaperMode,wallpaperImage});
  const background = wallpaperStyle({wallpaperMode,wallpaperColor,wallpaperImage,wallpaperPreset:preferences.wallpaperPreset});
  const { overview } = useTimeOverview(null, 1, !isPrivate && (preferences.timeEnabled && preferences.focus.showOnNewTab), focus.session);
  const focusMs = overview?.todayFocusMs ?? 0;
  const goal = preferences.focus.goalMinutes * 60_000;
  const figure = "home-figure flex h-[34px] items-center gap-[7px] whitespace-nowrap rounded-full bg-current/[.05] px-3.5 text-[12.5px]";
  const choices = splitPane && openTabs(splitPane);
  const showTasks = preferences.tasksEnabled && preferences.showDueToday && !!taskCounts;

  return (
    <div data-paper={image ? wallpaperMode : "flat"} data-ink={wallpaperMode==="color" ? solidInk(wallpaperColor) : undefined} className="micro-home relative grid size-full min-w-0 place-items-center overflow-auto bg-cover bg-center" style={background}>
      {image && <EdgeDither edgeTexture={preferences.edgeTexture} edgeStrength={preferences.edgeStrength}/>}
      <section className="relative z-10 grid has-[form_input[aria-expanded=true]]:[&_footer]:invisible min-h-full min-w-0 w-full max-w-[45rem] p-6 grid-rows-[1fr_auto_1fr_auto] text-center">
        <div className={companion ? "self-end" : "self-end pb-7"}>
          <Clock {...preferences} greetingName={isPrivate?"":preferences.greetingName} />
          {companion && <div className="relative z-20 mx-auto max-w-xl px-3 translate-y-1">{companion}</div>}
        </div>
        <form onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const input = new FormData(form).get("home-search");
          if (typeof input === "string" && input.trim()) onNavigate(input);
        }} className="engine-picker relative z-10 mx-auto flex h-12 w-full max-w-xl items-center gap-3 rounded-2xl bg-white/90 px-4 transition-colors focus-within:bg-white dark:bg-white/10 dark:focus-within:bg-white/15">
          {picker}
          <AddressInput sources={sources} inputRef={inputRef} placeholder={t("Search or enter a website")} onNavigate={onNavigate}/>
          <kbd className="rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] text-zinc-500 dark:border-white/10">↵</kbd>
        </form>

        {splitPane && choices?.length ? (
          <div className="split-choices wallpaper-ink mx-auto mt-5 w-full min-w-0 max-w-xl self-start"
            onPointerDown={event => event.stopPropagation()}>
            <h2 className="mb-2 text-[13px] font-medium opacity-80">{t("Or bring in an open tab")}</h2>
            <div className="flex max-h-44 flex-wrap justify-center gap-1 overflow-y-auto p-1">
              {choices.map(tab => {
                const name = tab.title.trim() || (URL.canParse(tab.url) && new URL(tab.url).hostname) || tab.url;
                return <button key={tab.id} type="button" title={name + "\n" + tab.url}
                  onClick={() => splitPane.choose(splitPane.blank.id, splitPane.partnerId, tab.id)}
                  className="flex w-[6.5rem] min-w-0 max-w-full flex-col items-center gap-1.5 rounded-xl p-2 hover:bg-current/10 focus-visible:outline-2 motion-safe:transition-colors">
                  <span className="grid size-10 place-items-center rounded-xl bg-white/90 text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white">
                    <Favicon url={tab.url} enabled={siteIcons || preferences.letterIcons}/>
                  </span>
                  <span dir="auto" className="w-full truncate text-xs font-medium">{name}</span>
                </button>;
              })}
            </div>
          </div>
        ) : showFavorites && bookmarks.length > 0 && (
          <div className="mx-auto mt-8 grid w-full max-w-xl self-start home-favorites grid-cols-2 gap-3">
            {bookmarks.slice(0, 8).map((bookmark) => {
              let host = "";
              try { host = new URL(bookmark.url).hostname.replace(/^www\./, ""); } catch { /* validated at save */ }
              return <button key={bookmark.url} type="button" onClick={() => onNavigate(bookmark.url)} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/15 bg-white/75 px-3 py-3 text-left text-zinc-900 dark:bg-black/40 dark:text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-white/90 dark:hover:bg-black/55 focus-visible:outline-2 focus-visible:outline-white">
                {siteIcons && <Favicon url={bookmark.url}/>}
                <span className="truncate text-xs font-medium">{bookmark.title || host}</span>
              </button>;
            })}
          </div>
        )}
        {isPrivate?<footer className="row-start-4 mx-auto mt-6 max-w-md text-xs leading-5 wallpaper-ink">
          Site data from this private window is cleared when you close it.
        </footer>:((preferences.timeEnabled && preferences.focus.showOnNewTab) || preferences.showBlockedCount || showTasks) && (
          <footer className="row-start-4 mx-auto mt-6 flex flex-wrap items-center justify-center gap-2 font-medium wallpaper-ink">
            {preferences.showBlockedCount && <div title="Requests blocked today across all spaces" className={figure}>
              <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8 12l3 3 5-6"/></svg>
              <span className="figure-label">{t("Ads & trackers blocked")}</span> <strong className="tabular-nums">{blocked.toLocaleString()}</strong>
            </div>}
            {(preferences.timeEnabled && preferences.focus.showOnNewTab) && <button type="button" className={figure + " transition-colors hover:bg-current/10"} onClick={openTime}>
              <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/></svg>
              <span className="figure-label">{t("Focused")}</span> <strong className="tabular-nums">{formatTime(focusMs)}</strong>
              <span className="ml-0.5 h-[3px] w-7 overflow-hidden rounded-full bg-current/20" role="meter" aria-label="Daily focus goal"
                aria-valuemin={0} aria-valuemax={preferences.focus.goalMinutes} aria-valuenow={Math.min(preferences.focus.goalMinutes, Math.floor(focusMs / 60_000))}
                aria-valuetext={`${formatTime(focusMs)} of ${formatTime(goal)}`}>
                <span className="block h-full rounded-full bg-current" style={{ width: `${Math.min(100, focusMs / goal * 100)}%` }} />
              </span>
            </button>}
            {showTasks && <button type="button" className={figure + " transition-colors hover:bg-current/10"} onClick={openTasks}>
              <TasksIcon className="size-3.5" />
              <span className="figure-label">{t("Due today")}</span> <strong className="tabular-nums">{taskCounts.today}</strong>
              <span className="figure-label opacity-75">{taskCounts.overdue ? `${taskCounts.overdue} overdue` : t("Nothing overdue")}</span>
            </button>}
          </footer>
        )}
      </section>
    </div>
  );
}
