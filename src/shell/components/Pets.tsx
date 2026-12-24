import ronaldoFace from "./ronaldo.png?inline";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MaskoHandle } from "@masko/player";
import { petCanvas, reactions, type Reaction } from "./petCanvas";
import { petNames, type BrowserSettings, type PetName } from "../../browser/types";
import { useTranslate } from "../locale";
import Toggle from "./Toggle";
import "./Pets.css";
import "../../browser/petRig.css";

type Pet = BrowserSettings["pet"];
type Portrait = { style: string; species: string; tint: string; ink?: string; art: ReactNode };

const portraits: Record<PetName, Portrait> = {
  Ronaldo: {style:"Football",species:"Striker",tint:"#ffe1e1",art:<image href={ronaldoFace} x="4" y="0" width="56" height="64"/>},
  Dash: {style:"Football",species:"Lynx",tint:"#c6f4e9",art:<>
    <path fill="#efa347" d="M10 28 6 6l9 5 1-7 9 11Q32 13 39 15L48 4l1 7 9-5-4 22 5 12-6 1 2 5Q32 62 9 46l2-5-6-1Z"/>
    <path fill="#56302d" stroke="none" d="m11 13 10 6-8 5Zm42 0-10 6 8 5Z"/>
    <path fill="#fff4d7" stroke="none" d="M11 38Q21 43 32 36Q43 43 53 38Q49 51 32 52Q15 51 11 38Z"/>
    <path fill="#087d78" d="M9 22Q32 14 55 22L56 29Q32 23 8 29Z"/>
    <path stroke="#b4ffe3" strokeWidth="2" d="m29 22 3-1m3 0 2 1"/>
    <path strokeWidth="2" d="m11 32 4 1-3 2m41-3-4 1 3 2"/>
  </>},
  Rusty: {style:"Woodland",species:"Fox",tint:"#ffe5bf",art:<>
    <path fill="#eb702f" d="M9 30Q3 14 6 3Q17 6 24 16Q32 13 40 16Q47 6 58 3Q61 14 55 30L62 39Q54 53 32 57Q10 53 2 39Z"/>
    <path fill="#673738" stroke="none" d="M10 10L20 19L12 24ZM54 10L44 19L52 24Z"/>
    <path fill="#fff1ce" stroke="none" d="M6 39Q14 32 32 38Q50 32 58 39Q50 51 32 55Q14 51 6 39Z"/>
    <path fill="#30243a" d="M29 38H35L32 40Z"/>
    <path stroke="#a7432e" d="M17 30l5-3m20 0 5 3"/>
  </>},
  Maple: { style:"Cozy", species:"Cat", tint:"#ffe4c9", art:<>
    <path fill="#f7a457" d="M9 32L7 8Q8 4 24 16Q32 14 40 16Q56 4 57 8L55 32Q63 55 32 56Q1 55 9 32Z"/>
    <path fill="#ffccba" stroke="none" d="M12 24L11 12L21 19ZM52 24L53 12L43 19Z"/>
    <path fill="#ffefcf" stroke="none" d="M12 41Q32 29 52 41Q52 53 32 54Q12 53 12 41"/>
    <path d="M26 17l1 6m5-7v8m6-7l-1 6M13 39L3 37m10 7L4 46m47-7l10-2m-10 7l9 2"/>
  </> },
  Mochi: { style:"Cozy", species:"Rabbit", tint:"#f5dcf1", art:<>
    <path fill="#fff9ec" d="M16 24C-2 0 21-9 27 21H37C43-9 66 0 48 24C71 66-7 66 16 24Z"/>
    <path stroke="#ffa3bb" strokeWidth="5" d="M15 9l5 11M49 9l-5 11"/>
    <path fill="#da5879" d="M16 51Q32 57 48 51L51 57Q32 64 13 57Z"/>
  </> },
  Volt: { style:"Cyber", species:"Fox", tint:"#c6f8ef", ink:"#5affee", art:<>
    <path fill="#262048" stroke="#806aff" d="M4 5L24 18H40L60 5L54 32L61 42L32 59L3 42L10 32Z"/>
    <path stroke="#50ffec" d="M11 16L15 28L21 22M53 16L49 28L43 22M10 40L21 46M54 40L43 46"/>
    <path fill="#ea7cfb" stroke="none" d="M34 16L24 27H32L29 33L41 22H34Z"/>
  </> },
  Orbit: { style:"Cyber", species:"Robot", tint:"#cddcff", ink:"#86fffb", art:<>
    <path d="M32 20V8"/><circle cx="32" cy="7" r="5" fill="#fa708c"/>
    <rect x="2" y="28" width="60" height="16" rx="6" fill="#817adf"/>
    <rect x="7" y="15" width="50" height="40" rx="15" fill="#c1ccff"/>
    <rect x="12" y="22" width="40" height="27" rx="11" fill="#20335b"/>
  </> },
  Bit: { style:"Pixel", species:"Frog", tint:"#dcf6b6", art:<g strokeLinejoin="miter">
    <path fill="#8ad459" d="M6 50V28H12V16H18V10H26V16H38V10H46V16H52V28H58V50H52V56H12V50Z"/>
    <path fill="#ddff95" stroke="none" d="M14 53V47H20V43H44V47H50V53Z"/>
    <path stroke="#ec8593" d="M12 39H18M46 39H52"/>
  </g> },
  Pip: { style:"Pixel", species:"Ghost", tint:"#e9dfff", art:<g strokeLinejoin="miter">
    <path fill="#bb97ff" d="M8 56V22H14V16H20V10H44V16H50V22H56V56H48V50H40V56H24V50H16V56Z"/>
    <path stroke="#fff" d="M16 26H22V20H32"/>
  </g> },
  Dot: { style:"Classic desktop", species:"CRT monitor", tint:"#d4e8ea", ink:"#a1ff8c", art:<>
    <path fill="#aaa89c" d="M25 45H39L42 55H51V60H13V55H22Z"/>
    <rect x="4" y="7" width="56" height="44" rx="5" fill="#ede6cf"/>
    <rect x="10" y="13" width="44" height="33" rx="6" fill="#204545"/>
    <path stroke="#a1ff8c" d="M16 20l4 3-4 3m8 0h5"/>
  </> },
  Mac: { style:"Classic desktop", species:"Floppy disk", tint:"#dce2f8", art:<>
    <path fill="#5a68b4" d="M7 6H48L57 15V57H7Z"/>
    <path fill="#d0d6db" d="M18 6H44V22H18Z"/><path strokeWidth="5" d="M37 10V18"/>
    <rect x="13" y="26" width="38" height="31" rx="2" fill="#fffce9"/>
    <path stroke="#ed8070" d="M18 51H46"/>
  </> },
  Fern: { style:"Woodland", species:"Sprout", tint:"#d9efd9", art:<>
    <path fill="#65bc72" d="M32 24Q9 25 8 6Q31 5 32 24Q32 4 55 4Q54 23 32 24Z"/>
    <path fill="#fff1b5" d="M32 19C62 19 66 57 41 54Q32 61 23 54C-2 57 2 19 32 19Z"/>
  </> },
  Jelly: { style:"Ocean", species:"Jellyfish", tint:"#d4efff", art:<>
    <path stroke="#935fc2" strokeWidth="5" d="M16 40q-7 8 0 15m10-14q7 9 0 18m12-18q-7 9 0 18m10-19q7 8 0 15"/>
    <path fill="#f9adf2" d="M6 38C6-3 58-3 58 38Q58 51 45 45Q32 53 19 45Q6 51 6 38Z"/>
    <path stroke="white" strokeWidth="5" d="M17 25Q19 19 25 18"/>
  </> },
  Wisp: { style:"Gothic", species:"Bat", tint:"#e8d9f9", ink:"#ffde90", art:<>
    <path fill="#8264b2" d="M23 33Q14 18 2 20L5 42Q13 35 16 49L25 43M41 33Q50 18 62 20L59 42Q51 35 48 49L39 43"/>
    <path fill="#433559" d="M15 10L27 22H37L49 10V40Q32 65 15 40Z"/>
    <path stroke="white" d="M27 43v3m10-3v3"/>
  </> },
  Sunny: { style:"Vintage", species:"Sun", tint:"#ffefb8", art:<>
    <path fill="#ef8848" d="M32 2L40 13L55 9L52 24L62 32L52 40L55 55L40 51L32 62L24 51L9 55L12 40L2 32L12 24L9 9L24 13Z"/>
    <circle cx="32" cy="32" r="21" fill="#ffdd71"/>
    <path d="M18 26q4-5 8-2m12 0q4-3 8 2"/>
  </> },
};

