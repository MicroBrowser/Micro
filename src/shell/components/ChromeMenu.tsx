import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { useTranslate } from "../locale";
import { CheckIcon } from "./Icons";
import { useToolRect } from "./useToolRect";
import "./ChromeMenu.css";

type MenuItem = {
  id: string;
  label: string;
  enabled: boolean;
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
    enabledItems()[0]?.focus({ preventScroll: true });
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("resize", place);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("blur", close);
    };
  }, [point, close, ref]);

  function keys(event: KeyboardEvent<HTMLDivElement>) {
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
    {groups.map((group, index) => <div key={group[0].id} role="group">
      {index > 0 && <hr role="separator" />}
      {group.map(item => (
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
