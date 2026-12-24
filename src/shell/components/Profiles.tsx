import {Glyph as UiMark} from "./Glyph";
import {useEffect,useRef,useState} from "react";
import {avatarIcons,type AvatarChoice,type Change,type Identity} from "../../browser/profiles";
import type {useProfiles} from "../useProfiles";
import {Avatar,AvatarIcon,colors} from "./Avatar";
import "./Profiles.css";

type Mode = "edit"|"delete"|"create"|"migrate";
export default function Profiles({profile}:{profile:ReturnType<typeof useProfiles>}){
  const {roster,changeProfile,profileError}=profile;
  const [target,setTarget]=useState<string>();
  const [mode,setMode]=useState<Mode>();
  const [name,setName]=useState("");
  const [color,setColor]=useState(1);
  const [avatar,setAvatar]=useState<AvatarChoice|null>(null);
  const photoInput=useRef<HTMLInputElement>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const editor=useRef<HTMLFormElement>(null);
  useEffect(()=>{
    if(mode) editor.current?.scrollIntoView({block:"nearest"});
  },[mode]);
  if(!roster)return profileError ? <p role="alert">{profileError}</p> : <span className="sr-only" role="status">Loading profiles…</span>;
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
  const buttons={create:"Create profile",edit:"Save",delete:"Delete profile",migrate:"Restart and upgrade"};
  const current=roster.profiles.find(p=>p.id===roster.active);
  const others=roster.profiles.filter(p=>p.id!==roster.active);
  return <section className="profiles">
    <div className="profile-heading"><h3>Profiles on this device</h3>
      <button className="confirm" disabled={!!mode||busy} onClick={()=>show("create")}>+ Add profile</button></div>
    {mode&&<form ref={editor} className="profile-editor" onKeyDown={e=>{if(e.key==="Escape"&&!busy){e.stopPropagation();show()}}}
      onSubmit={e=>{
        e.preventDefault();
        if(!valid||busy)return;
        void submit(mode==="create"?{kind:mode,name,color,avatar}:mode==="edit"?{kind:mode,id:target!,name,color,avatar}:{kind:mode,id:target!});
      }}>
      {editing?<><h3>{mode==="edit"?"Edit profile":"New profile"}</h3><label>Profile name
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
        <span className="profile-color-label">Profile color</span>
        <div className="profile-colors" role="group" aria-label="Profile color">{colors.map((background,index)=>
          <button key={background} type="button" aria-label={["Slate","Blue","Purple","Pink","Orange","Gold","Green","Teal"][index]}
            aria-pressed={color===index} style={{background}} onClick={()=>setColor(index)}>{color===index?<UiMark name="check"/>:null}</button>)}</div></>:
       mode==="migrate"?<><strong>Upgrade {selected?.name}?</strong>
         <p>Micro will restart and keep this profile's tabs, bookmarks, history, settings, notes and tasks. Websites open with fresh storage, so you'll need to sign in again.</p></>:
       <><strong>Delete {selected?.name} from this device?</strong>
         <p>This permanently removes its sign-ins, history, tabs, bookmarks, notes, tasks and settings. Downloaded files stay on disk.</p>
         <label>Type “{selected?.name}” to confirm<input autoFocus value={name} onChange={e=>setName(e.target.value)}/></label></>}
      {error&&<p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={()=>show()}>Cancel</button>
        <button className={mode==="delete"?"danger":"confirm"} disabled={!valid||busy}>{busy?"Please wait…":buttons[mode]}</button></footer>
    </form>}
    {current&&<div className="settings-card profile-current">
      <Avatar profile={current}/>
      <div className="profile-identity">
        <strong>{current.name}</strong>
        <small>Current profile{roster.startup===current.id?" · Opens at startup":""}</small>
      </div>
      <button disabled={!!mode||busy} onClick={()=>show("edit",current)}>Edit profile</button>
    </div>}
    {others.length>0&&<>
      <h3 className="general-heading">Other profiles</h3>
      <div className="settings-card profile-list">{others.map(p=>
        <div key={p.id} className="profile-row">
          <Avatar profile={p}/>
          <div className="profile-identity"><strong>{p.name}</strong>
            {p.id===roster.startup&&<small>Opens at startup</small>}
          </div>
          <div className="profile-actions">
            <button disabled={!!mode||busy} aria-label={"Switch to "+p.name} onClick={()=>void submit({kind:"switch",id:p.id})}>Switch</button>
            <button disabled={!!mode||busy} aria-label={"Edit "+p.name} onClick={()=>show("edit",p)}>Edit</button>
            {p.id!=="personal"&&<button disabled={!!mode||busy} className="remove" aria-label={"Delete "+p.name} onClick={()=>show("delete",p)}>
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
                <path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>
              </svg>
            </button>}
          </div>
        </div>)}</div>
    </>}
    <h3 className="general-heading">Startup and storage</h3>
    <div className="settings-card">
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
    </div>
    <p>Spaces organize tabs inside a profile. Language, keyboard shortcuts and performance preferences apply across profiles. Sites you keep awake stay specific to this profile.</p>
  </section>;
}
