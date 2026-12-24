import {Avatar} from "./Avatar";
import "./Profiles.css";
import {useTranslate} from "../locale";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { useBrowser } from "../useBrowser";
import { useToolRect } from "./useToolRect";
import { RecentItems } from "./Library";
import "./ToolMenu.css";

import { ToolIcon as Icon, paths } from "./ToolIcon";

export default function ToolMenu({ browser }: { browser: ReturnType<typeof useBrowser> }) {
  const t=useTranslate();
  const { settings, vertical, identity, roster } = browser;
  const { toolsOpen: open, setToolsOpen: setOpen } = browser;
  useEffect(() => () => setOpen(false), [setOpen]);
  const [recent, setRecent] = useState<"history" | "downloads" | null>(null);
  const [switching,setSwitching] = useState(false);
  const [error,setError] = useState("");
  async function switchTo(id:string) {
    if(switching) return;
    setSwitching(true);
    setOpen(false);
    setError("");
    try {
      await browser.changeProfile({kind:"switch",id});
    } catch (reason) {
      setOpen(true);
      setError(String(reason));
      setSwitching(false);
    }
  }
  const timer = useRef(0);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => {
    if (!open) { setRecent(null); setError(""); }
    return cancel;
  }, [open]);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useToolRect<HTMLDivElement>(true, open, String(vertical));
  useLayoutEffect(() => {
    const el = menu.current;
    if (!open || !el) return;
    const place = () => {
      const box = trigger.current!.getBoundingClientRect();
      el.style.left = Math.max(6, Math.min(innerWidth - el.offsetWidth - 6, vertical ? box.left : box.right - el.offsetWidth)) + "px";
      el.style.top = Math.max(6, Math.min(innerHeight - el.offsetHeight - 6, vertical ? box.top - el.offsetHeight - 6 : box.bottom + 6)) + "px";
    };
    if (!el.matches(":popover-open")) el.showPopover();
    const outside = (event:PointerEvent) => {
      const path=event.composedPath();
      if(!path.includes(el) && !path.includes(trigger.current!)) setOpen(false);
    };
    const dismiss = () => setOpen(false);
    window.addEventListener("blur", dismiss);
    window.addEventListener("pointerdown", outside, true);
    const size = new ResizeObserver(place);
    size.observe(el);
    place();
    el.querySelector("button")?.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    return () => {
      size.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("blur", dismiss);
      window.removeEventListener("pointerdown", outside, true);
    };
  }, [open, vertical, setOpen, settings.sidebarRight]);
  type Item = [Exclude<keyof typeof paths,"profile"|"privateWindow">, string, () => void];
  const items: Item[] = [];
  if (settings.notesEnabled) items.push(["notes", "Notes", () => browser.toggleNotes(false)]);
  if (settings.tasksEnabled) items.push(["tasks", "Tasks", () => browser.openTasks()]);
  if (settings.timeEnabled) items.push(["time", "Time", () => browser.openLibrary("time")]);
  items.push(
    ["history", "History", () => browser.openLibrary("history")],
    ["downloads", "Downloads", browser.openDownloads],
    ["bookmarks", "Bookmarks", () => browser.openLibrary("bookmarks")]);
  return <>
    <button ref={trigger} disabled={switching} aria-busy={switching} aria-label={t("Browser menu")} title={t("Browser menu")} aria-haspopup="menu" aria-expanded={open}
      className="tool-launch" onClick={() => { browser.setPanel(null); setOpen(!open); }} onContextMenu={event => {
        event.stopPropagation(); event.preventDefault(); browser.setPanel(null); setOpen(true);
      }}>{identity && (identity.id!=="personal"||roster!.profiles.length>1||identity.name!=="Personal"||identity.color!==0||identity.avatar)?<Avatar profile={identity}/>:<Icon name="profile" />}</button>
    {!open && browser.panel?.kind === "downloads" && <RecentItems browser={browser} kind="downloads" />}
    {open && <div ref={menu} role="menu" aria-label="Browser tools" className="tool-menu" popover="auto"
      onPointerLeave={() => { cancel(); setRecent(null); }}
      onToggle={event => { if (event.newState === "closed") setOpen(false); }}
      onClick={event => { if ((event.target as Element).closest("button")) setOpen(false); }}
      onKeyDown={event => {
        if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); return; }
        const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled")];
        const pos = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          buttons[(pos + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length].focus();
        }
      }}>
      <div className="tool-profile">
        <button className="profile-name" role="menuitem" title="Manage profiles" onClick={()=>browser.openProfiles()}>
          {identity?<Avatar profile={identity}/>:<Icon name="profile" />}<span>{identity?.name??t("Personal")}</span>
        </button>
        {roster && roster.profiles.length>1&&<div className="profile-others">
          {roster.profiles.filter(p=>p.id!==roster.active).map(p=>
            <button key={p.id} role="menuitem" title={p.name} aria-label={"Switch to "+p.name}
              className="switch-profile" disabled={switching} onClick={()=>void switchTo(p.id)}><Avatar profile={p}/></button>)}
        </div>}
        <button role="menuitem" className="private-chip" aria-label={t("Private browsing")} title={settings.shortcuts.privateWindow}
          onClick={() => browser.switchSession()}><Icon name="privateWindow" /></button>
      </div>
      {error && <p role="alert" className="px-2 py-1 text-xs break-words">{error}</p>}
      {items.map(([key, label, run]) => <button key={key} role="menuitem" data-divider={key === "history" || undefined}
        onPointerEnter={() => {
          cancel();
          setRecent(null);
          if ((key === "history" || key === "downloads") && innerWidth >= 600) {
            timer.current = window.setTimeout(() => setRecent(key), 350);
          }
        }}
        onPointerLeave={cancel}
        onClick={() => { if (key !== "notes") browser.closeNotes(); run(); }}><Icon name={key} />{t(label)}<kbd>{settings.shortcuts[key]}</kbd></button>)}
      {browser.microCommands().filter(command=>command.inProfile).map(command=>
        <button role="menuitem" key={command.label} data-divider={command.icon==="settings"||undefined}
          onPointerEnter={()=>{cancel();setRecent(null)}} onClick={command.run}>
          <svg viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={command.icon==="settings"?paths.settings:command.icon}/></svg>
          {t(command.label)}{command.shortcut&&<kbd>{command.shortcut}</kbd>}
        </button>)}
      {recent && menu.current && <RecentItems key={recent} browser={browser} kind={recent} anchor={menu.current} />}
    </div>}
  </>;
}
