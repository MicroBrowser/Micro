import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listen } from "@tauri-apps/api/event";
import Tabs, { type Tab } from "./components/Tabs.tsx";
import Screen from "./components/Screen.tsx";
import Settings, {
    DEFAULT_SETTINGS,
    SEARCH_URLS,
    type BrowserSettings,
    type Theme,
} from "./components/Settings.tsx";
import { ArrowLeftIcon, ArrowRightIcon, GlobeIcon, LockIcon, ReloadIcon, SettingsIcon } from "./components/Icons.tsx";

const NEW_TAB: Tab = { id: 1, title: "New Tab", url: "" };
const SETTINGS_KEY = "mordo-settings";

function loadSettings(): BrowserSettings {
    try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (!raw) return DEFAULT_SETTINGS;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return DEFAULT_SETTINGS;
        const themes: Theme[] = ["light", "dark", "system"];
        return {
            searchEngine:
                parsed.searchEngine in SEARCH_URLS
                    ? parsed.searchEngine
                    : DEFAULT_SETTINGS.searchEngine,
            theme: themes.includes(parsed.theme) ? parsed.theme : DEFAULT_SETTINGS.theme,
            focusAddressOnNewTab:
                typeof parsed.focusAddressOnNewTab === "boolean"
                    ? parsed.focusAddressOnNewTab
                    : DEFAULT_SETTINGS.focusAddressOnNewTab,
            openLinksInNewTab:
                typeof parsed.openLinksInNewTab === "boolean"
                    ? parsed.openLinksInNewTab
                    : DEFAULT_SETTINGS.openLinksInNewTab,
            wallpaperMode: parsed.wallpaperMode === "image" ? "image" : "color",
            wallpaperColor: /^#[0-9a-f]{6}$/i.test(parsed.wallpaperColor)
                ? parsed.wallpaperColor
                : DEFAULT_SETTINGS.wallpaperColor,
            wallpaperImage:
                typeof parsed.wallpaperImage === "string" && parsed.wallpaperImage.startsWith("data:image/")
                    ? parsed.wallpaperImage
                    : DEFAULT_SETTINGS.wallpaperImage,
        };
    } catch {
        return DEFAULT_SETTINGS;
    }
}

