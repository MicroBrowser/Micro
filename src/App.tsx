import { useEffect, useRef, useState } from "react";
import Tabs, { type Tab } from "./components/Tabs.tsx";
import Screen from "./components/Screen.tsx";
import { GlobeIcon, ReloadIcon } from "./components/Icons.tsx";

const NEW_TAB: Tab = { id: 1, title: "New Tab", url: "" };

export default function App() {
    const nextId = useRef(2);
    const [tabs, setTabs] = useState<Tab[]>([NEW_TAB]);
    const [activeId, setActiveId] = useState(NEW_TAB.id);
    const [address, setAddress] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];

    useEffect(() => {
        setAddress(active.url);
    }, [activeId, active.url]);

    function addTab() {
        const tab: Tab = { id: nextId.current++, title: "New Tab", url: "" };
        setTabs((prev) => [...prev, tab]);
        setActiveId(tab.id);
    }

    function closeTab(id: number) {
        setTabs((prev) => {
            const remaining = prev.filter((tab) => tab.id !== id);
            if (remaining.length === 0) {
                const fresh = { id: nextId.current++, title: "New Tab", url: "" };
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

        let title = url;
        try {
            title = new URL(url).hostname.replace(/^www\./, "");
        } catch {
            // keep raw url as title
        }

        setTabs((prev) =>
            prev.map((tab) => (tab.id === activeId ? { ...tab, title, url } : tab)),
        );
        setReloadKey((k) => k + 1);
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
                className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-950 px-3 py-2"
            >
                <button
                    type="button"
                    aria-label="Reload"
                    onClick={() => setReloadKey((k) => k + 1)}
                    className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                    <ReloadIcon className="size-4" />
                </button>
                <div className="relative min-w-0 flex-1">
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
