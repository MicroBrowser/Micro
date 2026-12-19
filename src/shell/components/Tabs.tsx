import { useState } from "react";
import { CloseIcon, PlusIcon } from "./Icons";
import type { Tab } from "../../browser/types";

type Props = {
  tabs: Tab[];
  activeId: number;
  onSelect: (id: number) => void;
  onClose: (id: number) => void;
  onAdd: () => void;
  onReorder: (sourceId: number, targetId: number) => void;
  split: { firstId: number; secondId: number; ratio: number } | null;
  onSplitWithTab: (id: number) => void;
  onSplitWithNewTab: () => void;
  onUnsplit: () => void;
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

export default function Tabs({
  tabs,
  activeId,
  onSelect,
  onClose,
  onAdd,
  onReorder,
  split,
  onSplitWithTab,
  onSplitWithNewTab,
  onUnsplit,
}: Props) {
  return (
    <div className="flex h-10 min-w-0 flex-1 items-center gap-1 bg-zinc-100 px-2 select-none dark:bg-[#1f1f22]">
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        const host = tab.url ? new URL(tab.url).hostname.replace(/^www\./, "") : "";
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
            className={`group flex h-8 w-60 min-w-[7rem] max-w-60 shrink-0 cursor-pointer items-center gap-2 rounded-[9px] border px-3 text-[13px] transition-colors duration-150 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-500 ${
              active
                ? "border-zinc-300 bg-white text-zinc-900 dark:border-[#414145] dark:bg-[#3b3b3f] dark:text-white"
                : "border-transparent bg-transparent text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-[#303034] dark:hover:text-zinc-100"
            }`}
          >
            {host ? (
              <Favicon host={host} />
            ) : (
              <img src="/micro-logo.png" alt="" className="size-4 shrink-0 rounded object-cover" />
            )}
            <span className="truncate">{tab.title}</span>
            <button
              type="button"
              aria-label={`Close ${tab.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onClose(tab.id);
              }}
              className="ml-auto grid size-6 shrink-0 place-items-center rounded-full text-zinc-500 opacity-100 transition-colors duration-150 hover:bg-zinc-200 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-300 dark:hover:bg-[#55555a] dark:hover:text-white"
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
      {split ? (
        <button
          type="button"
          aria-label="Exit split view"
          title="Exit split view"
          onClick={onUnsplit}
          className="h-8 shrink-0 rounded-md px-2 text-xs text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-[#38383c]"
        >
          Unsplit
        </button>
      ) : (
        <select
          aria-label="Split view"
          title="Split view"
          value=""
          onChange={(event) => {
            const value = event.target.value;
            if (value === "new") onSplitWithNewTab();
            else if (value) onSplitWithTab(Number(value));
          }}
          className="h-8 max-w-28 shrink-0 rounded-md border-0 bg-transparent px-1 text-xs text-zinc-600 outline-none hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-[#38383c]"
        >
          <option value="" disabled>
            Split
          </option>
          <option value="new">New tab in split</option>
          {tabs
            .filter((tab) => tab.id !== activeId)
            .map((tab) => (
              <option key={tab.id} value={tab.id}>
                With {tab.title}
              </option>
            ))}
        </select>
      )}
    </div>
  );
}
