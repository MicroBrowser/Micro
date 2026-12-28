import {Glyph as UiMark} from "./Glyph";
import {Glyph as TimeGlyph} from "./Glyph";
import {useTranslate} from "../locale";
import { SiteMark, useSiteOrigins } from "./SiteMark";
import { useEffect, useState } from "react";
import type { FocusSettings } from "../../browser/focus";
import type { useFocus } from "../useFocus";
import Toggle from "./Toggle";
import {formatTime, useTimeOverview} from "../useTimeOverview";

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
    detectIdle: settings.detectIdle,
    shortBreak: settings.shortBreak,
    longBreak: settings.longBreak,
    sites: settings.sites.split(/[,\n]/).map(site => site.trim()).filter(Boolean),
  });
}

function DurationDial({value,save}:{value:number;save:(minutes:number)=>void}){
  const [preview,setPreview]=useState<number>();
  const current=preview??value;
  const angle=30+(current-5)*300/85;
  function read(e:React.PointerEvent<HTMLDivElement>){
    const r=e.currentTarget.getBoundingClientRect();
    const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
    if(Math.hypot(x,y)<r.width*.22)return current;
    const degrees=(Math.atan2(-x,y)*180/Math.PI+360)%360;
    return Math.max(5,Math.min(90,Math.round(5+(degrees-30)*85/300)));
  }
  return <div role="slider" aria-label="Focus length" aria-valuemin={5} aria-valuemax={90}
    aria-valuenow={current} aria-valuetext={current+" minutes"} tabIndex={0}
    className="relative grid size-32 shrink-0 cursor-grab touch-none select-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 active:cursor-grabbing"
    onPointerDown={e=>{if(e.button===0&&e.isPrimary){e.currentTarget.setPointerCapture(e.pointerId);setPreview(read(e))}}}
    onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))setPreview(read(e))}}
    onPointerUp={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){save(read(e));setPreview(undefined)}}}
    onLostPointerCapture={()=>setPreview(undefined)}
    onKeyDown={e=>{
      const next:Record<string,number>={ArrowUp:value+1,ArrowRight:value+1,ArrowDown:value-1,ArrowLeft:value-1,Home:5,End:90,PageUp:value+5,PageDown:value-5};
      if(typeof next[e.key]==="number"){e.preventDefault();e.stopPropagation();save(Math.max(5,Math.min(90,next[e.key])))}
    }}>
    <div aria-hidden className="absolute inset-0 rounded-full" style={{
      background:"conic-gradient(from 210deg,currentColor "+(angle-30)+"deg,#8884 0 300deg,transparent 0)",
      mask:"radial-gradient(farthest-side,transparent calc(100% - 7px),black calc(100% - 6px))"}}/>
    <span aria-hidden className="absolute inset-0" style={{transform:"rotate("+angle+"deg)"}}>
      <span className="absolute left-1/2 -bottom-1 size-4 -translate-x-1/2 rounded-full border-2 border-white bg-blue-600 shadow"/>
    </span>
    <span className="grid text-center text-3xl font-semibold tabular-nums">{current}<small className="text-xs font-normal opacity-70">min</small></span>
  </div>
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
    {session ? <div className="relative grid size-32 shrink-0 place-items-center rounded-full sm:size-36">
      <div aria-hidden="true" className="absolute inset-0 rounded-full text-zinc-800 dark:text-zinc-200"
        style={{ background: `conic-gradient(currentColor ${degrees}deg, transparent 0), color-mix(in srgb, currentColor 16%, transparent)`, mask: "radial-gradient(farthest-side, transparent calc(100% - 8px), black calc(100% - 7px))" }} />
      <span role="timer" aria-label="Time remaining" className="text-3xl font-semibold tracking-tight tabular-nums">{clockText(seconds)}</span>
    </div> : <DurationDial value={settings.minutes} save={setMinutes}/>}
    <div className="flex min-w-[7.5rem] flex-1 flex-col gap-2.5">
      <h2 className="text-sm font-semibold">{phase}</h2>
      <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">
        {session ? (settings.repeat || session.round > 1 || session.phase !== "focus" ? `Round ${session.round}` : "Focus session in progress")
          : sites ? `${sites} ${sites === 1 ? "site" : "sites"} blocked during focus` : "No sites blocked during focus."}
      </p>
      {session ? <div className="flex flex-wrap gap-1.5">
        <button type="button" className={primary} disabled={pending} onClick={() => void act({ kind: "stop" })}>End focus</button>
        <button type="button" className={button+" text-xs"} onClick={()=>focus.setTimerHidden(!focus.timerHidden)}>
          {focus.timerHidden?"Show floating timer":"Hide floating timer"}
        </button>
        {session.phase !== "focus" && <button type="button" className={button + " text-xs"} disabled={pending}
          onClick={() => void act({ kind: "skipBreak" })}>Skip break</button>}
      </div> : <button type="button" className={primary} disabled={pending}
        onClick={() => void startFocus(focus, settings)}>Start focus</button>}
    </div>
  </div>;
}

