import type { Bookmark } from "../../browser/types";

type Props = {
  inputRef: React.RefObject<HTMLInputElement | null>;
  wallpaperMode: "color" | "image";
  wallpaperColor: string;
  wallpaperImage: string;
  bookmarks: Bookmark[];
  onNavigate: (url: string) => void;
};

export default function Screen({ inputRef, wallpaperMode, wallpaperColor, wallpaperImage, bookmarks, onNavigate }: Props) {
  const background = wallpaperMode === "image" && wallpaperImage
    ? { backgroundImage: `url(${wallpaperImage})` }
    : wallpaperMode === "image"
      ? { backgroundImage: "url('/new-tab-background.png')" }
      : { backgroundColor: wallpaperColor };

  return (
    <div className="relative grid size-full place-items-center overflow-auto bg-cover bg-center p-6" style={background}>
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/20" />
      <section className="relative z-10 grid min-h-full w-full max-w-2xl grid-rows-[1fr_auto_1fr] text-center">
        <div className="self-end pb-7">
        <img src="/micro-logo.png" alt="" className="mx-auto size-[4.5rem] rounded-[22px] shadow-xl ring-1 ring-white/20" />
        <h1 className="mt-5 text-3xl font-semibold tracking-tight text-white drop-shadow-md">A little room to think.</h1>
        <p className="mt-2 text-sm text-white/80 drop-shadow">Search the web or jump back into a favorite.</p>
        </div>
        <form onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const input = new FormData(form).get("home-search");
          if (typeof input === "string" && input.trim()) onNavigate(input);
        }} className="mx-auto flex h-12 w-full max-w-xl focus-within:ring-2 focus-within:ring-indigo-400 items-center gap-3 rounded-2xl border border-white/20 bg-white/90 px-4 shadow-2xl backdrop-blur-xl dark:bg-[#202124]/90">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5 shrink-0 text-zinc-500" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>
          <input ref={inputRef} name="home-search" aria-label="Search from new tab" placeholder="Search or enter a website" className="min-w-0 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-500 dark:text-white" />
          <kbd className="rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] text-zinc-500 dark:border-white/10">↵</kbd>
        </form>

        {bookmarks.length > 0 ? (
          <div className="mx-auto mt-8 grid w-full max-w-xl self-start grid-cols-2 gap-3 sm:grid-cols-4">
            {bookmarks.slice(0, 8).map((bookmark) => {
              let host = "";
              try { host = new URL(bookmark.url).hostname.replace(/^www\./, ""); } catch { /* validated at save */ }
              return <button key={bookmark.url} type="button" onClick={() => onNavigate(bookmark.url)} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/15 bg-black/25 px-3 py-3 text-left text-white shadow-lg backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-black/35 focus-visible:outline-2 focus-visible:outline-white">
                <img src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`} alt="" className="size-5 shrink-0 rounded-sm" />
                <span className="truncate text-xs font-medium">{bookmark.title || host}</span>
              </button>;
            })}
          </div>
        ) : (
          <p className="mt-8 text-xs text-white/70 drop-shadow">Tip: use the bookmark icon to save a page here.</p>
        )}
      </section>
    </div>
  );
}
