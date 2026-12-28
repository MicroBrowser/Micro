import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { setDesktopPet } from "../browser/api";
import { shellStorageKey } from "../browser/profiles";
import { listenPetWindow, sendDesktopPet, type DesktopPetState } from "../browser/events";
import { selectedPets, type BrowserSettings } from "../browser/types";
import type { usePetEvents } from "./usePetEvents";

export function useDesktopPet(
  settings: BrowserSettings, privateMode:boolean, dark:boolean, loading: boolean, search:boolean, listening:boolean,
  {sleeping, event}: ReturnType<typeof usePetEvents>,
  setSettings: Dispatch<SetStateAction<BrowserSettings>>, notify: (text: string) => void,
) {
  const {pet,companion,searchEngine,provider,searchSites,autocomplete}=settings;
  const active = pet.enabled && pet.desktop;
  const options={companion,searchEngine,provider,searchSites,autocomplete};
  const logKey=shellStorageKey("micro-companion-log");
  const latest = useRef({pet, loading, sleeping,search,listening,options,privateMode,dark,logKey});
  const count=selectedPets(pet).length;
  const connected = useRef(new Set<number>());
  const listeningForPets=useRef(false);
  const send=async(slot:number,extra:Pick<DesktopPetState,"action"|"shortcut">={})=>{
    const current=latest.current;
    const character=selectedPets(current.pet)[slot];
    if(!character)return;
    await sendDesktopPet({...current,...extra,slot,count:selectedPets(current.pet).length,pet:{...current.pet,character,companions:[],
      nickname:slot?"":current.pet.nickname,follow:current.pet.follow}});
  };
  const previous = useRef(event);
  const queued=useRef<DesktopPetState["shortcut"]>(undefined);

  useEffect(() => {
    latest.current = {pet, loading, sleeping,search,listening,options,privateMode,dark,logKey};
    const action = previous.current !== event ? event?.action : undefined;
    previous.current = event;
    if(active)for(const slot of connected.current){
      if(slot>=count)connected.current.delete(slot);
      else void send(slot,{action}).catch(console.error);
    }
  }, [active, pet, loading, sleeping, event,search,listening,companion,searchEngine,provider,searchSites,autocomplete,privateMode,dark,logKey]);

  useEffect(()=>{
    if(!active||!listeningForPets.current)return;
    void setDesktopPet(count).catch(error=>notify(String(error)));
  },[active,count,notify]);
  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let stop: (() => void) | undefined;
    let timeout: number | undefined;
    const dismiss = () => {
      if (!disposed) setSettings(s => ({...s, pet: {...s.pet, desktop: false}}));
    };
    const failed = (error: unknown) => {
      if (disposed) return;
      console.error(error);
      notify("Could not start desktop mode. Your pet is back in the browser.");
      dismiss();
    };
    void listenPetWindow(label => {
      if (disposed) return;
      const slot=["desktop-pet","desktop-pet-2","desktop-pet-3"].indexOf(label);
      if(slot<0||slot>=selectedPets(latest.current.pet).length)return;
      connected.current.add(slot);
      if(slot===0)window.clearTimeout(timeout);
      void send(slot,{shortcut:slot===0?queued.current:undefined}).catch(failed);
      if(slot===0)queued.current=undefined;
    }, dismiss).then(unlisten => {
      if (disposed) return unlisten();
      stop = unlisten;
      timeout = window.setTimeout(() => failed("Desktop pet did not start"), 15000);
      listeningForPets.current=true;
      return setDesktopPet(selectedPets(latest.current.pet).length);
    }).catch(failed);
    return () => {
      disposed = true;
      connected.current.clear();
      listeningForPets.current=false;
      queued.current=undefined;
      window.clearTimeout(timeout);
      stop?.();
      if (stop) void setDesktopPet(0).catch(console.error);
    };
  }, [active, setSettings, notify]);
  return (shortcut:NonNullable<DesktopPetState["shortcut"]>)=>{
    if(!active || !search)return false;
    if(connected.current.has(0))void send(0,{shortcut}).catch(console.error);
    else queued.current=shortcut;
    return true;
  };
}
