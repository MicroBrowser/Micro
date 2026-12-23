import { useLayoutEffect, useRef, useState } from "react";
import type { useBrowser } from "../useBrowser";
import { useTranslate } from "../locale";
import { Favicon } from "./Tabs";
import { GlobeIcon, SearchIcon, TasksIcon } from "./Icons";
import { useToolRect } from "./useToolRect";

type Browser = ReturnType<typeof useBrowser>;

export default function AddMenu({ browser, compact = false }: { browser: Browser; compact?: boolean }) {
  const t = useTranslate();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return <>
    <button ref={trigger} type="button" className="split-add" aria-expanded={open}
      aria-haspopup="dialog" aria-label={t("Add to split view")} title={t("Add to split view")}
      onClick={() => setOpen(value => !value)}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none"
        stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <rect x="2" y="3" width="16" height="14" rx="3"/><path d="M8 3v14m3-7h4m-2-2v4"/>
      </svg>
      {!compact && <span className="truncate">{t("Add")}</span>}
    </button>
    {open && <Choices browser={browser} trigger={trigger} dismiss={setOpen}/>}
  </>;
}

function Choices({ browser, trigger, dismiss }: {
  browser: Browser;
  trigger: React.RefObject<HTMLButtonElement | null>;
  dismiss: (open: false) => void;
}) {
  const t = useTranslate();
  const { active, settings } = browser;
  const menu = useToolRect<HTMLDivElement>(true, true, String(active.id));
  const [query, setQuery] = useState("");
  useLayoutEffect(() => {
    const box = menu.current!;
    const anchor = trigger.current!;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, rect.right - box.offsetWidth)) + "px";
      box.style.top = Math.max(8, Math.min(innerHeight - box.offsetHeight - 8, rect.bottom + 6)) + "px";
    };
    box.showPopover();
    place();
    box.querySelector<HTMLElement>("input, button")?.focus({preventScroll:true});
    const outside = (event: Event) => {
      if (!event.composedPath().includes(anchor) && !event.composedPath().includes(box)) dismiss(false);
    };
    const close = () => dismiss(false);
    const observer = new ResizeObserver(place);
    observer.observe(box);
    window.addEventListener("resize", place);
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("focusin", outside);
    window.addEventListener("blur", close);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("focusin", outside);
      window.removeEventListener("blur", close);
      if (box.matches(":popover-open")) box.hidePopover();
    };
  }, [trigger, menu, dismiss]);

  function choose(target: Parameters<Browser["addPane"]>[0]) {
    dismiss(false);
    void browser.addPane(target);
  }
  const term = query.trim().toLowerCase();
  const tabs = browser.tabs.filter(tab => tab.id !== active.id && tab.pinned === active.pinned &&
    tab.group === active.group && tab.private === active.private && /^https?:/.test(tab.url) &&
    (!term || (tab.title + " " + tab.url).toLowerCase().includes(term)));
  return <div ref={menu} popover="manual" role="dialog" aria-label={t("Add to split view")}
    className="split-add-menu" onKeyDown={event => {
      if (event.key === "Escape") {
        event.stopPropagation();
        dismiss(false);
        trigger.current?.focus();
      }
    }}>
    <h2 className="px-2 py-1 text-xs font-medium opacity-70">{t("Add to split view")}</h2>
    <div className="split-actions">
      <button onClick={() => choose("webpage")}><GlobeIcon className="size-5"/>{t("Webpage")}</button>
      {!active.private && settings.notesEnabled && active.url !== "micro://notes" &&
        <button onClick={() => choose("notes")}>
          <svg className="size-5" aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
            <path d="M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8M8 12h4"/>
          </svg>{t("Notes")}
        </button>}
      {!active.private && settings.tasksEnabled && active.url !== "micro://tasks" &&
        <button onClick={() => choose("tasks")}><TasksIcon className="size-5"/>{t("Tasks")}</button>}
    </div>
    {(tabs.length > 0 || query) && <>
      <label className="mx-1 mt-1 flex shrink-0 items-center gap-2 rounded-lg bg-black/5 px-3 py-2 dark:bg-white/10">
        <SearchIcon className="size-4 opacity-60"/>
        <input className="min-w-0 flex-1 bg-transparent outline-none" type="search" value={query}
          aria-label={t("Search tabs")} placeholder={t("Search tabs")} onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && tabs[0]) choose({tab: tabs[0].id}); }}/>
      </label>
      <div className="mt-1 max-h-56 overflow-y-auto">
        {tabs.map(tab => <button key={tab.id} title={tab.title || tab.url} onClick={() => choose({tab: tab.id})}
          className="flex h-9 w-full items-center gap-2 px-2 text-left">
          <Favicon url={tab.url} enabled={settings.siteIcons && !active.private}/>
          <span className="truncate" dir="auto">{tab.title || tab.url}</span>
        </button>)}
        {!tabs.length && <p className="p-3 opacity-65">{t("No matching tabs")}</p>}
      </div>
    </>}
  </div>;
}
