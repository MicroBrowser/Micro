import { tabIndex } from "../../browser/tabNumbers";
import {useToolRect} from "./useToolRect";
import {IconRequests} from "../useSiteIcons";
import {useTranslate} from "../locale";
import { createContext,useContext,memo, useMemo, useLayoutEffect, useEffect, useRef, useState } from "react";
import { useTabDrag } from "./useTabDrag";
import type { MouseEvent } from "react";
import { CloseIcon, FolderIcon, GlobeIcon, PlusIcon, SettingsIcon } from "./Icons";
import type { Collection, Tab } from "../../browser/types";

export function selectIds(order:number[], current:number[], anchor:number, target:number, toggle:boolean, range:boolean) {
  const a=order.indexOf(anchor), b=order.indexOf(target);
  if(range && a>=0 && b>=0) {
    const span=order.slice(Math.min(a,b),Math.max(a,b)+1);
    return toggle ? order.filter(id=>current.includes(id)||span.includes(id)) : span;
  }
  if(!toggle)return [target];
  if(current.includes(target))return current.length===1?current:current.filter(id=>id!==target);
  return order.filter(id=>current.includes(id)||id===target);
}

export function unreadCount(title:string){
  const match=/^\s*(?:\((\d+)\)|\[(\d+)\])(?:\s|$)/.exec(title);
  const n=Number(match?.[1]??match?.[2]);
  return n>99?"99+":n>0?String(n):"";
}

type SplitView = {
  firstId: number;
  secondId: number;
  ratio: number;
  orientation: "sideBySide" | "stacked";
};

type Props = {
  bookmarks?:React.ReactNode;
  onPinTabs?:(ids:number[])=>void;
  clearLoose?:(ids:number[])=>void|Promise<void>;
  iconRail?: boolean;
  readingProgress?: boolean;
  numbered?: Tab[];
  numberBindings?: import("../../browser/shortcuts").Shortcuts;
  companion?: React.ReactNode;
  failed?:number[];
  splitDrag:import("./useTabDrag").SplitDrag;
  groups:Collection[];
  onGroup:(id:number,edit:boolean)=>void;
  onAssign:(ids:number[],group:number|null)=>void;
  onNewInGroup:(id:number)=>void;
  vertical: boolean;
  sleeping: number[];
  onMute:(ids:number[],muted:boolean)=>Promise<void>;
  smartTabs?:boolean;
  pinBadges?:boolean;
  siteIcons: boolean;
  hidden: boolean;
  newTabKey: string;
  tabs: Tab[];
  activeId: number;
  onSelect: (id: number) => void;
  onClose: (id: number) => void;
  onAdd: () => void;
  onReorder: (ids:number[], target:number, after:boolean, outside:boolean) => void;
  split: SplitView | null;
  onOpenSplitMenu: (x: number, y: number, selectedIds: number[], targetId: number) => void;
};

export const LetterIcons = createContext(false);
export const SiteIcons=createContext<Record<string,string>>({});
export function Favicon({url,enabled=true,host}:{url:string;enabled?:boolean;host?:string}) {
  const icons=useContext(SiteIcons);
  const [failed,setFailed]=useState<string>();
  const request=useContext(IconRequests);
  const letters = useContext(LetterIcons);
  const parsed = enabled && URL.canParse(url) ? new URL(url) : undefined;
  const origin = parsed?.origin ?? "";
  const src=icons[origin];
  useLayoutEffect(()=>{
    if(enabled && !letters && !src && (origin || host))request?.(origin,host);
  },[request,origin,host,enabled,src,letters]);
  if (letters && enabled) {
    const name = (parsed?.hostname || host || "").replace(/^www\./i, "");
    const initial = String.fromCodePoint(name.codePointAt(0) ?? 0).toUpperCase();
    if (name) return <span aria-hidden="true" className="site-icon grid size-4 shrink-0 place-items-center rounded bg-zinc-500/15 text-[11px] font-semibold leading-none">{initial}</span>;
  }
  if(!src||src===failed)return <GlobeIcon className="site-icon site-globe size-4 shrink-0"/>;
  return <img className="site-icon size-4 shrink-0 object-contain" alt="" src={src} onError={()=>setFailed(src)}/>;
}

