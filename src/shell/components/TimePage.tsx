import { SiteMark, useSiteOrigins } from "./SiteMark";
import { useEffect, useState } from "react";
import { readBrowsingTime, type FocusSettings, type TimeOverview } from "../../browser/focus";
import { BlockedSites, FocusTimer, type FocusControls } from "./Focus";
import { ArrowLeftIcon } from "./Icons";
import Toggle from "./Toggle";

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

const button = "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors hover:bg-zinc-500/10 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-30 disabled:hover:bg-transparent";
const card = "rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/[.035] dark:bg-zinc-900 dark:ring-white/[.065] sm:p-6";
const shortDate = (day: number) => formatDate(day, { month: "short", day: "numeric" });

type Bar = { label: string; ms: number; day?: number };

function TimeChart({ bars, week, selectDay }: { bars: Bar[]; week: boolean; selectDay: (day: number) => void }) {
  if (!bars.length) return null;
  const peak = Math.max(0, ...bars.map(bar => bar.ms));
  const step = ([1, 5, 15, 30, 60, 120, 240, 480].find(minutes => minutes * 180_000 >= peak) ?? 480) * 60_000;
  const grid = { gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` };
  return <div className="mt-7 pr-11">
    <div className="relative">
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between text-[10px] text-zinc-500 dark:text-zinc-400" aria-hidden="true">
        {[3, 2, 1, 0].map(tick => <div key={tick} className="relative border-t border-zinc-900/[.08] dark:border-white/10">
          {tick > 0 && <span className="absolute left-full top-0 ml-2 -translate-y-1/2 whitespace-nowrap">{formatTime(step * tick)}</span>}
        </div>)}
      </div>
      <div className="relative grid h-[clamp(8rem,25vh,15rem)] gap-px sm:gap-1" style={grid}
        role="group" aria-label={week ? "Time by day" : "Time by hour"}>
        {bars.map(bar => {
          const label = `${bar.label}, ${formatTime(bar.ms)}`;
          const fill = <span className={`mx-auto block w-full max-w-14 rounded-t-sm transition-colors ${bar.ms
            ? "bg-zinc-500 group-hover:bg-zinc-800 dark:bg-zinc-400 dark:group-hover:bg-zinc-200"
            : "bg-zinc-300/70 dark:bg-zinc-700"}`}
            style={{ height: bar.ms ? `max(2px, ${bar.ms / (step * 3) * 100}%)` : "1px" }} />;
          const day = bar.day;
          return day !== undefined
            ? <button key={bar.label} className="group flex items-end rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2"
                title={label} aria-label={label} onClick={() => selectDay(day)}>{fill}</button>
            : <div key={bar.label} className="group flex items-end" role="img" aria-label={label} title={label}>{fill}</div>;
        })}
      </div>
    </div>
    <div className="mt-2 grid text-[10px] text-zinc-500 dark:text-zinc-400" style={grid} aria-hidden="true">
      {bars.map((bar, index) => <span key={bar.label}
        className={week ? "truncate text-center" : `whitespace-nowrap ${index % 6 ? "invisible sm:visible" : ""}`}>
        {week || index % 3 === 0 ? bar.label : ""}
      </span>)}
    </div>
  </div>;
}

export default function TimePage({ focus, settings, isPrivate, openSettings, updateFocus }: {
  focus: FocusControls;
  settings: FocusSettings;
  isPrivate: boolean;
  openSettings: () => void;
  updateFocus: (patch: Partial<FocusSettings>) => void;
}) {
  const [week, setWeek] = useState(false);
  const [end, setEnd] = useState<number | null>(null);
  const { overview, error } = useTimeOverview(end, week ? 7 : 1, !isPrivate, focus.session);
  const days = overview?.days ?? [];
  const last = days[days.length - 1];
  const first = days[0];
  const total = days.reduce((sum, day) => sum + day.hoursMs.reduce((a, b) => a + b, 0), 0);
  const focused = days.reduce((sum, day) => sum + day.focusMs, 0);
  const origins = useSiteOrigins();
  const opens = new Map<string, number>();
  const sites = new Map<string, number>();
  for (const day of days) {
    for (const [site, count] of Object.entries(day.opens)) opens.set(site, (opens.get(site) ?? 0) + count);
    for (const [site, ms] of Object.entries(day.sites)) sites.set(site, (sites.get(site) ?? 0) + ms);
  }
  const mostVisited = [...sites].sort((a, b) => b[1] - a[1]);
  const bars: Bar[] = week ? days.map(day => ({ label: shortDate(day.day), ms: day.hoursMs.reduce((a, b) => a + b, 0), day: day.day }))
    : (last?.hoursMs ?? []).map((ms, hour) => ({
      label: new Intl.DateTimeFormat(undefined, { hour: "numeric", timeZone: "UTC" }).format(new Date(hour * 3_600_000)), ms,
    }));
  const shift = (direction: number) => {
    if (!overview) return;
    setEnd(current => {
      const next = (current ?? overview.today) + direction * (week ? 7 : 1);
      const oldest = overview.today - settings.retentionDays + 1;
      return next >= overview.today ? null : Math.max(oldest, next);
    });
  };

  const isCurrent = last?.day === overview?.today;
  const period = first && last && first.day !== last.day
    ? `${shortDate(first.day)} – ${shortDate(last.day)}`
    : last && !isCurrent ? shortDate(last.day) : "Today";
  return <div className="h-full overflow-y-auto bg-zinc-100 px-4 py-6 dark:bg-zinc-950 sm:px-8">
    <div className="mx-auto max-w-[76rem]">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Time</h1>
        {!isPrivate && <button className={button} onClick={openSettings}>Settings</button>}
      </header>
      {isPrivate ? <p className="text-sm opacity-70">Private windows keep no website time.</p> : (
        <>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Time range" className="inline-flex items-center gap-0.5 rounded-full bg-zinc-200/80 p-0.5 dark:bg-zinc-800">
              {(["Day", "Week"] as const).map(label => <button key={label} type="button"
                className="min-w-[3.5rem] rounded-full px-3 py-1 text-xs font-semibold text-zinc-600 transition-colors hover:text-zinc-950 aria-pressed:bg-white aria-pressed:text-zinc-950 aria-pressed:shadow-sm focus-visible:outline-2 dark:text-zinc-400 dark:hover:text-white dark:aria-pressed:bg-zinc-600 dark:aria-pressed:text-white"
                aria-pressed={week === (label === "Week")} onClick={() => setWeek(label === "Week")}>{label}</button>)}
            </div>
            <div role="group" aria-label="Browse dates" className="flex items-center gap-0.5">
              <button className={button + " grid size-8 place-items-center !p-0"} aria-label="Previous period"
                disabled={!last || !overview || last.day <= overview.today - settings.retentionDays + 1} onClick={() => shift(-1)}>
                <ArrowLeftIcon className="size-3.5" />
              </button>
              {isCurrent ? <span className="min-w-28 px-2 text-center text-sm font-medium tabular-nums">{period}</span>
                : <button className={button + " min-w-28 tabular-nums"} aria-label={`${period}. Return to today`}
                    onClick={() => setEnd(null)}>{period}</button>}
              <button className={button + " grid size-8 place-items-center !p-0"} aria-label="Next period"
                disabled={!last || isCurrent} onClick={() => shift(1)}><ArrowLeftIcon className="size-3.5 rotate-180" /></button>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">Track time
            <Toggle checked={settings.trackTime} onChange={event => updateFocus({ trackTime: event.target.checked })} />
          </label>
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(17rem,1fr)] xl:grid-cols-[minmax(0,2fr)_minmax(19rem,1fr)]">
          <div className="grid min-w-0 gap-4 self-start">
            <section className={card} aria-label="Time on websites">
              <h2 className="text-[clamp(1.75rem,3.5vw,3rem)] font-semibold leading-tight tracking-tight tabular-nums">{formatTime(total)}</h2>
              <p className="mt-1 text-xs opacity-65">On websites</p>
              {error && <p role="status" className="mt-3 text-sm">Website time is unavailable.</p>}
              {!settings.trackTime && <p className="mt-3 text-sm opacity-70">Website time tracking is off.</p>}
              <TimeChart bars={bars} week={week} selectDay={day => { setEnd(day); setWeek(false); }} />
            </section>
            <section className={card}>
              <table className="w-full table-fixed text-right text-xs tabular-nums">
                <thead className="text-[11px] uppercase opacity-60 [&_th]:pb-2 [&_th]:font-medium">
                  <tr>
                    <th className="text-left">Sites</th>
                    <th className="w-12 sm:w-16" title="Times you switched to this site">Opens</th>
                    <th className="w-12 sm:w-16">Share</th>
                    <th className="w-16 sm:w-20"><span className="sr-only">Time</span></th>
                  </tr>
                </thead>
                {mostVisited.map(([name, ms]) => {
                  const share = total ? ms / total * 100 : 0;
                  return <tbody key={name}>
                    <tr className="[&>*]:pt-3">
                      <th scope="row" className="text-left text-sm font-medium">
                        <div className="flex items-center gap-3" title={name}>
                          <SiteMark site={name} origins={origins} /><span className="truncate">{name}</span>
                        </div>
                      </th>
                      <td className="opacity-70">{opens.get(name) ?? 0}</td>
                      <td className="opacity-70">{Math.round(share)}%</td>
                      <td className="whitespace-nowrap opacity-70">{formatTime(ms).replace(" min", "m").replace(" h", "h")}</td>
                    </tr>
                    <tr aria-hidden="true"><td colSpan={4} className="pt-1.5 pb-2 pl-7">
                      <div className="h-1 overflow-hidden rounded-full bg-zinc-500/10">
                        <div className="h-full rounded-full bg-zinc-500/75 dark:bg-zinc-400" style={{ width: `${share}%` }} />
                      </div>
                    </td></tr>
                  </tbody>;
                })}
              </table>
              {!sites.size && <p className="text-sm opacity-65">Website time will appear here as you browse.</p>}
            </section>
          </div>
          <aside className="space-y-4 self-start">
            <section className={card}>
              <FocusTimer focus={focus} settings={settings} setMinutes={minutes => updateFocus({ minutes })} />
              {(focused > 0 || focus.session) && <p className="mt-4 border-t border-zinc-500/15 pt-3 text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                {formatTime(focused)} focused {week ? "this week" : "this day"}
              </p>}
            </section>
            <section className={card}>
              <h2 className="font-medium">Sites blocked during Focus</h2>
              <BlockedSites value={settings.sites} onChange={sites => updateFocus({ sites })} suggestions={mostVisited.map(([site]) => site)} />
              {focus.session && <p className="text-xs opacity-65">Changes apply to the next session.</p>}
            </section>
            <p className="px-1 text-xs opacity-65">Stored on this device only.</p>
          </aside>
        </div>
        </>
      )}
    </div>
  </div>;
}
