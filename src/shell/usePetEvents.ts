import { useCallback, useEffect, useRef, useState } from "react";
import type { BrowserState } from "../browser/types";
import type { Reaction } from "./components/petCanvas";

export function tabReaction(before: BrowserState, after: BrowserState): Reaction | undefined {
  if (after.failed.includes(after.activeId) && !before.failed.includes(after.activeId)) return "failure";
  if (after.tabs.length > before.tabs.length) return "newTab";
}

export function usePetEvents(enabled: boolean, state: BrowserState, loading: boolean) {
  const previous = useRef(state);
  const [event, setEvent] = useState<{action: Reaction}>();
  const [sleeping, setSleeping] = useState(false);
  const downloadResult = useCallback((success: boolean) => {
    setEvent({action: success ? "download" : "failure"});
  }, []);

  useEffect(() => {
    const action = enabled && tabReaction(previous.current, state);
    previous.current = state;
    if (action) setEvent({action});
    if (!enabled) setEvent(undefined);
  }, [enabled, state]);

  useEffect(() => {
    setSleeping(false);
    if (!enabled || loading) return;
    const idleMs = 90_000;
    let lastActivity = performance.now();
    let timer: number | undefined = window.setTimeout(checkIdle, idleMs);
    function checkIdle() {
      const remaining = lastActivity + idleMs - performance.now();
      if (remaining > 0) {
        timer = window.setTimeout(checkIdle, Math.ceil(remaining));
        return;
      }
      timer = undefined;
      setSleeping(true);
    }
    function wake() {
      lastActivity = performance.now();
      if (timer !== undefined) return;
      setSleeping(false);
      timer = window.setTimeout(checkIdle, idleMs);
    }
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "focus"];
    for (const name of events) window.addEventListener(name, wake, {passive: true});
    return () => {
      window.clearTimeout(timer);
      for (const name of events) window.removeEventListener(name, wake);
    };
  }, [enabled, loading, state.activeId, event]);

  return {event, sleeping, downloadResult};
}