export function TimerOverlay({focus,onOpen}:{focus:FocusControls;onOpen:()=>void}) {
  const seconds=useCountdown(focus.deadline);
  return <div className="flex h-9 items-center rounded-full border border-zinc-500/20 bg-[var(--browser-chrome)] px-1 text-xs font-medium shadow-md">
    <button type="button" data-move-timer aria-label="Move timer" title="Drag or use arrow keys to move. Press Home to reset."
      className="grid h-8 w-6 touch-none cursor-grab place-items-center rounded-full opacity-70 hover:bg-current/10 active:cursor-grabbing">
      <svg aria-hidden width="12" height="16" fill="currentColor" viewBox="0 0 12 16">
        {[3,9].map(x=>[3,8,13].map(y=><circle key={x+"-"+y} cx={x} cy={y} r="1.3"/>))}
      </svg>
    </button>
    <button type="button" onClick={onOpen} title="Open Time" className="flex h-full items-center gap-2 px-2 hover:underline">
    <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="14" r="8"/><path d="M12 14V9 M9 2h6 M12 2v4"/>
    </svg>
    {focus.session?.phase==="focus"?"Focus":"Break"}
    <span role="timer" className="tabular-nums">{clockText(seconds)}</span>
    </button>
    <button type="button" aria-label="Hide floating timer" title="Hide floating timer" onClick={()=>focus.setTimerHidden(true)}
      className="size-7 rounded-full text-base hover:bg-current/10">×</button>
  </div>;
}

export function FocusActions({ focus, settings }: { focus: FocusControls; settings: FocusSettings }) {
  const { session, pending, deadline, act } = focus;
  const seconds = useCountdown(deadline);

  return <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs">
    <TimeGlyph name="clock" className="size-3.5"/>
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
          onClick={() => onChange(sites.filter((_, position) => position !== index).join("\n"))}><UiMark name="clear"/></button>
      </li>)}
    </ul> : <p className="text-xs opacity-65">No sites configured.</p>}
  </div>;
}

export function DailyGoal({ms,goalMinutes}:{ms:number;goalMinutes:number}) {
  const goal=goalMinutes*60_000;
  return <div className="space-y-2 py-3 text-sm tabular-nums">
    <div className="flex flex-wrap justify-between gap-2">
      <span>Focused today</span><strong className="font-medium">{formatTime(ms)} of {formatTime(goal)}</strong>
    </div>
    <progress aria-label="Today's focus goal" className="block h-1.5 w-full overflow-hidden rounded-full accent-indigo-500" max={goal} value={Math.min(ms,goal)}/>
    <p className="text-xs opacity-70">{ms>=goal?"Daily goal reached":formatTime(goal-ms)+" remaining"}</p>
  </div>;
}

