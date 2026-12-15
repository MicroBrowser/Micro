import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import Tabs, { type Tab } from "./components/Tabs.tsx";
import Screen from "./components/Screen.tsx";
import { ArrowLeftIcon, ArrowRightIcon, GlobeIcon, LockIcon, ReloadIcon } from "./components/Icons.tsx";

const NEW_TAB: Tab = { id: 1, title: "New Tab", url: "" };

function titleFor(url: string) {
    try {
        return new URL(url).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
}

function resolveInput(input: string) {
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
    return `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
}

export default function App() {
    const nextId = useRef(2);
    const addressRef = useRef<HTMLInputElement>(null);
    const [tabs, setTabs] = useState<Tab[]>([NEW_TAB]);
    const [activeId, setActiveId] = useState(NEW_TAB.id);
    const [address, setAddress] = useState("");

    const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];

    const focusSearch = useCallback(() => {
        addressRef.current?.focus();
        addressRef.current?.select();
    }, []);

    const loadPage = useCallback((id: number, url: string) => {
        invoke("load_page", { id, url }).catch(console.error);
    }, []);

    const addTab = useCallback(() => {
        const tab: Tab = { id: nextId.current++, title: "New Tab", url: "" };
        setTabs((prev) => [...prev, tab]);
        setActiveId(tab.id);
    }, []);

    useEffect(() => {
        setAddress(active.url);
    }, [activeId, active.url]);

    useEffect(() => {
        if (active.url) return;
        const frame = requestAnimationFrame(focusSearch);
        return () => cancelAnimationFrame(frame);
    }, [activeId, active.url, focusSearch]);

    useEffect(() => {
        invoke("activate_tab", { id: activeId }).catch(console.error);
    }, [activeId]);

    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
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
    }, [addTab, focusSearch]);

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
    }, [loadPage, addTab, focusSearch]);

    function selectTab(id: number) {
        setActiveId(id);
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
        const url = resolveInput(input);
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
        <div className="flex h-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
            <Tabs
                tabs={tabs}
                activeId={activeId}
                onSelect={selectTab}
                onClose={closeTab}
                onAdd={addTab}
            />

            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    navigate(address);
                }}
                className="flex h-12 shrink-0 items-center gap-2 bg-zinc-950 px-3"
            >
                <div className="flex shrink-0 items-center gap-1">
                    <button
                        type="button"
                        aria-label="Back"
                        disabled={!active.url}
                        onClick={() => goHistory(-1)}
                        className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:pointer-events-none disabled:text-zinc-700"
                    >
                        <ArrowLeftIcon className="size-4" />
                    </button>
                    <button
                        type="button"
                        aria-label="Forward"
                        disabled={!active.url}
                        onClick={() => goHistory(1)}
                        className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:pointer-events-none disabled:text-zinc-700"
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
                            placeholder="Search or enter address"
                            aria-label="Address bar"
                            className="h-9 w-full rounded-full bg-zinc-900 pr-10 pl-9 text-[13px] text-zinc-100 placeholder:text-zinc-500 outline-none transition-colors focus:bg-zinc-800"
                        />
                        <button
                            type="button"
                            aria-label="Reload"
                            disabled={!active.url}
                            onClick={reload}
                            className="absolute top-1/2 right-1 grid size-7 -translate-y-1/2 place-items-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-700 hover:text-zinc-100 disabled:pointer-events-none disabled:text-zinc-700"
                        >
                            <ReloadIcon className="size-3.5" />
                        </button>
                    </div>
                </div>
            </form>

            <main className="min-h-0 flex-1">
                <div className="size-full overflow-hidden">
                    {!active.url && <Screen />}
                </div>
            </main>
        </div>
    );
}
