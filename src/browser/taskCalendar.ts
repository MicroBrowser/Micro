import { localDay } from "./tasks.ts";

export function dateOf(day: string) {
  return new Date(day + "T12:00:00");
}

export function shiftDay(day: string, increment: number, months = 0) {
  const date = dateOf(day);
  if (months) {
    const end = new Date(date.getFullYear(), date.getMonth() + months + 1, 0);
    date.setMonth(date.getMonth() + months, Math.min(date.getDate(), end.getDate()));
  }
  date.setDate(date.getDate() + increment);
  return localDay(date);
}

export function parseClock(text: string) {
  const match = /^(\d{1,2})(?::?(\d{2}))?\s*(am|pm)?$/i.exec(text.trim());
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = match[2] ?? "00";
  if (+minute > 59 || hour > 23) return null;
  if (match[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (match[3].toLowerCase() === "pm" ? 12 : 0);
  }
  return String(hour).padStart(2, "0") + ":" + minute;
}

export function weekStart() {
  type Info = { firstDay: number };
  const locale = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?: () => Info; weekInfo?: Info };
  return (locale.getWeekInfo?.().firstDay ?? locale.weekInfo?.firstDay ?? 1) % 7;
}