function titleFor(url: string) {
    try {
        return new URL(url).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
}

function resolveInput(input: string, searchEngine: BrowserSettings["searchEngine"]) {
    const trimmed = input.trim();
    if (/^[a-z][\w+.-]*:\/\//i.test(trimmed)) return trimmed;
    if (
        !/\s/.test(trimmed) &&
        (/^localhost(:\d+)?(\/.*)?$/i.test(trimmed) ||
            /^[^/]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(trimmed) ||
            /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/.test(trimmed))
    ) {
        return `https://${trimmed}`;
    }
    return `${SEARCH_URLS[searchEngine]}${encodeURIComponent(trimmed)}`;
}

function initialResolvedTheme(theme: Theme): "light" | "dark" {
    if (theme === "system") {
        return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return theme;
}

export default function App() {
    const nextId = useRef(2);
    const addressRef = useRef<HTMLInputElement>(null);
    const [tabs, setTabs] = useState<Tab[]>([NEW_TAB]);
    const [activeId, setActiveId] = useState(NEW_TAB.id);
    const [address, setAddress] = useState("");
    const [settings, setSettings] = useState<BrowserSettings>(loadSettings);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">(() =>
        initialResolvedTheme(settings.theme),
    );

    const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];

    useEffect(() => {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    }, [settings]);

    useLayoutEffect(() => {
        const media = window.matchMedia("(prefers-color-scheme: dark)");
        const apply = () => {
            const resolved =
                settings.theme === "system"
                    ? media.matches
                        ? "dark"
                        : "light"
                    : settings.theme;
            setResolvedTheme(resolved);
            document.documentElement.classList.toggle("dark", resolved === "dark");
            document.documentElement.style.colorScheme = resolved;
        };
        apply();
        if (settings.theme === "system") {
            media.addEventListener("change", apply);
            return () => media.removeEventListener("change", apply);
        }
    }, [settings.theme]);

    useEffect(() => {
        invoke("set_webview_background", { dark: resolvedTheme === "dark" }).catch(
            console.error,
        );
    }, [resolvedTheme]);

    const focusSearch = useCallback(() => {
        addressRef.current?.focus();
        addressRef.current?.select();
    }, []);

    const loadPage = useCallback(
        (id: number, url: string) => {
            invoke("load_page", { id, url, dark: resolvedTheme === "dark" }).catch(
                console.error,
            );
        },
        [resolvedTheme],
    );

    const addTab = useCallback(() => {
        const tab: Tab = { id: nextId.current++, title: "New Tab", url: "" };
        setTabs((prev) => [...prev, tab]);
        setActiveId(tab.id);
    }, []);

    useEffect(() => {
        setAddress(active.url);
    }, [activeId, active.url]);

    useEffect(() => {
        if (active.url || !settings.focusAddressOnNewTab || settingsOpen) return;
        const frame = requestAnimationFrame(focusSearch);
        return () => cancelAnimationFrame(frame);
    }, [activeId, active.url, focusSearch, settings.focusAddressOnNewTab, settingsOpen]);

    useEffect(() => {
        if (settingsOpen) {
            invoke("hide_webviews").catch(console.error);
        } else {
            invoke("activate_tab", { id: activeId }).catch(console.error);
        }
    }, [activeId, settingsOpen]);

    useEffect(() => {
        if (!settingsOpen) return;
        function onEscape(event: KeyboardEvent) {
            if (event.key === "Escape") setSettingsOpen(false);
        }
        window.addEventListener("keydown", onEscape);
        return () => window.removeEventListener("keydown", onEscape);
    }, [settingsOpen]);

    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            if (settingsOpen) return;
            if (
                (event.ctrlKey || event.metaKey) &&
                !event.altKey &&
                event.key.toLowerCase() === "n"
            ) {
                event.preventDefault();
                addTab();
                return;
            }
            if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey) {
                const target = event.target as HTMLElement | null;
                const tag = target?.tagName;
                const editable =
                    tag === "INPUT" ||
                    tag === "TEXTAREA" ||
                    tag === "SELECT" ||
                    target?.isContentEditable;
                if (!editable) {
                    event.preventDefault();
                    focusSearch();
                }
            }
        }
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [addTab, focusSearch, settingsOpen]);

    useEffect(() => {
        const cleanups: Array<() => void> = [];

        listen<{ id: number; url: string }>("tab-navigated", (event) => {
            const { id, url } = event.payload;
            setTabs((prev) =>
                prev.map((tab) =>
                    tab.id === id ? { ...tab, url, title: titleFor(url) } : tab,
                ),
            );
        }).then((unlisten) => cleanups.push(unlisten));

        listen<{ id: number; title: string }>("tab-title", (event) => {
            const { id, title } = event.payload;
            if (!title) return;
            setTabs((prev) =>
                prev.map((tab) => (tab.id === id ? { ...tab, title } : tab)),
            );
        }).then((unlisten) => cleanups.push(unlisten));

        listen<{ url: string }>("tab-open-request", (event) => {
            const { url } = event.payload;
            if (!settings.openLinksInNewTab) {
                setTabs((prev) =>
                    prev.map((tab) =>
                        tab.id === activeId ? { ...tab, title: titleFor(url), url } : tab,
                    ),
                );
                loadPage(activeId, url);
                return;
            }
            const tab: Tab = {
                id: nextId.current++,
                title: titleFor(url),
                url,
            };
            setTabs((prev) => [...prev, tab]);
            setActiveId(tab.id);
            loadPage(tab.id, url);
        }).then((unlisten) => cleanups.push(unlisten));

        listen("shortcut-new-tab", addTab).then((unlisten) => cleanups.push(unlisten));
        listen("shortcut-focus-search", focusSearch).then((unlisten) =>
            cleanups.push(unlisten),
        );

        return () => cleanups.forEach((unlisten) => unlisten());
    }, [loadPage, addTab, focusSearch, settings.openLinksInNewTab, activeId]);

    function selectTab(id: number) {
        setActiveId(id);
    }

    function reorderTabs(sourceId: number, targetId: number) {
        setTabs((current) => {
            const sourceIndex = current.findIndex((tab) => tab.id === sourceId);
            const targetIndex = current.findIndex((tab) => tab.id === targetId);
            if (sourceIndex < 0 || targetIndex < 0) return current;
            const reordered = [...current];
            const [moved] = reordered.splice(sourceIndex, 1);
            reordered.splice(targetIndex, 0, moved);
            return reordered;
        });
    }

    function closeTab(id: number) {
        invoke("close_webview", { id }).catch(console.error);
        const remaining = tabs.filter((tab) => tab.id !== id);
        if (remaining.length === 0) {
            const fresh: Tab = { id: nextId.current++, title: "New Tab", url: "" };
            setActiveId(fresh.id);
            setTabs([fresh]);
            return;
        }
        if (id === activeId) {
            const index = tabs.findIndex((tab) => tab.id === id);
            setActiveId(remaining[Math.min(index, remaining.length - 1)].id);
        }
        setTabs(remaining);
    }

    function navigate(raw: string) {
        const input = raw.trim();
        if (!input) return;
        const url = resolveInput(input, settings.searchEngine);
        const title = titleFor(url);
        const id = activeId;
        setTabs((prev) =>
            prev.map((tab) => (tab.id === id ? { ...tab, title, url } : tab)),
        );
        loadPage(id, url);
    }

    function goHistory(delta: -1 | 1) {
        if (!active.url) return;
        invoke("webview_history", { id: activeId, delta }).catch(console.error);
    }

    function reload() {
        if (!active.url) return;
        invoke("reload_page", { id: activeId }).catch(console.error);
    }

    return (
        <div className="flex h-screen flex-col overflow-hidden bg-zinc-100 text-zinc-900 dark:bg-[#1f1f22] dark:text-zinc-100">
            <div className="flex h-10 shrink-0 items-center bg-zinc-100 dark:bg-[#202124]" data-tauri-drag-region>
            <Tabs
                tabs={tabs}
                activeId={activeId}
                onSelect={selectTab}
                onClose={closeTab}
                onAdd={addTab}
                onReorder={reorderTabs}
            />
            <div className="flex h-10 shrink-0" data-tauri-drag-region>
                <button aria-label="Minimize" onClick={() => getCurrentWindow().minimize()} className="w-11 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800">−</button>
                <button aria-label="Maximize" onClick={() => getCurrentWindow().toggleMaximize()} className="w-11 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800">□</button>
                <button aria-label="Close window" onClick={() => getCurrentWindow().close()} className="w-11 text-zinc-500 hover:bg-red-600 hover:text-white">×</button>
            </div>
            </div>

            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    navigate(address);
                }}
                className="flex h-10 shrink-0 items-center gap-2 rounded-tl-[10px] bg-zinc-200 px-2 dark:bg-[#303034]"
            >
                <div className="flex shrink-0 items-center gap-1">
                    <button
                        type="button"
                        aria-label="Back"
                        disabled={!active.url}
                        onClick={() => goHistory(-1)}
                            title="Back"
                            className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-500 transition-colors duration-150 hover:bg-zinc-200 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:pointer-events-none disabled:text-zinc-400 dark:text-[#b8b8bd] dark:hover:bg-zinc-800 dark:hover:text-white dark:disabled:text-zinc-700"
                    >
                        <ArrowLeftIcon className="size-4" />
                    </button>
                    <button
                        type="button"
                        aria-label="Forward"
                        disabled={!active.url}
                        onClick={() => goHistory(1)}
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
                            ref={addressRef}
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            placeholder={`Search ${settings.searchEngine === "brave" ? "Brave" : settings.searchEngine === "duckduckgo" ? "DuckDuckGo" : settings.searchEngine === "google" ? "Google" : settings.searchEngine === "bing" ? "Bing" : "Startpage"} or type a URL`}
                            aria-label="Address bar"
                            className="h-9 w-full rounded-[10px] border border-transparent bg-zinc-100 pr-10 pl-9 text-[15px] font-medium text-zinc-900 placeholder:font-normal placeholder:text-zinc-500 outline-none transition-colors duration-150 focus:bg-white dark:bg-[#1f1f21] dark:text-zinc-100 dark:placeholder:text-zinc-300 dark:focus:bg-[#1f1f21]"
                        />
                        <button
                            type="button"
                            aria-label="Reload"
                            disabled={!active.url}
                            onClick={reload}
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
                        onClick={() => setSettingsOpen(true)}
                        className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                        <SettingsIcon className="size-4" />
                    </button>
                </div>
            </form>

            <main className="min-h-0 flex-1 bg-zinc-200 p-[6px] dark:bg-[#303034]">
                <div className="size-full overflow-hidden rounded-[8px] border border-zinc-300 bg-white dark:border-[#49494d] dark:bg-[#111113]">
                    {!active.url && <Screen wallpaperMode={settings.wallpaperMode} wallpaperColor={settings.wallpaperColor} wallpaperImage={settings.wallpaperImage} />}
                </div>
            </main>

            <Settings
                open={settingsOpen}
                settings={settings}
                onChange={setSettings}
                onClose={() => {
                    setSettingsOpen(false);
                    if (!active.url) requestAnimationFrame(focusSearch);
                }}
            />
        </div>
    );
}
