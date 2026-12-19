import { useEffect, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon, CloseIcon } from "./Icons";

import { DEFAULT_SETTINGS, SEARCH_LABELS, type BrowserSettings, type SearchEngine, type Theme } from "../../browser/types";
const SEARCH_LOGOS: Record<SearchEngine, string> = {
    duckduckgo: "https://www.google.com/s2/favicons?domain=duckduckgo.com&sz=64",
    google: "https://www.google.com/s2/favicons?domain=google.com&sz=64",
    bing: "https://www.google.com/s2/favicons?domain=bing.com&sz=64",
    brave: "https://www.google.com/s2/favicons?domain=search.brave.com&sz=64",
    startpage: "https://www.google.com/s2/favicons?domain=startpage.com&sz=64",
};

const THEME_LABELS: Record<Theme, string> = {
    light: "Light",
    dark: "Dark",
    system: "System",
};

function Select<T extends string>({
    id,
    value,
    options,
    onChange,
}: {
    id: string;
    value: T;
    options: Array<{ value: T; label: string; icon?: string }>;
    onChange: (value: T) => void;
}) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const current = options.find((option) => option.value === value) ?? options[0];

    useEffect(() => {
        if (!open) return;
        const selected = options.findIndex((option) => option.value === value);
        optionRefs.current[Math.max(selected, 0)]?.focus();
        function onPointerDown(event: MouseEvent) {
            if (!containerRef.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        }
        document.addEventListener("mousedown", onPointerDown);
        return () => document.removeEventListener("mousedown", onPointerDown);
    }, [open]);

    function focusOption(index: number) {
        const count = options.length;
        optionRefs.current[((index % count) + count) % count]?.focus();
    }

    return (
        <div
            ref={containerRef}
            className="relative"
            onBlur={(event) => {
                if (!containerRef.current?.contains(event.relatedTarget as Node)) {
                    setOpen(false);
                }
            }}
            onKeyDown={(event) => {
                if (event.key !== "Escape" || !open) return;
                event.stopPropagation();
                setOpen(false);
                triggerRef.current?.focus();
            }}
        >
            <button
                ref={triggerRef}
                type="button"
                id={id}
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
                onKeyDown={(event) => {
                    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                        event.preventDefault();
                        setOpen(true);
                    }
                }}
                className="flex w-full items-center justify-between rounded-lg bg-zinc-100 px-3 py-2 text-left text-[13px] text-zinc-900 outline-none transition-colors hover:bg-zinc-200 focus-visible:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 dark:focus-visible:bg-zinc-700"
            >
                <span className="flex min-w-0 items-center gap-2">
                    {current.icon && (
                        <img src={current.icon} alt="" className="size-4 shrink-0 object-contain" />
                    )}
                    <span>{current.label}</span>
                </span>
                <ChevronDownIcon
                    className={`size-4 text-zinc-500 transition-transform ${open ? "rotate-180" : ""}`}
                />
            </button>

            {open && (
                <ul
                    role="listbox"
                    aria-labelledby={id}
                    className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg bg-white p-1 shadow-xl dark:bg-zinc-800"
                >
                    {options.map((option, index) => {
                        const selected = option.value === value;
                        return (
                            <li key={option.value}>
                                <button
                                    ref={(element) => {
                                        optionRefs.current[index] = element;
                                    }}
                                    type="button"
                                    role="option"
                                    aria-selected={selected}
                                    onKeyDown={(event) => {
                                        if (event.key === "ArrowDown") {
                                            event.preventDefault();
                                            focusOption(index + 1);
                                        } else if (event.key === "ArrowUp") {
                                            event.preventDefault();
                                            focusOption(index - 1);
                                        } else if (event.key === "Home") {
                                            event.preventDefault();
                                            focusOption(0);
                                        } else if (event.key === "End") {
                                            event.preventDefault();
                                            focusOption(options.length - 1);
                                        }
                                    }}
                                    onClick={() => {
                                        onChange(option.value);
                                        setOpen(false);
                                        triggerRef.current?.focus();
                                    }}
                                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[13px] outline-none transition-colors ${
                                        selected
                                            ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-700 dark:text-zinc-100"
                                            : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:bg-zinc-100 focus-visible:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-100 dark:focus-visible:bg-zinc-700 dark:focus-visible:text-zinc-100"
                                    }`}
                                >
                                    <span className="flex min-w-0 items-center gap-2">
                                        {option.icon && (
                                            <img
                                                src={option.icon}
                                                alt=""
                                                className="size-4 shrink-0 object-contain"
                                            />
                                        )}
                                        <span>{option.label}</span>
                                    </span>
                                    {selected && <CheckIcon className="size-3.5 text-blue-500" />}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

function Toggle({
    checked,
    onChange,
}: {
    checked: boolean;
    onChange: (value: boolean) => void;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            onClick={() => onChange(!checked)}
            className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
                checked ? "bg-blue-500" : "bg-zinc-300 dark:bg-zinc-700"
            }`}
        >
            <span
                className={`absolute top-1 size-4 rounded-full bg-white transition-all ${
                    checked ? "left-5" : "left-1"
                }`}
            />
        </button>
    );
}

type Props = {
    open: boolean;
    settings: BrowserSettings;
    onChange: (settings: BrowserSettings) => void;
    onClose: () => void;
};

export default function Settings({ open, settings, onChange, onClose }: Props) {
    const [mounted, setMounted] = useState(open);
    const [visible, setVisible] = useState(false);
    const [category, setCategory] = useState("General");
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

    useEffect(() => {
        if (open) {
            setMounted(true);
            const frame = requestAnimationFrame(() => setVisible(true));
            return () => cancelAnimationFrame(frame);
        }

        setVisible(false);
        const timer = window.setTimeout(() => setMounted(false), 320);
        return () => window.clearTimeout(timer);
    }, [open]);

    if (!mounted) return null;

    return (
        <div
            className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-opacity duration-200 motion-reduce:transition-none ${visible ? "opacity-100" : "opacity-0"} ${open ? "" : "pointer-events-none"}`}
        >
            <div
                className="absolute inset-0 bg-black/40 transition-opacity duration-200 dark:bg-black/50 motion-reduce:transition-none"
                onClick={onClose}
            />
            <aside
                aria-label="Settings"
                aria-hidden={!open}
                className={`relative flex h-[min(42rem,88vh)] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-2xl transition-transform duration-200 ease-out dark:border-white/10 dark:bg-[#202124] dark:text-zinc-100 motion-reduce:transition-none ${visible ? "scale-100" : "scale-[0.98]"}`}
            >
                <div className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 px-6 dark:border-white/10">
                    <div><h2 className="text-[15px] font-semibold">Settings</h2><p className="text-[11px] text-zinc-500">Micro preferences</p></div>
                    <button
                        type="button"
                        aria-label="Close settings"
                        onClick={onClose}
                        className="grid size-8 place-items-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                        <CloseIcon className="size-4" />
                    </button>
                </div>

                <div className="flex min-h-0 flex-1">
                <nav aria-label="Settings categories" className="w-48 shrink-0 space-y-1 border-r border-zinc-200 p-3 dark:border-white/10">
                    {["General", "Appearance", "Tabs", "Bookmarks", "Search", "Privacy", "About Micro"].map((item) => <button key={item} onClick={() => setCategory(item)} className={`w-full rounded-md px-3 py-2 text-left text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500 ${category === item ? "bg-zinc-100 font-medium text-zinc-900 dark:bg-white/10 dark:text-white" : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/5"}`}>{item}</button>)}
                </nav>
                <div className="min-w-0 flex-1 space-y-7 overflow-y-auto px-7 py-6">
                    <div><h3 className="text-lg font-semibold">{category}</h3><p className="mt-1 text-xs text-zinc-500">Configure Micro {category.toLowerCase()} preferences.</p></div>
                    {category === "General" && <section className="flex items-center justify-between gap-5 border-t border-zinc-200 pt-5 dark:border-white/10"><div><p className="text-[13px] font-medium">Focus address bar on new tab</p><p className="mt-1 text-xs text-zinc-500">Place the cursor in the address field when a new tab opens.</p></div><Toggle checked={settings.focusAddressOnNewTab} onChange={(focusAddressOnNewTab) => onChange({ ...settings, focusAddressOnNewTab })} /></section>}
                    {category === "Appearance" && <section className="max-w-sm space-y-2"><label htmlFor="theme" className="block text-[12px] text-zinc-500">Theme</label><Select id="theme" value={settings.theme} options={(Object.keys(THEME_LABELS) as Theme[]).map((theme) => ({ value: theme, label: THEME_LABELS[theme] }))} onChange={(theme) => onChange({ ...settings, theme })} /></section>}
                    {category === "Appearance" && <section className="max-w-lg space-y-4 border-t border-zinc-200 pt-5 dark:border-white/10">
                        <div><h4 className="text-sm font-medium">New-tab wallpaper</h4><p className="mt-1 text-xs text-zinc-500">Choose a solid color or an image stored on this device.</p></div>
                        <div className="flex gap-2" role="group" aria-label="Wallpaper type">
                            {[{ mode: "color" as const, label: "Solid color" }, { mode: "image" as const, label: "Image" }].map(({ mode, label }) => <button key={mode} type="button" aria-pressed={settings.wallpaperMode === mode} onClick={() => onChange({ ...settings, wallpaperMode: mode })} className={`rounded-md border px-3 py-2 text-xs focus-visible:outline-2 focus-visible:outline-indigo-500 ${settings.wallpaperMode === mode ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-200" : "border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/5"}`}>{label}</button>)}
                        </div>
                        {settings.wallpaperMode === "color" ? <label className="flex items-center gap-3 text-xs text-zinc-500">Background color<input aria-label="New-tab background color" type="color" value={settings.wallpaperColor} onChange={(event) => onChange({ ...settings, wallpaperColor: event.target.value })} className="size-9 cursor-pointer rounded border-0 bg-transparent" /></label> : <div className="space-y-2"><label className="inline-flex cursor-pointer rounded-md border border-zinc-200 px-3 py-2 text-xs text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/5">Choose image<input type="file" accept="image/*" className="sr-only" onChange={(event) => void selectWallpaper(event.target.files?.[0])} /></label>{settings.wallpaperImage && <img src={settings.wallpaperImage} alt="Wallpaper preview" className="h-28 w-full rounded-md border border-zinc-200 object-cover dark:border-white/10" />}{wallpaperError && <p role="alert" className="text-xs text-red-500">{wallpaperError}</p>}</div>}
                    </section>}
                    {category === "Tabs" && (
                      <label className="flex items-center justify-between text-sm">
                        Tab layout
                        <select className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-white/20 dark:bg-zinc-800"
                          value={settings.tabLayout}
                          onChange={(event) => onChange({ ...settings, tabLayout: event.target.value as BrowserSettings["tabLayout"] })}>
                          <option value="expanded">Vertical</option>
                          <option value="compact">Icons only</option>
                          <option value="horizontal">Horizontal</option>
                        </select>
                      </label>
                    )}
                    {category === "Tabs" && <section className="flex items-center justify-between gap-5 border-t border-zinc-200 pt-5 dark:border-white/10"><div><p className="text-[13px] font-medium">Open links in new tab</p><p className="mt-1 text-xs text-zinc-500">Open links requested by websites in a separate tab.</p></div><Toggle checked={settings.openLinksInNewTab} onChange={(openLinksInNewTab) => onChange({ ...settings, openLinksInNewTab })} /></section>}
                    {category === "Bookmarks" && <section className="space-y-2 border-t border-zinc-200 pt-5 dark:border-white/10">
                        {settings.bookmarks.length === 0 ? <p className="text-sm text-zinc-500">Bookmarks you add from the address bar will appear here.</p> : settings.bookmarks.map((bookmark) => <div key={bookmark.url} className="flex items-center justify-between gap-4 rounded-lg px-3 py-2 hover:bg-zinc-50 dark:hover:bg-white/5"><div className="min-w-0"><p className="truncate text-sm font-medium">{bookmark.title}</p><p className="truncate text-xs text-zinc-500">{bookmark.url}</p></div><button type="button" aria-label={`Remove ${bookmark.title}`} onClick={() => onChange({ ...settings, bookmarks: settings.bookmarks.filter((item) => item.url !== bookmark.url) })} className="rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-700">Remove</button></div>)}
                    </section>}
                    {category === "Privacy" && <p className="max-w-lg text-sm leading-6 text-zinc-500">Micro does not currently provide configurable privacy controls.</p>}
                    {category === "About Micro" && <div className="space-y-2"><p className="text-sm font-medium">Micro Browser</p><p className="text-xs text-zinc-500">A minimal desktop browser.</p><p className="text-xs text-zinc-500">Version 0.1.0</p></div>}

                    {category === "Search" && <section className="max-w-sm space-y-2">
                        <label
                            htmlFor="search-engine"
                            className="block text-[12px] text-zinc-500"
                        >
                            Search engine
                        </label>
                        <Select
                            id="search-engine"
                            value={settings.searchEngine}
                            options={(Object.keys(SEARCH_LABELS) as SearchEngine[]).map(
                                (engine) => ({
                                    value: engine,
                                    label: SEARCH_LABELS[engine],
                                    icon: SEARCH_LOGOS[engine],
                                }),
                            )}
                            onChange={(searchEngine) =>
                                onChange({ ...settings, searchEngine })
                            }
                        />
                    </section>}

                    <div className="border-t border-zinc-200 pt-5 dark:border-white/10">
                    <button
                        className="mt-8 rounded-md border border-zinc-200 px-3 py-2 text-xs text-zinc-600 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/5"
                        type="button"
                        onClick={() => onChange(DEFAULT_SETTINGS)}
                    >
                        Reset to defaults
                    </button>
                    </div>
                </div>
                </div>
            </aside>
        </div>
    );
}
