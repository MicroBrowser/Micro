import {useLayoutEffect,useRef,useState} from "react";
import {parseClock} from "../../browser/taskCalendar";
import {Glyph} from "./Glyph";
import "./Night.css";
import type {Night} from "../../browser/night";

export default function NightSettings({night,save}:{night:Night;save:(value:Night)=>void}){
  return <section className="general-card">
    <label><span>Night light<small>Warm the colors in Micro. Use a lower strength if Windows Night light is on.</small></span>
      <select className="preference-select" value={night.mode} onChange={e=>save({...night,mode:e.target.value as Night["mode"]})}>
        <option value="off">Off</option><option value="on">On now</option><option value="schedule">Scheduled</option>
      </select>
    </label>
    {night.mode!=="off"&&<label><span>Warmth · {night.strength}%</span>
      <input type="range" min={1} max={35} value={night.strength} onChange={e=>save({...night,strength:+e.target.value})}/>
    </label>}
    {night.mode==="schedule"&&<>
      {(["start","end"] as const).map(key=><div key={key}>
        {key==="start"?"From":"Until"}
        <TimeMenu name={key==="start"?"From":"Until"} value={night[key]} save={time=>save({...night,[key]:time})}/>
      </div>)}
      <p className="px-4 py-3 text-xs opacity-75">{night.start===night.end?"Choose different times to activate the schedule.":"Uses local time"+(night.start>night.end?" and ends the following day.":".")}</p>
    </>}
  </section>;
}

function TimeMenu({name,value,save}:{name:string;value:string;save:(time:string)=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const [text,setText]=useState(value);
  const [expanded,expand]=useState(false);
  const parsed=parseClock(text);
  const format=(time:string)=>new Date("2000-01-01T"+time).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
  useLayoutEffect(()=>{
    if(!expanded)return;
    const el=dialog.current!;
    const anchor=trigger.current!.getBoundingClientRect();
    el.showModal();
    const {width,height}=el.getBoundingClientRect();
    el.style.left=Math.max(8,anchor.right-width)+"px";
    el.style.top=Math.max(8,Math.min(innerHeight-height-8,anchor.bottom+5+height<innerHeight?anchor.bottom+5:anchor.top-height-5))+"px";
    const minutes=Number(value.slice(0,2))*60+Number(value.slice(3));
    el.querySelectorAll("li")[Math.floor(minutes/30)]?.scrollIntoView({block:"center"});
  },[expanded]);
  function choose(time:string){save(time);dialog.current?.close()}
  return <>
    <button ref={trigger} type="button" className="night-time" aria-haspopup="dialog" aria-label={name+" "+format(value)}
      onClick={()=>{setText(value);expand(true)}}>
      <Glyph name="clock"/>{format(value)}<Glyph name="right" className="rotate-90"/>
    </button>
    <dialog onClose={()=>expand(false)} ref={dialog} aria-label={"Night light · "+name} className="night-times"
      onKeyDown={e=>e.stopPropagation()} onClick={e=>{if(e.target===dialog.current)dialog.current?.close()}}>
      {expanded&&<form onSubmit={e=>{e.preventDefault();if(parsed)choose(parsed)}}>
        <label>{name}<input aria-invalid={!parsed} value={text} autoComplete="off" onFocus={e=>e.target.select()}
          onChange={e=>setText(e.target.value)} placeholder="21:00"/></label>
        {!parsed&&<small role="alert">Enter a time like 21:00 or 9 pm.</small>}
        <ul>{Array.from({length:48},(_,i)=>{
          const time=String(Math.floor(i/2)).padStart(2,"0")+(i%2?":30":":00");
          return <li key={time}><button type="button" aria-pressed={parsed===time} onClick={()=>choose(time)}>{format(time)}</button></li>
        })}</ul>
        <footer><button type="button" onClick={()=>dialog.current?.close()}>Cancel</button><button disabled={!parsed} className="primary">Save</button></footer>
      </form>}
    </dialog>
  </>;
}
