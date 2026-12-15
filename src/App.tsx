import { useEffect, useRef, useState } from "react";
import Tabs, { type Tab } from "./components/Tabs.tsx";
import Screen from "./components/Screen.tsx";
import { ArrowLeftIcon, ArrowRightIcon, GlobeIcon, ReloadIcon } from "./components/Icons.tsx";

const NEW_TAB: Tab = { id: 1, title: "New Tab", url: "", history: [], historyIndex: -1 };

function titleFor(url: string) {
    try {
        return new URL(url).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
}

export default function App() {
    const nextId = useRef(2);
    const [tabs, setTabs] = useState<Tab[]>([NEW_TAB]);
    const [activeId, setActiveId] = useState(NEW_TAB.id);
    const [address, setAddress] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
    const canBack = active.historyIndex > 0;
    const canForward = active.historyIndex < active.history.length - 1;

    useEffect(() => {
        setAddress(active.url);
    }, [activeId, active.url]);

    function addTab() {
        const tab: Tab = { id: nextId.current++, title: "New Tab", url: "", history: [], historyIndex: -1 };
        setTabs((prev) => [...prev, tab]);
        setActiveId(tab.id);
    }

    function closeTab(id: number) {
        setTabs((prev) => {
            const remaining = prev.filter((tab) => tab.id !== id);
            if (remaining.length === 0) {
                const fresh: Tab = { id: nextId.current++, title: "New Tab", url: "", history: [], historyIndex: -1 };
                setActiveId(fresh.id);
                return [fresh];
            }
            if (id === activeId) {
                const index = prev.findIndex((tab) => tab.id === id);
                setActiveId(remaining[Math.min(index, remaining.length - 1)].id);
            }
            return remaining;
        });
    }

    function navigate(raw: string) {
        const input = raw.trim();
        if (!input) return;
        const url = /^[a-z][\w+.-]*:\/\//i.test(input) ? input : `https://${input}`;

        setTabs((prev) =>
            prev.map((tab) => {
                if (tab.id !== activeId) return tab;
                const history = [...tab.history.slice(0, tab.historyIndex + 1), url];
                return { ...tab, title: titleFor(url), url, history, historyIndex: history.length - 1 };
            }),
        );
        setReloadKey((k) => k + 1);
    }

    function goHistory(step: -1 | 1) {
        setTabs((prev) =>
            prev.map((tab) => {
                if (tab.id !== activeId) return tab;
                const historyIndex = tab.historyIndex + step;
                const history = tab.history;
                if (historyIndex < 0 || historyIndex >= history.length) return tab;
                const url = history[historyIndex];
                return { ...tab, title: titleFor(url), url, history, historyIndex };
            }),
        );
    }

    return (
        <div className="flex h-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
            <Tabs
                tabs={tabs}
                activeId={activeId}
                onSelect={setActiveId}
                onClose={closeTab}
                onAdd={addTab}
            />

            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    navigate(address);
                }}
                className="grid grid-cols-[1fr_minmax(0,42rem)_1fr] items-center gap-2 border-b border-zinc-800 bg-zinc-950 px-3 py-2"
            >
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        aria-label="Back"
                        disabled={!canBack}
                        onClick={() => goHistory(-1)}
                        className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:pointer-events-none disabled:text-zinc-700"
                    >
                        <ArrowLeftIcon className="size-4" />
                    </button>
                    <button
                        type="button"
                        aria-label="Forward"
                        disabled={!canForward}
                        onClick={() => goHistory(1)}
                        className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:pointer-events-none disabled:text-zinc-700"
                    >
                        <ArrowRightIcon className="size-4" />
                    </button>
                    <button
                        type="button"
                        aria-label="Reload"
                        onClick={() => setReloadKey((k) => k + 1)}
                        className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                    >
                        <ReloadIcon className="size-4" />
                    </button>
                </div>

                <div className="relative min-w-0">
                    <GlobeIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-500" />
                    <input
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Search or enter address"
                        aria-label="Address bar"
                        className="w-full rounded-full border border-zinc-800 bg-zinc-900 py-1.5 pr-4 pl-10 text-[13px] text-zinc-100 placeholder:text-zinc-500 outline-none transition-colors focus:border-zinc-600 focus:bg-zinc-800"
                    />
                </div>
            </form>

            <main className="min-h-0 flex-1 p-2 pt-0">
                <div className="size-full overflow-hidden rounded-b-xl border border-zinc-800">
                    <Screen url={active.url} reloadKey={reloadKey} />
                </div>
            </main>
        </div>
    );
}
