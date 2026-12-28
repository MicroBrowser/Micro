import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Action } from "./shortcuts";
import { emitTo, listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getBrowserState } from "./api";
import type { BrowserSettings, BrowserState, OpenTabPayload, Tab } from "./types";

export type DesktopPetState = {
  slot:number;
  count:number;
  options:Pick<BrowserSettings,"companion"|"searchEngine"|"provider"|"searchSites"|"autocomplete">;
  privateMode:boolean;
  dark:boolean;
  logKey:string;
  shortcut?: "petSearch"|"petHistory"|"petVoice"|"petListening";
  search: boolean;
  listening: boolean;
  pet: BrowserSettings["pet"];
  loading: boolean;
  sleeping: boolean;
  action?: "newTab" | "download" | "failure" | "click";
};

export const sendDesktopPet = (state: DesktopPetState) =>
  emitTo(state.slot ? "desktop-pet-"+(state.slot+1) : "desktop-pet", "desktop-pet-state", state);

export const listenDesktopPet = (receive: (state: DesktopPetState) => void) =>
  getCurrentWindow().listen<DesktopPetState>("desktop-pet-state", ({payload}) => receive(payload));

export const listenPetChatClose=(close:()=>void)=>getCurrentWindow().listen("desktop-pet-close-chat",close);

export async function listenPetWindow(ready: (label:string) => void, dismiss: () => void) {
  const stop = await listen<string>("desktop-pet-ready", ({payload})=>ready(payload));
  try {
    const close = await listen("desktop-pet-dismiss", dismiss);
    return () => { stop(); close(); };
  } catch (error) {
    stop();
    throw error;
  }
}

export type BrowserEventHandlers = {
  onConfirmClose?: (request: [boolean, number, number[]]) => void;
  onPreview:(url:string|null)=>void;
  onLocation:(url:string)=>void;
  onReturnVideo:()=>void;
  onFloating:(id:number)=>void;
  onIcon:(icon:[string,string,boolean,number])=>void;
  onPrivateLink:(url:string)=>void;
  onLink:(url:string)=>void;

  onProgress?:(data:[string,number,number,number])=>void;
  onDownloadResult:(result:[string,boolean])=>void;
  onDownloads: (value: import("./api").Downloads) => void;
  onTabHints?: (held:boolean) => void;
  onFocusElapsed?: (message:string)=>void;
  onPetCommand?: (command:"settings"|"hide")=>void;
  onPetAt?: (id:number,x:number,y:number)=>void;
  onReading?: (id:number, percent:number) => void;
  onPageZoom: (id:number, percent:number) => void;
  onShortcut: (action: Action) => void;
  onOrganizer: (value:["group",number[]])=>void;
  onCopyLink: (tab: Tab) => void;
  onClearSite: (tab: Tab) => void;
  onSavedPage: (url:string)=>void;
  onBookmarkSelection: (tabs: Tab[]) => void;
  onBookmark: (tab: Tab) => void;
  onBrowserState?: (state: BrowserState) => void;
  onSharedPlayback?:(value:import("./api").SharedPlayback)=>void;
  onPopupBlocked?: (id:number, origin:string, embedded:boolean) => void;
  onOpenRequest?: (payload: OpenTabPayload) => void;
  onTabLoading?: (id: number, loading: boolean) => void;
  onTabUnresponsive?: (id:number) => void;
};

export type ShellAction =
  | ["confirm-close", [boolean, number, number[]]]
  | ["peek-request" | "peek-location" | "private-link" | "link-tab" | "link-copy" | "saved-page", string]
  | ["peek-dismiss" | "return-video", null]
  | ["shared-playback", import("./api").SharedPlayback]
  | ["floating-tab", number]
  | ["page-icon", [string, string, boolean, number]]
  | ["download-progress",[string,number,number,number]]
  | ["download-result", [string, boolean]]
  | ["downloads-changed", import("./api").Downloads]
  | ["page-zoom", [number, number]]
  | ["browser-shortcut", Action]
  | ["organizer", ["group", number[]]]
  | ["copy-tab-link" | "clear-tab-site" | "bookmark-tab", Tab]
  | ["bookmark-selection", Tab[]]
  | ["tab-hints", boolean]
  | ["focus-elapsed", string]
  | ["pet-command", "settings"|"hide"]
  | ["pet-at", [number,number,number]]
  | ["reading", [number, number]]
  | ["popup-blocked", [number,string,boolean]]
  | ["tab-open-request", OpenTabPayload]
  | ["tab-unresponsive", number]
  | ["tab-load-state", [number, boolean]];

