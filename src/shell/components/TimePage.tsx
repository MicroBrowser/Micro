import { useEffect, useState } from "react";
import { readBrowsingTime, type FocusSettings, type TimeOverview } from "../../browser/focus";
import { BlockedSites, FocusActions, type FocusControls } from "./Focus";

const date = (day: number) => new Date(day * 86_400_000);
const formatDate = (day: number, options: Intl.DateTimeFormatOptions) =>
  date(day).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });

export function formatTime(ms: number) {
  const minutes = Math.floor(ms / 60_000);
  if (ms > 0 && minutes === 0) return "<1 min";
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

export function useTimeOverview(end: number | null, days: number, enabled: boolean, revision: unknown) {
  const [overview, setOverview] = useState<TimeOverview>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    let request = 0;
    const refresh = () => {
      const id = ++request;
      void readBrowsingTime(end, days).then(value => {
        if (current && id === request) {
          setOverview(value);
          setError(false);
        }
      }).catch(() => {
        if (current && id === request) setError(true);
      });
    };
    refresh();
    const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      current = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [end, days, enabled, revision]);
  return { overview, error };
}

const button = "rounded-lg px-3 py-1.5 text-sm hover:bg-zinc-500/10 disabled:opacity-35";
const card = "rounded-xl bg-zinc-500/[.07] p-5";
const shortDate = (day: number) => formatDate(day, { month: "short", day: "numeric" });

export default function TimePage({ focus, settings, isPrivate, openSettings, setSites }: {
  focus: FocusControls;
  settings: FocusSettings;
  isPrivate: boolean;
  openSettings: () => void;
  setSites: (sites: string) => void;
}) {
  const [week, setWeek] = useState(false);
  const [end, setEnd] = useState<number | null>(null);
  const { overview, error } = useTimeOverview(end, week ? 7 : 1, !isPrivate, focus.session);
  const days = overview?.days ?? [];
  const last = days[days.length - 1];
  const first = days[0];
  const total = days.reduce((sum, day) => sum + day.hoursMs.reduce((a, b) => a + b, 0), 0);
  const focused = days.reduce((sum, day) => sum + day.focusMs, 0);
  const sites = new Map<string, number>();
  for (const day of days) {
    for (const [site, ms] of Object.entries(day.sites)) sites.set(site, (sites.get(site) ?? 0) + ms);
  }
  const mostVisited = [...sites].sort((a, b) => b[1] - a[1]);
  const bars: { label: string; ms: number; day?: number }[] = week ? days.map(day => ({ label: shortDate(day.day), ms: day.hoursMs.reduce((a, b) => a + b, 0), day: day.day }))
    : (last?.hoursMs ?? []).map((ms, hour) => ({
      label: new Intl.DateTimeFormat(undefined, { hour: "numeric", timeZone: "UTC" }).format(new Date(hour * 3_600_000)), ms,
    }));
  const peak = Math.max(1, ...bars.map(bar => bar.ms));
  const shift = (direction: number) => {
    if (last && overview) {
      const next = last.day + direction * (week ? 7 : 1);
      setEnd(next >= overview.today ? null : next);
    }
  };

  return <div className="h-full overflow-y-auto px-5 py-7 sm:px-8">
    <div className="mx-auto max-w-5xl">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Time and Focus</h1>
        {!isPrivate && <button className={button} onClick={openSettings}>Settings</button>}
      </header>
      {isPrivate ? <p className="text-sm opacity-70">Private windows keep no website time.</p> : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="grid min-w-0 gap-4 self-start">
            <section className={card} aria-label="Time on websites">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1">
                  <button className={button} aria-pressed={!week} onClick={() => setWeek(false)}>Day</button>
                  <button className={button} aria-pressed={week} onClick={() => setWeek(true)}>Week</button>
                </div>
                <div className="flex items-center gap-1">
                  <button className={button} aria-label="Previous period" disabled={!last || !overview || last.day <= overview.today - settings.retentionDays + 1} onClick={() => shift(-1)}>‹</button>
                  <button className={button} onClick={() => setEnd(null)}>{first && last && first.day !== last.day
                    ? `${shortDate(first.day)} – ${shortDate(last.day)}`
                    : last?.day === overview?.today ? "Today" : last ? shortDate(last.day) : "Today"}</button>
                  <button className={button} aria-label="Next period" disabled={!last || last.day === overview?.today} onClick={() => shift(1)}>›</button>
                </div>
              </div>
              <h2 className="mt-4 text-3xl font-semibold tabular-nums">{formatTime(total)}</h2>
              <p className="mt-1 text-xs opacity-65">On websites</p>
              {error && <p role="status" className="mt-3 text-sm">Website time is unavailable.</p>}
              {!settings.trackTime && <p className="mt-3 text-sm opacity-70">Website time tracking is off.</p>}
              {bars.length > 0 && <div className="mt-6 flex h-32 items-end gap-1" role="group" aria-label={week ? "Time by day" : "Time by hour"}>
                {bars.map(bar => {
                  const label = `${bar.label}, ${formatTime(bar.ms)}`;
                  const fill = <span className="block w-full rounded-t bg-current" style={{ height: `${Math.max(2, bar.ms / peak * 100)}%`, opacity: bar.ms ? .62 : .15 }} />;
                  const day = bar.day;
                  return day !== undefined ? <button key={bar.label} className="flex h-full min-w-0 flex-1 items-end" title={label}
                    aria-label={label} onClick={() => { setEnd(day); setWeek(false); }}>{fill}</button>
                    : <div key={bar.label} className="flex h-full min-w-0 flex-1 items-end" role="img" aria-label={label} title={label}>{fill}</div>;
                })}
              </div>}
            </section>
            <section className={card}>
              <h2 className="mb-3 font-medium">Sites</h2>
              {sites.size === 0 ? <p className="text-sm opacity-65">Website time will appear here as you browse.</p> :
                <ul className="divide-y divide-zinc-500/15">
                  {mostVisited.map(([name, ms]) =>
                    <li key={name} className="flex justify-between gap-4 py-2 text-sm"><span className="truncate">{name}</span><span className="shrink-0 tabular-nums">{formatTime(ms)}</span></li>)}
                </ul>}
            </section>
          </div>
          <aside className="space-y-4 self-start">
            <section className={card}>
              <h2 className="mb-4 font-medium">Focus</h2>
              <FocusActions focus={focus} settings={settings} />
              <p className="mt-4 text-sm tabular-nums">{formatTime(focused)} focused {week ? "this period" : "on this day"}</p>
              <p className="mt-1 text-xs opacity-65">Daily goal {formatTime(settings.goalMinutes * 60_000)}</p>
            </section>
            <section className={card}>
              <h2 className="font-medium">Sites blocked during Focus</h2>
              <BlockedSites value={settings.sites} onChange={setSites} suggestions={mostVisited.map(([site]) => site)} />
              {focus.session && <p className="text-xs opacity-65">Changes apply to the next session.</p>}
            </section>
            <p className="px-1 text-xs opacity-65">Stored on this device only.</p>
          </aside>
        </div>
      )}
    </div>
  </div>;
}
