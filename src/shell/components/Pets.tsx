import ronaldoFace from "./ronaldo.png?inline";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MaskoHandle } from "@masko/player";
import { petCanvas, reactions, type Reaction } from "./petCanvas";
import { maxPets, petSizes, petNames, selectedPets, type BrowserSettings, type PetName } from "../../browser/types";
import { useTranslate } from "../locale";
import Toggle from "./Toggle";
import "./Pets.css";
import "../../browser/petRig.css";

type Pet = BrowserSettings["pet"];
type Portrait = { style: string; species: string; tint: string; ink?: string; art: ReactNode };

function Streamer({blond=false}:{blond?:boolean}) {
  const skin=blond?"#ffddc1":"#88412d";
  return <g stroke="#291d2a" strokeWidth="2">
    {blond && <path fill="#ddad6f" d="M4 44Q4 5 32 5T60 44L49 40L46 54H19L12 41Z"/>}
    <path fill={skin} d="M11 29Q-1 30 10 42Q13 52 26 56L32 59L39 56Q51 52 54 42Q65 29 53 29Q54 9 32 10T11 29Z"/>
    {blond?<><path fill="#ffe29e" d="M8 36Q1 6 28 5L35 6Q58 2 57 34Q45 33 34 15Q29 27 8 36Z"/>
      <path stroke="#fff5d6" strokeWidth="3" d="M12 26Q17 16 27 11M40 11L51 24"/>
      <path stroke="#342d40" strokeWidth="4" d="M6 36C3-6 61-6 58 36"/>
      <rect fill="#cc3840" x="2" y="29" width="9" height="17" rx="4"/><rect fill="#cc3840" x="53" y="29" width="9" height="17" rx="4"/>
      <path stroke="#30283b" d="M57 43Q56 53 41 51"/><rect fill="#49384c" x="39" y="49" width="6" height="4" rx="2"/>
    </>:<g fill="#241d26">
      <path d="M8 32Q0 17 9 13L6 6L17 9L20 3L26 7L34 2L39 7L49 4L48 10L59 9L56 16Q64 22 55 32L49 23L45 28L42 20L37 24L33 19L27 27L24 21L16 28L15 21Z"/>
      <path stroke="#55414a" strokeWidth="3" d="M11 17L16 13M24 15L27 11M35 10L38 14M46 13L51 17"/>
    </g>}
    <g className="pet-eyes">
      {[21,43].map(x=><g key={x}><ellipse cx={x} cy="36" rx="4.8" ry="5.8" fill={blond?"#624538":"#20131c"}/><circle cx={x-1} cy="34" r="1.7" stroke="none" fill="white"/></g>)}
    </g>
    <path d="M16 30L24 28M40 28L48 30"/>
    <path fill="white" d={blond?"M28 46Q32 49 37 45Q32 52 28 46Z":"M20 44Q32 47 44 44Q32 61 20 44Z"}/>
  </g>;
}

function Hero({name}:{name:PetName}) {
  const [,skin]=coats[name];
  const bald=name==="Jordan", gold=name==="Trump", warrior=name==="Mulan";
  return <g strokeWidth="2" stroke="#302337">
    {warrior && <path fill="#191a29" d="M5 62Q0 49 7 27C8-3 56-3 57 27L62 62L39 54H24Z"/>}
    <path fill={skin} d="M10 31C-1 27 4 45 11 43C14 63 50 63 53 43C61 44 64 26 54 31C54-3 10-3 10 31Z"/>
    {gold ? <>
      <path fill="#ffe9b8" d="M10 33L5 14L13 15Q30-2 60 11L54 14L57 30L48 21Q37 27 17 22Z"/>
      <path stroke="#ce965e" d="M14 18Q26 20 44 12M31 21L48 15"/>
    </> : warrior ? <><path fill="#242333" d="M8 38Q0 6 32 4Q62 6 55 39L46 26L33 13Q26 27 8 38Z"/>
      <path stroke="#585366" d="M12 25Q15 12 28 10M38 11L48 19"/></> :
    !bald && <path fill="#332329" d="M9 38L3 20L9 21L4 14L17 12L15 7L25 9Q39-2 55 13L61 11L58 21L61 24L54 36L49 19Q44 24 32 23L37 17L24 22L26 17Q14 17 9 38Z"/>}
    {bald && <path stroke="#bc7a57" strokeWidth="3" d="M17 23Q20 15 31 14"/>}
    {[1,-1].map(side=><g key={side} transform={side===1?undefined:"translate(64 0) scale(-1 1)"}>
      <path stroke={gold?"#ab673b":"#302337"} strokeWidth="2.7" d={gold&&side===1?"M15 28L25 26":"M16 30Q20 27 26 31"}/>
      <g className="pet-eyes">
        <ellipse cx="22" cy="37" rx="5" ry="5.8" fill={gold?"#42628b":"#241b2a"}/>
        <circle cx="20" cy="35" r="2" fill="white" stroke="none"/>
      </g>
    </g>)}
    {bald && <path fill="#312123" d="M23 47Q32 39 41 47Z"/>}
    {name==="Jackie" && <path fill="#e99668" stroke="#aa5847" d="M30 39Q40 45 28 44"/>}
    <path fill={warrior?"#d34959":"white"} d={gold?"M26 49Q35 51 40 45Q35 54 26 49Z":bald?"M27 50H37":"M25 47Q32 49 39 47Q32 57 25 47Z"}/>
  </g>;
}

