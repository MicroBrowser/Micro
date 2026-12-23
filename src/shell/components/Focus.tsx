import {useTranslate} from "../locale";
import { SiteMark, useSiteOrigins } from "./SiteMark";
import { useEffect, useState } from "react";
import type { FocusSettings } from "../../browser/focus";
import type { useFocus } from "../useFocus";
import Toggle from "./Toggle";

export type FocusControls = ReturnType<typeof useFocus>;

const button = "rounded-md px-2.5 py-1.5 font-medium hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-offset-2";

function useCountdown(deadline: number) {
  const remaining = () => Math.ceil(Math.max(0, deadline - performance.now()) / 1000);
  const [seconds, setSeconds] = useState(remaining);
  useEffect(() => {
    let timer: number;
    const tick = () => {
      const left = Math.max(0, deadline - performance.now());
      setSeconds(Math.ceil(left / 1000));
      if (left > 0) timer = window.setTimeout(tick, (left % 1000 || 1000) + 10);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [deadline]);
  return seconds;
}

function clockText(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function startFocus(focus: FocusControls, settings: FocusSettings) {
  return focus.act({
    kind: "start",
    minutes: settings.minutes,
    repeat: settings.repeat,
    sites: settings.sites.split(/[,\n]/).map(site => site.trim()).filter(Boolean),
  });
}

export function FocusTimer({ focus, settings, setMinutes }: {
  focus: FocusControls;
  settings: FocusSettings;
  setMinutes: (minutes: number) => void;
}) {
  const { session, pending, deadline, act } = focus;
  const seconds = useCountdown(deadline);
  const degrees = session ? 360 * Math.max(0, Math.min(1, seconds * 1000 / session.durationMs)) : 0;
  const phase = session?.phase === "focus" ? "Focusing" : session?.phase === "break" ? "Break" : session?.phase === "longBreak" ? "Long break" : "Focus";
  const sites = settings.sites.split(/[,\n]/).filter(site => site.trim()).length;
  const primary = "min-h-8 self-start rounded-full bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white";
  return <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3 sm:justify-start">
    <div className="relative grid size-32 shrink-0 place-items-center rounded-full sm:size-36">
      <div aria-hidden="true" className="absolute inset-0 rounded-full text-zinc-800 dark:text-zinc-200"
        style={{ background: `conic-gradient(currentColor ${degrees}deg, transparent 0), color-mix(in srgb, currentColor 16%, transparent)`, mask: "radial-gradient(farthest-side, transparent calc(100% - 8px), black calc(100% - 7px))" }} />
      {session ? <span role="timer" aria-label="Time remaining" className="text-3xl font-semibold tracking-tight tabular-nums">{clockText(seconds)}</span>
        : <label className="relative grid justify-items-center rounded-xl px-3 py-1 focus-within:outline-2 focus-within:outline-offset-2">
          <span className="text-4xl font-semibold leading-none tracking-tight tabular-nums">{settings.minutes}</span>
          <span className="mt-1 text-xs opacity-65">min ▾</span>
          <select aria-label="Focus length" value={settings.minutes} onChange={event => setMinutes(Number(event.target.value))}
            className="absolute inset-0 size-full cursor-pointer opacity-0">
            {[25, 50, 90].map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
          </select>
        </label>}
    </div>
    <div className="flex min-w-[7.5rem] flex-1 flex-col gap-2.5">
      <h2 className="text-sm font-semibold">{phase}</h2>
      <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">
        {session ? (settings.repeat || session.round > 1 || session.phase !== "focus" ? `Round ${session.round}` : "Focus session in progress")
          : sites ? `${sites} ${sites === 1 ? "site" : "sites"} blocked during focus` : "No sites blocked during focus."}
      </p>
      {session ? <div className="flex flex-wrap gap-1.5">
        <button type="button" className={primary} disabled={pending} onClick={() => void act({ kind: "stop" })}>End focus</button>
        {session.phase !== "focus" && <button type="button" className={button + " text-xs"} disabled={pending}
          onClick={() => void act({ kind: "skipBreak" })}>Skip break</button>}
      </div> : <button type="button" className={primary} disabled={pending}
        onClick={() => void startFocus(focus, settings)}>Start focus</button>}
    </div>
  </div>;
}

export function TimerOverlay({focus,onOpen}:{focus:FocusControls;onOpen:()=>void}) {
  const seconds=useCountdown(focus.deadline);
  return <button type="button" onClick={onOpen} title="Open Time and Focus"
    className="flex h-9 items-center gap-2 rounded-full border border-zinc-500/20 bg-[var(--browser-chrome)] px-4 text-xs font-medium shadow-md hover:underline">
    <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="14" r="8"/><path d="M12 14V9 M9 2h6 M12 2v4"/>
    </svg>
    {focus.session?.phase==="focus"?"Focus":"Break"}
    <span role="timer" className="tabular-nums">{clockText(seconds)}</span>
  </button>;
}

export function FocusActions({ focus, settings }: { focus: FocusControls; settings: FocusSettings }) {
  const { session, pending, deadline, act } = focus;
  const seconds = useCountdown(deadline);

  return <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs">
    <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>
    </svg>
    {session ? <>
      <span>{session.phase === "focus" ? "Focusing" : session.phase === "break" ? "Break" : "Long break"}</span>
      <span className="tabular-nums">{clockText(seconds)}</span>
      {session.phase !== "focus" && <button className={button} type="button" disabled={pending}
        onClick={() => void act({ kind: "skipBreak" })}>Skip break</button>}
      <button className={button} type="button" disabled={pending}
        onClick={() => void act({ kind: "stop" })}>End focus</button>
    </> : <button className={button} type="button" disabled={pending} onClick={() => void startFocus(focus, settings)}>
      Start focus <span className="ml-1 opacity-70">{settings.minutes} min</span>
    </button>}
  </div>;
}

export function BlockedSites({ value, onChange, suggestions = [] }: {
  value: string;
  onChange: (value: string) => void;
  suggestions?: string[];
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const origins = useSiteOrigins();
  const sites = value.split(/[,\n]/).map(site => site.trim()).filter(Boolean);
  function add(input: string) {
    const text = input.trim();
    try {
      const url = new URL(text.includes("://") ? text : `https://${text}`);
      const host = url.hostname.replace(/\.$/, "");
      if (!["https:", "http:"].includes(url.protocol) || !host || url.username || url.password) {
        throw new Error("Invalid website");
      }
      if (!sites.includes(host)) {
        if (sites.length >= 100) {
          setError("You can block up to 100 sites.");
          return;
        }
        onChange([...sites, host].join("\n"));
      }
      setDraft("");
      setError("");
    } catch {
      setError("Enter a valid website.");
    }
  }
  const offered = suggestions.filter(site => !sites.some(blocked => site === blocked || site.endsWith("." + blocked))).slice(0, 4);
  return <div className="space-y-3 py-3 text-sm">
    <form className="flex gap-2" onSubmit={event => { event.preventDefault(); add(draft); }}>
      <input className="min-w-0 flex-1 rounded-lg bg-zinc-500/10 px-3 py-1.5"
        aria-label="Website to block" aria-invalid={!!error} placeholder="Website or URL"
        type="text" inputMode="url" autoComplete="off" spellCheck={false} maxLength={1024}
        value={draft} onChange={event => { setDraft(event.target.value); setError(""); }} />
      <button className={button} type="submit" disabled={!draft.trim()}>Add</button>
    </form>
    {error && <p className="text-xs text-red-600 dark:text-red-300" role="alert">{error}</p>}
    {offered.length > 0 && <div className="flex flex-wrap gap-1" aria-label="Suggested sites">
      <span className="w-full text-xs opacity-60">From your time</span>
      {offered.map(site => <button key={site} type="button" className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-zinc-500/10 px-2.5 py-1.5 text-xs hover:bg-zinc-500/20"
        onClick={() => add(site)} title={`Block ${site}`}>
        <SiteMark site={site} origins={origins} /><span className="truncate">{site}</span><span aria-hidden="true">+</span>
      </button>)}
    </div>}
    {sites.length ? <ul className="divide-y divide-zinc-500/15">
      {sites.map((site, index) => <li key={`${site}-${index}`} className="flex items-center justify-between gap-2 py-1">
        <SiteMark site={site} origins={origins} /><span className="flex-1 truncate">{site}</span>
        <button type="button" className={button} aria-label={`Remove ${site}`}
          onClick={() => onChange(sites.filter((_, position) => position !== index).join("\n"))}>×</button>
      </li>)}
    </ul> : <p className="text-xs opacity-65">No sites configured.</p>}
  </div>;
}

export function FocusPreferences({ focus, settings, onChange }: {
  focus: FocusControls;
  settings: FocusSettings;
  onChange: (settings: FocusSettings) => void;
}) {
  const t=useTranslate();
  const update = (patch: Partial<FocusSettings>) => onChange({ ...settings, ...patch });
  const row = "flex items-center justify-between gap-4 border-b border-black/10 py-4 text-sm dark:border-white/10";
  return <div>
    <h3 className="general-heading">{t("Focus")}</h3>
    <div className="settings-card">
    <label className={row}>
      <span>{t("Focus length")}</span>
      <select className="rounded-md bg-zinc-500/10 px-2 py-1.5" value={settings.minutes}
        onChange={event => update({ minutes: Number(event.target.value) })}>
        {[25, 50, 90].map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
      </select>
    </label>
    <label className={row}>
      <span>{t("Repeat with breaks")} <span className="mt-1 block text-xs opacity-70">{t("Take a longer break after every fourth round.")}</span></span>
      <Toggle checked={settings.repeat} onChange={event => update({ repeat: event.target.checked })} />
    </label>
    <label className={row}>
      <span>{t("Daily focus goal")} <span className="mt-1 block text-xs opacity-70">{t("See your progress at the bottom of a new tab.")}</span></span>
      <select className="rounded-md bg-zinc-500/10 px-2 py-1.5" value={settings.goalMinutes}
        onChange={event => update({ goalMinutes: Number(event.target.value) })}>
        {[30, 60, 120, 180, 240, 360].map(minutes => <option key={minutes} value={minutes}>
          {minutes === 30 ? "30 minutes" : minutes === 60 ? "1 hour" : `${minutes / 60} hours`}
        </option>)}
      </select>
    </label>
    </div>
    <h3 className="general-heading">{t("Sites blocked during Focus")}</h3>
    <div className="settings-card py-4">
    <p className="mt-1 text-xs opacity-70">{t("Sites and their subdomains are blocked during focus rounds.")}</p>
    <BlockedSites value={settings.sites} onChange={sites => update({ sites })} />
    {focus.session && <p className="text-xs opacity-70">Changes to the length, breaks and sites apply to your next session.</p>}
    </div>
    <h3 className="general-heading">{t("Time")}</h3>
    <div className="settings-card">
    <label className={row}>
      <span>{t("Count time on websites")} <span className="mt-1 block text-xs opacity-70">{t("Stored on this device while Micro is in front. Private windows keep nothing.")}</span></span>
      <Toggle checked={settings.trackTime} onChange={event => update({ trackTime: event.target.checked })} />
    </label>
    <label className={row}>
      <span>{t("Keep time for")} <span className="mt-1 block text-xs opacity-70">{t("Older records are removed.")}</span></span>
      <select className="rounded-md bg-zinc-500/10 px-2 py-1.5" value={settings.retentionDays}
        onChange={event => update({ retentionDays: Number(event.target.value) })}>
        <option value={30}>{t("30 days")}</option>
        <option value={90}>{t("90 days")}</option>
        <option value={365}>{t("A year")}</option>
      </select>
    </label>
    </div>
  </div>;
}
