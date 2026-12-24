import {Glyph as UiMark} from "./Glyph";
import { useLayoutEffect, useState, useRef, type KeyboardEvent } from "react";
import { useTranslate } from "../locale";
import { CheckIcon } from "./Icons";
import { useToolRect } from "./useToolRect";
import "./ChromeMenu.css";

type MenuItem = {
  id: string;
  label: string;
  enabled: boolean;
  commands?:{label:string;shortcut?:string;run:()=>void}[];
  choices?: {id:string;label:string;checked:boolean;run:()=>void}[];
  shortcut?: string;
  checked?: boolean;
  run: () => void;
};

export default function ChromeMenu({ point, groups, close }: {
  point: { x: number; y: number };
  groups: MenuItem[][];
  close: () => void;
}) {
  const t = useTranslate();
  const [micro,setMicro]=useState(false);
  const [layout,setLayout]=useState(false);
  const visible=groups.map(group=>group.filter(item=>item.enabled||item.id==="reopenTab")).filter(group=>group.length);
  const ref = useToolRect<HTMLDivElement>(true, true, "");
  const previousFocus = useRef<Element | null>(null);
  const enabledItems = () => [...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];

  useLayoutEffect(() => {
    const menu = ref.current!;
    if (!menu.contains(document.activeElement)) previousFocus.current = document.activeElement;
    const place = () => {
      menu.style.left = Math.max(6, Math.min(point.x, innerWidth - menu.offsetWidth - 6)) + "px";
      menu.style.top = Math.max(6, Math.min(point.y, innerHeight - menu.offsetHeight - 6)) + "px";
    };
    const outside = (event: PointerEvent) => {
      if (!event.composedPath().includes(menu)) close();
    };
    if (!menu.matches(":popover-open")) menu.showPopover();
    place();
    const observer=new ResizeObserver(place);
    observer.observe(menu);
    enabledItems()[0]?.focus({ preventScroll: true });
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("resize", place);
    window.addEventListener("blur", close);
    return () => {
      observer.disconnect();
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("blur", close);
    };
  }, [point, close, ref]);

  const commands=visible.flat().find(item=>item.commands)?.commands;
  function back(){
    setMicro(false);
    requestAnimationFrame(()=>ref.current?.querySelector<HTMLButtonElement>("[data-micro]")?.focus());
  }
  useLayoutEffect(()=>{
    if(micro)ref.current?.querySelector<HTMLButtonElement>("[data-command]")?.focus();
  },[micro,ref]);
  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if(micro&&["Escape","ArrowLeft"].includes(event.key)){
      event.preventDefault();event.stopPropagation();back();return;
    }
    if(layout && ["Escape","ArrowLeft"].includes(event.key)){
      event.preventDefault();event.stopPropagation();setLayout(false);
      ref.current?.querySelector<HTMLButtonElement>("[aria-expanded=true]")?.focus();return;
    }
    if(event.key==="ArrowRight" && (event.target as HTMLElement).closest("[aria-expanded]")){
      if((event.target as HTMLElement).closest("[data-micro]")){
        setMicro(true);setLayout(false);
        requestAnimationFrame(()=>ref.current?.querySelector<HTMLButtonElement>("[data-command]")?.focus());return;
      }
      setLayout(true);
      requestAnimationFrame(()=>ref.current?.querySelector<HTMLButtonElement>('[role=menuitemradio][aria-checked=true]')?.focus());return;
    }
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (previousFocus.current instanceof HTMLElement) previousFocus.current.focus({ preventScroll: true });
      }
      close();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const buttons = enabledItems();
    if (!buttons.length) return;
    const current = buttons.findIndex(button => button === document.activeElement);
    const offset = event.key === "ArrowUp" ? -1 : 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 :
      (current + offset + buttons.length) % buttons.length;
    event.preventDefault();
    buttons[next].focus();
  }

  return <div ref={ref} popover="manual" role="menu" aria-label={t("Browser menu")}
    className="chrome-context-menu" onKeyDown={keys} onContextMenu={event => event.preventDefault()}>
    {micro&&commands?<div className="micro-submenu">
      <button role="menuitem" onClick={back} aria-label="Back to browser menu"><span className="flex items-center gap-2"><UiMark name="left"/>Micro</span></button>
      <hr/>
      {commands.map(command=><button key={command.label} role="menuitem" data-command
        onClick={()=>{close();command.run()}}><span>{t(command.label)}</span>{command.shortcut&&<kbd>{command.shortcut}</kbd>}</button>)}
    </div>:visible.map((group, index) => <div key={group[0].id} role="group">
      {index > 0 && <hr role="separator" />}
      {group.map(item => item.commands?<div key={item.id}>
        <button data-micro role="menuitem" aria-expanded={micro} onClick={()=>{setMicro(!micro);setLayout(false)}}>
          <span className="flex items-center gap-2"><img alt="" width="16" height="16" src="/micro-icon.png"/>Micro</span>›
        </button>

      </div>:item.choices ? <div key={item.id}>
        <button type="button" role="menuitem" aria-expanded={layout} onClick={()=>{setLayout(!layout);setMicro(false)}}>
          <span>{t(item.label)}</span><span aria-hidden>{layout?"⌄":"›"}</span>
        </button>
        {layout && <div role="group" aria-label={t(item.label)} className="ps-2">
          {item.choices.map(choice=><button key={choice.id} role="menuitemradio" aria-checked={choice.checked}
            onClick={()=>{close();choice.run()}}>
            <span className="flex items-center gap-2"><svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor">
              <rect x="1" y="2" width="14" height="12" rx="2"/><path d={choice.id==="top"?"M1 6h14":choice.id==="left"?"M6 2v12":"M10 2v12"}/>
            </svg>{t(choice.label)}</span>{choice.checked&&<CheckIcon className="size-4"/>}
          </button>)}
        </div>}
      </div> : (
        <button key={item.id} type="button" role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
          aria-checked={item.checked} disabled={!item.enabled} onClick={() => { close(); item.run(); }}>
          <span>{t(item.label)}</span>
          {item.checked && <CheckIcon className="size-4" />}
          {item.shortcut && <kbd>{item.shortcut}</kbd>}
        </button>
      ))}
    </div>)}
  </div>;
}
