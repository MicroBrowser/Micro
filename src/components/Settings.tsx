import { useEffect, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon, CloseIcon } from "./Icons.tsx";

export type SearchEngine = "duckduckgo" | "google" | "bing" | "brave" | "startpage";
export type Theme = "light" | "dark" | "system";

export type BrowserSettings = {
    searchEngine: SearchEngine;
    theme: Theme;
    focusAddressOnNewTab: boolean;
    openLinksInNewTab: boolean;
};

export const DEFAULT_SETTINGS: BrowserSettings = {
    searchEngine: "duckduckgo",
    theme: "system",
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
            className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-200 motion-reduce:transition-none ${visible ? "opacity-100" : "opacity-0"} ${open ? "" : "pointer-events-none"}`}
        >
            <div
                className="absolute inset-0 bg-black/40 transition-opacity duration-200 dark:bg-black/50 motion-reduce:transition-none"
                onClick={onClose}
            />
            <aside
                aria-label="Settings"
                aria-hidden={!open}
                className={`relative flex h-full w-full max-w-sm flex-col bg-white text-zinc-900 shadow-2xl transition-transform duration-300 ease-out dark:bg-zinc-900 dark:text-zinc-100 motion-reduce:transition-none ${visible ? "translate-x-0" : "translate-x-full"}`}
            >
                <div className="flex items-center justify-between px-5 py-4">
                    <h2 className="text-[15px] font-medium">Settings</h2>
                    <button
                        type="button"
                        aria-label="Close settings"
                        onClick={onClose}
                        className="grid size-8 place-items-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                        <CloseIcon className="size-4" />
                    </button>
                </div>

                <div className="flex-1 space-y-6 overflow-y-auto px-5 pb-5">
                    <section className="space-y-2">
                        <label htmlFor="theme" className="block text-[12px] text-zinc-500">
                            Theme
                        </label>
                        <Select
                            id="theme"
                            value={settings.theme}
                            options={(Object.keys(THEME_LABELS) as Theme[]).map((theme) => ({
                                value: theme,
                                label: THEME_LABELS[theme],
                            }))}
                            onChange={(theme) => onChange({ ...settings, theme })}
                        />
                    </section>

                    <section className="space-y-2">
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
                    </section>

                    <section className="flex items-center justify-between gap-4">
                        <div>
                            <p className="text-[13px] text-zinc-800 dark:text-zinc-200">
                                Focus address bar on new tab
                            </p>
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
                            <p className="text-[13px] text-zinc-800 dark:text-zinc-200">
                                Open links in new tab
                            </p>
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
                        className="rounded-lg bg-zinc-100 px-3 py-2 text-[12px] text-zinc-700 hover:bg-zinc-200 hover:text-zinc-900 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                    >
                        Reset to defaults
                    </button>
                </div>
            </aside>
        </div>
    );
}
