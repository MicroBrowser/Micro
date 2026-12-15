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
            <span className="grid size-4 shrink-0 place-items-center rounded bg-zinc-700 text-[9px] font-semibold text-zinc-300">
                {host[0]?.toUpperCase()}
            </span>
        );
    }
    return (
        <img
            src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`}
            alt=""
            onError={() => setFailed(true)}
            className="size-4 shrink-0 rounded"
        />
    );
}

export default function Tabs({ tabs, activeId, onSelect, onClose, onAdd }: Props) {
    return (
        <div className="flex items-end gap-1 bg-zinc-950 px-2 pt-2 select-none">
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
                        className={`group relative flex min-w-0 max-w-52 flex-1 cursor-pointer items-center gap-2 rounded-t-lg px-3 py-2 text-[13px] transition-colors ${
                            active
                                ? "bg-zinc-900 text-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                                : "bg-zinc-900/40 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300"
                        }`}
                    >
                        {active && (
                            <span className="absolute inset-x-3 top-0 h-px rounded-full bg-zinc-400/60" />
                        )}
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
                            className="ml-auto grid size-5 shrink-0 place-items-center rounded text-zinc-500 opacity-0 transition-opacity hover:bg-zinc-700 hover:text-zinc-100 group-hover:opacity-100 focus:opacity-100"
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
                className="mb-1 grid size-7 shrink-0 place-items-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
                <PlusIcon className="size-4" />
            </button>
        </div>
    );
}
