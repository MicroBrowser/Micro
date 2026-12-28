import { useCallback, useEffect, useState } from "react";
import { changeFocus, getFocus, onFocusBlocked, onFocusChanged, type FocusAction, type FocusSession } from "../browser/focus";

export function useFocus(notify: (message: string) => void) {
  const [session, setSession] = useState<FocusSession | null>(null);
  const [pending, setPending] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const [timerHidden, setTimerHidden] = useState(false);

  useEffect(() => {
    let mounted = true;
    let version = 0;
    const update = (value: FocusSession | null) => {
      if (!mounted) return;
      version++;
      setSession(value);
      if (!value) setTimerHidden(false);
      setDeadline(value ? performance.now() + value.remainingMs : 0);
    };
    const stateListener = onFocusChanged(update);
    const blockListener = onFocusBlocked(() => notify("This site is blocked during Focus."));
    void stateListener.then(async () => {
      const before = version;
      const state = await getFocus();
      if (before === version) update(state);
    }).catch(console.error);
    return () => {
      mounted = false;
      void Promise.allSettled([stateListener, blockListener]).then(results => {
        for (const result of results) if (result.status === "fulfilled") result.value();
      });
    };
  }, [notify]);

  const act = useCallback(async (action: FocusAction) => {
    setPending(true);
    try {
      await changeFocus(action);
    } catch (error) {
      notify(String(error));
    } finally {
      setPending(false);
    }
  }, [notify]);

  return { session, pending, deadline, act, timerHidden, setTimerHidden };
}