const personalities: Record<PetName, string> = {
  Ronaldo: "Number seven sprints across the screen. Tap him to see a few keep-ups.",
  Dash: "A quick-footed striker who dribbles across the screen and juggles the ball after a download.",
  Rusty: "A curious trail guide who trots along with a waving tail.",
  Maple: "A gentle lap cat who leans in for a nuzzle.",
  Mochi: "An eager little rabbit who celebrates with two quick hops.",
  Volt: "An impatient scout who darts from side to side.",
  Orbit: "A precise navigator who traces tiny circles in the air.",
  Bit: "A competitive jumper who moves one pixel at a time.",
  Pip: "A shy ghost who drifts sideways when you say hello.",
  Dot: "A cheerful old monitor who squishes down like a spring.",
  Mac: "A meticulous archivist who shuffles and tips in greeting.",
  Fern: "A daydreamer who sways as if caught in a breeze.",
  Jelly: "A mellow swimmer who rises with a slow, stretchy pulse.",
  Wisp: "A mischievous night owl who swoops twice for attention.",
  Sunny: "An optimist who throws both arms up for good news.",
};

const coats: Record<PetName, [string,string,string]> = {
  Ronaldo:["#ca1534","#bd7959","#075747"],
  Dash:["#087d78","#efa347","#30243a"],
  Rusty:["#eb702f","#fff1ce","#633637"],
  Maple:["#f7a457","#fff0cc","#bd6739"], Mochi:["#fff9ec","#ffcee0","#da5879"],
  Volt:["#332956","#53ffec","#977aff"], Orbit:["#acbbfa","#28365b","#87ffff"],
  Bit:["#89d54a","#edff98","#528144"], Pip:["#bb97ff","#efe6ff","#7552c1"],
  Dot:["#e9e2cb","#28494b","#94ef96"], Mac:["#6577c6","#fffce9","#e76474"],
  Fern:["#64b869","#ffeaaa","#3e844f"], Jelly:["#fbaceb","#fff2ff","#9375ce"],
  Wisp:["#493765","#9272c3","#ffdc88"], Sunny:["#ffcd58","#fff2b2","#f07a3d"],
};