function Chibi({hair,light,eye,skin,look}:{hair:string;light:string;eye:string;skin:string;look:"buns"|"cat"|"cap"}) {
  return <g stroke="#39273e" strokeWidth="1.9">
    {look==="buns" && [12,52].map(x=><g key={x}>
      <circle cx={x} cy="16" r="10" fill={hair}/>
      <path d={`M${x-5} 15q1-5 6-5`} stroke={light} strokeWidth="3"/>
    </g>)}
    <path fill={hair} d="M8 34C5 0 57-3 56 33L59 51L53 49L54 56Q32 62 10 56L11 49L5 52Z"/>
    {look==="cat" && <><path fill={hair} d="M10 27L9 4Q19 6 25 14M39 14Q47 6 55 4L54 27"/>
      <path fill="#ffa5ad" stroke="none" d="M13 20V10L20 14M44 14L51 10V20"/></>}
    <path fill={skin} d="M11 34Q12 16 32 17T53 34V41C53 62 11 62 11 41Z"/>
    <path fill={hair} d="M9 39Q5 10 32 10Q59 10 55 40Q48 37 45 24L41 31Q33 29 29 20Q29 27 22 32L21 26Q18 35 9 39Z"/>
    <path stroke={light} strokeWidth="3" d="M15 24L18 21M22 18L24 17M36 17L40 19"/>
    {look==="cap" && <><path fill="#ffbd40" d="M7 24Q9 7 26 6Q53 1 57 22Q29 16 7 24Z"/>
      <path fill="#fff3bd" d="M7 23Q29 13 57 21L56 26Q30 19 8 29Z"/></>}
    {[1,-1].map(side=><g key={side} transform={side===1?undefined:"translate(64 0) scale(-1 1)"}>
      <ellipse cx="17" cy="46" rx="4" ry="2.3" fill="#ff8894" stroke="none" opacity=".75"/>
      <g className="pet-eyes">
        <ellipse cx="22" cy="39" rx="5.4" ry="7" fill="#322541"/>
        <path stroke="none" fill={eye} d="M18 39Q22 42 26 39Q26 49 18 43Z"/>
        <circle cx="20.5" cy="36" r="2.2" fill="white" stroke="none"/>
        <circle cx="24" cy="42" r="1" fill="white" stroke="none"/>
        <path d="M17 36L15 34"/>
      </g>
    </g>)}
    <path fill="#ff8997" d={look==="cat"?"M28 47Q30 50 32 47Q34 50 36 47":"M29 47H35Q32 54 29 47Z"}/>
    <path fill="#fff398" strokeWidth="1.2" d="M49 18L51 23L56 24L52 27L53 32L49 29L44 31L46 26L42 22H47Z"/>
  </g>;
}

