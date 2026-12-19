import { useState } from "react";
import { DEFAULT_SETTINGS, SEARCH_LABELS, type BrowserSettings, type SearchEngine } from "../../browser/types";

type Props = {
  settings: BrowserSettings;
  onChange: (settings: BrowserSettings) => void;
  onNavigate: (url: string) => void;
};

const sections = ["General", "Appearance", "Tabs", "Bookmarks", "Shortcuts"] as const;
const field = "rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-zinc-800";
const row = "flex flex-wrap items-center justify-between gap-3 border-b border-black/10 py-5 text-sm dark:border-white/10";

export default function Settings({ settings, onChange, onNavigate }: Props) {
    const [category, setCategory] = useState<typeof sections[number]>("General");
    const [filter, setFilter] = useState("");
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


    return (
      <div className="h-full overflow-y-auto @container">
        <div className="mx-auto max-w-4xl px-5 py-8 @xl:px-10">
          <h1 className="mb-7 flex items-center gap-3 text-2xl font-semibold tracking-tight">
            <img src="/micro-logo.png" alt="" className="size-8 rounded-lg" />Settings
          </h1>
          <div className="flex flex-col gap-6 @2xl:flex-row @2xl:gap-12">
            <nav aria-label="Settings categories" className="flex shrink-0 flex-wrap gap-1 self-start @2xl:w-40 @2xl:flex-col">
              {sections.map((name) => (
                <button key={name} aria-current={category === name ? "page" : undefined} onClick={() => setCategory(name)}
                  className="rounded-lg px-3 py-2 text-left text-sm hover:bg-black/5 aria-[current=page]:bg-indigo-500/10 aria-[current=page]:text-indigo-700 dark:hover:bg-white/5 dark:aria-[current=page]:text-indigo-300">
                  {name}
                </button>
              ))}
            </nav>
            <section className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold">{category}</h2>
              {category === "General" && <>
                <label className={row}>Default search engine
                  <select className={field} value={settings.searchEngine} onChange={(e) => update({searchEngine: e.target.value as SearchEngine})}>
                    {Object.entries(SEARCH_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className={row}>Focus the address bar on new tabs
                  <input type="checkbox" checked={settings.focusAddressOnNewTab} onChange={(e) => update({focusAddressOnNewTab: e.target.checked})} />
                </label>
                <button className="mt-8 text-sm text-indigo-600 dark:text-indigo-300"
                  onClick={() => onChange({ ...DEFAULT_SETTINGS, bookmarks: settings.bookmarks, wallpaperImage: settings.wallpaperImage })}>
                  Reset preferences and keep bookmarks and wallpaper image
                </button>
              </>}
              {category === "Appearance" && <>
                <label className={row}>Theme
                  <select className={field} value={settings.theme} onChange={(e) => update({theme: e.target.value as BrowserSettings["theme"]})}>
                    <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
                  </select>
                </label>
                <label className={row}>New tab background
                  <select className={field} value={settings.wallpaperMode} onChange={(e) => update({wallpaperMode: e.target.value as BrowserSettings["wallpaperMode"]})}>
                    <option value="color">Solid color</option><option value="image">Image</option>
                  </select>
                </label>
                {settings.wallpaperMode === "color" ? <label className={row}>Background color
                  <input type="color" value={settings.wallpaperColor} onChange={(e) => update({wallpaperColor: e.target.value})} />
                </label> : <>
                  <label className={row}>Choose wallpaper
                    <input className="max-w-full" type="file" accept="image/*" onChange={(e) => void selectWallpaper(e.target.files?.[0])} />
                  </label>
                  {wallpaperError && <p role="alert">{wallpaperError}</p>}
                  <img alt="Wallpaper preview" src={settings.wallpaperImage || "/new-tab-background.png"} className="mt-4 h-36 w-full rounded-xl object-cover" />
                </>}
              </>}
              {category === "Tabs" && <>
                <label className={row}>Tab layout
                  <select className={field} value={settings.tabLayout} onChange={(e) => update({tabLayout: e.target.value as BrowserSettings["tabLayout"]})}>
                    <option value="horizontal">Horizontal</option><option value="expanded">Vertical</option><option value="compact">Vertical · Auto-hide</option>
                  </select>
                </label>
                <label className={row}>Open pop-up links in a new tab
                  <input type="checkbox" checked={settings.openLinksInNewTab} onChange={(e) => update({openLinksInNewTab: e.target.checked})} />
                </label>
              </>}
              {category === "Bookmarks" && <>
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
              </>}
              {category === "Shortcuts" && [["New tab","Ctrl+T"],["Close tab","Ctrl+W"],["Next tab","Ctrl+Tab"],["Previous tab","Ctrl+Shift+Tab"],["Address bar","Ctrl+L"],["Find in page","Ctrl+F"],["Reload","Ctrl+R"]].map(([name, keys]) =>
                <div key={name} className={row}>{name}<kbd className={field}>{keys}</kbd></div>)}
            </section>
          </div>
        </div>
      </div>
    );
}
