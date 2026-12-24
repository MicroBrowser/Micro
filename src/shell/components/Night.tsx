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
      {(["start","end"] as const).map(key=><label key={key}>{key==="start"?"From":"Until"}
        <input type="time" value={night[key]} onChange={e=>{if(e.target.value)save({...night,[key]:e.target.value})}}/>
      </label>)}
      <p className="px-4 py-3 text-xs opacity-75">{night.start===night.end?"Choose different times to activate the schedule.":"Uses local time"+(night.start>night.end?" and ends the following day.":".")}</p>
    </>}
  </section>;
}
