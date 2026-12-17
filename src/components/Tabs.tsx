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
    onReorder: (sourceId: number, targetId: number) => void;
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

export default function Tabs({ tabs, activeId, onSelect, onClose, onAdd, onReorder }: Props) {
    return (
        <div className="flex h-10 min-w-0 flex-1 items-end gap-1 bg-zinc-100 px-2 pt-0.5 select-none dark:bg-[#1f1f22]">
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
                        draggable
                        onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = "move";
                            event.dataTransfer.setData("text/plain", String(tab.id));
                        }}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                            event.preventDefault();
                            const sourceId = Number(event.dataTransfer.getData("text/plain"));
                            if (Number.isInteger(sourceId) && sourceId !== tab.id) {
                                onReorder(sourceId, tab.id);
                            }
                        }}
                        onClick={() => onSelect(tab.id)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") onSelect(tab.id);
                        }}
                        className={`group flex h-8 min-w-[7rem] max-w-64 flex-[0_1_13rem] cursor-pointer items-center gap-2 rounded-t-[9px] rounded-b-none border border-b-0 px-3 text-[13px] transition-colors duration-150 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-500 ${
                            active
                                ? "border-zinc-300 bg-white text-zinc-900 dark:border-[#414145] dark:bg-[#3b3b3f] dark:text-white"
                                : "border-transparent text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-[#303034] dark:hover:text-zinc-100"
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
                            className="ml-auto grid size-6 shrink-0 place-items-center rounded-full text-zinc-500 opacity-0 transition-colors duration-150 hover:bg-zinc-200 hover:text-zinc-900 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-300 dark:hover:bg-[#55555a] dark:hover:text-white"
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
                className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-500 transition-colors duration-150 hover:bg-zinc-200 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-300 dark:hover:bg-[#38383c] dark:hover:text-white"
            >
                <PlusIcon className="size-4" />
            </button>
        </div>
    );
}
