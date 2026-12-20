import "./TasksPage.css";
import { Favicon } from "./Tabs";
import { useState, type FormEvent } from "react";
import { localDay, newTask, selectTasks, taskLink, type Priority, type Scope, type Status, type Task } from "../../browser/tasks";
import type { useTasks } from "../useTasks";
import { FolderIcon, SearchIcon, TasksIcon } from "./Icons";

const labels: Record<Scope, string> = {
  inbox: "Inbox", today: "Today", upcoming: "Upcoming", all: "All tasks", completed: "Completed", trash: "Trash",
};
const statuses: Record<Status, string> = { todo: "To do", doing: "In progress", done: "Done" };
const priorities: Record<Priority, string> = { none: "None", low: "Low", medium: "Medium", high: "High" };
const button = "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors hover:bg-zinc-500/10 disabled:opacity-40 focus-visible:outline-2";
const primary = "rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white";
const field = "min-w-0 rounded-lg bg-zinc-100 px-3 py-2 text-sm text-zinc-900 focus-visible:outline-2 dark:bg-zinc-800 dark:text-zinc-100";
const paths: Record<Scope, string> = {
  inbox: "M3 13l3-9h12l3 9v7H3z M3 13h5l2 3h4l2-3h5",
  today: "M4 5h16v16H4z M8 3v4m8-4v4M4 10h16M9 15h3",
  upcoming: "M12 3a9 9 0 1 0 .01 0 M12 7v5l4 2",
  all: "M3 6l2 2 3-4M11 6h10M3 13l2 2 3-4M11 13h10M11 20h10",
  completed: "M12 3a9 9 0 1 0 .01 0 M8 12l3 3 5-6",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
};

