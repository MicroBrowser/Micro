import { useEffect, useState } from "react";
import { seekVideo, video } from "../../browser/api";
import { onPlayback, type Playback } from "../../browser/events";
import "./Player.css";

function clock(seconds:number){
  const minutes=Math.floor(seconds/60);
  const pair=(n:number)=>String(n).padStart(2,"0");
  return (minutes>=60?Math.floor(minutes/60)+":"+pair(minutes%60):minutes)+":"+pair(seconds%60);
}

function Jump({forward=false}:{forward?:boolean}){
  return <svg viewBox="0 0 24 24" aria-hidden>
    <path transform={forward?"translate(24 0) scale(-1 1)":undefined}
      d="M4 4v5h5 M4 9a9 9 0 1 1 .2 7"/>
    <text x="12.6" y="16" textAnchor="middle" fill="currentColor" stroke="none" fontSize="9" fontWeight="600">10</text>
  </svg>;
}

export default function Player(){
  const [state,update]=useState<Playback>();
  const [paused,muted,elapsed,duration,seekable]=state??[true,false,0,0,false];
  const [preview,setPreview]=useState<number>();
  const [failed,fail]=useState(false);
  function run(action:Parameters<typeof video>[0]){
    video(action).catch(()=>fail(true));
  }
  useEffect(()=>{
    let stopped=false;
    const listener=onPlayback(value=>{update(value);fail(false)});
    listener.then(()=>{if(!stopped)run("status")}).catch(()=>fail(true));
    function key(event:KeyboardEvent){
      if(event.altKey||event.metaKey||event.ctrlKey)return;
      if(event.target instanceof HTMLInputElement && event.key!=="Escape")return;
      const action=({Space:"pause",KeyM:"mute",ArrowLeft:"back",ArrowRight:"skip",Escape:"return"} as const);
      const name=action[event.code as keyof typeof action];
      if(name){event.preventDefault();run(name)}
    }
    window.addEventListener("keydown",key);
    return ()=>{stopped=true;window.removeEventListener("keydown",key);void listener.then(stop=>stop()).catch(()=>{})};
  },[]);
  const position=preview??elapsed;
  const seek=(value:number)=>{
    setPreview(undefined);
    seekVideo(value).catch(()=>fail(true));
  };
  return <div className="player" role="group" aria-label="Floating video">
    <div className="player-track">
      {seekable && duration>0 ? <input type="range" aria-label="Playback position" min={0} max={duration}
        value={position} aria-valuetext={clock(position)+" of "+clock(duration)}
        style={{backgroundImage:"linear-gradient(to right,#b6c6ff "+100*position/duration+"%,#494951 0)"}}
        onChange={e=>setPreview(e.target.valueAsNumber)}
        onPointerUp={e=>seek(e.currentTarget.valueAsNumber)}
        onKeyUp={e=>seek(e.currentTarget.valueAsNumber)}
        onPointerCancel={()=>setPreview(undefined)} onBlur={()=>setPreview(undefined)}/> : <div/>}
    </div>
    <div className="player-buttons">
      <div className="player-side">
        <button aria-label={muted?"Unmute":"Mute"} title={muted?"Unmute (M)":"Mute (M)"} onClick={()=>run("mute")}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M3 9h4l5-4v14l-5-4H3Z"/>
            <path d={muted?"m16 10 5 5m0-5-5 5":"M16 9q3 3 0 6M19 6q6 6 0 12"}/></svg>
        </button>
        <span className="player-time">{failed?"Unavailable":duration?clock(position):state?"LIVE":""}</span>
      </div>
      <button aria-label="Back 10 seconds" title="Back 10 seconds (←)" disabled={!seekable} onClick={()=>run("back")}><Jump/></button>
      <button className="player-primary" aria-label={paused?"Play":"Pause"} title={paused?"Play (Space)":"Pause (Space)"} onClick={()=>run("pause")}>
        <svg viewBox="0 0 24 24" aria-hidden><path fill="currentColor" stroke="none" d={paused?"M7 4l13 8-13 8Z":"M6 5h4v14H6zM14 5h4v14h-4z"}/></svg>
      </button>
      <button aria-label="Forward 10 seconds" title="Forward 10 seconds (→)" disabled={!seekable} onClick={()=>run("skip")}><Jump forward/></button>
      <div className="player-side">
        {duration>0&&<span className="player-time">{clock(duration)}</span>}
        <button aria-label="Back to tab" title="Back to tab (Esc)" onClick={()=>run("return")}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M10 4H4a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-6M13 11l8-8m-6 0h6v6"/></svg>
        </button>
      </div>
    </div>
  </div>;
}
