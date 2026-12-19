import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { CloseIcon, PlusIcon } from "./Icons";
import type { Tab } from "../../browser/types";

type SplitView = {
  firstId: number;
  secondId: number;
  ratio: number;
  orientation: "sideBySide" | "stacked";
};

type Props = {
  tabs: Tab[];
  activeId: number;
  onSelect: (id: number) => void;
  onClose: (id: number) => void;
  onAdd: () => void;
  onReorder: (sourceId: number, targetId: number) => void;
  split: SplitView | null;
  onOpenSplitMenu: (x: number, y: number, selectedIds: number[]) => void;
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
  onOpenSplitMenu,
}: Props) {
  const [selectedIds, setSelectedIds] = useState<number[]>([activeId]);
  const anchorId = useRef(activeId);
  const tabElements = useRef(new Map<number, HTMLDivElement>());

  useEffect(() => {
    const openIds = new Set(tabs.map((tab) => tab.id));
    setSelectedIds((current) => {
      const valid = current.filter((id) => openIds.has(id));
      return valid.includes(activeId) ? valid : [activeId];
    });
  }, [activeId, tabs]);

  useEffect(() => {
    tabElements.current.get(activeId)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId]);

  function selectTab(tabId: number, event: MouseEvent<HTMLDivElement>) {
    const multiSelect = event.ctrlKey || event.metaKey;
    if (event.shiftKey) {
      const anchorIndex = tabs.findIndex((tab) => tab.id === anchorId.current);
      const targetIndex = tabs.findIndex((tab) => tab.id === tabId);
      if (anchorIndex >= 0 && targetIndex >= 0) {
        const start = Math.min(anchorIndex, targetIndex);
        const end = Math.max(anchorIndex, targetIndex);
        setSelectedIds(tabs.slice(start, end + 1).map((tab) => tab.id));
      } else {
        setSelectedIds([tabId]);
        anchorId.current = tabId;
      }
    } else if (multiSelect) {
      setSelectedIds((current) =>
        current.includes(tabId)
          ? current.length === 1
            ? current
            : current.filter((id) => id !== tabId)
          : [...current, tabId],
      );
      anchorId.current = tabId;
    } else {
      setSelectedIds([tabId]);
      anchorId.current = tabId;
    }
    onSelect(tabId);
  }

  function openTabMenu(tabId: number, event: MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    const menuSelectedIds = selectedIds.includes(tabId) ? selectedIds : [tabId];
    if (!selectedIds.includes(tabId)) {
      setSelectedIds([tabId]);
      anchorId.current = tabId;
    }
    onOpenSplitMenu(event.clientX, event.clientY, menuSelectedIds);
  }

  return (
    <>
      <div className="flex h-10 min-w-0 flex-1 items-center gap-1 bg-zinc-100 px-2 select-none dark:bg-[#1f1f22]">
        {tabs.map((tab) => {
          const active = tab.id === activeId;
          const selected = selectedIds.includes(tab.id);
          const inSplit = split?.firstId === tab.id || split?.secondId === tab.id;
          const host = tab.url ? new URL(tab.url).hostname.replace(/^www\./, "") : "";
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={active}
              aria-label={`${tab.title}${selected ? ", selected" : ""}${inSplit ? ", in split view" : ""}`}
              title="Click to focus · Ctrl-click or Shift-click to select tabs · Right-click to arrange split view"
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
              onClick={(event) => selectTab(tab.id, event)}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  event.preventDefault();
                  onClose(tab.id);
                }
              }}
              onContextMenu={(event) => openTabMenu(tab.id, event)}
              ref={(element) => {
                if (element) tabElements.current.set(tab.id, element);
                else tabElements.current.delete(tab.id);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  setSelectedIds([tab.id]);
                  onSelect(tab.id);
                }
              }}
              className={`group flex h-8 w-60 min-w-[7rem] max-w-60 shrink-0 cursor-pointer items-center gap-2 rounded-[9px] border px-3 text-[13px] transition-colors duration-150 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-500 ${
                active
                  ? "border-zinc-300 bg-white text-zinc-900 dark:border-[#414145] dark:bg-[#3b3b3f] dark:text-white"
                  : "border-transparent bg-transparent text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-[#303034] dark:hover:text-zinc-100"
              } ${selected ? "ring-1 ring-indigo-500 ring-offset-1 ring-offset-zinc-100 dark:ring-offset-[#1f1f22]" : ""}`}
            >
              {host ? (
                <Favicon host={host} />
              ) : (
                <img src="/micro-logo.png" alt="" className="size-4 shrink-0 rounded-md object-contain" />
              )}
              <span className="truncate">{tab.title}</span>
              {inSplit && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-indigo-500" />}
              <button
                type="button"
                aria-label={`Close ${tab.title}`}
                onClick={(event) => {
                  event.stopPropagation();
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
      </div>

    </>
  );
}
