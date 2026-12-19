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
  onSplitSelected: (ids: number[]) => void;
  onUnsplit: () => void;
  onReverseSplit: () => void;
  onArrangeSplit: (orientation: "sideBySide" | "stacked") => void;
};

type MenuPosition = { x: number; y: number };

const MENU_ACTION_CLASS =
  "w-full px-3 py-2 text-left hover:bg-zinc-100 dark:hover:bg-[#3b3b3f]";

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
  onSplitSelected,
  onUnsplit,
  onReverseSplit,
  onArrangeSplit,
}: Props) {
  const [selectedIds, setSelectedIds] = useState<number[]>([activeId]);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const [submenuOpen, setSubmenuOpen] = useState(false);
  const anchorId = useRef(activeId);

  useEffect(() => {
    if (!menuPosition) return;
    const closeMenu = () => {
      setMenuPosition(null);
      setSubmenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    document.addEventListener("click", closeMenu);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", closeMenu);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuPosition]);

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
    if (!selectedIds.includes(tabId)) {
      setSelectedIds([tabId]);
      anchorId.current = tabId;
    }
    setSubmenuOpen(false);
    setMenuPosition({ x: event.clientX, y: event.clientY });
  }

  const selectedInTabOrder = tabs
    .filter((tab) => selectedIds.includes(tab.id))
    .map((tab) => tab.id);
  const menuLeft = menuPosition
    ? Math.max(8, Math.min(menuPosition.x, window.innerWidth - 240))
    : 0;
  const menuTop = menuPosition
    ? Math.max(8, Math.min(menuPosition.y, window.innerHeight - 220))
    : 0;
  const submenuLeft = Math.max(8, Math.min(menuLeft + 224, window.innerWidth - 232));

  function runMenuAction(action: () => void) {
    setMenuPosition(null);
    setSubmenuOpen(false);
    action();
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
              onContextMenu={(event) => openTabMenu(tab.id, event)}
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
                <img src="/micro-logo.png" alt="" className="size-4 shrink-0 rounded object-cover" />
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

      {menuPosition && (
        <>
          <div
            role="menu"
            aria-label="Tab actions"
            onClick={(event) => event.stopPropagation()}
            className="fixed z-[100] w-56 rounded-md border border-zinc-200 bg-white py-1 text-sm text-zinc-800 shadow-xl dark:border-[#45454a] dark:bg-[#27272a] dark:text-zinc-100"
            style={{ left: menuLeft, top: menuTop }}
          >
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={submenuOpen}
              onMouseEnter={() => setSubmenuOpen(true)}
              onClick={() => setSubmenuOpen((open) => !open)}
              className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-zinc-100 dark:hover:bg-[#3b3b3f]"
            >
              <span>Arrange split view</span>
              <span aria-hidden="true">›</span>
            </button>
          </div>

          {submenuOpen && (
            <div
              role="menu"
              aria-label="Arrange split view"
              onMouseLeave={() => setSubmenuOpen(false)}
              onClick={(event) => event.stopPropagation()}
              className="fixed z-[101] w-56 rounded-md border border-zinc-200 bg-white py-1 text-sm text-zinc-800 shadow-xl dark:border-[#45454a] dark:bg-[#27272a] dark:text-zinc-100"
              style={{ left: submenuLeft, top: menuTop }}
            >
              {split ? (
                <>
                  <button type="button" role="menuitem" onClick={() => runMenuAction(onUnsplit)} className={MENU_ACTION_CLASS}>
                    Unsplit tabs
                  </button>
                  <button type="button" role="menuitem" onClick={() => runMenuAction(() => onClose(split.firstId))} className={MENU_ACTION_CLASS}>
                    {split.orientation === "stacked" ? "Close top view" : "Close left view"}
                  </button>
                  <button type="button" role="menuitem" onClick={() => runMenuAction(() => onClose(split.secondId))} className={MENU_ACTION_CLASS}>
                    {split.orientation === "stacked" ? "Close bottom view" : "Close right view"}
                  </button>
                  <div className="my-1 border-t border-zinc-200 dark:border-[#45454a]" />
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={split.orientation === "stacked"}
                    onClick={() => runMenuAction(() => onArrangeSplit(split.orientation === "stacked" ? "sideBySide" : "stacked"))}
                    className={MENU_ACTION_CLASS}
                  >
                    {split.orientation === "stacked" ? "Show side by side" : "Show stacked"}
                  </button>
                  <button type="button" role="menuitem" onClick={() => runMenuAction(onReverseSplit)} className={MENU_ACTION_CLASS}>
                    Swap tab positions
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  disabled={selectedInTabOrder.length !== 2}
                  onClick={() => runMenuAction(() => onSplitSelected(selectedInTabOrder))}
                  className={`${MENU_ACTION_CLASS} disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  Add tabs to split view
                  {selectedInTabOrder.length !== 2 && (
                    <span className="block text-xs text-zinc-500 dark:text-zinc-400">Select two tabs first</span>
                  )}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
