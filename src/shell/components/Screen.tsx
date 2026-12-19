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
  return <div className="text-white drop-shadow-lg">
    {wordmark && <h1 className="mb-2 text-[clamp(3rem,8vw,6rem)] font-semibold leading-none tracking-[-0.065em]">Micro</h1>}
    {greeting && <p className="mb-3 text-lg font-medium">Good {now.getHours()<12?"morning":now.getHours()<18?"afternoon":"evening"}</p>}
    {showTime && <time className={"block leading-none tracking-tight tabular-nums " +
      (wordmark?"text-3xl ":"text-[clamp(3rem,7vw,6rem)] ") +
      (clockStyle === "classic" ? "font-serif" : "font-light")}>
      {now.toLocaleTimeString(undefined, {hour:"2-digit", minute:"2-digit", hour12: clock === "system" ? undefined : clock === "12"})}
    </time>}
    {showTime && showDate && <div className="mt-3 text-sm font-medium tracking-wide">{now.toLocaleDateString(undefined,
      {weekday:"long", month:"long", day:"numeric"})}</div>}
  </div>;
}

type Props = {
  preferences: BrowserSettings;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  siteIcons: boolean;
  showFavorites: boolean;
  picker: React.ReactNode;
  wallpaperMode: WallpaperMode;
  wallpaperColor: string;
  wallpaperImage: string;
  bookmarks: Bookmark[];
  onNavigate: (url: string) => void;
};

export default function Screen({ preferences, showFavorites, siteIcons, picker, inputRef, wallpaperMode, wallpaperColor, wallpaperImage, bookmarks, onNavigate }: Props) {
  const background = wallpaperMode === "image" && wallpaperImage
    ? { backgroundImage: `url(${wallpaperImage})` }
    : wallpaperMode !== "color"
      ? { backgroundImage: "url('/lake.jpg')" }
      : { backgroundColor: wallpaperColor };

  return (
    <div className="relative grid size-full place-items-center overflow-auto bg-cover bg-center p-6" style={background}>
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/25 to-black/40" />
      <section className="relative z-10 grid min-h-full w-full max-w-2xl grid-rows-[1fr_auto_1fr] text-center">
        <div className="self-end pb-7">
          <Clock {...preferences} />
        </div>
        <form onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const input = new FormData(form).get("home-search");
          if (typeof input === "string" && input.trim()) onNavigate(input);
        }} className="engine-picker mx-auto flex h-12 w-full max-w-xl focus-within:ring-2 focus-within:ring-indigo-400 items-center gap-3 rounded-2xl border border-white/20 bg-white/90 px-4 shadow-2xl backdrop-blur-xl dark:bg-[#202124]/90">
          {picker}
          <input ref={inputRef} name="home-search" aria-label="Search from new tab" placeholder="Search or enter a website" className="min-w-0 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-500 dark:text-white" />
          <kbd className="rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] text-zinc-500 dark:border-white/10">↵</kbd>
        </form>

        {showFavorites && (bookmarks.length > 0 ? (
          <div className="mx-auto mt-8 grid w-full max-w-xl self-start grid-cols-2 gap-3 sm:grid-cols-4">
            {bookmarks.slice(0, 8).map((bookmark) => {
              let host = "";
              try { host = new URL(bookmark.url).hostname.replace(/^www\./, ""); } catch { /* validated at save */ }
              return <button key={bookmark.url} type="button" onClick={() => onNavigate(bookmark.url)} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/15 bg-black/25 px-3 py-3 text-left text-white shadow-lg backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-black/35 focus-visible:outline-2 focus-visible:outline-white">
                {siteIcons && <img src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`} alt="" className="size-5 shrink-0 rounded-sm" />}
                <span className="truncate text-xs font-medium">{bookmark.title || host}</span>
              </button>;
            })}
          </div>
        ) : (
          <p className="mt-8 text-xs text-white/70 drop-shadow">Bookmark a page to find it here.</p>
        ))}
      </section>
    </div>
  );
}
