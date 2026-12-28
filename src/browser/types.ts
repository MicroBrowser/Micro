import { defaultSites, type SearchSite } from "./search";
import { defaults, type Shortcuts } from "./shortcuts";
export type Collection = {id:number;parent?:number|null;theme?:string|null;icon?:string|null;name:string;color:string;collapsed:boolean};
export type Organization =
  | {kind:"closeTabs";ids:number[]}
  | {kind:"pin";ids:number[];pinned:boolean}
  | {kind:"order";id:number;index:number}
  | {kind:"space";theme?:string|null;icon?:string;name:string;color:string}
  | {kind:"group";parent?:number|null;ids:number[];name:string;color:string}
  | {kind:"rename";parent?:number|null;theme?:string|null;icon?:string;id:number;name:string;color:string}
  | {kind:"toggle"|"remove"|"switch"|"newInGroup"|"closeGroup";id:number}
  | {kind:"move";ids:number[];target:number;after:boolean;outside:boolean}
  | {kind:"assign";ids:number[];group:number|null};
export type Tab = {
  space:number;
  muted?:boolean; audible?:boolean;
  pinned:boolean;private?:boolean;
  group:number|null;
  id: number;
  title: string;
  url: string;
};

export type FailureReason = "offline" | "hostNotFound" | "timedOut" | "unreachable" | "redirect" | "other";

export type BrowserState = {
  sequence: number;
  iconScope:number;
  canReopen: boolean;
  privateCount:number;
  canReturn:boolean;
  groups:Collection[];
  spaces:Collection[];
  tabs: Tab[];
  activeId: number;
  navigation:Record<number,[boolean,boolean]>;
  failed:number[];
  failureReasons?:Partial<Record<number,FailureReason>>;
  sleeping: number[];
  split: {
    firstId: number;
    secondId: number;
    ratio: number;
    orientation: "sideBySide" | "stacked";
  } | null;
};

export type SearchEngine = "duckduckgo" | "google" | "bing" | "brave" | "startpage";
export type Theme = "light" | "dark" | "system";
export type WallpaperMode = "theme" | "color" | "image" | "gallery";

export const browserFonts = ["system-ui","Segoe UI","Arial","Calibri","Georgia","Verdana","Tahoma","Consolas"] as const;
export const petSizes=[24,30,36,48,64,96,128,192,256,384,512,768,1024,2048];
export const chibiNames = ["Mika","Sora","Yuzu","Trump","Jackie","Jordan","Mulan","IShowSpeed","xQc","Rivet","Sprout","Glider"] as const;
export const petNames = ["Maple","Mochi","Volt","Orbit","Bit","Pip","Dot","Mac","Fern","Jelly","Wisp","Sunny","Rusty","Dash","Ronaldo",...chibiNames] as const;
export type PetName = typeof petNames[number];
export const maxPets=3;
export function selectedPets(pet:Pick<BrowserSettings["pet"],"character"|"companions">):PetName[]{
  const extra=Array.isArray(pet.companions)?pet.companions.filter(name=>petNames.includes(name)):[];
  return [...new Set([pet.character,...extra])].slice(0,maxPets);
}
export const toolbarActions=["history","downloads","bookmarks","find","settings"] as const;
export type ToolbarAction=typeof toolbarActions[number];
export type BrowserSettings = {
  companion: {enabled:boolean; voice:boolean; history:boolean; recommend:boolean; excluded:string[]};
  pet: { enabled: boolean; desktop: boolean; character: PetName; nickname: string; size: number; motion: boolean;
    follow: boolean; companions?:PetName[]; fullBody: Partial<Record<PetName,boolean>> };
  focus: import("./focus").FocusSettings;
  showBlockedCount: boolean;
  notesView: "side" | "right" | "preview" | "full";
  notesEnabled: boolean;
  timeEnabled: boolean;
  tasksEnabled: boolean;
  showDueToday: boolean;
  tabLayout: "horizontal" | "expanded" | "compact";
  sidebarRight: boolean;
  sidebarCollapse: "hidden" | "icons";
  glass: "off" | "frosted" | "liquid";
  sidebarMedia: boolean;
  readingProgress: boolean;
  tabNumbers: boolean;
  sidebarWidth: number;
  shortcuts: Shortcuts;
  zoom: number;
  font: typeof browserFonts[number] | "MicroImported";
  fontSize:number;
  edgeTexture:"off"|"fine"|"bold";
  edgeStrength:number;
  greeting:boolean;
  greetingName:string;
  showTime:boolean;
  clock: "system" | "12" | "24";
  showDate: boolean;
  clockStyle: "classic" | "modern";
  night: import("./night").Night;
  askQuit:boolean;
  askMany:boolean;
  askLast:boolean;
  askGroup:boolean;
  startup: "restore" | "new";
  sleep: {
    enabled: boolean;
    minutes: number;
    preference: "speed" | "balanced" | "memory";
    exceptions: string[];
  };
  provider?:import('./search').Provider;
  searchSites: SearchSite[];
  searchAliases: Record<SearchEngine, string>;
  strictTracking:boolean;
  autoFloat:boolean;
  sharePlaying:boolean;
  cleanupHours:number;
  suggestCleanup:boolean;
  darkenPages:boolean;
  siteDarkening: Record<string, "site" | "force">;
  sidebarBookmarks:boolean;
  bookmarkBar: boolean;
  siteIcons: boolean;
  letterIcons: boolean;
  showFavorites: boolean;
  showSplitTabs: boolean;
  toolbar:ToolbarAction[];
  autocomplete:boolean;
  showAddButton: boolean;
  searchEngine: SearchEngine;
  blockNotifications:boolean;
  downloadAlerts:boolean;
  bookmarkAlerts:boolean;
  smartTabs:boolean;
  pinBadges:boolean;
  privacyFeedback:boolean;
  palette:string|null;
  language: import("./languages").InterfaceLanguage;
  homePage: string;
  theme: Theme;
  focusAddressOnNewTab: boolean;
  openLinksInNewTab: boolean;
  wallpaperMode: WallpaperMode;
  wallpaperPreset: "clouds";
  wallpaperColor: string;
  wallpaperImage: string;
  bookmarks: Bookmark[];
};

