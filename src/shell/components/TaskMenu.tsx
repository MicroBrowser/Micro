import { useId, useRef, type ReactNode } from "react";
import type { Priority, TaskStore } from "../../browser/tasks";
import { FolderIcon } from "./Icons";

type Choice<T> = { value: T; text: string; icon: ReactNode };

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
        const rect = trigger.current.getBoundingClientRect();
        menu.style.left = Math.max(8, Math.min(rect.left, innerWidth - menu.offsetWidth - 8)) + "px";
        const above = rect.top - menu.offsetHeight - 5;
        menu.style.top = Math.max(8, rect.bottom + menu.offsetHeight + 12 > innerHeight
          ? above : rect.bottom + 5) + "px";
        menu.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
      }}
      onKeyDown={event => {
        const buttons = [...event.currentTarget.querySelectorAll("button")];
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next: Record<string, number> = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: buttons.length - 1 };
        if (event.key in next) {
          event.preventDefault();
          buttons[(next[event.key] + buttons.length) % buttons.length].focus();
        }
      }}>
      {options.map(item => <button key={item.value} type="button" role="menuitemradio"
        aria-checked={selected.value === item.value} onClick={event => {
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
  lists: TaskStore["lists"]; value: string | null; onChange: (value: string | null) => void; composer?: boolean;
}) {
  const inbox = <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 13l3-9h12l3 9v7H3z M3 13h5l2 3h4l2-3h5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>;
  return <TaskMenu label={composer ? "New task list" : "List"} value={value ?? ""} onChange={id => onChange(id || null)}
    options={[{ value: "", text: "Inbox", icon: inbox }, ...lists.map(list => ({
      value: list.id, text: list.title, icon: <FolderIcon open={false} className="size-4" />,
    }))]} />;
}
