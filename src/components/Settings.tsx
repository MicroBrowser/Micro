import { CloseIcon } from "./Icons.tsx";

export type SearchEngine = "duckduckgo" | "google" | "bing" | "brave" | "startpage";

export type BrowserSettings = {
    searchEngine: SearchEngine;
    focusAddressOnNewTab: boolean;
    openLinksInNewTab: boolean;
};

export const DEFAULT_SETTINGS: BrowserSettings = {
    searchEngine: "duckduckgo",
    focusAddressOnNewTab: true,
    openLinksInNewTab: true,
};

export const SEARCH_URLS: Record<SearchEngine, string> = {
    duckduckgo: "https://duckduckgo.com/?q=",
    google: "https://www.google.com/search?q=",
    bing: "https://www.bing.com/search?q=",
    brave: "https://search.brave.com/search?q=",
    startpage: "https://www.startpage.com/sp/search?query=",
};

const SEARCH_LABELS: Record<SearchEngine, string> = {
    duckduckgo: "DuckDuckGo",
    google: "Google",
    bing: "Bing",
    brave: "Brave Search",
    startpage: "Startpage",
};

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
                checked ? "bg-blue-500" : "bg-zinc-700"
            }`}
        >
            <span
                className={`absolute top-1 size-4 rounded-full bg-white transition-transform ${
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
    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex justify-end">
            <div className="absolute inset-0 bg-black/50" onClick={onClose} />
            <aside className="relative flex h-full w-full max-w-sm flex-col bg-zinc-900 shadow-2xl">
                <div className="flex items-center justify-between px-5 py-4">
                    <h2 className="text-[15px] font-medium text-zinc-100">Settings</h2>
                    <button
                        type="button"
                        aria-label="Close settings"
                        onClick={onClose}
                        className="grid size-8 place-items-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                    >
                        <CloseIcon className="size-4" />
                    </button>
                </div>

                <div className="flex-1 space-y-6 overflow-y-auto px-5 pb-5">
                    <section className="space-y-2">
                        <label
                            htmlFor="search-engine"
                            className="block text-[12px] text-zinc-400"
                        >
                            Search engine
                        </label>
                        <select
                            id="search-engine"
                            value={settings.searchEngine}
                            onChange={(e) =>
                                onChange({
                                    ...settings,
                                    searchEngine: e.target.value as SearchEngine,
                                })
                            }
                            className="w-full rounded-lg bg-zinc-800 px-3 py-2 text-[13px] text-zinc-100 outline-none focus:bg-zinc-700"
                        >
                            {(Object.keys(SEARCH_LABELS) as SearchEngine[]).map((engine) => (
                                <option key={engine} value={engine}>
                                    {SEARCH_LABELS[engine]}
                                </option>
                            ))}
                        </select>
                    </section>

                    <section className="flex items-center justify-between gap-4">
                        <div>
                            <p className="text-[13px] text-zinc-200">Focus address bar on new tab</p>
                            <p className="text-[12px] text-zinc-500">
                                Select the search field automatically when a new tab opens.
                            </p>
                        </div>
                        <Toggle
                            checked={settings.focusAddressOnNewTab}
                            onChange={(focusAddressOnNewTab) =>
                                onChange({ ...settings, focusAddressOnNewTab })
                            }
                        />
                    </section>

                    <section className="flex items-center justify-between gap-4">
                        <div>
                            <p className="text-[13px] text-zinc-200">Open links in new tab</p>
                            <p className="text-[12px] text-zinc-500">
                                Open target blank links in a new tab instead of the current one.
                            </p>
                        </div>
                        <Toggle
                            checked={settings.openLinksInNewTab}
                            onChange={(openLinksInNewTab) =>
                                onChange({ ...settings, openLinksInNewTab })
                            }
                        />
                    </section>

                    <button
                        type="button"
                        onClick={() => onChange(DEFAULT_SETTINGS)}
                        className="rounded-lg bg-zinc-800 px-3 py-2 text-[12px] text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100"
                    >
                        Reset to defaults
                    </button>
                </div>
            </aside>
        </div>
    );
}
