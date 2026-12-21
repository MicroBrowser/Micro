import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { profiles, type Change, type Roster } from "../browser/profiles";
import type { BrowserSettings } from "../browser/types";

export function useProfiles(settings:BrowserSettings, setSettings:Dispatch<SetStateAction<BrowserSettings>>) {
  const [roster,setRoster]=useState<Roster>();
  const [profileError,setError]=useState("");
  useEffect(()=>{
    let cancelled=false;
    profiles({kind:"list"}).then(data=>{
      if(cancelled)return;
      setRoster(data);
      const shared=data.preferences;
      if(data.resume && shared?.sleep && shared.shortcuts && shared.language){
        setSettings(old=>({...old,language:shared.language,shortcuts:shared.shortcuts,
          sleep:{...shared.sleep,exceptions:old.sleep.exceptions}}));
      }
    }).catch(e=>{if(!cancelled)setError(String(e))});
    return ()=>{cancelled=true};
  },[setSettings]);
  const identity=roster?.profiles.find(item=>item.id===roster.active);
  async function changeProfile(action:Change){
    const next=await profiles(action,settings);
    if(action.kind!=="switch")setRoster(next);
  }
  return {roster,identity,changeProfile,profileError};
}
