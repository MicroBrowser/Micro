import {useState} from "react";
import type {Change,Identity} from "../../browser/profiles";
import type {useProfiles} from "../useProfiles";
import {Avatar,colors} from "./Avatar";
import "./Profiles.css";

type Mode = "edit"|"switch"|"delete"|"create";
export default function Profiles({profile,switchId}:{profile:ReturnType<typeof useProfiles>;switchId?:string}){
  const {roster,changeProfile,profileError}=profile;
  const [target,setTarget]=useState(switchId);
  const [mode,setMode]=useState<Mode|undefined>(switchId?"switch":undefined);
  const [name,setName]=useState("");
  const [color,setColor]=useState(1);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  if(!roster)return <p role="status">{profileError||"Loading profiles…"}</p>;
  const selected=roster.profiles.find(p=>p.id===target);
  function show(next?:Mode,p?:Identity){
    setError("");setMode(next);setTarget(p?.id);
    setName(next==="edit"?p!.name:"");
    setColor(p?.color??1);
  }
  async function submit(action:Change){
    setBusy(true);setError("");
    try{
      await changeProfile(action);
      if(action.kind==="switch")return;
      show();
    }catch(e){setError(String(e))}
    setBusy(false);
  }
  const editing=mode==="create"||mode==="edit";
  const valid=editing?!!name.trim():mode==="delete"?name===selected?.name:true;
  const buttons={create:"Create profile",edit:"Save",delete:"Delete profile",switch:"Restart and switch"};
  return <section className="profiles">
    <div className="profile-heading"><h3>On this device</h3>
      <button disabled={!!mode} onClick={()=>show("create")}>+ Add profile</button></div>
    {mode&&<form className="profile-editor" onKeyDown={e=>{if(e.key==="Escape"&&!busy){e.stopPropagation();show()}}}
      onSubmit={e=>{
        e.preventDefault();
        if(!valid||busy)return;
        void submit(mode==="create"?{kind:mode,name,color}:mode==="edit"?{kind:mode,id:target!,name,color}:{kind:mode,id:target!});
      }}>
      {editing?<><label>Profile name
        <input autoFocus required maxLength={40} value={name} placeholder="Work" onChange={e=>setName(e.target.value)}/></label>
        <div className="profile-colors" role="group" aria-label="Profile color">{colors.map((background,index)=>
          <button key={background} type="button" aria-label={["Slate","Blue","Purple","Pink","Orange","Gold","Green","Teal"][index]}
            aria-pressed={color===index} style={{background}} onClick={()=>setColor(index)}>{color===index?"✓":""}</button>)}</div></>:
       mode==="switch"?<><strong>Switch to {selected?.name}?</strong>
         <p>Micro will restart and restore this profile’s tabs. Save unfinished work first. Private tabs and unsaved form entries will close.</p></>:
       <><strong>Delete {selected?.name} from this device?</strong>
         <p>This permanently removes its sign-ins, history, tabs, bookmarks, notes, tasks and settings. Downloaded files stay on disk.</p>
         <label>Type “{selected?.name}” to confirm<input autoFocus value={name} onChange={e=>setName(e.target.value)}/></label></>}
      {error&&<p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={()=>show()}>Cancel</button>
        <button className={mode==="delete"?"danger":"confirm"} disabled={!valid||busy}>{busy?"Please wait…":buttons[mode]}</button></footer>
    </form>}
    <div className="settings-card">{roster.profiles.map(p=>
      <div key={p.id} className="profile-row">
        <Avatar profile={p}/><strong>{p.name}</strong>
        {p.id===roster.active?<small>Current</small>:<button disabled={!!mode} onClick={()=>show("switch",p)}>Switch</button>}
        <button disabled={!!mode} onClick={()=>show("edit",p)}>Edit</button>
        {p.id!==roster.active&&p.id!=="personal"&&<button disabled={!!mode} className="remove" onClick={()=>show("delete",p)}>Delete</button>}
      </div>)}</div>
    <p>Spaces organize tabs inside a profile. Language, keyboard shortcuts and performance preferences apply across profiles. Sites you keep awake stay specific to this profile.</p>
  </section>;
}
