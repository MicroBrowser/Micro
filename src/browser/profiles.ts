import { invoke } from "@tauri-apps/api/core";
import type { BrowserSettings } from "./types";

export type Identity = {id:string; name:string; color:number};
type Preferences = Pick<BrowserSettings,"language"|"shortcuts"> & {sleep:Omit<BrowserSettings["sleep"],"exceptions">};
export type Roster = {active:string; profiles:Identity[]; resume:boolean; preferences:Preferences|null};
export type Change = {kind:"create";name:string;color:number} | ({kind:"edit"} & Identity)
  | {kind:"delete"|"switch";id:string};

export function profiles(action: Change | {kind:"list"}, settings?:BrowserSettings) {
  if(action.kind==="switch" && settings) {
    const {language,shortcuts,sleep:{enabled,minutes,preference}}=settings;
    const preferences:Preferences={language,shortcuts,sleep:{enabled,minutes,preference}};
    return invoke<Roster>("profiles",{action:{...action,preferences}});
  }
  return invoke<Roster>("profiles",{action});
}
