import {getCurrentWindow} from "@tauri-apps/api/window";
import { Menu } from "@tauri-apps/api/menu";
import { LogicalPosition } from "@tauri-apps/api/dpi";
import { Image as MenuImage } from "@tauri-apps/api/image";
import { SEARCH_LABELS, type SearchEngine } from "./types";
import type { Shortcuts } from "./shortcuts";
import { invoke } from "@tauri-apps/api/core";
import type { BrowserState, BrowserSettings } from "./types";

// Serialize window creation and teardown across rapid toggles and profile remounts.
let petWindow = Promise.resolve();
export function setDesktopPet(count: number) {
  petWindow = petWindow.catch(() => {}).then(() => invoke<void>("desktop_pet", {count}));
  return petWindow;
}

export const desktopPetReady = () => invoke<void>("desktop_pet_ready");
export const petMenu = () => invoke<void>("pet_menu");
export const desktopPetSearch = (url:string,dark:boolean) => invoke<void>("desktop_pet_search",{url,dark});
export const desktopPetPanel = (open:boolean,size:number) => invoke<void>("desktop_pet_panel",{open,size});
export const petSpeech = (mode:"wake"|"dictate"|"stop", id:string) =>
  invoke<string>("pet_speech",{mode,id});

export function organizeTabs(action:import("./types").Organization) {
  return invoke<BrowserState>("organize_tabs",{action});
}

export async function getBrowserState(): Promise<BrowserState> {
  return invoke("get_browser_state");
}

export const privateWindow=(close=false)=>invoke<BrowserState>("private_window",{close});
export const privateTab=(dark:boolean,url?:string)=>invoke<BrowserState>("private_tab",{dark,url});
export async function createTab(): Promise<BrowserState> {
  return invoke("create_tab");
}

export async function closeTab(id: number): Promise<BrowserState> {
  return invoke("close_tab", { id });
}

export const reopenTab = () => invoke<BrowserState>("reopen_tab");

export async function activateTab(id: number): Promise<BrowserState> {
  return invoke("activate_tab", { id });
}

export async function splitTabs(firstId: number, secondId: number): Promise<BrowserState> {
  return invoke("split_tabs", { firstId, secondId });
}

export type SplitTarget = "webpage" | "notes" | "tasks" | { tab: number };
export function addSplit(source: number, target: SplitTarget): Promise<BrowserState> {
  return invoke("add_split", { source, target });
}

export function fillSplit(blankId: number, partnerId: number, id: number): Promise<BrowserState> {
  return invoke("fill_split", { blankId, partnerId, id });
}

export async function unsplitTabs(): Promise<BrowserState> {
  return invoke("unsplit_tabs");
}

export async function reverseSplit(): Promise<BrowserState> {
  return invoke("reverse_split");
}

export function resizeSplit(target: NonNullable<BrowserState["split"]>, commit: boolean) {
  return invoke<void>("resize_split", {target, commit});
}

export async function setSplitOrientation(
  orientation: "sideBySide" | "stacked",
): Promise<BrowserState> {
  return invoke("set_split_orientation", { orientation });
}

export async function showSplitMenu(x: number, y: number, selectedIds: number[], targetId: number, vertical: boolean, bookmarked: boolean): Promise<void> {
  await invoke("show_split_menu", { x, y, selectedIds, targetId, vertical, bookmarked });
}

export async function navigate(id: number, url: string, dark: boolean): Promise<BrowserState> {
  return invoke("navigate", { id, url, dark });
}

export async function openUrl(url: string, dark: boolean, newTab: boolean): Promise<BrowserState> {
  return invoke("open_url", { url, dark, newTab });
}

export function searchBackdrop() {
  return invoke<Record<number,string>>("search_backdrop");
}

export async function setSearchOpen(open: boolean): Promise<void> {
  await invoke("set_search_open", { open });
}

export async function setInsets(left: number, top: number, overlay: number, controls: boolean, panel = 0, sidebarRight = false, panelRight = false): Promise<void> {
  await invoke("set_insets", { left, top, overlay, controls, panel, sidebarRight, panelRight });
}

export async function reloadPage(id: number, hard = false): Promise<void> {
  await invoke("reload_page", { id, hard });
}

export async function stopPage(id: number): Promise<void> {
  await invoke("stop_page", { id });
}

export async function findInPage(id: number, query: string, backwards = false): Promise<void> {
  await invoke("find_in_page", { id, query, backwards });
}

export async function webviewHistory(id: number, delta: -1 | 1): Promise<void> {
  await invoke("webview_history", { id, delta });
}

