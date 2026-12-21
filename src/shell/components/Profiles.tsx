import {useRef,useState} from "react";
import {avatarIcons,type AvatarChoice,type Change,type Identity} from "../../browser/profiles";
import type {useProfiles} from "../useProfiles";
import {Avatar,AvatarIcon,colors} from "./Avatar";
import "./Profiles.css";

type Mode = "edit"|"switch"|"delete"|"create"|"migrate";
export default function Profiles({profile,switchId}:{profile:ReturnType<typeof useProfiles>;switchId?:string}){
  const {roster,changeProfile,profileError}=profile;
  const [target,setTarget]=useState(switchId);
  const [mode,setMode]=useState<Mode|undefined>(switchId?"switch":undefined);
  const [name,setName]=useState("");
  const [color,setColor]=useState(1);
  const [avatar,setAvatar]=useState<AvatarChoice|null>(null);
  const photoInput=useRef<HTMLInputElement>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  if(!roster)return <p role="status">{profileError||"Loading profiles…"}</p>;
  const selected=roster.profiles.find(p=>p.id===target);
  function show(next?:Mode,p?:Identity){
    setError("");setMode(next);setTarget(p?.id);
    setName(next==="edit"?p!.name:"");
    setColor(p?.color??1);
    setAvatar(next==="edit"?p?.avatar??null:null);
  }
  async function choosePhoto(file?:File){
    if(!file)return;
    setBusy(true);setError("");
    const source=URL.createObjectURL(file);
    try{
      const image=new Image();
      image.src=source;
      await image.decode();
      const size=Math.min(image.naturalWidth,image.naturalHeight);
      const canvas=document.createElement("canvas");
      canvas.width=128;
      canvas.height=128;
      const context=canvas.getContext("2d");
      if(!context || !size) throw new Error("Image unavailable");
      context.fillStyle="#fff";
      context.fillRect(0,0,128,128);
      context.drawImage(image,(image.naturalWidth-size)/2,(image.naturalHeight-size)/2,size,size,0,0,128,128);
      const thumbnail=canvas.toDataURL("image/jpeg",0.8);
      if(thumbnail.length>32768) throw new Error("Photo exceeds thumbnail size");
      setAvatar({kind:"photo",image:thumbnail});
    }catch{
      setError("Choose a photo Micro can open.");
    }finally{
      URL.revokeObjectURL(source);
      setBusy(false);
    }
  }
  async function submit(action:Change){
    setBusy(true);setError("");
    try{
      await changeProfile(action);
      if(action.kind==="switch"||action.kind==="migrate")return;
      if(action.kind!=="setStartup")show();
    }catch(e){setError(String(e))}
    setBusy(false);
  }
  const editing=mode==="create"||mode==="edit";
  const valid=editing?!!name.trim():mode==="delete"?name===selected?.name:true;
  const buttons={create:"Create profile",edit:"Save",delete:"Delete profile",switch:"Switch profile",migrate:"Restart and upgrade"};
  return <section className="profiles">
    <div className="profile-heading"><h3>On this device</h3>
      <button disabled={!!mode||busy} onClick={()=>show("create")}>+ Add profile</button></div>
    {mode&&<form className="profile-editor" onKeyDown={e=>{if(e.key==="Escape"&&!busy){e.stopPropagation();show()}}}
      onSubmit={e=>{
        e.preventDefault();
        if(!valid||busy)return;
        void submit(mode==="create"?{kind:mode,name,color,avatar}:mode==="edit"?{kind:mode,id:target!,name,color,avatar}:{kind:mode,id:target!});
      }}>
      {editing?<><label>Profile name
        <input autoFocus required maxLength={40} value={name} placeholder="Work" onChange={e=>setName(e.target.value)}/></label>
        <fieldset disabled={busy} className="profile-avatar-editor">
          <legend>Profile avatar</legend>
          <div className="profile-avatar-picker">
            <Avatar profile={{id:target??"",name:name.trim()||"Profile",color,avatar}}/>
            <div className="profile-avatar-choices">
              <button type="button" aria-label="Use initials" title="Use initials" aria-pressed={!avatar}
                className="profile-initial-choice" onClick={()=>setAvatar(null)}>
                <Avatar profile={{id:"",name:name.trim()||"Profile",color}}/>
              </button>
              {avatarIcons.map(icon=><button type="button" key={icon} aria-label={icon} title={icon}
                aria-pressed={avatar?.kind==="icon"&&avatar.name===icon} onClick={()=>setAvatar({kind:"icon",name:icon})}>
                <AvatarIcon name={icon}/>
              </button>)}
              <button type="button" aria-pressed={avatar?.kind==="photo"} onClick={()=>photoInput.current?.click()}>
                {avatar?.kind==="photo"?"Change photo":"Upload photo"}
              </button>
              <input ref={photoInput} type="file" accept="image/*" hidden
                onChange={event=>{void choosePhoto(event.target.files?.[0]);event.currentTarget.value="";}}/>
            </div>
          </div>
        </fieldset>
        <div className="profile-colors" role="group" aria-label="Profile color">{colors.map((background,index)=>
          <button key={background} type="button" aria-label={["Slate","Blue","Purple","Pink","Orange","Gold","Green","Teal"][index]}
            aria-pressed={color===index} style={{background}} onClick={()=>setColor(index)}>{color===index?"✓":""}</button>)}</div></>:
       mode==="switch"?<><strong>Switch to {selected?.name}?</strong>
         <p>Micro will open this profile in the current window. Save unfinished work first. Open pages will reload when you switch back.</p></>:
       mode==="migrate"?<><strong>Upgrade {selected?.name}?</strong>
         <p>Micro will restart and keep this profile's tabs, bookmarks, history, settings, notes and tasks. Websites open with fresh storage, so you'll need to sign in again.</p></>:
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
    {roster.canMigrate && <div className="profile-startup">
      <span><strong>Browser storage</strong><small>Move the current profile to shared WebView2 storage. This one-time change signs you out of websites.</small></span>
      <button disabled={!!mode||busy} onClick={()=>show("migrate",roster.profiles.find(p=>p.id===roster.active))}>Upgrade storage</button>
    </div>}
    {roster.migrationPending && <p role="status">Micro is restoring this profile's preferences and tasks.</p>}
    <label className="profile-startup">
      <span><strong>Profile on startup</strong><small>Choose which profile opens when you launch Micro.</small></span>
      <select value={roster.startup??""} disabled={busy||!!mode}
        onChange={event=>void submit({kind:"setStartup",id:event.target.value||null})}>
        <option value="">Last used profile</option>
        {roster.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
    {error&&!mode&&<p role="alert">{error}</p>}
    <p>Spaces organize tabs inside a profile. Language, keyboard shortcuts and performance preferences apply across profiles. Sites you keep awake stay specific to this profile.</p>
  </section>;
}
