import { invoke } from "@tauri-apps/api/core";
import type { BrowserSettings } from "./types";

export const avatarIcons = ["person", "briefcase", "book", "globe", "leaf", "star"] as const;
export type AvatarChoice = {kind:"icon"; name:typeof avatarIcons[number]} | {kind:"photo"; image:string};
export type Identity = {id:string; name:string; color:number; avatar?:AvatarChoice|null};
type Preferences = Pick<BrowserSettings,"language"|"shortcuts"> & {sleep:Omit<BrowserSettings["sleep"],"exceptions">};
export type Roster = {canMigrate:boolean; migrationPending:boolean; active:string; startup:string|null; profiles:Identity[]; resume:boolean; preferences:Preferences|null};
export type Change = {kind:"create";name:string;color:number;avatar?:AvatarChoice|null} | ({kind:"edit"} & Identity)
  | {kind:"delete"|"switch"|"migrate"|"finishMigration";id:string} | {kind:"setStartup";id:string|null};

export function profiles(action: Change | {kind:"list"}, settings?:BrowserSettings, data?:{settings:string;tasks:string}) {
  if(action.kind==="migrate" && data) return invoke<Roster>("profiles",{action:{...action,data}});
  if(action.kind==="switch" && settings) {
    const {language,shortcuts,sleep:{enabled,minutes,preference}}=settings;
    const preferences:Preferences={language,shortcuts,sleep:{enabled,minutes,preference}};
    return invoke<Roster>("profiles",{action:{...action,preferences}});
  }
  return invoke<Roster>("profiles",{action});
}