export function Portrait({name, size, full=false}: {
  full?:boolean; name:PetName; size:number;
}) {
  const {art,ink="#30243a",style} = portraits[name];
  const [coat,belly,accent] = coats[name];
  const pixel = style==="Pixel";
  const football = name==="Dash" || name==="Ronaldo";
  const boots = name==="Orbit" || name==="Dot" || name==="Mac";
  const sides = [-1,1];
  const face = <>
    {art}
    {name!=="Ronaldo" && <>
    {full && name==="Volt" && <>
      <path fill="#af9aff" stroke="none" d="M14 42L24 42L32 38L40 42L50 42L32 54Z"/>
      <path fill="#19142f" d="M29 39H35L32 42Z"/>
    </>}
    <g stroke={ink} strokeWidth="4.5" className="pet-eyes">
      <path strokeLinecap={style==="Pixel"?"square":"round"} d="M23 33v3m18-3v3"/>
    </g>
    <path stroke={full && name==="Volt"?"#30243a":ink} transform={full && name==="Volt"?"translate(0 4)":undefined} d="M29 40q3 4 6 0"/>
    </>}
  </>;
  if (!full) return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64"
    stroke="#30243a" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" fill="none">
    {face}
  </svg>;
  // Separate SVG roots let the compositor move joints without repainting the whole pet.
  const layer = {width:size,height:size,viewBox:"0 0 100 100",stroke:"#30243a",
    strokeWidth:2.6,strokeLinejoin:"round",strokeLinecap:"round",fill:"none"} as const;
  return <span aria-hidden="true" className="pet-rig pet-spine" data-kind={name}>
    <svg {...layer} className="pet-tail">
      {football && <>
        <circle cx="85" cy="86" r="11" fill="#fff"/>
        <path fill="#30243a" strokeWidth="1.5" d="m85 81 5 4-2 5h-6l-2-5Z M85 81v-6m5 10 5-2m-7 7 4 5m-10-5-4 5m2-10-5-2"/>
      </>}
      {name==="Rusty" && <>
        <path fill={coat} d="M58 84C86 103 100 73 88 48Q86 61 75 63Q64 66 65 78Z"/>
        <path fill={belly} stroke="none" d="M89 54L92 69L84 66L80 73L75 65Q86 62 89 54Z"/>
      </>}
      {name==="Volt" && <>
        <path fill={coat} stroke={accent} d="M57 86C81 92 95 78 94 49L83 61L80 55Q66 62 68 75Z"/>
        <path fill={belly} stroke="none" d="M92 54L82 64L79 58L73 65L83 70L80 76L90 69Z"/>
      </>}
      {name==="Maple" && <>
        <path strokeWidth="13" d="M61 84Q90 89 85 64Q84 58 79 59"/>
        <path stroke={coat} strokeWidth="7" d="M61 84Q90 89 85 64Q84 58 79 59"/>
        <path stroke={accent} strokeWidth="4" d="M82 68h6m-8 7 6 3"/>
      </>}
      {name==="Mochi" && <circle cx="69" cy="79" r="10" fill={coat}/>}
      {name==="Fern" && <path fill={coat} d="M61 82Q68 59 87 62Q85 80 61 82Z"/>}
    </svg>
    <span className="pet-chest">
      <svg {...layer}>
      <path fill={coat} d={pixel?"M34 56H66V66H70V86H30V66H34Z":"M37 53Q20 85 39 89Q50 93 61 89Q80 85 63 53Z"}/>
      <path fill={belly} stroke="none" d={pixel?"M40 67H60V84H40Z":"M50 62C35 62 32 87 50 87S65 62 50 62Z"}/>
      {name==="Volt" && <path fill={accent} d="M31 55L66 53L70 64L52 71L30 63Z"/>}
      {football && <>
        {name==="Ronaldo" && <path fill={accent} d="M32 80H68L62 89H38Z"/>}
        <path fill={coat} d="M34 58H66L69 81H31Z"/>
        <path stroke="#e2fff6" d={name==="Ronaldo"?"M43 61L50 65L57 61M46 68H54L49 78":"m43 62 7 5 7-5m-12 8v7m7-7v7"}/>
      </>}
      {name==="Rusty" && <path fill="#20b7a1" d="M30 58H70L66 66L49 73L32 65Z"/>}
      {boots && <rect x="42" y="67" width="16" height="10" rx="2" fill={belly}/>}
      {boots && <path stroke={accent} d="M46 72h7"/>}
      </svg>
      {sides.map(side=><span key={side} className={side===1?"right-side":"left-side"}>
        <svg {...layer} viewBox="-50 0 100 100" className={side===1?"pet-arm right-paw":"pet-arm left-paw"}>
          <path fill={coat} d={pixel?"M12 63H23V68H28V78H16V73H12Z":"M12 61Q21 57 27 73Q23 85 15 76L10 69Z"}/>
          <rect x="16" y="70" width="13" height="12" rx={pixel?0:6} fill={boots?accent:belly}/>
        </svg>
      </span>)}
    </span>
    {sides.map(side=><span key={side} className={side===1?"right-side":"left-side"}>
      <svg {...layer} viewBox="-50 0 100 100" className={side===1?"pet-foot right-paw":"pet-foot left-paw"}>
      <path fill={coat} d="M5 81L16 79L20 93H5Z"/>
      <rect x="3" y="84" width="19" height="13" rx={pixel?0:6} fill={football?"#fff":boots?coat:belly}/>
      <path stroke={accent} strokeWidth="3" d={boots?"M7 92h11":"M10 89h5"}/>
    </svg></span>)}
    <svg {...layer} className="pet-head"><g transform={name==="Ronaldo"?"translate(18 0)":"translate(50 38) scale(1.1) translate(-32 -32)"}>
    {face}
    </g></svg>
  </span>;
}