export type Bookmark = { title: string; url: string };

export const DEFAULT_SETTINGS: BrowserSettings = {
  companion: {enabled:true,voice:true,history:true,recommend:true,excluded:[]},
  pet: { enabled: false, desktop: false, character: "Maple", nickname: "", size: 36, motion: true,
    follow:false, fullBody:{Rusty:true,Dash:true,Ronaldo:true,Mika:true,Sora:true,Yuzu:true,Trump:true,Jackie:true,Jordan:true,Mulan:true,IShowSpeed:true,xQc:true,Rivet:true,Sprout:true,Glider:true} },
  focus: {
    showOnNewTab: true, minutes: 25, repeat: false, detectIdle: false, shortBreak: 5, longBreak: 15, sites: "",
    goalMinutes: 120, trackTime: true, retentionDays: 90,
  },
  showBlockedCount: true,
  notesView: "side",
  notesEnabled: true,
  timeEnabled: true,
  tasksEnabled: true,
  showDueToday: true,
  tabLayout: "expanded",
  sidebarRight: false, sidebarCollapse: "hidden", glass: "off", sidebarMedia: true, readingProgress: true, tabNumbers: true,
  sidebarWidth: 224,
  shortcuts: defaults,
  zoom: 100,
  font: "system-ui",
  fontSize:14,
  edgeTexture:"fine", edgeStrength:20,
  greeting:true,greetingName:"",showTime:true,
  clock: "system",
  clockStyle: "modern",
  showDate: true,
  night:{mode:"off",start:"21:00",end:"07:00",strength:16},
  askQuit:false,askMany:true,askLast:true,askGroup:true,
  startup: "restore",
  sleep: { enabled:true, minutes:30, preference:"balanced", exceptions:[] },
  searchSites: defaultSites,
  searchAliases: { google: "g", bing: "b", duckduckgo: "d", brave: "br", startpage: "sp" },
  sharePlaying:false,cleanupHours:0,suggestCleanup:false,
  autoFloat:true,strictTracking:false,darkenPages:false,siteDarkening:{},sidebarBookmarks:false,
  bookmarkBar: false,
  siteIcons: true, letterIcons: false,
  showFavorites: false,
  showSplitTabs: false,
  toolbar:["downloads","settings"],
  autocomplete:true,
  showAddButton: true,
  searchEngine: "duckduckgo",
  blockNotifications:false,downloadAlerts:true,bookmarkAlerts:true,pinBadges:true,smartTabs:false,
  privacyFeedback:true,
  palette:null,
  language: "en",
  homePage: "",
  theme: "system",
  focusAddressOnNewTab: true,
  openLinksInNewTab: true,
  wallpaperMode: "gallery",
  wallpaperPreset: "clouds",
  wallpaperColor: "#111113",
  wallpaperImage: "",
  bookmarks: [],
};

export const SEARCH_URLS: Record<SearchEngine, string> = {
  duckduckgo: "https://duckduckgo.com/?q=",
  google: "https://www.google.com/search?q=",
  bing: "https://www.bing.com/search?q=",
  brave: "https://search.brave.com/search?q=",
  startpage: "https://www.startpage.com/sp/search?query=",
};

export const SEARCH_LABELS: Record<SearchEngine, string> = {
  duckduckgo: "DuckDuckGo",
  google: "Google",
  bing: "Bing",
  brave: "Brave Search",
  startpage: "Startpage",
};

export type OpenTabPayload = { url: string };

export const ENGINE = {
  CHROME_HEIGHT: 108,
} as const;
