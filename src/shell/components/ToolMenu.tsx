import { useEffect, useLayoutEffect, useRef } from "react";
import type { useBrowser } from "../useBrowser";
import { useToolRect } from "./useToolRect";
import "./ToolMenu.css";

const paths = {
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 7 0 0 1 16 0",
  notes: "M5 4h14v17H5z M8 2v4m4-4v4m4-4v4M9 11h6M9 15h4",
  tasks: "M3 6l2 2 3-4M11 6h10M3 13l2 2 3-4M11 13h10M11 20h10",
  time: "M5 3h14M5 21h14M7 3c0 6 10 11 10 18M17 3c0 6-10 11-10 18",
  history: "M3 5v6h6M3 11a9 9 0 1 1 2 7M12 7v5l3 2",
  downloads: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  bookmarks: "M6 21V4h12v17l-6-4z",
  settings: "M4 9l2-4 4 1 2-3 4 1 1 4 4 2v4l-4 2-1 4-4 1-2-3-4 1-2-4 2-3z M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0",
  privateWindow: "M2 12h20M5 12l3-8 4 1 4-1 3 8M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-12 0h6",
};

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

export default function ToolMenu({ browser }: { browser: ReturnType<typeof useBrowser> }) {
  const { settings, vertical } = browser;
  const { toolsOpen: open, setToolsOpen: setOpen } = browser;
  useEffect(() => () => setOpen(false), [setOpen]);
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
    place();
    el.querySelector("button")?.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, vertical]);
  useEffect(() => {
    const footer = vertical ? trigger.current?.closest("footer") : null;
    if (!footer) return;
    const show = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      setOpen(true);
    };
    footer.addEventListener("contextmenu", show);
    return () => footer.removeEventListener("contextmenu", show);
  }, [vertical]);
  type Item = [Exclude<keyof typeof paths,"profile"|"privateWindow">, string, () => void];
  const items: Item[] = [];
  if (settings.notesEnabled) items.push(["notes", "Notes", () => browser.toggleNotes(false)]);
  if (settings.tasksEnabled) items.push(["tasks", "Tasks", () => browser.openTasks()]);
  items.push(["time", "Time", () => browser.openLibrary("time")],
    ["history", "History", () => browser.openLibrary("history")],
    ["downloads", "Downloads", browser.openDownloads],
    ["bookmarks", "Bookmarks", () => browser.openLibrary("bookmarks")],
    ["settings", "Settings", browser.openSettings]);
  return <>
    <button ref={trigger} aria-label="Browser menu" title="Browser menu" aria-haspopup="menu" aria-expanded={open}
      className="tool-launch" onClick={() => setOpen(!open)} onContextMenu={event => {
        event.stopPropagation(); event.preventDefault(); setOpen(true);
      }}><Icon name="profile" /></button>
    {open && <div ref={menu} role="menu" aria-label="Browser tools" className="tool-menu" popover="auto"
      onToggle={event => { if (event.newState === "closed") setOpen(false); }}
      onClick={event => { if ((event.target as Element).closest("button")) setOpen(false); }}
      onKeyDown={event => {
        if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); return; }
        const buttons = [...event.currentTarget.querySelectorAll("button")];
        const pos = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          buttons[(pos + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length].focus();
        }
      }}>
      <div className="tool-profile"><Icon name="profile" />Personal
        <button role="menuitem" aria-label="Private browsing" title={settings.shortcuts.privateWindow}
          onClick={() => browser.switchSession()}><Icon name="privateWindow" /></button>
      </div>
      {items.map(([key, label, run]) => <button key={key} role="menuitem" data-divider={key === "history" || key === "settings" || undefined}
        onClick={() => { if (key !== "notes") browser.closeNotes(); run(); }}><Icon name={key} />{label}<kbd>{settings.shortcuts[key]}</kbd></button>)}
    </div>}
  </>;
}