function usePetPlayer({character, motion, fullBody}: Pet, loading: boolean, sleeping: boolean) {
  const full = !!fullBody[character];
  const host = useRef<HTMLSpanElement>(null);
  const player = useRef<MaskoHandle | null>(null);
  const [ready, setReady] = useState(false);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const update = () => setAllowed(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const element = host.current;
    if (!element || !allowed || !motion || full) return;
    let disposed = false;
    function stop() {
      if (disposed) return;
      disposed = true;
      player.current?.destroy();
      player.current = null;
      setReady(false);
    }
    import("@masko/player").then(({mountMascot}) => {
      if (disposed) return;
      const handle = mountMascot(element, {delivery: petCanvas(character), sound: false});
      player.current = handle;
      handle.on("clip", () => {
        if (!disposed) setReady(true);
      });
      handle.on("error", stop);
    }).catch(stop);
    return stop;
  }, [character, allowed, motion, full]);

  useEffect(() => {
    if (ready) player.current?.set("behavior::working", loading, {instant: true});
  }, [ready, loading]);
  useEffect(() => {
    if (ready) player.current?.set("sleeping", sleeping, {instant: true});
  }, [ready, sleeping]);
  return {host, player, ready, allowed};
}

type PetEvent = {action: Reaction};

export function Companion({pet,loading,sleeping=false,event,preview=false,walking=false,desktop=false,onSearch,onMenu,listening=false}: {
  onSearch?:(anchor:DOMRect)=>void; onMenu?:()=>void; listening?:boolean;
  pet: Pet; loading: boolean; sleeping?: boolean; event?: PetEvent; preview?: boolean; walking?:boolean; desktop?:boolean;
}) {
  const t = useTranslate();
  const {host, player, ready, allowed} = usePetPlayer(pet, loading, sleeping);
  const [loadedWalk, setLoadedWalk] = useState<PetName>();
  const [reaction, setReaction] = useState<PetEvent>();
  const previous = useRef(event);
  useEffect(() => {
    if (previous.current !== event) setReaction(event);
    previous.current = event;
  }, [event]);
  useEffect(() => {
    if (!reaction) return;
    const timer = window.setTimeout(() => setReaction(undefined), reactions[reaction.action].duration * 1000);
    return () => window.clearTimeout(timer);
  }, [reaction]);
  useEffect(() => {
    if (reaction && ready) player.current?.fire(reaction.action, {instant:true});
  }, [reaction, ready, player]);
  const badge = listening ? "●" : reaction ? reactions[reaction.action].badge : sleeping ? "Z" : loading ? "..." : "";
  const label = t("Pet companion") + " · " + (pet.nickname.trim() || pet.character);
  return <button type="button" className={`pet-buddy grid ${preview ? "size-28" : desktop ? "size-full cursor-grab active:cursor-grabbing" : "cursor-pointer"} shrink-0 justify-items-center items-end rounded-full`}
    aria-label={label+(onSearch?" · "+t("Search"):"")+(listening?" · "+t("Listening for Hey Micro"):"")} data-motion={pet.motion} data-loading={loading} data-walking={walking}
    onContextMenu={onMenu ? event=>{event.preventDefault();event.stopPropagation();onMenu()} : undefined}
    onClick={event=>{setReaction({action:"click"});onSearch?.(event.currentTarget.getBoundingClientRect())}}>
    <span className="relative" data-happy={reaction?.action==="click"} data-playing={ready || !!pet.fullBody[pet.character]}
      data-pose={reaction?.action ?? (sleeping?"sleep":loading?"working":"idle")}
      style={{width:pet.size,height:pet.size}}>
      <span ref={host} aria-hidden="true" className="pointer-events-none absolute inset-0"
        style={{visibility:ready ? "visible" : "hidden"}}/>
      {pet.fullBody[pet.character] && pet.motion && allowed &&
        <span aria-hidden="true" className="pet-walk" data-ready={loadedWalk===pet.character} data-kind={pet.character}>
          <img key={pet.character} alt="" draggable={false} decoding="async"
            src={`/pets/walk/${pet.character}.svg`} onLoad={()=>setLoadedWalk(pet.character)}
            onError={()=>setLoadedWalk(undefined)}/>
        </span>}
      {(!ready || pet.fullBody[pet.character]) && <Portrait name={pet.character} size={pet.size} full={pet.fullBody[pet.character]}/>}
      {badge && <span aria-hidden="true" className={`absolute -right-0.5 top-0 grid place-items-center rounded-full bg-white font-bold shadow-sm
        ${preview ? "size-6 text-base" : "size-3.5 text-[11px]"} ${listening || reaction?.action==="click" ? "text-rose-600" : "text-indigo-800"}`}>{badge}</span>}
    </span>
  </button>;
}

