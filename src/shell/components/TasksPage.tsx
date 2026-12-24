import {Glyph as UiMark} from "./Glyph";
import {icons as glyphs} from "./Glyph";
import { ListActions, TaskPriority, TaskListChoice } from "./TaskMenu";
import TaskDate from "./TaskDate";
import "./TasksPage.css";
import { Favicon } from "./Tabs";
import { useRef, useState, type FormEvent } from "react";
import { inInbox, type TaskPlacement, localDay, newTask, selectTasks, taskLink, type Priority, type Scope, type Status, type Task } from "../../browser/tasks";
import type { useTasks } from "../useTasks";
import { FolderIcon, SearchIcon, TasksIcon } from "./Icons";

const labels: Record<Scope, string> = {
  inbox: "Inbox", today: "Today", upcoming: "Upcoming", all: "All tasks", completed: "Completed", trash: "Trash",
};
const empty: Record<Scope, [string, string]> = {
  inbox: ["A clear mind starts here", "Capture a thought. Give it a home when you're ready."],
  today: ["Nothing due today", "Tasks due today and overdue tasks appear here."],
  upcoming: ["Nothing scheduled ahead", "Choose a future date to see a task here."],
  all: ["A little room to think", "Add a task when something needs your attention."],
  completed: ["Nothing completed yet", "Check off a task to see it here. You can reopen it anytime."],
  trash: ["Nothing deleted", "Deleted tasks appear here until you restore or permanently delete them."],
};
const statuses: Record<Status, string> = { todo: "To do", doing: "In progress", blocked: "Blocked", done: "Done" };
const priorities: Record<Priority, string> = { none: "None", low: "Low", medium: "Medium", high: "High" };
const button = "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors hover:bg-zinc-500/10 disabled:opacity-40 focus-visible:outline-2";
const primary = "rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white";
const field = "min-w-0 rounded-lg bg-zinc-100 px-3 py-2 text-sm text-zinc-900 focus-visible:outline-2 dark:bg-zinc-800 dark:text-zinc-100";
const paths: Record<Scope, string> = {
  inbox: "M3 13l3-9h12l3 9v7H3z M3 13h5l2 3h4l2-3h5",
  today: glyphs.calendar,
  upcoming: glyphs.clock,
  all: glyphs.tasks,
  completed: "M12 3a9 9 0 1 0 .01 0 M8 12l3 3 5-6",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
};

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
    const missingList = draft.list && !lists.some(entry => entry.id === draft.list);
    onSave({ ...draft, title, link, subtasks, ...(missingList ? { list: null, inbox: true } : {}) });
  };
  return <aside className="task-detail" aria-label="Task details">
    <form className="grid gap-4" onSubmit={save}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Task details</h2>
        <button className={button} type="button" aria-label="Close task details" onClick={onClose}><UiMark name="clear"/></button>
      </div>
      <label className="grid gap-1 text-xs font-medium">Title
        <input className={field} placeholder="Task title" value={draft.title} maxLength={300} required onChange={event => patch({ title: event.target.value })} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1 text-xs font-medium">Status
          <select className={field} value={draft.status} onChange={event => patch({ status: event.target.value as Status })}>
            {Object.entries(statuses).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        <div className="grid min-w-0 gap-1 text-xs font-medium">Priority
          <TaskPriority value={draft.priority} onChange={priority => patch({ priority })} />
        </div>
        <div className="grid gap-1 text-xs font-medium">Due date
          <TaskDate label="Due date" due={draft.due} time={draft.time} onChange={(due, time) => patch({ due, time })} />
        </div>
        <div className="grid min-w-0 gap-1 text-xs font-medium">List
          <TaskListChoice lists={lists} value={draft} onChange={patch} />
        </div>
      </div>
      <div className="grid gap-1">
        <label className="grid gap-1 text-xs font-medium">Website
          <input className={field} inputMode="url" placeholder="https://…" value={draft.link} maxLength={2048}
            aria-invalid={!!error} onChange={event => { setError(""); patch({ link: event.target.value }); }} />
        </label>
        {error && <p className="text-xs text-red-600 dark:text-red-300" role="alert">{error}</p>}
        {taskLink(draft.link) && <button type="button" className={button + " justify-self-start"}
          data-href={taskLink(draft.link)} onClick={() => openLink(taskLink(draft.link))}>Open website</button>}
      </div>
      <section className="space-y-2 border-t border-zinc-500/15 pt-3">
        <h3 className="text-xs font-semibold">Subtasks</h3>
        {draft.subtasks.map(item => <div key={item.id} className="flex items-center gap-2">
          <input type="checkbox" aria-label={`Complete subtask ${item.title}`} checked={item.done}
            onChange={event => patch({ subtasks: draft.subtasks.map(entry => entry.id === item.id
              ? { ...entry, done: event.target.checked } : entry) })} />
          <span className={`min-w-0 flex-1 break-words text-sm ${item.done ? "line-through opacity-60" : ""}`}>{item.title}</span>
          <button className={button} type="button" aria-label={`Remove subtask ${item.title}`}
            onClick={() => patch({ subtasks: draft.subtasks.filter(entry => entry.id !== item.id) })}><UiMark name="clear"/></button>
        </div>)}
        <div className="flex gap-1.5">
          <input className={field + " flex-1"} aria-label="New subtask" placeholder="Add a subtask&hellip;"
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
  const [time, setTime] = useState("");
  const [dueChoice, setDueChoice] = useState<string>();
  const [destination, setDestination] = useState<TaskPlacement>({ list: null });
  const [priority, setPriority] = useState<Priority>("none");
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [board, setBoard] = useState(false);
  const [listDraft, setListDraft] = useState<{ id: string | null; title: string } | null>(null);
  const selectedTask = store.tasks.find(task => task.id === selected && !task.trashed);
  const currentList = store.lists.find(entry => entry.id === list);
  const confirmTrash = useRef<HTMLDialogElement>(null);
  const [deleteIds, setDeleteIds] = useState<string[]>([]);
  function requestDelete(tasks: Task[]) {
    setDeleteIds(tasks.map(task => task.id));
    confirmTrash.current?.showModal();
  }

  function deleteForever() {
    const ids = new Set(deleteIds);
    if (update(data => ({
      ...data,
      tasks: data.tasks.filter(task => !task.trashed || !ids.has(task.id)),
    }))) confirmTrash.current?.close();
  }

  const [dragging, setDragging] = useState<string | null>(null);
  const [target, setTarget] = useState<Status | null>(null);
  const counts = { inbox: 0, today: 0, upcoming: 0, all: 0 };
  const listCounts = new Map<string, number>();
  for (const task of store.tasks) {
    if (task.trashed || task.status === "done") continue;
    counts.all++;
    if (task.list) listCounts.set(task.list, (listCounts.get(task.list) ?? 0) + 1);
    else if (inInbox(task)) counts.inbox++;
    if (task.due) counts[task.due <= today ? "today" : "upcoming"]++;
  }
  const rows = selectTasks(store.tasks, scope, today, list, query);
  const showBoard = board && (scope === "all" || list !== null) && !query.trim();

  const tomorrow = new Date(today + "T12:00:00");
  tomorrow.setDate(tomorrow.getDate() + 1);
  const due = dueChoice ?? (scope === "today" ? today : scope === "upcoming" ? localDay(tomorrow) : "");

  function view(scope: Scope, list: string | null = null) {
    setScope(scope);
    setTime("");
    setDueChoice(undefined);
    setList(list);
    setDestination({ list });
    setQuery("");
    setSelected(null);
    setListDraft(null);
  }

  function changeTask(id: string, change: Partial<Task>) {
    return update(data => ({ ...data, tasks: data.tasks.map(task => task.id === id ? { ...task, ...change } : task) }));
  }

  function addTask(text: string, link = "") {
    if (!text.trim()) return;
    const task = { ...newTask(text.slice(0, 300), destination.list, due, link), inbox: inInbox(destination), time, priority };
    if (update(data => ({ ...data, tasks: [...data.tasks, task] }))) {
      setTitle("");
      setDestination({ list });
      setTime("");
      setDueChoice(undefined);
      setPriority("none");
      setQuery("");
      if (scope === "completed" || scope === "trash") view("inbox");
      if ((scope === "today" && (!due || due > today)) || (scope === "upcoming" && due <= today)) view("all");
      if ((scope === "inbox" && !inInbox(destination)) || (list && destination.list !== list)) {
        view(inInbox(destination) ? "inbox" : "all", destination.list);
      }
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

  function removeList(id: string) {
    if (!update(data => ({
      ...data,
      lists: data.lists.filter(entry => entry.id !== id),
      tasks: data.tasks.map(task => task.list === id ? { ...task, list: null, inbox: true } : task),
    }))) return;
    if (list === id) view("inbox");
    else if (destination.list === id) setDestination({ list: null });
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
          {((!showBoard && (task.status === "blocked" || task.status === "doing")) || overdue || task.priority !== "none" || task.subtasks.length > 0) && (
            <span className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-zinc-600 dark:text-zinc-400">
              {!showBoard && (task.status === "blocked" || task.status === "doing") &&
                <span className={task.status === "blocked" ? "task-blocked" : undefined}>{statuses[task.status]}</span>}
              {overdue && <span className="font-medium text-red-700 dark:text-red-300">Overdue</span>}
              {task.priority !== "none" && <span>{priorities[task.priority]} priority</span>}
              {!!task.subtasks.length && <span>{task.subtasks.filter(item => item.done).length}/{task.subtasks.length} subtasks</span>}
            </span>
          )}
        </button>}
      {!task.trashed && <TaskDate row label={`Schedule ${task.title}`} due={task.due} time={task.time}
        onChange={(due, time) => changeTask(task.id, { due, time })} />}
      {!task.trashed && task.link && <button className="rounded-lg p-2 hover:bg-zinc-500/10"
        title={task.link} data-href={task.link} aria-label={`Open link for ${task.title}`} onClick={() => openLink(task.link)}>
        <Favicon url={task.link} />
      </button>}
      {task.trashed && <button className={button + " text-red-600 dark:text-red-400"} type="button"
        aria-label={`Delete ${task.title} permanently`} onClick={() => requestDelete([task])}>Delete permanently</button>}
      {task.trashed && <button className={button} type="button" onClick={() => changeTask(task.id, { trashed: false })}>Restore</button>}
    </li>;
  }

  function navigation(key: Scope) {
    const count = key === "trash" || key === "completed" ? 0 : counts[key];
    return <button key={key} type="button" className="task-view"
      aria-current={!query.trim() && scope === key && !list ? "page" : undefined} onClick={() => view(key)}>
      <svg className="size-4" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round"><path d={paths[key]} /></svg>
      {labels[key]}{count > 0 && <small>{count}</small>}
    </button>;
  }

  return <div className="tasks-page">
    <dialog ref={confirmTrash} className="m-auto max-w-sm rounded-2xl bg-white p-5 text-zinc-900 shadow-lg backdrop:bg-black/30 dark:bg-zinc-800 dark:text-zinc-100"
      aria-labelledby="task-delete-title">
      <h2 className="font-semibold" id="task-delete-title">Delete {deleteIds.length === 1 ? "this task" : `these ${deleteIds.length} tasks`} permanently?</h2>
      <p className="mt-2 text-sm opacity-75">The tasks and their subtasks cannot be restored.</p>
      <div className="mt-5 flex justify-end gap-2">
        <button className={button} onClick={() => confirmTrash.current?.close()}>Cancel</button>
        <button className={button + " text-red-600 dark:text-red-300"} onClick={deleteForever}>Delete permanently</button>
      </div>
    </dialog>
    <div className="tasks-shell">
      <nav aria-label="Task views">
        <header className="flex items-center justify-between pb-4 pl-2">
          <h1 className="text-sm font-semibold">Tasks</h1>
          <button className={button} type="button" onClick={close} aria-label="Close Tasks">&times;</button>
        </header>
        <div className="task-scopes">
          {navigation("inbox")}
          {navigation("today")}
          {navigation("upcoming")}
          {navigation("all")}
        </div>
        <section className="task-lists" aria-label="My lists">
          <div className="flex items-center justify-between">
            <h2 className="pl-2 text-xs font-medium opacity-55">My lists</h2>
            <button className="list-action" type="button" aria-label="New list" aria-expanded={listDraft?.id === null}
              onClick={() => setListDraft(listDraft?.id === null ? null : { id: null, title: "" })}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          {listDraft && <form key={listDraft.id ?? "new"} className="task-list-editor" onSubmit={saveList}
            onKeyDown={event => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                setListDraft(null);
              }
            }}>
            <FolderIcon open={false} className="size-4" />
            <input autoFocus aria-label="List name" placeholder="List name" maxLength={80}
              value={listDraft.title} onChange={event => setListDraft({ ...listDraft, title: event.target.value })} />
            <button className="list-action" type="submit" aria-label="Save list" title="Save list" disabled={!listDraft.title.trim()}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="m3 8 3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
          </form>}
          {store.lists.filter(entry => entry.id !== listDraft?.id).map(entry =>
            <div className="task-list-row" key={entry.id}>
              <button type="button" aria-current={list === entry.id && !query ? "page" : undefined}
                className="task-view" onClick={() => view("all", entry.id)}>
                <FolderIcon open={false} className="size-4 shrink-0" />
                <span className="truncate">{entry.title}</span>
                <small>{listCounts.get(entry.id)}</small>
              </button>
              <ListActions title={entry.title} rename={() => setListDraft(entry)} remove={() => removeList(entry.id)} />
            </div>)}
          {!listDraft && !store.lists.length && <button className="task-view opacity-60" type="button"
            onClick={() => setListDraft({ id: null, title: "" })}><span aria-hidden="true">+</span>New list</button>}
        </section>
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
                {scope === "trash" && rows.length > 0 && !query.trim() &&
                  <button className={button + " text-red-600 dark:text-red-400"} onClick={() => requestDelete(rows)}>Empty Trash</button>}
                {(scope === "all" || list) && !query.trim() && <div role="group" aria-label="Task layout" className="rounded-lg bg-zinc-500/10 p-0.5">
                  <button className={button + " aria-pressed:bg-white dark:aria-pressed:bg-zinc-700"} aria-pressed={!board} onClick={() => setBoard(false)}>List</button>
                  <button className={button + " aria-pressed:bg-white dark:aria-pressed:bg-zinc-700"} aria-pressed={board} onClick={() => setBoard(true)}>Board</button>
                </div>}
              </div>
            </div>
            {scope !== "trash" && scope !== "completed" && <div className="mb-4">
              <form className="task-composer" data-expanded={!!title || dueChoice !== undefined || priority !== "none" || destination.list !== list || (!list && !inInbox(destination)) || undefined}
                onSubmit={event => { event.preventDefault(); addTask(title); }}>
                <label className="task-prompt">
                  <span aria-hidden="true">+</span>
                  <input aria-label="New task" placeholder="Add a task&hellip;" maxLength={300}
                    value={title} onChange={event => setTitle(event.target.value)} />
                </label>
                <div className="task-options">
                  <TaskDate composer label="New task due date" due={due} time={time}
                    onChange={(day, time) => { setDueChoice(day); setTime(time); }} />
                  <TaskListChoice composer lists={store.lists} value={destination} onChange={setDestination} />
                  <TaskPriority composer value={priority} onChange={setPriority} />
                  <button type="submit" className="task-submit" aria-label="Add task" title="Add task" disabled={!title.trim()}>
                    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M8 14V2m-5 5 5-5 5 5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              </form>
              {captured && <button type="button" className={button + " mt-1 flex items-center gap-2 text-xs"} title={captured.title}
                onClick={() => addTask(captured.title || captured.url, captured.url)}>
                <Favicon url={captured.url} />Add this page
              </button>}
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
                <h3 className="mb-2 flex items-center gap-2 px-2 text-xs font-semibold">
                  {status === "blocked" && <svg width="15" height="15" className="task-blocked" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M8 1 15 14H1Z M8 6v3m0 2v1" fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" />
                  </svg>}
                  {statuses[status]}<span className="ml-auto font-normal opacity-60">{rows.filter(task => task.status === status).length}</span>
                </h3>
                <ul>{rows.filter(task => task.status === status).map(taskRow)}</ul>
              </section>)}
            </div> : rows.length ? <ul className="divide-y divide-zinc-500/10">{rows.map(taskRow)}</ul>
              : <div className="task-empty">
                <TasksIcon className="size-11" />
                <h3>{query.trim() ? "No matching tasks" : currentList ? "This list is empty" : empty[scope][0]}</h3>
                <p>{query.trim() ? "Try a different search." : currentList ? "Add a task to get started." : empty[scope][1]}</p>
              </div>}
          </section>
        </div>
        {selectedTask && <TaskEditor key={selectedTask.id} task={selectedTask} lists={store.lists} onClose={() => setSelected(null)}
            onSave={task => { if (changeTask(task.id, task)) setSelected(null); }}
            onRemove={() => { if (changeTask(selectedTask.id, { trashed: true })) setSelected(null); }} openLink={openLink} />}
      </div>
    </div>
  </div>;
}
