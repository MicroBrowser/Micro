import { wallpaperStyle, WallpaperShade } from "./Wallpaper";
import AddressInput,{type Sources} from "./AddressInput";
import { useEffect, useState } from "react";
import type { Bookmark, WallpaperMode, BrowserSettings } from "../../browser/types";

function Clock({ wordmark,greeting,showTime,clock, clockStyle, showDate }: BrowserSettings) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const tick = () => {
      setNow(new Date());
      timer = window.setTimeout(tick, 60000 - Date.now() % 60000);
    };
    tick();
    return () => clearTimeout(timer);
  }, []);
  return <div className="wallpaper-ink">
    {wordmark && <h1 className="mb-2 text-[clamp(3rem,8vw,6rem)] font-semibold leading-none tracking-[-0.065em] flex items-center justify-center gap-[.2em]"><img alt="" src="/micro-icon.png" className="size-[.82em]"/>Micro</h1>}
    {greeting && <p className="mb-2 text-[11.5px] font-semibold uppercase leading-4 tracking-[.18em] opacity-85">
      Good {now.getHours()<12?"morning":now.getHours()<18?"afternoon":"evening"}
    </p>}
    {showTime && <div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1 text-base leading-5">
      <time className={"font-semibold tracking-[.01em] tabular-nums "+(clockStyle==="classic"?"font-serif":"")}>
        {new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit",hour12:clock==="system"?undefined:clock==="12"})
          .formatToParts(now).map(({type,value},i)=>type==="dayPeriod"
            ? <span key={i} className="text-[11px] tracking-[.08em] opacity-85">{value}</span>:value)}
      </time>
      {showDate && <span className="opacity-85 before:mr-2 before:inline-block before:size-[3px] before:rounded-full before:bg-current before:align-middle before:opacity-60">
        {now.toLocaleDateString(undefined,{weekday:"long", month:"long", day:"numeric"})}
      </span>}
    </div>}
  </div>;
}

type Props = {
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

export default function Screen({ isPrivate, blocked=0,sources,preferences, showFavorites, siteIcons, picker, inputRef, wallpaperMode, wallpaperColor, wallpaperImage, bookmarks, onNavigate }: Props) {
  const background = wallpaperStyle({wallpaperMode,wallpaperColor,wallpaperImage});

  return (
    <div className="relative grid size-full place-items-center overflow-auto bg-cover bg-center p-6" style={background}>
      <WallpaperShade edgeTexture={preferences.edgeTexture} edgeStrength={preferences.edgeStrength}/>
      <section className="relative z-10 grid has-[form_input[aria-expanded=true]]:[&_footer]:invisible min-h-full w-full max-w-2xl grid-rows-[1fr_auto_1fr_auto] text-center">
        <div className="self-end pb-7">
          {isPrivate?<div className="mx-auto max-w-md rounded-2xl bg-zinc-950/75 px-6 py-5 text-white">
            <svg className="mx-auto mb-3 size-7 text-violet-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m12 2 9 4v5q0 7-9 11-9-4-9-11V6zM8 12l3 3 5-6"/></svg>
            <h1 className="text-xl font-semibold">Private window</h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">Micro won’t save these tabs or visits. Close all private windows to clear cookies. Files you download stay on your device.</p>
          </div>:<Clock {...preferences} />}
        </div>
        <form onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const input = new FormData(form).get("home-search");
          if (typeof input === "string" && input.trim()) onNavigate(input);
        }} className="engine-picker relative z-10 mx-auto flex h-12 w-full max-w-xl focus-within:ring-2 focus-within:ring-indigo-400 items-center gap-3 rounded-2xl border border-white/20 bg-white/90 px-4 shadow-2xl dark:bg-[#202124]/90">
          {picker}
          <AddressInput sources={sources} inputRef={inputRef} placeholder="Search or enter a website" onNavigate={onNavigate}/>
          <kbd className="rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] text-zinc-500 dark:border-white/10">↵</kbd>
        </form>

        {showFavorites && bookmarks.length > 0 && (
          <div className="mx-auto mt-8 grid w-full max-w-xl self-start grid-cols-2 gap-3 sm:grid-cols-4">
            {bookmarks.slice(0, 8).map((bookmark) => {
              let host = "";
              try { host = new URL(bookmark.url).hostname.replace(/^www\./, ""); } catch { /* validated at save */ }
              return <button key={bookmark.url} type="button" onClick={() => onNavigate(bookmark.url)} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/15 bg-white/75 px-3 py-3 text-left text-zinc-900 dark:bg-black/40 dark:text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-white/90 dark:hover:bg-black/55 focus-visible:outline-2 focus-visible:outline-white">
                {siteIcons && <img referrerPolicy="no-referrer" src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`} alt="" className="size-5 shrink-0 rounded-sm" />}
                <span className="truncate text-xs font-medium">{bookmark.title || host}</span>
              </button>;
            })}
          </div>
        )}
        <footer title="Requests blocked today across all spaces" className="row-start-4 mx-auto mt-6 flex items-center gap-2 text-xs font-medium wallpaper-ink">
          <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8 12l3 3 5-6"/></svg>
          Ads &amp; trackers blocked <strong className="tabular-nums">{blocked.toLocaleString()}</strong>
          <span className="text-[11px] opacity-75">today</span>
        </footer>
      </section>
    </div>
  );
}