function BodyChoice({full, change}: {full:boolean; change:(full:boolean)=>void}) {
  const t = useTranslate();
  return <div role="group" aria-label={t("Character style")} className="inline-flex gap-1 rounded-xl bg-zinc-500/10 p-1">
    {["Original","Full body"].map((label,i)=><button key={label} type="button" aria-pressed={full===!!i}
      onClick={()=>change(!!i)} className="rounded-lg px-3 py-1.5 text-xs aria-pressed:bg-white aria-pressed:text-zinc-900 aria-pressed:shadow-sm">{t(label)}</button>)}
  </div>;
}

function portraitTint(name: PetName) {
  return "color-mix(in srgb,"+portraits[name].tint+" 35%,var(--surface,light-dark(#f4f4f4,#222)))";
}

function PetPreview({pet, choose}: {pet: Pet; choose: (full:boolean) => void}) {
  const t = useTranslate();
  const [full,setFull] = useState(!!pet.fullBody[pet.character]);
  const [event, setEvent] = useState<PetEvent>();
  const [mode, setMode] = useState("Idle");
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.scrollIntoView({block:"nearest"});
  }, []);
  const button = "rounded-lg bg-zinc-500/10 px-3 py-2 text-xs hover:bg-zinc-500/20 aria-pressed:ring-2 aria-pressed:ring-indigo-500";
  return <div ref={panel} className="settings-card pet-preview mb-4 flex flex-wrap items-center gap-4">
    <div className="pet-portrait" style={{background:portraitTint(pet.character)}}>
      <Companion pet={{...pet, fullBody:{[pet.character]:full}, nickname:"", size:104}} preview event={event}
        loading={mode==="Loading"} sleeping={mode==="Sleep"} walking={mode==="Walk"}/>
    </div>
    <div className="min-w-0 flex-1 basis-60 text-sm">
      <strong>{pet.character}</strong>
      <p className="mb-3 opacity-80">{t(personalities[pet.character])}</p>
      <BodyChoice full={full} change={value=>{setFull(value);setMode("Idle")}}/>
      <div className="mt-3 flex flex-wrap gap-2">
        {["Idle",...(full?["Walk"]:[]),"Loading","Sleep"].map(name=><button type="button" key={name}
          className={button} aria-pressed={name===mode} onClick={()=>setMode(name)}>{t(name)}</button>)}
        {(Object.keys(reactions) as Reaction[]).map(action=><button type="button" key={action}
          className={button} onClick={()=>setEvent({action})}>{t(reactions[action].label)}</button>)}
      </div>
      <button type="button" className="mt-3 rounded-lg bg-black px-4 py-2 font-medium text-white hover:opacity-80 dark:bg-white dark:text-black"
        onClick={()=>choose(full)}>{t("Use this pet")}</button>
    </div>
  </div>;
}

