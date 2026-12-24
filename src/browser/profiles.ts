import { listen } from "@tauri-apps/api/event";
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

type ShellData = {settings:string; tasks:string};
export type ProfileView = {browser:import("./types").BrowserState; icons:Record<string,string>};
export type ShellProfile = {id:string; offerSetup?:boolean; data:ShellData|null} & Partial<ProfileView>;

export const loadShellProfile = () => invoke<ShellProfile|null>("shell_profile");
export const onShellProfileChanged = (change: (profile:ShellProfile) => void) =>
  listen<ShellProfile>("profile-shell-changed", ({payload}) => change(payload));

type ShellStorage = {id:string; offerSetup:boolean; data:ShellData};
let activeShell: ShellStorage | undefined;
let pendingSave: Promise<unknown> = Promise.resolve();

export function shellStorage() { return activeShell; }

export function shellStorageKey(key:string, id = activeShell?.id) {
  return id ? key + ":" + id : key;
}

export function setShellProfile(profile: ShellProfile) {
  const validJson = (key: string, fallback: string, test: (value: unknown) => boolean) => {
    try {
      const raw = localStorage.getItem(key);
      if (raw && test(JSON.parse(raw))) return raw;
    } catch { /* Keep the fallback when old storage is malformed. */ }
    return fallback;
  };
  const isSettings = (value: unknown) => !!value && typeof value === "object" && !Array.isArray(value);
  const data = profile.data ?? {
    settings: validJson("micro-settings", "", isSettings) || validJson("mordo-settings", "", isSettings),
    tasks: validJson("micro-tasks-v1", "", value => {
      const tasks = value as {tasks?:unknown; lists?:unknown} | null;
      return Array.isArray(tasks?.tasks) && Array.isArray(tasks?.lists);
    }),
  };
  if (!activeShell) {
    for (const [storage, key] of [
      [localStorage, "micro-note-draft-v1"],
      [sessionStorage, "micro-note-selection"],
    ] as const) {
      try {
        const value = storage.getItem(key);
        const scopedKey = shellStorageKey(key, profile.id);
        if (value && !storage.getItem(scopedKey)) storage.setItem(scopedKey, value);
        if (value) storage.removeItem(key);
      } catch { /* The original value is still available in its legacy shell. */ }
    }
  }
  // On a first run saveSettings writes the normalized defaults on mount.
  // Only a legacy import needs a durable copy before the shell can render.
  const importing = !profile.data && !!(data.settings || data.tasks);
  activeShell = {id:profile.id, offerSetup:!!profile.offerSetup && !importing, data: profile.data ?? {
    settings: data.settings || "{}",
    tasks: data.tasks || '{"tasks":[],"lists":[]}',
  }};
  if (importing) return persistShell(activeShell);
}

function persistShell(storage: ShellStorage) {
  const data = {...storage.data};
  const save = pendingSave.catch(() => {}).then(() => invoke("shell_profile", {id:storage.id, data}));
  pendingSave = save;
  return save;
}

export const flushShell = () => pendingSave;

export function writeShell(storage: ShellStorage, field: keyof ShellData, value: string) {
  if (storage !== activeShell || storage.data[field] === value) return;
  storage.data[field] = value;
  void persistShell(storage).catch(error => {
    console.error("Could not save profile data", error);
  });
}

type Transfer = {kind:"history";rows:import("./migration").ImportRow[]} |
  {kind:"export";id:string|null;sections:readonly import("./backup").BackupSection[]}|{kind:"restore";text:string;selection:number|null};
export async function transfer<T extends Transfer>(owner:string,action:T){
  await flushShell();
  return invoke<T extends {kind:"history"} ? number : T extends {kind:"restore"} ? string[] : string>("transfer_data",{owner,action});
}