function dueLabel(due: string, today: string) {
  if (due === today) return "Today";
  const date = new Date(`${due}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? due
    : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" }).format(date);
}

function TaskEditor({ task, lists, onSave, onClose, onRemove, openLink }: {
  task: Task;
  lists: ReturnType<typeof useTasks>["store"]["lists"];
  onSave: (task: Task) => void;
  onClose: () => void;
  onRemove: () => void;
  openLink: (url: string) => void;
}) {
  const [draft, setDraft] = useState(task);
  const [subtask, setSubtask] = useState("");
  const [error, setError] = useState("");
  const patch = (value: Partial<Task>) => setDraft(current => ({ ...current, ...value }));
  const addSubtask = () => {
    if (!subtask.trim()) return;
    patch({ subtasks: [...draft.subtasks, { id: crypto.randomUUID(), title: subtask.trim(), done: false }] });
    setSubtask("");
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) return;
    const link = taskLink(draft.link.trim());
    if (draft.link.trim() && !link) {
      setError("Enter an HTTP or HTTPS address.");
      return;
    }
    const subtasks = subtask.trim()
      ? [...draft.subtasks, { id: crypto.randomUUID(), title: subtask.trim(), done: false }]
      : draft.subtasks;
    onSave({ ...draft, title, link, subtasks });
  };
  return <aside className="task-detail" aria-label="Task details">
    <form className="grid gap-4" onSubmit={save}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Task details</h2>
        <button className={button} type="button" aria-label="Close task details" onClick={onClose}>×</button>
      </div>
      <label className="grid gap-1 text-xs font-medium">Title
        <input className={field} value={draft.title} maxLength={300} required onChange={event => patch({ title: event.target.value })} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1 text-xs font-medium">Status
          <select className={field} value={draft.status} onChange={event => patch({ status: event.target.value as Status })}>
            {Object.entries(statuses).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium">Priority
          <select className={field} value={draft.priority} onChange={event => patch({ priority: event.target.value as Priority })}>
            {Object.entries(priorities).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium">Due date
          <input className={field} type="date" value={draft.due} onChange={event => patch({ due: event.target.value })} />
        </label>
        <label className="grid gap-1 text-xs font-medium">List
          <select className={field} value={draft.list ?? ""} onChange={event => patch({ list: event.target.value || null })}>
            <option value="">Inbox</option>
            {lists.map(list => <option value={list.id} key={list.id}>{list.title}</option>)}
          </select>
        </label>
      </div>
      <div className="grid gap-1">
        <label className="grid gap-1 text-xs font-medium">Website
          <input className={field} inputMode="url" placeholder="https://…" value={draft.link} maxLength={2048}
            aria-invalid={!!error} onChange={event => { setError(""); patch({ link: event.target.value }); }} />
        </label>
        {error && <p className="text-xs text-red-600 dark:text-red-300" role="alert">{error}</p>}
        {taskLink(draft.link) && <button type="button" className={button + " justify-self-start"}
          onClick={() => openLink(taskLink(draft.link))}>Open website</button>}
      </div>
      <section className="space-y-2 border-t border-zinc-500/15 pt-3">
        <h3 className="text-xs font-semibold">Subtasks</h3>
        {draft.subtasks.map(item => <div key={item.id} className="flex items-center gap-2">
          <input type="checkbox" aria-label={`Complete subtask ${item.title}`} checked={item.done}
            onChange={event => patch({ subtasks: draft.subtasks.map(entry => entry.id === item.id
              ? { ...entry, done: event.target.checked } : entry) })} />
          <span className={`min-w-0 flex-1 break-words text-sm ${item.done ? "line-through opacity-60" : ""}`}>{item.title}</span>
          <button className={button} type="button" aria-label={`Remove subtask ${item.title}`}
            onClick={() => patch({ subtasks: draft.subtasks.filter(entry => entry.id !== item.id) })}>×</button>
        </div>)}
        <div className="flex gap-1.5">
          <input className={field + " flex-1"} aria-label="New subtask" placeholder="Add a subtask"
            value={subtask} maxLength={300} onChange={event => setSubtask(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); addSubtask(); }
            }} />
          <button className={button} type="button" disabled={!subtask.trim()} onClick={addSubtask}>Add</button>
        </div>
      </section>
      <div className="flex justify-between gap-2 pt-1">
        <button className={button + " text-red-700 dark:text-red-300"} type="button" onClick={onRemove}>Move to Trash</button>
        <button className={primary} type="submit" disabled={!draft.title.trim()}>Save</button>
      </div>
    </form>
  </aside>;
}

export default function TasksPage({ startScope, workspace, captured, close, openLink }: {
  startScope: "inbox" | "today";
  workspace: ReturnType<typeof useTasks>;
  captured: { title: string; url: string } | null;
  close: () => void;
  openLink: (url: string) => void;
}) {
  const { store, today, update } = workspace;
  const [scope, setScope] = useState<Scope>(startScope);
  const [list, setList] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [dueChoice, setDueChoice] = useState<string>();
  const [priority, setPriority] = useState<Priority>("none");
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [board, setBoard] = useState(false);
  const [listDraft, setListDraft] = useState<{ id: string | null; title: string } | null>(null);
  const selectedTask = store.tasks.find(task => task.id === selected && !task.trashed);
  const currentList = store.lists.find(entry => entry.id === list);
  const [dragging, setDragging] = useState<string | null>(null);
  const [target, setTarget] = useState<Status | null>(null);
  const counts = { inbox: 0, today: 0, upcoming: 0, all: 0 };
  const listCounts = new Map<string, number>();
  for (const task of store.tasks) {
    if (task.trashed || task.status === "done") continue;
    counts.all++;
    if (task.list) listCounts.set(task.list, (listCounts.get(task.list) ?? 0) + 1);
    else counts.inbox++;
    if (task.due) counts[task.due <= today ? "today" : "upcoming"]++;
  }
  const rows = selectTasks(store.tasks, scope, today, list, query);
  const showBoard = board && (scope === "all" || list !== null) && !query.trim();

  const tomorrow = new Date(today + "T12:00:00");
  tomorrow.setDate(tomorrow.getDate() + 1);
  const due = dueChoice ?? (scope === "today" ? today : scope === "upcoming" ? localDay(tomorrow) : "");

  function view(scope: Scope, list: string | null = null) {
    setScope(scope);
    setDueChoice(undefined);
    setList(list);
    setQuery("");
    setSelected(null);
    setListDraft(null);
  }

  function changeTask(id: string, change: Partial<Task>) {
    return update(data => ({ ...data, tasks: data.tasks.map(task => task.id === id ? { ...task, ...change } : task) }));
  }

  function addTask(text: string, link = "") {
    if (!text.trim()) return;
    const task = { ...newTask(text.slice(0, 300), list, due, link), priority };
    if (update(data => ({ ...data, tasks: [...data.tasks, task] }))) {
      setTitle("");
      setDueChoice(undefined);
      setPriority("none");
      setQuery("");
      if (scope === "completed" || scope === "trash") view("inbox");
      if ((scope === "today" && (!due || due > today)) || (scope === "upcoming" && due <= today)) view("all");
      if (link) setSelected(task.id);
    }
  }

  function saveList(event: FormEvent) {
    event.preventDefault();
    if (!listDraft?.title.trim()) return;
    const entry = { id: listDraft.id ?? crypto.randomUUID(), title: listDraft.title.trim() };
    if (update(data => ({ ...data, lists: listDraft.id
      ? data.lists.map(list => list.id === entry.id ? entry : list) : [...data.lists, entry] }))) {
      view("all", entry.id);
    }
  }

  function removeList() {
    if (!currentList || !window.confirm(`Remove “${currentList.title}”? Its tasks will move to Inbox.`)) return;
    if (update(data => ({ ...data,
      lists: data.lists.filter(entry => entry.id !== currentList.id),
      tasks: data.tasks.map(task => task.list === currentList.id ? { ...task, list: null } : task),
    }))) view("inbox");
  }

  function taskRow(task: Task) {
    const done = task.status === "done";
    const overdue = !done && task.due && task.due < today;
    return <li key={task.id} draggable={showBoard} data-selected={task.id === selected || undefined}
      onDragStart={event => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-micro-task", task.id);
        setDragging(task.id);
      }}
      onDragEnd={() => { setDragging(null); setTarget(null); }}
      className="flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-1 hover:bg-zinc-500/[.07]">
      {!task.trashed && <input type="checkbox" className="size-4 shrink-0 accent-indigo-600"
        aria-label={`${done ? "Reopen" : "Complete"} ${task.title}`} checked={done}
        onChange={() => changeTask(task.id, { status: done ? "todo" : "done" })} />}
      {task.trashed ? <span className="min-w-0 flex-1 truncate py-2 text-sm">{task.title}</span>
        : <button type="button" className="min-w-0 flex-1 rounded py-2 text-left"
            aria-expanded={selected === task.id} onClick={() => setSelected(task.id)}>
          <span className={`block truncate text-sm font-medium ${done ? "line-through opacity-65" : ""}`}>{task.title}</span>
          {(task.due || task.priority !== "none" || task.subtasks.length > 0) && (
            <span className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-zinc-600 dark:text-zinc-400">
              {task.due && <span className={overdue ? "font-medium text-red-700 dark:text-red-300" : undefined}>
                {dueLabel(task.due, today)}{overdue && " · Overdue"}
              </span>}
              {task.priority !== "none" && <span>{priorities[task.priority]} priority</span>}
              {!!task.subtasks.length && <span>{task.subtasks.filter(item => item.done).length}/{task.subtasks.length} subtasks</span>}
            </span>
          )}
        </button>}
      {!task.trashed && task.link && <button className="rounded-lg p-2 hover:bg-zinc-500/10"
        title={task.link} aria-label={`Open link for ${task.title}`} onClick={() => openLink(task.link)}>
        <Favicon url={task.link} />
      </button>}
      {task.trashed && <button className={button} type="button" onClick={() => changeTask(task.id, { trashed: false })}>Restore</button>}
    </li>;
  }

  function navigation(key: Scope) {
    const count = key === "trash" || key === "completed" ? 0 : counts[key];
    return <button key={key} type="button" className="task-view"
      aria-current={!query.trim() && scope === key && !list ? "page" : undefined} onClick={() => view(key)}>
      <svg className="size-4" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round"><path d={paths[key]} /></svg>
      {labels[key]}{count > 0 && <small>{count}</small>}
    </button>;
  }

  return <div className="tasks-page">
    <div className="tasks-shell">
      <nav aria-label="Task views">
        <header className="flex items-center justify-between pb-4 pl-2">
          <h1 className="flex items-center gap-2 font-semibold"><TasksIcon className="size-5" />Tasks</h1>
          <button className={button} type="button" onClick={close} aria-label="Close Tasks">&times;</button>
        </header>
        <div className="task-scopes">
          {navigation("inbox")}
          {navigation("today")}
          {navigation("upcoming")}
          {navigation("all")}
        </div>
          <div className="border-t border-zinc-500/15 pt-2">
            <div className="flex items-center justify-between gap-1">
              <h2 className="pl-3 text-xs font-semibold">Lists</h2>
              <button className={button} type="button" aria-label="New list" onClick={() => setListDraft({ id: null, title: "" })}>+</button>
            </div>
            {store.lists.map(entry => <button type="button" key={entry.id} aria-current={list === entry.id && !query ? "page" : undefined}
              className="task-view"
              onClick={() => view("all", entry.id)}><FolderIcon open={list === entry.id} className="size-4 shrink-0" />
              <span className="truncate">{entry.title}</span>
              <small>{listCounts.get(entry.id)}</small></button>)}
            {listDraft && <form className="mt-2 grid gap-2" onSubmit={saveList}>
              <input className={field} autoFocus aria-label="List name" placeholder="List name" maxLength={80}
                value={listDraft.title} onChange={event => setListDraft({ ...listDraft, title: event.target.value })} />
              <div className="flex flex-wrap gap-1">
                <button className={primary} type="submit" disabled={!listDraft.title.trim()}>Save</button>
                <button className={button} type="button" onClick={() => setListDraft(null)}>Cancel</button>
              </div>
            </form>}
          </div>
        <div className="task-scopes mt-auto border-t border-zinc-500/15 pt-2">
          {navigation("completed")}
          {navigation("trash")}
        </div>
      </nav>
      <div className="task-stage" data-editing={!!selectedTask || undefined}>
        <div className="task-scroll">
          <section className="task-column" data-board={showBoard || undefined}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-2xl font-semibold tracking-tight">{query.trim() ? "Search results" : currentList?.title ?? labels[scope]}</h2>
                <p className="mt-1 text-xs opacity-60">{scope === "today" && !query.trim()
                  ? new Date(today + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })
                  : `${rows.length} ${rows.length === 1 ? "task" : "tasks"}`}</p>
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <label className="flex min-w-0 items-center gap-2 rounded-lg bg-zinc-500/10 px-3 focus-within:ring-1">
                  <SearchIcon className="size-4 opacity-60" />
                  <input className="h-8 w-36 min-w-0 bg-transparent text-sm outline-none" type="search" aria-label="Search tasks"
                    value={query} onChange={event => setQuery(event.target.value)} placeholder="Search tasks" />
                </label>
                {(scope === "all" || list) && !query.trim() && <div role="group" aria-label="Task layout" className="rounded-lg bg-zinc-500/10 p-0.5">
                  <button className={button + " aria-pressed:bg-white dark:aria-pressed:bg-zinc-700"} aria-pressed={!board} onClick={() => setBoard(false)}>List</button>
                  <button className={button + " aria-pressed:bg-white dark:aria-pressed:bg-zinc-700"} aria-pressed={board} onClick={() => setBoard(true)}>Board</button>
                </div>}
                {currentList && <details className="relative" onBlur={event => {
                  if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
                }} onKeyDown={event => { if (event.key === "Escape") event.currentTarget.open = false; }}>
                  <summary aria-label="List options" className={button + " cursor-pointer list-none"}>&bull;&bull;&bull;</summary>
                  <div className="absolute right-0 z-10 grid w-36 rounded-xl bg-white p-1 shadow-lg dark:bg-zinc-800">
                    <button className={button} onClick={() => setListDraft(currentList)}>Rename list</button>
                    <button className={button + " text-red-600 dark:text-red-400"} onClick={removeList}>Remove list</button>
                  </div>
                </details>}
              </div>
            </div>
            {scope !== "trash" && scope !== "completed" && <div className="mb-4">
              <form className="task-composer" onSubmit={event => { event.preventDefault(); addTask(title); }}>
                <input className={field + " flex-1"} aria-label="New task" placeholder="Add a task" maxLength={300}
                  value={title} onChange={event => setTitle(event.target.value)} />
                <button className={primary} type="submit" disabled={!title.trim()}>Add task</button>
              </form>
              <div className="task-options">
                <input aria-label="New task due date" type="date" value={due} onChange={event => setDueChoice(event.target.value)} />
                <select aria-label="New task priority" value={priority} onChange={event => setPriority(event.target.value as Priority)}>
                  {Object.entries(priorities).map(([key, label]) =>
                    <option key={key} value={key}>{key === "none" ? "Priority" : label}</option>)}
                </select>
                {captured && <button type="button" className="flex items-center gap-2" title={captured.title}
                  onClick={() => addTask(captured.title || captured.url, captured.url)}>
                  <Favicon url={captured.url} />Add this page
                </button>}
              </div>
            </div>}
            {showBoard ? <div className="task-board">
              {(Object.keys(statuses) as Status[]).map(status => <section key={status} data-target={target === status || undefined}
                onDragOver={event => {
                  if (!dragging) return;
                  event.preventDefault();
                  setTarget(status);
                }}
                onDrop={event => {
                  event.preventDefault();
                  if (dragging) changeTask(dragging, { status });
                  setDragging(null);
                  setTarget(null);
                }}
                className="min-w-0 rounded-lg bg-zinc-500/[.06] p-2">
                <h3 className="mb-2 px-2 text-xs font-semibold">{statuses[status]}</h3>
                <ul>{rows.filter(task => task.status === status).map(taskRow)}</ul>
              </section>)}
            </div> : rows.length ? <ul className="divide-y divide-zinc-500/10">{rows.map(taskRow)}</ul>
              : <p className="py-8 text-center text-sm text-zinc-600 dark:text-zinc-400">
                {query.trim() ? "No matching tasks." : scope === "today" ? "Nothing due today." : scope === "trash" ? "Trash is empty." : "No tasks here yet."}
              </p>}
          </section>
        </div>
        {selectedTask && <TaskEditor key={selectedTask.id} task={selectedTask} lists={store.lists} onClose={() => setSelected(null)}
            onSave={task => { if (changeTask(task.id, task)) setSelected(null); }}
            onRemove={() => { if (changeTask(selectedTask.id, { trashed: true })) setSelected(null); }} openLink={openLink} />}
      </div>
    </div>
  </div>;
}
