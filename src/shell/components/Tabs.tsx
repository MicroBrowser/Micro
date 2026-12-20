import { memo, useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { CloseIcon, PlusIcon, SettingsIcon } from "./Icons";
import type { Collection, Tab } from "../../browser/types";

type SplitView = {
  firstId: number;
  secondId: number;
  ratio: number;
  orientation: "sideBySide" | "stacked";
};

type Props = {
  groups:Collection[];
  onGroup:(id:number,edit:boolean)=>void;
  vertical: boolean;
  sleeping: number[];
  siteIcons: boolean;
  hidden: boolean;
  newTabKey: string;
  tabs: Tab[];
  activeId: number;
  onSelect: (id: number) => void;
  onClose: (id: number) => void;
  onAdd: () => void;
  onReorder: (sourceId: number, targetId: number) => void;
  split: SplitView | null;
  onOpenSplitMenu: (x: number, y: number, selectedIds: number[], targetId: number) => void;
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

function Tabs({
  groups,onGroup,vertical, hidden, sleeping, siteIcons, newTabKey,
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
    if (!hidden) tabElements.current.get(activeId)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId, vertical, hidden]);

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
      const removing = selectedIds.includes(tabId) && selectedIds.length > 1;
      setSelectedIds((current) =>
        current.includes(tabId)
          ? current.length === 1
            ? current
            : current.filter((id) => id !== tabId)
          : [...current, tabId],
      );
      if (removing) {
        if (activeId === tabId) onSelect(selectedIds.find((id) => id !== tabId)!);
        return;
      }
      anchorId.current = tabId;
    } else {
      setSelectedIds([tabId]);
      anchorId.current = tabId;
    }
    onSelect(tabId);
  }

  function openTabMenu(tabId: number, event: MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    const menuSelectedIds = selectedIds.includes(tabId) ? selectedIds : [tabId];
    if (!selectedIds.includes(tabId)) {
      setSelectedIds([tabId]);
      anchorId.current = tabId;
    }
    onOpenSplitMenu(event.clientX, event.clientY, menuSelectedIds, tabId);
  }

  function renderTab(tab: Tab, position?: string) {
          const active = tab.id === activeId;
          const selected = selectedIds.includes(tab.id);
          const asleep = sleeping.includes(tab.id);
          const inSplit = position !== undefined;
          const host = tab.url && tab.url !== "micro://settings" ? new URL(tab.url).hostname.replace(/^www\./, "") : "";
          return (
            <div
              key={tab.id}
              role="tab"
              data-pane={position}
              aria-selected={active}
              aria-label={`${tab.title}${selected ? ", selected" : ""}${inSplit ? ", in split view" : ""}`}
              title={(asleep ? "Sleeping - " : "") + tab.title + (position ? " - " + position : "")}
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
              className={`group relative flex ${vertical ? "h-9 w-full gap-2.5 px-2.5" : "h-8 w-60 min-w-[7rem] gap-2 px-3"} shrink-0 cursor-pointer items-center rounded-[9px] border text-[13px] transition-colors duration-150 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-500 ${
                active
                  ? "border-zinc-300 bg-white shadow-sm text-zinc-900 dark:border-[#414145] dark:bg-[#3b3b3f] dark:text-white"
                  : "border-transparent bg-transparent text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-[#303034] dark:hover:text-zinc-100"
              } ${selected && selectedIds.length > 1 ? "ring-1 ring-indigo-500 ring-offset-1 ring-offset-zinc-100 dark:ring-offset-[#1f1f22]" : ""}`}
            >
              {position && <svg aria-label={position} viewBox="0 0 16 16" className="size-3.5 shrink-0 opacity-70"
                style={{transform: split?.orientation === "stacked" ? "rotate(90deg)" : undefined}}>
                <rect x="1" y="2" width="14" height="12" rx="2" stroke="currentColor" fill="none"/>
                <rect x={tab.id === split?.firstId ? 3 : 9} y="4" width="4" height="8" rx="1" fill="currentColor"/>
              </svg>}
              {tab.url === "micro://settings" ? <SettingsIcon className="size-4 shrink-0" /> : host ? (
                siteIcons ? <Favicon host={host} /> : <span className="size-4 text-xs uppercase">{host[0]}</span>
              ) : (
                <img src="/micro-logo.png" alt="" className="size-4 shrink-0 rounded-md object-contain" />
              )}
              <span className={asleep ? "truncate italic opacity-60" : "truncate"}>{tab.title}</span>
              {asleep && <span aria-label="Sleeping" className="text-xs opacity-60">Zz</span>}

              <button
                type="button"
                aria-label={`Close ${tab.title}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onClose(tab.id);
                }}
                className={`ml-auto size-6 grid shrink-0 place-items-center rounded-full text-zinc-500 transition-colors duration-150 hover:bg-zinc-200 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-300 dark:hover:bg-[#55555a] dark:hover:text-white`}
              >
                <CloseIcon className="size-3.5" />
              </button>
            </div>
          );
  }

  return (
    <div className={vertical ? "flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:none]" : "flex h-10 min-w-0 items-center gap-1"}>
      <div role="tablist" aria-orientation={vertical ? "vertical" : "horizontal"}
        className={vertical
          ? "flex shrink-0 flex-col gap-1 p-2 [scrollbar-width:none]"
          : "flex min-w-0 items-center gap-1 overflow-x-auto p-1 [scrollbar-width:none]"}>
        {tabs.map((tab,index) => {
          const group=groups.find(g=>g.id===tab.group);
          const head=group && tabs[index-1]?.group!==group.id;
          const label=head && <button key={"group"+group.id} aria-expanded={!group.collapsed}
            title={group.name+" · Right-click to edit or ungroup"}
            className="flex h-7 max-w-44 shrink-0 items-center gap-2 rounded-lg px-2 text-xs font-semibold hover:brightness-95"
            style={{backgroundColor:group.color+"27"}}
            onClick={()=>onGroup(group.id,false)}
            onContextMenu={e=>{e.stopPropagation();e.preventDefault();onGroup(group.id,true);}}>
            <span className="size-2.5 shrink-0 rounded" style={{backgroundColor:group.color}}/>
            <span className="truncate">{group.name}</span>
            <span className="opacity-60">{tabs.filter(t=>t.group===group.id).length}</span>
            <span aria-hidden>{group.collapsed?"›":"⌄"}</span>
          </button>;
          if(group?.collapsed)return label;
          const member=(child:React.ReactNode)=>group ? [label,<div key={tab.id}
            style={{borderColor:group.color}} className={vertical?"min-w-0 border-l-2 pl-1":"shrink-0 border-b-2"}>{child}</div>] : child;
          if (!split || (tab.id !== split.firstId && tab.id !== split.secondId)) return member(renderTab(tab));
          if (tab !== tabs.find(t => t.id === split.firstId || t.id === split.secondId)) return null;
          const stacked = split.orientation === "stacked";
          return member(<div key="split" role="group" aria-label={stacked ? "Stacked split" : "Side by side split"}
            className={"split-pair flex shrink-0 gap-0.5 rounded-xl bg-black/[.07] p-0.5 ring-1 ring-inset ring-black/10 dark:bg-white/10 dark:ring-white/15 " +
              (vertical && stacked ? "flex-col" : vertical ? "w-full" : "w-96 max-w-[48vw]")}>
            {renderTab(tabs.find(t => t.id === split.firstId)!, stacked ? "Top" : "Left")}
            {renderTab(tabs.find(t => t.id === split.secondId)!, stacked ? "Bottom" : "Right")}
          </div>);
        })}
      </div>
        <button
          type="button"
          aria-label="New tab" title={"New tab (" + newTabKey + ")"}
          onClick={onAdd}
          className={`${vertical ? "mx-2 flex h-9 items-center gap-2 rounded-lg border border-zinc-300 text-[13px] dark:border-white/10 px-3" : "grid size-8 place-items-center rounded-full"} shrink-0 text-zinc-500 transition-colors duration-150 hover:bg-zinc-200 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-300 dark:hover:bg-[#38383c] dark:hover:text-white`}
        >
          <PlusIcon className="size-4" />
          {vertical && <>New tab<kbd className="ml-auto text-[11px] opacity-70">{newTabKey}</kbd></>}
        </button>
      </div>

  );
}

export default memo(Tabs);
