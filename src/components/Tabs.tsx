import { useState } from "react";
import { CloseIcon, PlusIcon } from "./Icons.tsx";

export type Tab = {
    id: number;
    title: string;
    url: string;
};

type Props = {
    tabs: Tab[];
    activeId: number;
    onSelect: (id: number) => void;
    onClose: (id: number) => void;
    onAdd: () => void;
};

function Favicon({ host }: { host: string }) {
    const [failed, setFailed] = useState(false);
    if (failed) {
        return (
            <span className="grid size-4 shrink-0 place-items-center rounded bg-zinc-300 text-[9px] font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-300">
                {host[0]?.toUpperCase()}
            </span>
        );
    }
    return (
        <img
            src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`}
            alt=""
            onError={() => setFailed(true)}
            className="size-4 shrink-0 object-contain"
        />
    );
}

export default function Tabs({ tabs, activeId, onSelect, onClose, onAdd }: Props) {
    return (
        <div className="flex h-11 shrink-0 items-center gap-1.5 bg-zinc-100 px-2 select-none dark:bg-zinc-950">
            {tabs.map((tab) => {
                const active = tab.id === activeId;
                const host = tab.url
                    ? new URL(tab.url).hostname.replace(/^www\./, "")
                    : "";
                return (
                    <div
                        key={tab.id}
                        role="tab"
                        aria-selected={active}
                        tabIndex={0}
                        onClick={() => onSelect(tab.id)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") onSelect(tab.id);
                        }}
                        className={`group flex h-8 min-w-0 max-w-52 flex-1 cursor-pointer items-center gap-2 rounded-lg border px-3 text-[13px] transition-colors ${
                            active
                                ? "border-zinc-300 bg-white text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-100"
                                : "border-transparent text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-500 dark:hover:bg-zinc-900 dark:hover:text-zinc-300"
                        }`}
                    >
                        {host ? (
                            <Favicon host={host} />
                        ) : (
                            <img
                                src="/mordo-logo.png"
                                alt=""
                                className="size-4 shrink-0 rounded object-cover"
                            />
                        )}
                        <span className="truncate">{tab.title}</span>
                        <button
                            type="button"
                            aria-label={`Close ${tab.title}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                onClose(tab.id);
                            }}
                            className="ml-auto grid size-5 shrink-0 place-items-center rounded text-zinc-500 opacity-0 transition-opacity hover:bg-zinc-200 hover:text-zinc-900 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                        >
                            <CloseIcon className="size-3.5" />
                        </button>
                    </div>
                );
            })}
            <button
                type="button"
                aria-label="New tab"
                onClick={onAdd}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
            >
                <PlusIcon className="size-4" />
            </button>
        </div>
    );
}
