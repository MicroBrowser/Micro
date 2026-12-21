export type Status = "todo" | "doing" | "blocked" | "done";
export type Priority = "none" | "low" | "medium" | "high";
export type Scope = "inbox" | "today" | "upcoming" | "all" | "completed" | "trash";

// Older tasks without a list belonged to Inbox before "No list" was available.
export type TaskPlacement = { list: string | null; inbox?: boolean };

export function inInbox(task: TaskPlacement) {
  return task.list === null && task.inbox !== false;
}

export type Task = TaskPlacement & {
  id: string;
  title: string;
  status: Status;
  priority: Priority;
  due: string;
  time?: string;
  link: string;
  subtasks: { id: string; title: string; done: boolean }[];
  trashed: boolean;
};

export type TaskStore = {
  tasks: Task[];
  lists: { id: string; title: string }[];
};

export const EMPTY_TASKS: TaskStore = { tasks: [], lists: [] };
const KEY = "micro-tasks-v1";

export function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, "0")).join("-");
}

export function taskLink(value: string): string {
  if (!URL.canParse(value)) return "";
  const url = new URL(value);
  return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password ? url.href : "";
}

export function loadTasks(): TaskStore {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return Array.isArray(value?.tasks) && Array.isArray(value?.lists) ? value : EMPTY_TASKS;
  } catch {
    return EMPTY_TASKS;
  }
}

export function saveTasks(value: TaskStore) {
  localStorage.setItem(KEY, JSON.stringify(value));
}

export function newTask(title: string, list: string | null = null, due = "", link = ""): Task {
  return { id: crypto.randomUUID(), title: title.trim(), status: "todo", priority: "none", due, list,
    link: taskLink(link), subtasks: [], trashed: false };
}

export function dueSummary(tasks: Task[], today: string) {
  const summary = { today: 0, overdue: 0 };
  for (const task of tasks) {
    if (task.trashed || task.status === "done" || !task.due) continue;
    if (task.due === today) summary.today++;
    if (task.due < today) summary.overdue++;
  }
  return summary;
}

const rank: Record<Status, number> = { blocked: 0, doing: 1, todo: 2, done: 3 };

export function selectTasks(tasks: Task[], scope: Scope, today: string, list: string | null, query: string) {
  const search = query.trim().toLocaleLowerCase();
  return tasks.filter(task => {
    if (task.trashed !== (scope === "trash")) return false;
    if (search && ![task.title, task.link, ...task.subtasks.map(item => item.title)]
      .some(text => text.toLocaleLowerCase().includes(search))) return false;
    if (search) return true;
    if (list) return task.list === list;
    switch (scope) {
      case "inbox": return inInbox(task) && task.status !== "done";
      case "today": return Boolean(task.due && task.due <= today && task.status !== "done");
      case "upcoming": return task.due > today && task.status !== "done";
      case "completed": return task.status === "done";
      default: return true;
    }
  }).sort((a, b) => rank[a.status] - rank[b.status] ||
    (a.due || "9999").localeCompare(b.due || "9999") ||
    (a.time || "24:00").localeCompare(b.time || "24:00"));
}
