import { flushNotes } from "../browser/notes";
import { loadShortcuts } from "../browser/shortcuts";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { flushShell, profiles, shellStorage, type Change, type Roster } from "../browser/profiles";
import { loadTasks } from "../browser/taskStorage";
import { serializeSettings } from "./settings";
import type { BrowserSettings } from "../browser/types";

export function useProfiles(settings:BrowserSettings, setSettings:Dispatch<SetStateAction<BrowserSettings>>) {
  const [roster,setRoster]=useState<Roster>();
  const [profileError,setError]=useState("");
  useEffect(()=>{
    let cancelled=false;
    profiles({kind:"list"}).then(data=>{
      if(cancelled)return;
      setRoster(data);
      if(data.migrationPending && (shellStorage()?.id === data.active || localStorage.getItem("micro-profile-migrated") === data.active)){
        void profiles({kind:"finishMigration",id:data.active}).then(updated=>{
          if(!cancelled)setRoster(updated);
        }).catch(error=>{if(!cancelled)setError(String(error));});
      }
      const shared=data.preferences;
      if(data.resume && shared?.sleep && shared.shortcuts && shared.language){
        setSettings(old=>({...old,language:shared.language,shortcuts:loadShortcuts(shared.shortcuts),
          sleep:{...shared.sleep,exceptions:old.sleep.exceptions}}));
      }
    }).catch(e=>{if(!cancelled)setError(String(e))});
    return ()=>{cancelled=true};
  },[setSettings]);
  const identity=roster?.profiles.find(item=>item.id===roster.active);
  async function changeProfile(action:Change){
    if (action.kind === "switch" || action.kind === "migrate") {
      await flushNotes();
      await flushShell();
    }
    const data=action.kind==="migrate"?{settings:serializeSettings(settings),tasks:JSON.stringify(loadTasks())}:undefined;
    const next=await profiles(action,settings,data);
    if(action.kind!=="switch"&&action.kind!=="migrate")setRoster(next);
  }
  return {roster,identity,changeProfile,profileError,refreshProfiles:async()=>setRoster(await profiles({kind:"list"}))};
}