export const setPageZoom=(id:number,zoom:number)=>invoke("set_page_zoom",{id,zoom});

export const setFrameDark = (dark:boolean) => invoke<void>("set_frame_dark",{dark});
export const windowGlass = (enabled:boolean) => invoke<void>("window_glass",{enabled});

export type StyleTarget = { id: number; site: string; private: boolean };
export type StyleEdit = { action: "read" | "cancel" } | { action: "preview" | "save"; css: string };
export type ElementChange = string | {selector:string; x:number; y:number; inline:boolean};
export type SiteCounts = {hidden:number; moved:number; css:boolean};
export type SiteDetail = {site:string; pages:Record<string,ElementChange[]>; css:string|null};
export type SiteChanges = {sites:Record<string,SiteCounts>; detail:SiteDetail|null};
export type CustomizationAction =
  | {kind:"list"}
  | {kind:"inspect"|"reset"; site:string}
  | {kind:"restore"; site:string; path:string; rule:ElementChange}
  | {kind:"saveCss"; site:string; css:string};

export function siteCustomizations(owner:string, action:CustomizationAction) {
  return invoke<SiteChanges>("site_customizations",{owner,action});
}

export function siteStyle(target: StyleTarget, edit: StyleEdit) {
  return invoke<string>("site_style", { ...target, edit });
}

export const saveCapture = (image:string, choose:boolean) => invoke<string>("save_capture",{image,choose});

export function pageTool(id:number,action:"capture"|"inspect"|"hideElements"|"showHidden"|"pauseMedia"|"resumeMedia"){
  return invoke<string>("page_tool",{id,action});
}

export function configurePages(shortcuts: Shortcuts, zoom: number,darken:boolean,strict:boolean,blockNotifications:boolean,siteDarkening: BrowserSettings["siteDarkening"],readingProgress=false,warmth=0,askMany=false,askLast=false,adjacentTabs=false,sharePlaying=false) {
  const bindings = Object.fromEntries(Object.entries(shortcuts).map(([id, key]) => [key, id]));
  return invoke("configure_pages", { bindings, zoom, options:{darken,strict,blockNotifications,siteDarkening,readingProgress,warmth,askMany,askLast,adjacentTabs,sharePlaying} });
}

// Native menus stay above child webviews even when both split panes are visible.
export async function showBookmarkMenu(x:number,y:number,remove:()=>void) {
  const menu=await Menu.new({items:[{text:"Remove bookmark",action:remove}]});
  try { await menu.popup(new LogicalPosition(x,y)); }
  finally { await menu.close(); }
}

export async function chooseEngine(x: number, y: number, select: (engine: SearchEngine|'custom') => void,custom?:string) {
  const items = await Promise.all((Object.keys(SEARCH_LABELS) as SearchEngine[]).map(async id => {
    const image = new Image();
    image.src = "/" + id + ".png";
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0, 16, 16);
    const icon = await MenuImage.new(new Uint8Array(ctx.getImageData(0, 0, 16, 16).data), 16, 16);
    return { text: SEARCH_LABELS[id], icon, action: () => select(id) };
  }));
  try {
    const menu = await Menu.new({ items: [...items.map(item => ({ ...item })),...(custom?[{text:custom,action:()=>select('custom')}]:[])] });
    try { await menu.popup(new LogicalPosition(x, y)); }
    finally { await menu.close(); }
  } finally {
    await Promise.all(items.map(item => item.icon.close()));
  }
}

export const setStartup = (fresh: boolean) => invoke<void>("set_startup", { fresh });

export type SiteData = Record<string, { cookies: number; storage: boolean }>;
export type DataChoice = { history: boolean; cache: boolean; cookies: boolean; storage: boolean };
export const popupSites = (change?: {origin:string; allow:boolean}) => invoke<string[]>("popup_sites", {change});
export const siteData = () => invoke<SiteData>("site_data");
export const clearProfile = (options: DataChoice & {site?: string; sites?: string[]}) => invoke<void>("clear_profile", {options});

export const applicationBytes=()=>invoke<number>("application_bytes");
export type Downloads = {separate: boolean; folder?:string|null; ask?:boolean; entries: {path: string;time:number;status:string;link?:string}[]};
export const downloads = (action: "list"|"choose"|"ask"|"automatic"|"folder"|"show"|"remove"|"clear"|"separate"|"default",index?:number,expected?:string) =>
  invoke<Downloads>("downloads",{action,index,expected});