export function FocusPreferences({ focus, settings, onChange }: {
  focus: FocusControls;
  settings: FocusSettings;
  onChange: (settings: FocusSettings) => void;
}) {
  const t=useTranslate();
  const {overview}=useTimeOverview(null,1,true,focus.session);
  const [draftGoal,setDraftGoal]=useState<number>();
  const goal=draftGoal??settings.goalMinutes;
  const update = (patch: Partial<FocusSettings>) => onChange({ ...settings, ...patch });
  const row = "flex items-center justify-between gap-4 border-b border-black/10 py-4 text-sm dark:border-white/10";
  return <div>
    <h3 className="general-heading">{t("Focus")}</h3>
    <div className="settings-card">
    <div className={row}>
      <span>{t("Focus length")}<small className="mt-1 block opacity-70">Drag the dial or use the arrow keys. Choose 5 to 90 minutes.</small></span>
      <DurationDial value={settings.minutes} save={minutes=>update({minutes})}/>
    </div>
    <label className={row}>
      <span>{t("Repeat with breaks")} <span className="mt-1 block text-xs opacity-70">{t("Take a longer break after every fourth round.")}</span></span>
      <Toggle checked={settings.repeat} onChange={event => update({ repeat: event.target.checked })} />
    </label>
    {settings.repeat && <>
      <label className={row}>
        <span>Short break</span>
        <input className="min-w-0 flex-1" type="range" min={1} max={30} value={settings.shortBreak}
          aria-valuetext={settings.shortBreak+" min"} onChange={e=>update({shortBreak:e.target.valueAsNumber,longBreak:Math.max(settings.longBreak,e.target.valueAsNumber)})}/>
        <span className="w-14 text-end tabular-nums">{settings.shortBreak} min</span>
      </label>
      <label className={row}>
        <span>Long break</span>
        <input className="min-w-0 flex-1" type="range" min={settings.shortBreak} max={60} value={settings.longBreak}
          aria-valuetext={settings.longBreak+" min"} onChange={e=>update({longBreak:e.target.valueAsNumber})}/>
        <span className="w-14 text-end tabular-nums">{settings.longBreak} min</span>
      </label>
    </>}
    </div>
    <h3 className="general-heading">{t("Daily focus goal")}</h3>
    <div className="settings-card">
      <label className={row}>
        <span>Daily target</span>
        <input className="h-8 min-w-0 flex-1 cursor-grab touch-none active:cursor-grabbing" type="range" min={15} max={1440} step={15} value={goal}
          aria-valuetext={formatTime(goal*60000)}
          onPointerDown={e=>{if(e.isPrimary&&e.button===0)setDraftGoal(goal)}}
          onChange={e=>draftGoal===undefined?update({goalMinutes:e.target.valueAsNumber}):setDraftGoal(e.target.valueAsNumber)}
          onPointerUp={e=>{if(draftGoal!==undefined){update({goalMinutes:e.currentTarget.valueAsNumber});setDraftGoal(undefined)}}}
          onPointerCancel={()=>setDraftGoal(undefined)} onBlur={()=>setDraftGoal(undefined)}/>
        <span className="w-24 text-end tabular-nums">{formatTime(goal*60000)}</span>
      </label>
      {typeof navigator!=="undefined" && navigator.userAgent.includes("Windows") && <label className={row}>
        <span>Pause credit when idle<small className="mt-1 block text-xs opacity-70">
          After five minutes without keyboard or pointer activity, the timer keeps running but your goal stops advancing. Leave off for reading and lectures.
        </small></span>
        <Toggle checked={settings.detectIdle} onChange={event=>update({detectIdle:event.target.checked})}/>
      </label>}
      {overview && <DailyGoal ms={overview.todayFocusMs} goalMinutes={goal}/>}
      <p className="py-3 text-xs leading-5 opacity-70">Each focus session adds to today’s total, even if you finish early. Breaks and sleep don’t count.</p>
    </div>
    <h3 className="general-heading">{t("Sites blocked during Focus")}</h3>
    <div className="settings-card py-4">
    <p className="mt-1 text-xs opacity-70">{t("Sites and their subdomains are blocked during focus rounds.")}</p>
    <BlockedSites value={settings.sites} onChange={sites => update({ sites })} />
    {focus.session && <p className="text-xs opacity-70">Changes to the length, breaks, idle detection and sites apply to your next session.</p>}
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
