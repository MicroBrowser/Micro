import { memo, useEffect, useRef, useState } from "react";
import type { PointerEvent, MouseEvent } from "react";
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
  onAssign:(ids:number[],group:number|null)=>void;
  onNewInGroup:(id:number)=>void;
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

export function Favicon({ host }: { host: string }) {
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
  groups,onGroup,onAssign,onNewInGroup,vertical, hidden, sleeping, siteIcons, newTabKey,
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
  const dragging = useRef<{id:number;x:number;y:number;moving:boolean}|null>(null);
  const [dropGroup,setDropGroup] = useState<number|null>(null);
  const [dropTab,setDropTab] = useState<number|null>(null);
  const suppressClick=useRef(false);

  function finishDrag() {
    dragging.current=null;
    setDropGroup(null);
    setDropTab(null);
  }

  function targetAt(event:PointerEvent) {
    const hit=document.elementFromPoint(event.clientX,event.clientY);
    const tab=hit?.closest<HTMLElement>("[data-tab-id]");
    const group=hit?.closest<HTMLElement>("[data-collection]");
    return {
      id:tab ? Number(tab.dataset.tabId) : null,
      group:group ? Number(group.dataset.collection) : null,
    };
  }

  function move(event:PointerEvent<HTMLDivElement>) {
    const drag=dragging.current;
    if(!drag || !event.currentTarget.hasPointerCapture(event.pointerId))return;
    if(!drag.moving && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5)return;
    drag.moving=true;
    const target=targetAt(event);
    setDropGroup(target.group);
    setDropTab(target.id===drag.id?null:target.id);
  }

  function drop(event:PointerEvent<HTMLDivElement>) {
    const drag=dragging.current;
    finishDrag();
    if(!drag?.moving)return;
    suppressClick.current=true;
    const target=targetAt(event);
    if(target.id===drag.id || (target.id===null && target.group===null))return;
    const from=tabs.find(tab=>tab.id===drag.id);
    if(!from)return;
    if(from.group!==target.group)onAssign(selectedIds.includes(drag.id)?selectedIds:[drag.id],target.group);
    else if(target.id!==null)onReorder(drag.id,target.id);
  }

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
              role="tab" data-tab-id={tab.id}
              data-pane={position}
              aria-selected={active}
              aria-label={`${tab.title}${selected ? ", selected" : ""}${inSplit ? ", in split view" : ""}`}
              title={(asleep ? "Sleeping - " : "") + tab.title + (position ? " - " + position : "")}
              tabIndex={0}
              data-drop-tab={dropTab===tab.id||undefined}
              onDragStart={event=>event.preventDefault()}
              onPointerDown={event=>{
                if(event.button!==0 || !event.isPrimary || (event.target as HTMLElement).closest("button"))return;
                suppressClick.current=false;
                dragging.current={id:tab.id,x:event.clientX,y:event.clientY,moving:false};
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={move}
              onPointerUp={drop}
              onLostPointerCapture={finishDrag}
              onPointerCancel={finishDrag}
              onClick={event=>{if(!suppressClick.current)selectTab(tab.id,event);}}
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
              className={`group relative flex select-none ${vertical ? "h-9 w-full gap-2.5 px-2" : "h-8 w-60 min-w-[7rem] gap-2 px-3"} shrink-0 cursor-pointer items-center rounded-[9px] border text-[13px] transition-colors duration-150 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-500 ${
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
                <img src="/micro-icon.png" alt="" className="size-4 shrink-0 object-contain" />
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

  const byId=new Map(tabs.map(tab=>[tab.id,tab]));
  const first=split && byId.get(split.firstId);
  const second=split && byId.get(split.secondId);
  const inPair=(tab:Tab)=>first && second && (tab===first || tab===second);
  const pairHead=tabs.find(inPair);
  function renderUnit(tab:Tab) {
    if(!split || !first || !second || !inPair(tab))return renderTab(tab);
    if(tab!==pairHead)return null;
    const stacked=split.orientation==="stacked";
    return <div key="split" role="group" aria-label={stacked?"Stacked split":"Side by side split"}
      className={"split-pair flex shrink-0 gap-0.5 rounded-xl bg-black/[.07] p-0.5 ring-1 ring-inset ring-black/10 dark:bg-white/10 dark:ring-white/15 "+
        (vertical && stacked ? "flex-col" : vertical ? "w-full" : "w-96 max-w-[48vw]")}>
      {renderTab(first,stacked?"Top":"Left")}
      {renderTab(second,stacked?"Bottom":"Right")}
    </div>;
  }

  // Members are contiguous in engine snapshots. Draw one rail for the whole group.
  const collections=new Map(groups.map(group=>[group.id,group]));
  const members=new Map<number,Tab[]>();
  for(const tab of tabs){
    if(tab.group===null)continue;
    if(!members.has(tab.group))members.set(tab.group,[]);
    members.get(tab.group)!.push(tab);
  }

  return (
    <div className={vertical ? "flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:none]" : "flex h-10 min-w-0 items-center gap-1"}>
      <div role="tablist" aria-orientation={vertical ? "vertical" : "horizontal"}
        className={vertical
          ? "flex shrink-0 flex-col gap-1 px-2 py-1 [scrollbar-width:none]"
          : "flex min-w-0 items-center gap-1 overflow-x-auto p-1 [scrollbar-width:none]"}>
        {tabs.map(tab=>{
          const group=tab.group===null?undefined:collections.get(tab.group);
          if(!group)return renderUnit(tab);
          const items=members.get(group.id)!;
          if(tab!==items[0])return null;
          const visible=group.collapsed?items.filter(item=>item.id===activeId || inPair(item)):items;
          return <div key={"group"+group.id} role="group" aria-label={group.name}
            className={"tab-collection "+(vertical?"rail":"strip")}
            style={{"--group-color":group.color} as React.CSSProperties}
            data-drop={dropGroup===group.id||undefined}
            data-collection={group.id}>
            <div className="collection-heading"
              onContextMenu={event=>{event.preventDefault();event.stopPropagation();onGroup(group.id,true);}}>
              <button type="button" data-group-id={group.id} aria-expanded={!group.collapsed}
                aria-label={group.name+", "+items.length+(items.length===1?" tab":" tabs")}
                title={[group.name+" · Right-click to edit",...items.map(t=>t.title)].join("\n")}
                onClick={()=>onGroup(group.id,false)}
                onKeyDown={e=>{
                  if(e.key==="ArrowDown"&&e.altKey){e.preventDefault();onGroup(group.id,true);}
                  if((e.key==="ArrowRight"&&group.collapsed)||(e.key==="ArrowLeft"&&!group.collapsed)){
                    e.preventDefault();onGroup(group.id,false);
                  }
                }}
                className="collection-label">
                <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" fill="none" className="shrink-0 transition-transform motion-reduce:transition-none">
                  <path d="m4 2.5 3.5 3.5L4 9.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                <span className="truncate">{group.name}</span>
                <span className="text-[11px] font-medium tabular-nums opacity-70">{items.length}</span>
              </button>
              {vertical&&<button type="button" className="collection-action" title="New tab in group"
                aria-label={"New tab in "+group.name} onClick={()=>onNewInGroup(group.id)}><PlusIcon className="size-3.5"/></button>}
              <button type="button" className="collection-action" title="Group options"
                aria-label={"Edit "+group.name} aria-haspopup="dialog" onClick={()=>onGroup(group.id,true)}>⋯</button>
            </div>
            {visible.length>0&&<div className="collection-tabs">{visible.map(renderUnit)}</div>}
          </div>;
        })}
      </div>
        {!vertical && <button type="button" aria-label="New tab" title={"New tab ("+newTabKey+")"} onClick={onAdd}
          className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-500 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-white/10">
          <PlusIcon className="size-4"/>
        </button>}
      </div>

  );
}

export default memo(Tabs);