export type SharedPlayback={id:number;title:string;paused:boolean};
export const sharedPlayback=(stop?:number)=>invoke<SharedPlayback|null>("shared_playback",{stop});
export const checkInactiveTabs = (policy: import("./types").BrowserSettings["sleep"],cleanup?:{hours:number;suggest:boolean;approved?:number[]}) =>
  invoke<number[]>("check_inactive_tabs", {policy,cleanup});

export function sitePermissions(origin:string,change?:{kind:string;value:string}){
  return invoke<Record<string,string>>("site_permissions",{origin,change:change??null});
}

export const recentVisits = () => invoke<import("./suggestions").Visit[]>("recent_visits");
// Native pages sit above the shell. A menu's cleanup must not expose them
// while the close confirmation still owns input.
let modalBounds:number[]|null=null;
let popupBounds:number[]|null=null;
export function suggestionBounds(rect:number[]|null, modal=false) {
  if(modal) modalBounds=rect;
  else popupBounds=rect;
  return invoke<void>("suggestion_bounds",{rect:modalBounds??popupBounds});
}

export type BlockingPolicy = {ads:boolean;banners:boolean; trackers:boolean; exceptions:string[]};
export const blockedCount=()=>invoke<number>("blocked_count");
export const blockerSettings = (update:BlockingPolicy|null=null) =>
  invoke<BlockingPolicy>("blocker_settings",{update});

export const forgetVisits=(urls:string[])=>invoke<import("./suggestions").Visit[]>("forget_visits",{urls});

let previewQueue=Promise.resolve<string|null>(null);
export function peek(action:"open"|"resize"|"close",url?:string,bounds?:number[]){
  const next=previewQueue.then(()=>invoke<string|null>("peek",{action,url,bounds}));
  previewQueue=next.catch(()=>null);
  return next;
}

export function splitGuide(id:number,edge:string|null){
  return invoke<void>("split_guide",{id,edge});
}

export type PetArt = [string, [string,string][], PetArt[]];
export function placePagePet(id:number,config:{
  art:PetArt[]; size:number; motion:boolean; follow:boolean; search:boolean; gaits:[number,number][][];
}|null) {
  return invoke<void>("page_pet",{id,config});
}

export const video=(action:"auto"|"toggle"|"return"|"back"|"pause"|"skip"|"mute"|"status",id=0)=>invoke<void>("video",{action,id});

export const isDefaultBrowser=()=>invoke<boolean>("is_default_browser");
export const defaultBrowser=()=>invoke<void>("default_browser");
export interface UpdateStatus {
  automatic: boolean;
  received: number;
  total: number | null;
  checking: boolean;
  checked: boolean;
  version: string | null;
  error: string | null;
}

export function browserUpdates(action: "status" | "enable" | "disable" | "check") {
  return invoke<UpdateStatus | null>("browser_updates", { action });
}

export {getName as appName,getVersion as appVersion} from "@tauri-apps/api/app";
export const seekVideo=(position:number)=>invoke<void>("video",{action:"seek:"+Math.round(position),id:0});

export const pageIcons = (request:{
  scope:number; space:number; private:boolean; sidebar:boolean;
  origins:string[]; hosts:string[]; known:string[];
}) => invoke<Record<string,string>>("page_icons",{request});
export const muteTabs=(ids:number[],muted:boolean)=>invoke<void>("mute_tabs",{ids,muted});
export const noticeBounds=(rect:number[]|null)=>invoke<void>("notice_bounds",{rect});

export const toolBounds = (menu: boolean, rect: number[] | null) => invoke<void>("tool_bounds", { menu, rect });

export type MigrationProfile = {id:string;browser:string;name:string;bookmarks:boolean;history:boolean};
export const migrationProfiles = () => invoke<MigrationProfile[]>("migration_profiles");
export const importProfile = (id:string,bookmarks:boolean,history:boolean) =>
  invoke<{bookmarks:import("./types").Bookmark[];history:number;skipped:number}>("import_profile",{id,bookmarks,history});
export const exportDataFile = (kind:"history"|"bookmarks"|"backup",content:string) => invoke<boolean>("export_data",{kind,content});

export const loginStart = (enabled?:boolean) => invoke<boolean>("login_start",{enabled});

export function acceptClose(wholeWindow: boolean, scope: number, ids: number[]) {
  return invoke<void>("accept_close", { wholeWindow, scope, ids });
}

export async function quitMicro(){
  await getCurrentWindow().close();
}

export async function emailSupport() {
  const {openUrl}=await import("@tauri-apps/plugin-opener");
  await openUrl("mailto:support@microbrowser.app");
}
