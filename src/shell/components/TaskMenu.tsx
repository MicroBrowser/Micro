import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { inInbox, type Priority, type TaskPlacement, type TaskStore } from "../../browser/tasks";
import { FolderIcon } from "./Icons";

function placeMenu(menu: HTMLDivElement, trigger: HTMLButtonElement) {
  const rect = trigger.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(rect.left, innerWidth - menu.offsetWidth - 8)) + "px";
  const above = rect.top - menu.offsetHeight - 5;
  menu.style.top = Math.max(8, rect.bottom + menu.offsetHeight + 12 > innerHeight
    ? above : rect.bottom + 5) + "px";
  menu.querySelector<HTMLButtonElement>('[aria-checked="true"], [role="menuitem"]')?.focus();
}

function navigateMenu(event: KeyboardEvent<HTMLDivElement>) {
  const buttons = [...event.currentTarget.querySelectorAll("button")];
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next: Record<string, number> = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: buttons.length - 1 };
  if (event.key in next) {
    event.preventDefault();
    buttons[(next[event.key] + buttons.length) % buttons.length].focus();
  }
}

type Choice<T> = { value: T; text: string; icon: ReactNode; divider?: boolean };

function TaskMenu<T extends string>({ label, options, value, onChange, placeholder }: {
  label: string; options: Choice<T>[]; value: T; onChange: (value: T) => void; placeholder?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = options.find(item => item.value === value) ?? options[0];
  return <>
    <button type="button" ref={trigger} popoverTarget={id} aria-label={label} aria-haspopup="menu"
      className="task-choice" data-muted={!!placeholder || undefined} title={selected.text}>
      {selected.icon}<span className="truncate">{placeholder ?? selected.text}</span>
    </button>
    <div popover="auto" role="menu" aria-label={label} id={id} className="task-menu"
      onToggle={event => {
        const menu = event.currentTarget;
        if (event.newState !== "open" || !trigger.current) return;
        placeMenu(menu, trigger.current);
      }}
      onKeyDown={navigateMenu}>
      {options.map(item => <button key={item.value} type="button" role="menuitemradio"
        data-divider={item.divider} aria-checked={selected.value === item.value} onClick={event => {
          event.currentTarget.parentElement?.hidePopover();
          trigger.current?.focus({ preventScroll: true });
          onChange(item.value);
        }}>
        {item.icon}<span className="truncate">{item.text}</span>
        {selected.value === item.value && <svg className="ml-auto" width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
          <path d="m3 8 3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>}
      </button>)}
    </div>
  </>;
}

const priorities: Choice<Priority>[] = (["high", "medium", "low", "none"] as const).map((value, rank) => ({
  value, text: ["High", "Medium", "Low", "No priority"][rank],
  icon: <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    {[0, 1, 2].map(i => <rect key={i} x={1 + i * 5} y={10 - i * 3} height={4 + i * 3} width="3" rx="1"
      opacity={i < 3 - rank ? .85 : .2} />)}
  </svg>,
}));

export function TaskPriority({ value, onChange, composer }: {
  value: Priority; onChange: (value: Priority) => void; composer?: boolean;
}) {
  return <TaskMenu label={composer ? "New task priority" : "Priority"} options={priorities} value={value}
    placeholder={composer && value === "none" ? "Priority" : undefined} onChange={onChange} />;
}

export function TaskListChoice({ lists, value, onChange, composer }: {
  lists: TaskStore["lists"]; value: TaskPlacement; onChange: (value: TaskPlacement) => void; composer?: boolean;
}) {
  const inbox = <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 13l3-9h12l3 9v7H3z M3 13h5l2 3h4l2-3h5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>;
  const selected = value.list ?? (inInbox(value) ? "inbox" : "none");
  return <TaskMenu label={composer ? "New task list" : "List"} value={selected}
    onChange={id => onChange({ list: id === "inbox" || id === "none" ? null : id, inbox: id === "inbox" })}
    options={[
      { value: "inbox", text: "Inbox", icon: inbox },
      { value: "none", text: "No list", icon: null },
      ...lists.map((list, index) => ({
        value: list.id, text: list.title, icon: <FolderIcon open={false} className="size-4" />,
        divider: index === 0,
      })),
    ]} />;
}

export function ListActions({ title, rename, remove }: { title: string; rename: () => void; remove: () => void }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  function run(action: () => void) {
    menu.current?.hidePopover();
    action();
  }

  return <>
    <button type="button" ref={trigger} popoverTarget={id} className="list-action list-more"
      aria-haspopup="menu" aria-label={`List options for ${title}`}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
        <circle cx="4" cy="8" r="1.2" /><circle cx="8" cy="8" r="1.2" /><circle cx="12" cy="8" r="1.2" />
      </svg>
    </button>
    <div ref={menu} id={id} popover="auto" role="menu" aria-label={title} className="task-menu list-actions"
      onToggle={event => {
        if (event.newState === "open" && trigger.current) placeMenu(event.currentTarget, trigger.current);
      }} onKeyDown={navigateMenu}>
      <button type="button" role="menuitem" onClick={() => run(rename)}>Rename list</button>
      <button type="button" role="menuitem" data-divider="true" onClick={() => run(remove)}>
        Remove list &middot; keep tasks in Inbox
      </button>
    </div>
  </>;
}
