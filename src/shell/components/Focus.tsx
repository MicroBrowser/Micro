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

export function FocusPreferences({ focus, settings, onChange }: {
  focus: FocusControls;
  settings: FocusSettings;
  onChange: (settings: FocusSettings) => void;
}) {
  const update = (patch: Partial<FocusSettings>) => onChange({ ...settings, ...patch });
  const row = "flex items-center justify-between gap-4 border-b border-black/10 py-4 text-sm dark:border-white/10";
  return <div>
    <div className="flex justify-start pb-3">
      <FocusActions focus={focus} settings={settings} />
    </div>
    <label className={row}>
      <span>Show on new tab</span>
      <Toggle checked={settings.showOnNewTab} onChange={event => update({ showOnNewTab: event.target.checked })} />
    </label>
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
    <label className="block py-4 text-sm">
      <span>Sites to block</span>
      <span className="mt-1 block text-xs opacity-70">Enter one website per line. Includes subdomains during focus rounds.</span>
      <textarea className="mt-3 block min-h-24 w-full rounded-lg bg-zinc-500/10 p-3"
        maxLength={8192} placeholder="example.com" value={settings.sites}
        onChange={event => update({ sites: event.target.value })} />
    </label>
    {focus.session && <p className="text-xs opacity-70">Changes to the length, breaks and sites apply to your next session.</p>}
  </div>;
}