// Keep the row itself for drag targets, range selection and keyboard navigation.
// Only the contents crossing the overscan boundary need to render on scroll.
function tabViewport(root: () => Element | null) {
  const rows = new Map<Element, (visible: boolean) => void>();
  let observer: IntersectionObserver | undefined;
  return (row: HTMLElement, update: (visible: boolean) => void) => {
    observer ??= new IntersectionObserver(entries => {
      for (const entry of entries) rows.get(entry.target)?.(entry.isIntersecting);
    }, {root: root(), rootMargin: "304px"});
    rows.set(row, update);
    observer.observe(row);
    return () => {
      observer?.unobserve(row);
      rows.delete(row);
      if (!rows.size) {
        observer?.disconnect();
        observer = undefined;
      }
    };
  };
}

function TabContents({id, initial, active, watch, elements, children}: {
  id: number;
  initial: boolean;
  active: boolean;
  watch: ReturnType<typeof tabViewport>;
  elements: Map<number, HTMLDivElement>;
  children: () => React.ReactNode;
}) {
  const [visible, setVisible] = useState(initial);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const row = elements.get(id);
    if (!row) return;
    const stop = watch(row, setVisible);
    const focus = () => setFocused(true);
    const blur = () => setFocused(false);
    row.addEventListener("focusin", focus);
    row.addEventListener("focusout", blur);
    return () => {
      stop();
      row.removeEventListener("focusin", focus);
      row.removeEventListener("focusout", blur);
    };
  }, [watch, elements, id]);
  return active || visible || focused ? children() : null;
}

