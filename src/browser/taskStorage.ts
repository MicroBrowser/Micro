import { EMPTY_TASKS, type TaskStore } from "./tasks";
import { shellStorage, writeShell } from "./profiles";

const KEY = "micro-tasks-v1";

export function loadTasks(): TaskStore {
  try {
    const value = JSON.parse(shellStorage()?.data.tasks ?? localStorage.getItem(KEY) ?? "null");
    return Array.isArray(value?.tasks) && Array.isArray(value?.lists) ? value : EMPTY_TASKS;
  } catch {
    return EMPTY_TASKS;
  }
}

export function saveTasks(value: TaskStore, storage = shellStorage()) {
  const serialized = JSON.stringify(value);
  if (storage) writeShell(storage, "tasks", serialized);
  else localStorage.setItem(KEY, serialized);
}