export function PetGallery({pet,onChange}: {pet:Pet; onChange:(next:Pet)=>void}) {
  const t = useTranslate();
  const [query,setQuery] = useState("");
  const [preview,setPreview] = useState<PetName>();
  const update = (patch:Partial<Pet>)=>onChange({...pet,...patch});
  const matches = petNames.filter(name=>{
    const {style,species}=portraits[name];
    return [name,t(style),t(species)].join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  });
  const row="flex flex-wrap items-center justify-between gap-3 py-3 text-sm";
  return <>
    <div className="settings-card pet-summary">
      <div className="pet-portrait">
        {pet.enabled ? <Companion pet={pet} loading={false}/> :
          <Portrait name={pet.character} size={52} full={pet.fullBody[pet.character]}/>}
      </div>
      <label>
        <span className="min-w-0 flex-1">
          <strong className="block truncate">{pet.nickname || pet.character}</strong>
          <span className="text-xs opacity-70">{t("Enable browser companion")}</span>
        </span>
        <Toggle checked={pet.enabled} onChange={e=>update({enabled:e.target.checked,desktop:false})}/>
      </label>
    </div>
    <h3 className="general-heading">{t("Pet catalog")}</h3>
    <p className="mb-3 text-sm opacity-80">{t("Select a pet to try its reactions before choosing it.")}</p>
    {preview && <PetPreview key={preview} pet={{...pet,character:preview}}
      choose={full=>{update({character:preview,enabled:true,fullBody:{...pet.fullBody,[preview]:full}});setPreview(undefined)}}/>}
    <input type="search" className="mb-4 w-full rounded-xl bg-zinc-500/10 p-3 text-sm"
      placeholder={t("Search by name, animal or style")} aria-label={t("Search pets")}
      value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="pet-catalog">
      {matches.map(name=>{
        const {style,species}=portraits[name];
        return <button type="button" key={name} aria-pressed={preview===name} aria-label={t("Preview") + " " + name}
          className="pet-option" data-chosen={pet.character===name && pet.enabled || undefined}
          onClick={()=>setPreview(preview===name ? undefined : name)}>
          <span style={{background:portraitTint(name)}} className="pet-portrait"><Portrait name={name} size={56} full={pet.fullBody[name]}/></span>
          <span className="min-w-0 text-start"><strong>{name}</strong>
            <span className="block text-xs opacity-70">{t(species)} · {t(style)}</span>
          </span>
          {pet.character===name && pet.enabled && <span className="pet-check" title={t("Selected")} aria-label={t("Selected")}/>}
        </button>;
      })}
      {!matches.length && <p>{t("No pets found")}</p>}
    </div>
    <h3 className="general-heading">{t("Appearance")}</h3>
    <div className="settings-card pet-options">
        <label className={row}>{t("Nickname")} <input className="rounded-lg bg-zinc-500/10 p-2" maxLength={32}
          placeholder={pet.character} value={pet.nickname} onChange={e=>update({nickname:e.target.value})}/></label>
      <div className={row}>{t("Character style")}
        <BodyChoice full={!!pet.fullBody[pet.character]} change={full=>update({fullBody:{...pet.fullBody,[pet.character]:full}})}/>
      </div>
      <label className={row}>{t("Pet size")}
        <select className="rounded-lg bg-white p-2 dark:bg-zinc-800" value={pet.size} onChange={e=>update({size:Number(e.target.value)})}>
          {[24,30,36].map(size=><option key={size} value={size}>{size}px</option>)}
        </select>
      </label>
    </div>
    <h3 className="general-heading">{t("Movement")}</h3>
    <div className="settings-card pet-options">
      {typeof navigator !== "undefined" && navigator.userAgent.includes("Windows") &&
        <label className={row}>
          <span className="min-w-0 flex-1">{t("Desktop mode")}
            <span className="mt-1 block text-xs opacity-75">
              {t("Move your companion onto the desktop while Micro is open. Drag to reposition. Right-click for settings or to hide your pet.")}
            </span>
          </span>
          <Toggle checked={pet.desktop} onChange={e=>update({enabled:true,desktop:e.target.checked})}/>
        </label>}
      <label className={row}>{t("Animate companion")}
        <Toggle checked={pet.motion} onChange={e=>update({motion:e.target.checked})}/>
      </label>
      <label className={row}><span className="flex-1">{t("Follow cursor")}
        <span className="mt-1 block text-xs opacity-75">{t("Follow along the browser edge or across the desktop. Drag and flick to throw your pet toward an edge.")}</span>
      </span><Toggle checked={pet.follow} disabled={!pet.motion} onChange={e=>update({follow:e.target.checked})}/></label>
    </div>
  </>;
}
