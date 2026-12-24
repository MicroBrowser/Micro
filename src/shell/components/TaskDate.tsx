import { useLayoutEffect, useRef, useState } from "react";
import { localDay } from "../../browser/tasks";
import { dateOf, parseClock, shiftDay, weekStart } from "../../browser/taskCalendar";
import "./TaskDate.css";

const full = new Intl.DateTimeFormat(undefined, { dateStyle: "full" });
const short = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const showTime = (time: string) => clock.format(new Date("2000-01-01T" + time));

function labelFor(day: string, today: string) {
  if (!day) return "Add a date";
  if (day === today) return "Today";
  if (day === shiftDay(today, 1)) return "Tomorrow";
  if (day === shiftDay(today, -1)) return "Yesterday";
  return day.slice(0, 4) === today.slice(0, 4) ? short.format(dateOf(day)) : dateOf(day).toLocaleDateString();
}

import {Glyph as Icon} from "./Glyph";

type Props = {
  due: string;
  time?: string;
  label: string;
  row?: boolean;
  composer?: boolean;
  onChange: (day: string, time: string) => void;
};

export default function TaskDate({ due, time = "", label, row, composer, onChange }: Props) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const today = localDay();
  const text = composer && !due ? "Date" : labelFor(due, today) + (time ? " · " + showTime(time) : "");
  return <>
    <button ref={anchor} type="button" className="task-date" data-row={row || undefined}
      data-empty={!due || undefined} data-late={!!due && due < today || undefined}
      aria-label={label} title={text} aria-haspopup="dialog" aria-expanded={open}
      onClick={() => setOpen(!open)}>
      <Icon name="calendar" />{(!row || due) && <span>{text}</span>}
    </button>
    {open && <Calendar anchor={anchor.current!} today={today} due={due} time={time}
      close={() => setOpen(false)} onChange={onChange} />}
  </>;
}

type Panel = Pick<Props, "due" | "onChange"> & {
  anchor: HTMLButtonElement; today: string; time: string; close: () => void;
};

function Calendar({ anchor, due, time, today, close, onChange }: Panel) {
  const panel = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(due || today);
  const [input, setInput] = useState(time);
  const parsed = input.trim() ? parseClock(input) : "";
  const start = weekStart();
  const month = cursor.slice(0, 7) + "-01";
  const heading = dateOf(month).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const first = shiftDay(month, -((dateOf(month).getDay() - start + 7) % 7));
  const next = (day: number) => shiftDay(today, (day - dateOf(today).getDay() + 7) % 7 || 7);
  const quick = [
    ["Today", today, "sun"], ["Tomorrow", shiftDay(today, 1), "arrow"],
    ["This weekend", next(6), "moon"], ["Next week", next(start), "calendar"],
  ] as const;

  function choose(day: string) {
    if (day && parsed === null) {
      panel.current?.querySelector("input")?.focus();
      return;
    }
    onChange(day, day ? parsed || "" : "");
    anchor.focus({ preventScroll: true });
    close();
  }

  useLayoutEffect(() => {
    const el = panel.current!;
    el.showPopover();
    function place() {
      const box = anchor.getBoundingClientRect();
      const { offsetHeight: height, offsetWidth: width } = el;
      const below = box.bottom + 5;
      const top = below + height <= innerHeight - 8 || innerHeight - below >= box.top
        ? below : box.top - height - 5;
      el.style.left = Math.max(8, Math.min(box.left, innerWidth - width - 8)) + "px";
      el.style.top = Math.max(8, Math.min(top, innerHeight - height - 8)) + "px";
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [anchor]);

  useLayoutEffect(() => {
    panel.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus({ preventScroll: true });
  }, [cursor]);

  return <div popover="auto" role="dialog" aria-label="Schedule" className="task-calendar" ref={panel}
    onToggle={event => {
      if (event.newState === "closed") {
        if (parsed !== null && parsed !== time) onChange(due || today, parsed);
        close();
      }
    }}
    onKeyDown={event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        anchor.focus({ preventScroll: true });
        close();
      }
    }}>
    {quick.map(([label, day, icon]) =>
      <button type="button" key={label} onClick={() => choose(day)}>
        <Icon name={icon} />{label}<small>{weekday.format(dateOf(day))}</small>
      </button>)}
    <div className="task-month">
      <button type="button" aria-label="Previous month" onClick={() => setCursor(shiftDay(cursor, 0, -1))}><Icon name="left" /></button>
      <strong aria-live="polite">{heading}</strong>
      <button type="button" aria-label="Next month" onClick={() => setCursor(shiftDay(cursor, 0, 1))}><Icon name="right" /></button>
    </div>
    <div className="task-days" role="group" aria-label={heading} onKeyDown={event => {
      const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (event.key in offsets || event.key === "PageUp" || event.key === "PageDown") {
        event.preventDefault();
        setCursor(shiftDay(cursor, offsets[event.key] ?? 0, event.key === "PageUp" ? -1 : event.key === "PageDown" ? 1 : 0));
      }
    }}>
      {Array.from({ length: 7 }, (_, i) => <span key={i}>{weekday.format(dateOf(shiftDay(first, i))).slice(0, 2)}</span>)}
      {Array.from({ length: 42 }, (_, i) => {
        const day = shiftDay(first, i);
        return <button key={day} type="button" tabIndex={day === cursor ? 0 : -1}
          data-outside={day.slice(0, 7) !== month.slice(0, 7) || undefined}
          aria-current={day === today ? "date" : undefined} aria-pressed={due === day}
          aria-label={full.format(dateOf(day))} onClick={() => choose(day)}>{Number(day.slice(-2))}</button>;
      })}
    </div>
    <div className="task-clock">
      <Icon name="clock" />
      <input placeholder="Add a time" aria-label="Due time" aria-invalid={parsed === null} value={input}
        onChange={event => setInput(event.target.value)} onKeyDown={event => {
          if (event.key === "Enter") { event.preventDefault(); choose(due || today); }
        }} />
      {parsed && <small>{showTime(parsed)}</small>}
      {input && <button type="button" aria-label="Remove the time" onClick={() => setInput("")}><Icon name="clear" /></button>}
    </div>
    {parsed === null && <small role="alert">Use 14:30 or 2:30 pm</small>}
    {due && <button type="button" onClick={() => choose("")}><Icon name="clear" />No date</button>}
  </div>;
}
