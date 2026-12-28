import {Glyph as UiMark} from "./Glyph";
import type { Collection } from "../../browser/types";
import "./CollectionEditor.css";

const presets = [
  ["Lagoon", "#0d9488"], ["Fjord", "#3974ba"], ["Iris", "#8361cd"],
  ["Rose", "#c8567d"], ["Amber", "#bf702f"], ["Moss", "#578452"],
] as const;

export function spacePalette(space?:Collection|null) {
  if (!space?.theme) return null;
  // Older spaces used a brightness mode. Retain their original tint instead.
  if (["dark","light","system"].includes(space.theme)) return space.color;
  return /^#[a-f0-9]{6}$/i.test(space.theme) ? space.theme : null;
}

export function activePalette(fallback:string|null, space?:Collection|null, preview?:string|null) {
  return (preview === undefined ? spacePalette(space) : preview) ?? fallback;
}

export default function Palette({value,onChange,inherit=false}:{
  value:string|null;onChange:(color:string|null)=>void;inherit?:boolean;
}) {
  const fallback=inherit?"Follow browser":"Default";
  const selected=presets.find(([,color])=>color===value);
  return <div role="group" aria-label={inherit?"Space theme":"Browser palette"}>
    <div className="caption">Palette<span>{value ? selected?.[0]??"Custom" : fallback}</span></div>
    <div className="theme-options">
      <button type="button" aria-label={fallback} title={fallback} aria-pressed={!value}
        onClick={()=>onChange(null)}>⊘</button>
      {presets.map(([name,color])=>
        <button type="button" key={name} title={name} aria-label={name} aria-pressed={value===color}
          style={{backgroundColor:`color-mix(in srgb,${color} 25%, Canvas)`}} onClick={()=>onChange(color)}>
          <i style={{backgroundColor:color}}/>
          {value===color&&<b aria-hidden className="bg-black text-white dark:bg-white dark:text-black"><UiMark name="check"/></b>}
        </button>)}
      <label className="relative grid size-5 place-items-center overflow-hidden rounded-full ring-1 ring-zinc-500/40 focus-within:outline-2"
        style={{backgroundColor:value&&!selected?value:undefined}} title="Custom color">
        <span aria-hidden>+</span>
        <input className="absolute inset-0 size-full cursor-pointer opacity-0" type="color" aria-label="Custom palette color"
          value={value??"#64748b"} onChange={event=>onChange(event.target.value)}/>
      </label>
    </div>
  </div>;
}