function Tabs({
  companion,
  bookmarks,clearLoose,onPinTabs,iconRail,numberBindings,readingProgress,smartTabs=false,pinBadges=true,onMute,failed=[],splitDrag,groups,onGroup,onAssign,onNewInGroup,vertical, hidden, sleeping, siteIcons, newTabKey,
  tabs, numbered=tabs,
  activeId,
  onSelect,
  onClose,
  onAdd,
  onReorder,
  split,
  onOpenSplitMenu,
}: Props) {
  const t = useTranslate();
  const [selectedIds, setSelectedIds] = useState<number[]>([activeId]);
  const anchorId = useRef(activeId);
  const drag=useTabDrag(vertical,selectedIds,onReorder,onAssign,splitDrag,onPinTabs);

  const scrolling = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const tabElements = useRef(new Map<number, HTMLDivElement>());

  useEffect(() => {
    const openIds = new Set(tabs.map((tab) => tab.id));
    setSelectedIds((current) => {
      const valid = current.filter((id) => openIds.has(id));
      if(!valid.includes(activeId))return [activeId];
      return valid.length===current.length?current:valid;
    });
  }, [activeId, tabs]);

  // Title and loading updates should not pull the strip back while the user scrolls.
  const activeTab = tabs.find(tab => tab.id === activeId);
  const collapsedActive = groups.some(group => group.id === activeTab?.group && group.collapsed) ? activeId : "";
  const activeRegular = !!activeTab && !activeTab.pinned && activeId !== split?.firstId && activeId !== split?.secondId;
  const stripLayout = vertical ? "" : [
    ...tabs.map(t => [t.id,t.pinned,t.group].join(":")),
    ...groups.map(g => [g.id,g.name,g.collapsed,g.parent].join(":")),
    split?.firstId,split?.secondId,collapsedActive,smartTabs&&sleeping.join(","),smartTabs&&activeId
  ].join("|");
  useLayoutEffect(() => {
    const list = drag.list.current;
    const frame = strip.current;
    if (hidden || !list || !frame) return;
    if (vertical) {
      list.removeAttribute("data-compact-tabs");
      list.style.removeProperty("--tab-width");
      return;
    }
    const layout = () => {
      const tabs = list.querySelectorAll('[role=tab]:not([data-pin],[data-pane],[data-folded])');
      const fixed = list.querySelectorAll<HTMLElement>('.pin-strip, .collection-heading, .split-pair, [data-folded]');
      // Size from the frame between the toolbar controls. The list's width
      // already reflects compaction and can't tell us how much room is free.
      const newTabButton = list.nextElementSibling as HTMLElement;
      let available = frame.clientWidth - newTabButton.offsetWidth - 4 - 8;
      const lane = newTabButton.nextElementSibling;
      if (lane) available -= parseFloat(getComputedStyle(lane).minWidth) || 0;
      const pins = list.querySelector<HTMLElement>(".pin-strip");
      if (pins) {
        const cap = Math.max(0, Math.floor(available * (scrolling.current?.childElementCount ? 0.4 : 1))) + "px";
        if (pins.style.maxWidth !== cap) pins.style.maxWidth = cap;
      }
      available -= 2 * Math.max(0, tabs.length + fixed.length - 1);
      fixed.forEach(item => { available -= item.offsetWidth; });
      const ideal = Math.floor(available / Math.max(1, tabs.length));
      const compact = ideal < 52;
      const remaining = compact && activeRegular && tabs.length > 1
        ? Math.floor((available - 52) / (tabs.length - 1)) : ideal;
      const width = Math.min(232, Math.max(24, remaining));
      const widthValue = width + "px";
      if (list.style.getPropertyValue("--tab-width") !== widthValue || list.hasAttribute("data-compact-tabs") !== compact) {
        list.style.setProperty("--tab-width", widthValue);
        list.toggleAttribute("data-compact-tabs", compact);
        list.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    };
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [vertical, hidden, stripLayout, activeRegular, drag.list, !!companion]);

  useLayoutEffect(() => {
    if (!hidden) tabElements.current.get(activeId)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId, activeTab?.pinned, vertical, iconRail, hidden, stripLayout, collapsedActive]);

  function selectTab(tabId: number, event: Pick<MouseEvent,"ctrlKey"|"metaKey"|"shiftKey">) {
    const toggle=event.ctrlKey||event.metaKey;
    const visible=tabs.filter(t=>tabElements.current.has(t.id)).map(t=>t.id);
    const next=selectIds(visible,selectedIds,anchorId.current,tabId,toggle,event.shiftKey);
    setSelectedIds(next);
    if(!event.shiftKey)anchorId.current=next.includes(tabId)?tabId:next[0];
    if(!toggle||!next.includes(activeId))onSelect(next.includes(tabId)?tabId:next[0]);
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

  const watch = useMemo(() => tabViewport(() => scrolling.current), []);
  const windowed = tabs.length > 64;
  const activeIndex = windowed ? tabs.findIndex(tab => tab.id === activeId) : 0;
  const radius = vertical ? 26 : 56;
  const initialIds = windowed
    ? new Set(tabs.slice(Math.max(0, activeIndex - radius), activeIndex + radius + 1).map(tab => tab.id))
    : undefined;
  const selectedSet = new Set(selectedIds);
  const failedSet = new Set(failed);
  const sleepingSet = new Set(sleeping);
  const hints = new Map<number,number>();
  if (numberBindings) {
    for (const n of [1,2,3,4,5,6,7,8,9] as const) {
      const target = numbered[tabIndex(n, numbered.length)];
      if (target && !hints.has(target.id) && numberBindings[`tab${n}`]===`Ctrl+${n}`) hints.set(target.id,n);
    }
  }
  function renderTab(tab: Tab, position?: string) {
          const count=pinBadges&&tab.pinned&&unreadCount(tab.title);
          const active = tab.id === activeId;
          const selected = selectedSet.has(tab.id);
          const error = failedSet.has(tab.id);
          const asleep = sleepingSet.has(tab.id);
          const inSplit = position !== undefined;
          const contents = () => <>
              {position && !iconRail && <svg aria-label={position} viewBox="0 0 16 16" className="size-3.5 shrink-0 opacity-70"
                style={{transform: split?.orientation === "stacked" ? "rotate(90deg)" : undefined}}>
                <rect x="1" y="2" width="14" height="12" rx="2" stroke="currentColor" fill="none"/>
                <rect x={tab.id === split?.firstId ? 3 : 9} y="4" width="4" height="8" rx="1" fill="currentColor"/>
              </svg>}
              {error?<span aria-label="Page failed to load" className="grid size-4 shrink-0 place-items-center rounded-full bg-orange-500/20 text-xs font-bold text-orange-700 dark:text-orange-300">!</span>:tab.url === "micro://settings" ? <SettingsIcon className="size-4 shrink-0" /> : /^https?:/.test(tab.url) ? (
                <Favicon url={tab.url} enabled={siteIcons}/>
              ) : !tab.url ? (
                <GlobeIcon className="site-icon site-globe size-4 shrink-0 opacity-70" />
              ) : (
                <img src="/micro-icon.png" alt="" className="size-4 shrink-0 object-contain" />
              )}
              {(tab.muted||tab.audible)&&<span className="tab-audio"><button type="button"
                aria-label={tab.muted?"Unmute tab":"Mute tab"} title={tab.muted?"Unmute tab":"Mute tab"}
                onPointerDown={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}
                onClick={e=>{e.stopPropagation();void onMute(selected?selectedIds:[tab.id],!tab.muted)}}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 9h4l5-4v14l-5-4H3Z"/><path d={tab.muted?"m16 10 5 5m0-5-5 5":"M16 9q3 3 0 6M19 6q6 6 0 12"}/>
                </svg></button></span>}
              {hints.has(tab.id) && <kbd aria-hidden className="tab-hint">{hints.get(tab.id)}</kbd>}
              {count&&<span aria-label={count+" unread"} className="pointer-events-none absolute right-0 top-0 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-semibold leading-4 text-white ring-1 ring-white group-hover:opacity-0 dark:ring-zinc-800">{count}</span>}
              <span className="tab-name truncate">{!tab.url ? t(tab.title) : tab.title}</span>
              {active&&selectedIds.length>1&&<span className="tab-name shrink-0 rounded-full bg-black/10 px-1.5 text-[11px] font-medium tabular-nums dark:bg-white/15" title={selectedIds.length+" tabs selected"}>{selectedIds.length}</span>}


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
          </>;
          return (
            <div
              key={tab.id}
              role="tab" data-tab-id={tab.id}
              data-pane={position} data-pin={tab.pinned && !inSplit || undefined}
              data-asleep={asleep||undefined}
              data-folded={smartTabs&&!vertical&&asleep&&!active&&!tab.pinned&&!inSplit&&!tab.audible||undefined}
              aria-selected={selected} data-active={active} data-multi={selected && selectedIds.length>1}
              aria-current={active?"page":undefined}
              aria-label={`${tab.title}${tab.pinned?", pinned":""}${asleep?", sleeping":""}${selected ? ", selected" : ""}${inSplit ? ", in split view" : ""}`}
              title={(error?"Page failed to load · Reload to retry · ":"")+(asleep ?  "Sleeping · Select to wake · " : "") + tab.title + (position ? " - " + position : "")}
              tabIndex={0}
              {...drag.handlers(tab.id)}
              onClick={event=>{if(!drag.suppressClick.current || event.detail===0)selectTab(tab.id,event);}}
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
                if (event.target===event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                  selectTab(tab.id,event);
                }
              }}
              className={`group relative flex select-none ${vertical ? "h-9 w-full gap-2.5 px-2" : "h-8 gap-2 px-3"} shrink-0 cursor-pointer items-center rounded-[9px] border text-[13px] motion-safe:hover:transition-colors motion-safe:hover:duration-150 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-500 ${
                active
                  ? "border-zinc-300 bg-white shadow-sm text-zinc-900 dark:border-[#414145] dark:bg-[#3b3b3f] dark:text-white"
                  : "border-transparent bg-transparent text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-[#303034] dark:hover:text-zinc-100"
              }`}
            >
              {active && readingProgress && /^https?:/.test(tab.url) && <span aria-hidden className="reading-fill"/>}
              {initialIds && !tab.pinned && !inSplit
                ? <TabContents id={tab.id} active={active} initial={initialIds.has(tab.id)} watch={watch} elements={tabElements.current}>
                    {contents}
                  </TabContents>
                : contents()}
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
    return <div key="split" data-anchor={pairHead?.id} role="group" aria-label={stacked?"Stacked split":"Side by side split"}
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
    for(const id of [tab.group,collections.get(tab.group)?.parent]) {
      if(id==null)continue;
      if(!members.has(id))members.set(id,[]);
      members.get(id)!.push(tab);
    }
  }

  const pins = tabs.filter(tab => tab.pinned && !inPair(tab)).map(renderUnit);
  function renderMember(tab:Tab,parent?:number):React.ReactNode {
    if(tab.pinned&&!inPair(tab))return null;
    const direct=tab.group===null?undefined:collections.get(tab.group);
    if(!direct || direct.id===parent)return renderUnit(tab);
    const group=parent===undefined && direct.parent!=null ? collections.get(direct.parent)??direct : direct;
    const items=members.get(group.id)!;
    if(tab!==items[0])return null;
    const visible=group.collapsed?items.filter(item=>item.id===activeId || inPair(item)):items;
    return <div key={"group"+group.id} role="group" aria-label={group.name}
      className={"tab-collection "+(vertical?"rail":"strip")}
      style={{"--group-color":group.color} as React.CSSProperties}
      data-anchor={items[0].id}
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
          <FolderIcon open={!group.collapsed} className="size-4 shrink-0" />
          <span className="truncate">{group.name}</span>
          <span className="text-[11px] font-medium tabular-nums opacity-70">{items.length}</span>
        </button>
        {vertical&&<button type="button" className="collection-action" title={t("New tab in group")}
          aria-label={"New tab in "+group.name} onClick={()=>onNewInGroup(group.id)}><PlusIcon className="size-3.5"/></button>}
        <button type="button" className="collection-action" title={t("Group options")}
          aria-label={"Edit "+group.name} aria-haspopup="dialog" onClick={()=>onGroup(group.id,true)}>⋯</button>
      </div>
      {visible.length>0&&<div className="collection-tabs">{visible.map(item=>group.collapsed || group.parent!=null ? renderUnit(item) : renderMember(item,group.id))}</div>}
    </div>;
  }
  const separate=vertical&&!iconRail;
  const loose=separate?tabs.filter(tab=>tab.group===null&&!tab.pinned&&!inPair(tab)):[];
  const regular=separate?tabs.filter(tab=>tab.group===null).map(tab=>renderMember(tab)):tabs.map(tab=>renderMember(tab));

  return (
    <div ref={strip} className={vertical ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-clip" : "flex h-10 min-w-0 flex-1 items-center"}>
      <div role="tablist" aria-multiselectable="true" aria-label={selectedIds.length>1?selectedIds.length+" tabs selected":"Tabs"}
        onKeyDown={event=>{
          if (event.ctrlKey && !event.altKey && !event.shiftKey && event.key.toLowerCase()==="a") {
            event.preventDefault();
            event.stopPropagation();
            setSelectedIds(numbered.map(tab=>tab.id));
          }
          if(event.key==="Escape"){anchorId.current=activeId;setSelectedIds([activeId]);}
        }} ref={drag.list}
        onWheel={event => {
          if (vertical || event.ctrlKey || event.deltaX) return;
          const pins = (event.target as Element).closest<HTMLElement>(".pin-strip");
          const lane = pins && pins.scrollWidth > pins.clientWidth ? pins : scrolling.current;
          if (lane && lane.scrollWidth > lane.clientWidth)
            lane.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 32 : 1);
        }} aria-orientation={vertical ? "vertical" : "horizontal"}
        className={vertical
          ? "flex min-h-0 flex-1 flex-col gap-0.5 px-0.5 pt-1 pb-2"
          : "flex min-w-0 items-center gap-0.5 p-1 [scrollbar-width:none]"}>
        {vertical&&!pins.length&&onPinTabs&&<div className="pin-target" aria-hidden="true">{t("Pin tab")}</div>}
        {pins.length > 0 && <div className={vertical ? "pin-grid" : "pin-strip"}
          data-mixed={pins.length < tabs.length || undefined} role="group" aria-label="Pinned tabs">
          {pins}
        </div>}
        {bookmarks}
        <div ref={scrolling} className={vertical
          ? "scrolling-rail flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto"
          : "scrolling-tabs flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]"}>
          {separate&&<>
            {tabs.filter(tab=>tab.group!==null).map(tab=>renderMember(tab))}
            <div className="loose-tabs">
              {tabs[0]?.private&&<button type="button" aria-label={t("New tab")} onClick={onAdd} title={"New tab ("+newTabKey+")"}><PlusIcon className="size-4"/>{t("New tab")}</button>}
              {!!loose.length&&clearLoose&&<button type="button" className="clear-loose" title="Close ungrouped tabs, keeping pins and split views"
                onClick={async event=>{
                  const button=event.currentTarget;
                  const ids=loose.map(tab=>tab.id);
                  const animations:Animation[]=[];
                  button.disabled=true;
                  try{
                    if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
                      for(const id of ids){
                        const node=tabElements.current.get(id);
                        if(node)animations.push(node.animate([{opacity:1,transform:"translateX(0)"},{opacity:0,transform:"translateX(24px)"}],
                          {duration:160,easing:"ease-in",fill:"forwards"}));
                      }
                      await Promise.allSettled(animations.map(animation=>animation.finished));
                    }
                    if(button.isConnected)await clearLoose(ids);
                  }finally{
                    animations.forEach(animation=>animation.cancel());
                    button.disabled=false;
                  }
                }}>{t("Clear")}</button>}
            </div>
          </>}
          {regular}
        </div>
      </div>
        {!vertical && <div className="flex shrink-0 items-center">
        <button type="button" aria-label={t("New tab")} title={"New tab ("+newTabKey+")"} onClick={onAdd}
          className="ml-1 grid size-8 shrink-0 place-items-center rounded-full text-zinc-500 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-white/10">
          <PlusIcon className="size-4"/>
        </button>
        {smartTabs&&<TabPicker tabs={tabs} activeId={activeId} select={onSelect} siteIcons={siteIcons}/>}
        </div>}
        {!vertical && <div className={`grid h-full flex-1 items-end ${companion?"min-w-[clamp(60px,14vw,180px)]":""}`} data-tauri-drag-region>{companion}</div>}
      </div>

  );
}

export default memo(Tabs);

function TabPicker({tabs,activeId,select,siteIcons}:{tabs:Tab[];activeId:number;select:(id:number)=>void;siteIcons:boolean}){
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState("");
  const button=useRef<HTMLButtonElement>(null);
  const popup=useToolRect<HTMLDivElement>(true,open,String(activeId));
  useLayoutEffect(()=>{
    if(!open)return;
    const outside=(e:PointerEvent)=>{
      if(!popup.current?.contains(e.target as Node)&&!button.current?.contains(e.target as Node))setOpen(false);
    };
    const close=()=>setOpen(false);
    window.addEventListener("pointerdown",outside,true);
    window.addEventListener("blur",close);
    return ()=>{
      window.removeEventListener("pointerdown",outside,true);
      window.removeEventListener("blur",close);
    };
  },[open]);
  const term=query.trim().toLowerCase();
  const matches=open?tabs.filter(tab=>(tab.title+" "+tab.url).toLowerCase().includes(term)):[];
  function choose(id:number){setOpen(false);select(id)}
  return <>
    <button ref={button} className="tab-count" aria-label={"Show all "+tabs.length+" tabs"} aria-expanded={open}
      onClick={()=>{setQuery("");setOpen(!open)}}>{tabs.length}</button>
    {open&&<div className="tab-picker" ref={popup} role="dialog" aria-label="Open tabs"
      style={{left:Math.max(8,Math.min(innerWidth-320,(button.current?.getBoundingClientRect().right??320)-300))}}
      onKeyDown={e=>{
        e.stopPropagation();
        if(e.key==="Escape"){setOpen(false);button.current?.focus()}
        if(e.key==="Enter"&&e.target instanceof HTMLInputElement&&matches.length)choose(matches[0].id);
      }} onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget)&&e.relatedTarget!==button.current)setOpen(false)}}>
      <input autoFocus type="search" placeholder="Search tabs" aria-label="Search tabs" value={query} onChange={e=>setQuery(e.target.value)}/>
      {matches.map(tab=><button key={tab.id} aria-current={activeId===tab.id?"page":undefined} title={tab.url}
        onClick={()=>choose(tab.id)}><Favicon enabled={siteIcons} url={tab.url}/><span className="truncate">{tab.title}</span></button>)}
      {!matches.length&&<p className="p-2">No matching tabs</p>}
    </div>}
  </>;
}