const portraits: Record<PetName, Portrait> = {
  IShowSpeed:{style:"Chibi",species:"Streamer",tint:"#a7efcd",art:<Streamer/>},
  xQc:{style:"Chibi",species:"Streamer",tint:"#d8ddfc",art:<Streamer blond/>},
  Rivet:{style:"Chibi",species:"Roblox-inspired builder",tint:"#ffedb5",art:<>
    <rect fill="#ed8843" x="7" y="14" width="50" height="41" rx="9"/><rect fill="#372848" x="11" y="25" width="42" height="25" rx="8"/>
    <path fill="#ffcf43" d="M6 20Q7 6 26 6V3H38V6Q56 6 58 20H62V25H2V20Z"/>
    <path className="pet-eyes" stroke="#80fff3" strokeWidth="5" d="M22 33V39M42 33V39"/><path stroke="white" d="M29 43Q32 46 35 43"/>
  </>},
  Sprout:{style:"Chibi",species:"Minecraft-inspired moss spirit",tint:"#d5efbb",art:<>
    <path fill="#67b98c" d="M8 18H56V56H8Z"/><path fill="#a1e567" d="M5 16H59V30H47V25H38V32H27V26H17V30H5Z"/>
    <path fill="#fb9978" d="M31 16V8H21V3H31V8H42V13H36V16Z"/>
    <path className="pet-eyes" strokeWidth="6" d="M20 37V42M44 37V42"/><path d="M28 46H36V49H28Z" fill="white"/>
  </>},
  Glider:{style:"Chibi",species:"Fortnite-inspired sky scout",tint:"#d5e4ff",art:<>
    <path fill="#6448b1" d="M8 35Q6 4 32 4T56 35L48 55L32 60L16 55Z"/>
    <path fill="#23deee" d="M6 23L32 28L58 23L52 40L32 44L12 40Z"/>
    <path className="pet-eyes" stroke="#2f214e" strokeWidth="4" d="M17 31L25 35M47 31L39 35"/>
    <path stroke="#ffa448" strokeWidth="4" d="M26 50H38M32 10V19"/>
  </>},
  Trump:{style:"Chibi",species:"Donald Trump",tint:"#dae6ff",art:<Hero name="Trump"/>},
  Jackie:{style:"Chibi",species:"Jackie Chan",tint:"#ffe7c9",art:<Hero name="Jackie"/>},
  Jordan:{style:"Chibi",species:"Michael Jordan",tint:"#ffd8d5",art:<Hero name="Jordan"/>},
  Mulan:{style:"Chibi",species:"Warrior",tint:"#c0e7ef",art:<Hero name="Mulan"/>},
  Mika:{style:"Chibi",species:"Blossom",tint:"#ffe1eb",art:<Chibi hair="#e97293" light="#ffccce" eye="#ff9462" skin="#ffe3d2" look="buns"/>},
  Sora:{style:"Chibi",species:"Star cat",tint:"#dcdcff",art:<Chibi hair="#7772bc" light="#c6caff" eye="#51e7ea" skin="#ffdabd" look="cat"/>},
  Yuzu:{style:"Chibi",species:"Explorer",tint:"#fff0bc",art:<Chibi hair="#443345" light="#956552" eye="#86ec98" skin="#df9669" look="cap"/>},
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
  IShowSpeed: "Sprints, jumps and celebrates every win.",
  xQc: "A laid-back streamer who nods along in headphones.",
  Rivet: "A tiny workshop robot with a glowing smile.",
  Sprout: "A blocky garden spirit that hops from ledge to ledge.",
  Glider: "A sky scout who floats through long jumps.",
  Trump: "A playful double take and a wobbly victory dance.",
  Jackie: "Jackie Chan practices a high kick between tabs.",
  Jordan: "Michael Jordan dribbles on the way to a jump shot.",
  Mulan: "A determined swordswoman with a quick, graceful stride.",
  Mika: "A flower collector who skips between tabs.",
  Sora: "A little stargazer with cat ears and a moonlit bounce.",
  Yuzu: "A sunny explorer in a yellow cap, always on the move.",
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
  IShowSpeed:["#118358","#88412d","#ed3744"], xQc:["#262532","#ffddc1","#df4352"],
  Rivet:["#ef8c35","#ffe183","#482f56"], Sprout:["#419478","#bde475","#ed885f"], Glider:["#6e50ce","#54cde3","#ffae61"],
  Trump:["#223963","#f3af81","#dc2938"], Jackie:["#faf4de","#f4bf92","#32293e"],
  Jordan:["#df2432","#884738","#fff"], Mulan:["#4a96cd","#ffdbbf","#b3223d"],
  Mika:["#ed719b","#ffe3d2","#b63265"], Sora:["#6355ad","#ffdabd","#62dfea"], Yuzu:["#ffbb42","#df9669","#267774"],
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
    {name!=="Ronaldo" && style!=="Chibi" && <>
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
      {name==="Jordan" && <g fill="#f88226"><circle cx="85" cy="84" r="12"/><path fill="none" strokeWidth="1.7" d="M73 84H97M85 72V96M78 75Q88 84 78 93M92 75Q82 84 92 93"/></g>}
      {name==="Mulan" && <g><path fill="#d7f7ff" d="M71 72L87 29L94 21L94 33L78 75Z"/><path stroke="#eab33f" strokeWidth="5" d="M66 65L86 73"/></g>}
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
      {style==="Chibi" && <>
        <path fill={coat} d="M35 60H65L70 85H30Z"/>
        {name==="Jordan"?<path stroke="white" d="M40 68H47V73H40V79H47M53 68H60V79H53M54 73H60"/>:<>
        <path fill="white" d="M34 61L50 66L66 61L60 73L50 68L40 73Z"/>
        <path fill={accent} d="M50 66L55 74L50 79L45 74Z"/></>}
      </>}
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

function usePetPlayer({character, motion, fullBody}: Pet, loading: boolean, sleeping: boolean, lightweight:boolean) {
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
    if (!element || !allowed || !motion || full || lightweight || portraits[character].style==="Chibi") return;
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
  }, [character, allowed, motion, full, lightweight]);

  useEffect(() => {
    if (ready) player.current?.set("behavior::working", loading, {instant: true});
  }, [ready, loading]);
  useEffect(() => {
    if (ready) player.current?.set("sleeping", sleeping, {instant: true});
  }, [ready, sleeping]);
  return {host, player, ready, allowed};
}