export function dispatchShellAction(handlers: BrowserEventHandlers, [kind, data]: ShellAction) {
  switch (kind) {
    case "confirm-close": return handlers.onConfirmClose?.(data);
    case "peek-request": return handlers.onPreview(data);
    case "peek-dismiss": return handlers.onPreview(null);
    case "peek-location": return handlers.onLocation(data);
    case "return-video": return handlers.onReturnVideo();
    case "floating-tab": return handlers.onFloating(data);
    case "page-icon": return handlers.onIcon(data);
    case "private-link": return handlers.onPrivateLink(data);
    case "link-tab": return handlers.onLink(data);
    case "link-copy": return navigator.clipboard.writeText(data).catch(console.error);
    case "download-progress":return handlers.onProgress?.(data);
    case "download-result": return handlers.onDownloadResult(data);
    case "downloads-changed": return handlers.onDownloads(data);
    case "tab-hints": return handlers.onTabHints?.(data);
    case "focus-elapsed": return handlers.onFocusElapsed?.(data);
    case "pet-command": return handlers.onPetCommand?.(data);
    case "pet-at": return handlers.onPetAt?.(...data);
    case "reading": return handlers.onReading?.(...data);
    case "page-zoom": return handlers.onPageZoom(...data);
    case "browser-shortcut": return handlers.onShortcut(data);
    case "organizer": return handlers.onOrganizer(data);
    case "copy-tab-link": return handlers.onCopyLink(data);
    case "clear-tab-site": return handlers.onClearSite(data);
    case "saved-page": return handlers.onSavedPage(data);
    case "bookmark-selection": return handlers.onBookmarkSelection(data);
    case "bookmark-tab": return handlers.onBookmark(data);
    case "shared-playback": return handlers.onSharedPlayback?.(data);
    case "popup-blocked": return handlers.onPopupBlocked?.(...data);
    case "tab-open-request": return handlers.onOpenRequest?.(data);
    case "tab-load-state": return handlers.onTabLoading?.(...data);
    case "tab-unresponsive": return handlers.onTabUnresponsive?.(data);
  }
}

// The event and the command reply can arrive in either order. A late reply
// must never rewind the active tab, its space, or the navigation controls.
export function latestSnapshot(current: BrowserState, incoming: BrowserState): BrowserState {
  return incoming.sequence <= current.sequence ? current : incoming;
}

type StateHandler = (state: BrowserState) => void;
let startupListener: ((receive: StateHandler) => UnlistenFn) | undefined;

// Start alongside profile loading. Keep the latest snapshot across the gap
// between reading the initial tabs and React mounting its event handlers.
export async function prepareBrowserState() {
  let pending: BrowserState | undefined;
  let deliver: StateHandler = state => { pending = pending ? latestSnapshot(pending, state) : state; };
  const stop = await listen<BrowserState>("browser-state", ({payload}) => deliver(payload));
  try {
    const snapshot = await getBrowserState();
    const initial = pending ? latestSnapshot(snapshot, pending) : snapshot;
    pending = undefined;
    startupListener = receive => {
      deliver = receive;
      if (pending && pending.iconScope === initial.iconScope) receive(pending);
      pending = undefined;
      return stop;
    };
    return initial;
  } catch (error) {
    stop();
    throw error;
  }
}

async function listenToState(receive: StateHandler) {
  const prepared = startupListener;
  startupListener = undefined;
  if (prepared) return prepared(receive);
  const stop = await listen<BrowserState>("browser-state", ({payload}) => receive(payload));
  void getBrowserState().then(receive).catch(console.error);
  return stop;
}

export async function listenBrowserEvents(current: () => BrowserEventHandlers | null): Promise<UnlistenFn> {
  const results = await Promise.allSettled([
    listenToState(state => current()?.onBrowserState?.(state)),
    listen<ShellAction>("shell-action", ({payload}) => {
      const handlers = current();
      if (handlers) dispatchShellAction(handlers, payload);
    }),
  ]);
  const stop = () => {
    for (const result of results) if (result.status === "fulfilled") result.value();
  };
  const failure = results.find(result => result.status === "rejected");
  if (failure) {
    stop();
    throw failure.reason;
  }
  return stop;
}

export type Playback = [paused:boolean, muted:boolean, elapsed:number, duration:number, seekable:boolean];
export const onPlayback=(update:(state:Playback)=>void)=>listen<Playback>("playback",event=>update(event.payload));
