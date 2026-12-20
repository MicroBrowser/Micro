import { useEffect, useState } from "react";
import type { FocusSettings } from "../../browser/focus";
import type { useFocus } from "../useFocus";
import Toggle from "./Toggle";

export type FocusControls = ReturnType<typeof useFocus>;

const button = "rounded-md px-2.5 py-1.5 font-medium hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-offset-2";

function Countdown({ deadline }: { deadline: number }) {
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
  return <span className="tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>;
}

export function FocusActions({ focus, settings }: { focus: FocusControls; settings: FocusSettings }) {
  const { session, pending, deadline, act } = focus;
  const start = () => act({
    kind: "start",
    minutes: settings.minutes,
    repeat: settings.repeat,
    sites: settings.sites.split(/[,\n]/).map(site => site.trim()).filter(Boolean),
  });

  return <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs">
    <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>
    </svg>
    {session ? <>
      <span>{session.phase === "focus" ? "Focusing" : session.phase === "break" ? "Break" : "Long break"}</span>
      <Countdown deadline={deadline} />
      {session.phase !== "focus" && <button className={button} type="button" disabled={pending}
        onClick={() => void act({ kind: "skipBreak" })}>Skip break</button>}
      <button className={button} type="button" disabled={pending}
        onClick={() => void act({ kind: "stop" })}>End focus</button>
    </> : <button className={button} type="button" disabled={pending} onClick={() => void start()}>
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
      {offered.map(site => <button key={site} type="button" className="rounded-full bg-zinc-500/10 px-2 py-1 text-xs hover:bg-zinc-500/20"
        onClick={() => add(site)} title={`Block ${site}`}>+ {site}</button>)}
    </div>}
    {sites.length ? <ul className="divide-y divide-zinc-500/15">
      {sites.map((site, index) => <li key={`${site}-${index}`} className="flex items-center justify-between gap-2 py-1">
        <span className="truncate">{site}</span>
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
  const update = (patch: Partial<FocusSettings>) => onChange({ ...settings, ...patch });
  const row = "flex items-center justify-between gap-4 border-b border-black/10 py-4 text-sm dark:border-white/10";
  return <div>
    <h2 className="mb-3 text-base font-medium">Focus</h2>
    <div className="flex justify-start pb-3">
      <FocusActions focus={focus} settings={settings} />
    </div>
    <label className={row}>
      <span>Focus length</span>
      <select className="rounded-md bg-zinc-500/10 px-2 py-1.5" value={settings.minutes}
        onChange={event => update({ minutes: Number(event.target.value) })}>
        {[25, 50, 90].map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
      </select>
    </label>
    <label className={row}>
      <span>Repeat with breaks <span className="mt-1 block text-xs opacity-70">Take a longer break after every fourth round.</span></span>
      <Toggle checked={settings.repeat} onChange={event => update({ repeat: event.target.checked })} />
    </label>
    <label className={row}>
      <span>Daily focus goal <span className="mt-1 block text-xs opacity-70">See your progress at the bottom of a new tab.</span></span>
      <select className="rounded-md bg-zinc-500/10 px-2 py-1.5" value={settings.goalMinutes}
        onChange={event => update({ goalMinutes: Number(event.target.value) })}>
        {[30, 60, 120, 180, 240, 360].map(minutes => <option key={minutes} value={minutes}>
          {minutes === 30 ? "30 minutes" : minutes === 60 ? "1 hour" : `${minutes / 60} hours`}
        </option>)}
      </select>
    </label>
    <h2 className="mt-6 text-base font-medium">Sites blocked during Focus</h2>
    <p className="mt-1 text-xs opacity-70">Sites and their subdomains are blocked during focus rounds.</p>
    <BlockedSites value={settings.sites} onChange={sites => update({ sites })} />
    {focus.session && <p className="text-xs opacity-70">Changes to the length, breaks and sites apply to your next session.</p>}
    <h2 className="mt-6 text-base font-medium">Time</h2>
    <label className={row}>
      <span>Count time on websites <span className="mt-1 block text-xs opacity-70">Stored on this device while Micro is in front. Private windows keep nothing.</span></span>
      <Toggle checked={settings.trackTime} onChange={event => update({ trackTime: event.target.checked })} />
    </label>
    <label className={row}>
      <span>Keep time for <span className="mt-1 block text-xs opacity-70">Older records are removed.</span></span>
      <select className="rounded-md bg-zinc-500/10 px-2 py-1.5" value={settings.retentionDays}
        onChange={event => update({ retentionDays: Number(event.target.value) })}>
        <option value={30}>30 days</option>
        <option value={90}>90 days</option>
        <option value={365}>A year</option>
      </select>
    </label>
  </div>;
}