type PetEvent = {action: Reaction};

export function Companion({pet,loading,sleeping=false,event,lightweight=false,preview=false,walking=false,desktop=false,onSearch,onMenu,listening=false}: {
  onSearch?:(anchor:DOMRect)=>void; onMenu?:()=>void; listening?:boolean;
  pet: Pet; loading: boolean; sleeping?: boolean; event?: PetEvent; lightweight?:boolean; preview?: boolean; walking?:boolean; desktop?:boolean;
}) {
  const t = useTranslate();
  const {host, player, ready, allowed} = usePetPlayer(pet, loading, sleeping, lightweight);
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

function PetPreview({pet, choose, selected, count}: {pet: Pet; choose: (full:boolean,action:"use"|"add"|"remove") => void;selected:boolean;count:number}) {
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
        onClick={()=>choose(full,"use")}>{count>1?"Use this pet alone":t("Use this pet")}</button>
      {count>0 && (!selected||count>1) && <button type="button" disabled={!selected&&count>=maxPets}
        className="ml-2 mt-3 rounded-lg bg-zinc-500/10 px-4 py-2 font-medium disabled:opacity-50"
        onClick={()=>choose(full,selected?"remove":"add")}>{selected?"Remove from group":count>=maxPets?"Group full":"Add to group"}</button>}
    </div>
  </div>;
}

export function PetGallery({pet,onChange}: {pet:Pet; onChange:(next:Pet)=>void}) {
  const t = useTranslate();
  const [query,setQuery] = useState("");
  const [preview,setPreview] = useState<PetName>();
  const update = (patch:Partial<Pet>)=>onChange({...pet,...patch});
  const group=pet.enabled?selectedPets(pet):[];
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
          <strong className="block truncate">{[pet.nickname || pet.character,...group.slice(1)].join(", ")}</strong>
          <span className="text-xs opacity-70">{t("Enable browser companion")}</span>
        </span>
        <Toggle checked={pet.enabled} onChange={e=>update({enabled:e.target.checked,desktop:false})}/>
      </label>
    </div>
    <h3 className="general-heading">{t("Pet catalog")}</h3>
    <p className="mb-3 text-sm opacity-80">Preview a pet to use it alone or add it to a group of up to {maxPets}.</p>
    {preview && <PetPreview key={preview} pet={{...pet,character:preview}} selected={group.includes(preview)} count={group.length}
      choose={(full,action)=>{
        const next=action==="use"?[preview]:action==="add"?[...group,preview]:group.filter(name=>name!==preview);
        update({character:next[0],companions:next.slice(1),enabled:true,nickname:next[0]===pet.character?pet.nickname:"",
          fullBody:{...pet.fullBody,[preview]:full}});
        setPreview(undefined);
      }}/>}
    <input type="search" className="mb-4 w-full rounded-xl bg-zinc-500/10 p-3 text-sm"
      placeholder={t("Search by name, animal or style")} aria-label={t("Search pets")}
      value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="pet-catalog">
      {matches.map(name=>{
        const {style,species}=portraits[name];
        return <button type="button" key={name} aria-pressed={preview===name} aria-label={t("Preview") + " " + name}
          className="pet-option" data-chosen={group.includes(name) || undefined}
          onClick={()=>setPreview(preview===name ? undefined : name)}>
          <span style={{background:portraitTint(name)}} className="pet-portrait"><Portrait name={name} size={56} full={pet.fullBody[name]}/></span>
          <span className="min-w-0 text-start"><strong>{name}</strong>
            <span className="block text-xs opacity-70">{t(species)} · {t(style)}</span>
          </span>
          {group.includes(name) && <span className="pet-check" title={t("Selected")} aria-label={t("Selected")}/>}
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
          {petSizes.map(size=><option key={size} value={size}>{size===2048?t("Fit screen"):size+"px"}</option>)}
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
        <span className="mt-1 block text-xs opacity-75">{t("The whole group follows together. Large pets fit the available space. Drag and flick to throw your pet toward an edge.")}</span>
      </span><Toggle checked={pet.follow} disabled={!pet.motion} onChange={e=>update({follow:e.target.checked})}/></label>
    </div>
  </>;
}
