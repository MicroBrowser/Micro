import { shellStorage } from "../browser/profiles";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadTasks, saveTasks } from "../browser/taskStorage";
import { EMPTY_TASKS, localDay, type TaskStore } from "../browser/tasks";

export function useTasks(enabled: boolean, notify: (message: string) => void) {
  const storage = useRef(shellStorage()).current;
  const [store, setStore] = useState(() => enabled ? loadTasks() : EMPTY_TASKS);
  const current = useRef(store);
  const wasEnabled = useRef(enabled);
  const [today, setToday] = useState(localDay);

  useEffect(() => {
    if (wasEnabled.current !== enabled) {
      wasEnabled.current = enabled;
      current.current = enabled ? loadTasks() : EMPTY_TASKS;
      setStore(current.current);
    }
    if (!enabled) return;
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      setToday(localDay());
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      timer = window.setTimeout(refresh, Math.max(1, midnight.getTime() - Date.now()));
    };
    const sync = () => {
      current.current = loadTasks();
      setStore(current.current);
      refresh();
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", sync);
    };
  }, [enabled]);

  const update = useCallback((change: (value: TaskStore) => TaskStore) => {
    if (!enabled) return false;
    const next = change(current.current);
    try {
      saveTasks(next, storage);
    } catch {
      notify("Couldn’t save tasks on this device.");
      return false;
    }
    current.current = next;
    setStore(next);
    return true;
  }, [enabled, notify, storage]);

  return { store: enabled ? store : EMPTY_TASKS, today, update };
}
