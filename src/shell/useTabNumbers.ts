import { useLayoutEffect, useRef, useState } from "react";
import type { BrowserSettings, Tab } from "../browser/types";
import type { Action } from "../browser/shortcuts";
import { tabIndex } from "../browser/tabNumbers";

export function useTabNumbers(tabs: Tab[], settings: BrowserSettings, select: (id: number) => void) {
  const [held, setHeld] = useState(false);
  const [digits, setDigits] = useState("");
  const pending = useRef("");
  const latest = useRef(tabs);
  const { extendedNumbers, shortcuts, tabNumbers } = settings;

  function release(commit: boolean) {
    const index = tabIndex(pending.current, true, latest.current.length);
    pending.current = "";
    setDigits("");
    setHeld(false);
    if (commit && index >= 0) select(latest.current[index].id);
  }

  function handle(action: Action) {
    const digit = /^tab[1-9]$/.test(action) ? action[3]
      : pending.current && action === "zoomReset" && shortcuts.zoomReset === "Ctrl+0" ? "0" : "";
    if (digit && extendedNumbers && shortcuts[action] === "Ctrl+" + digit) {
      const next = pending.current + digit;
      if (next.length <= String(tabs.length).length + 1) {
        pending.current = next;
        setDigits(next);
        if (tabNumbers) setHeld(true);
      }
      return true;
    }
    if (pending.current) release(false);
    if (!digit) return false;
    const target = tabs[tabIndex(digit, extendedNumbers, tabs.length)];
    if (target) select(target.id);
    return true;
  }

  useLayoutEffect(() => {
    if (pending.current && (tabs.length !== latest.current.length ||
        tabs.some((tab, i) => tab.id !== latest.current[i].id))) release(false);
    latest.current = tabs;
  }, [tabs]);

  useLayoutEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === "Control" && tabNumbers) setHeld(true);
      if (pending.current && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        release(false);
      }
    };
    const up = (e: KeyboardEvent) => { if (e.key === "Control") release(true); };
    const cancel = () => release(false);
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", cancel);
      cancel();
    };
  }, [tabNumbers, extendedNumbers, select]);

  function hint(value: boolean | "cancel") {
    if (value === true) setHeld(tabNumbers);
    else release(value === false);
  }
  return { held, digits, handle, hint };
}
