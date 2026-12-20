import type { Action } from "./shortcuts";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { BrowserState, OpenTabPayload, Tab } from "./types";

export type BrowserEventHandlers = {
  onPreview:(url:string|null)=>void;
  onLocation:(url:string)=>void;
  onReturnVideo:()=>void;
  onFloating:(id:number)=>void;
  onIcon:(icon:[string,string,boolean])=>void;
  onPrivateLink:(url:string)=>void;
  onLink:(url:string)=>void;

  onDownloadResult:(result:[string,boolean])=>void;
  onDownloads: (value: import("./api").Downloads) => void;
  onShortcut: (action: Action) => void;
  onVerticalTabs: (enabled: boolean) => void;
  onOrganizer: (value:["group",number[]])=>void;
  onBar: (state:[boolean,boolean])=>void;
  onSavedPage: (url:string)=>void;
  onBookmarkSelection: (tabs: Tab[]) => void;
  onBookmark: (tab: Tab) => void;
  onBrowserState?: (state: BrowserState) => void;
  onOpenRequest?: (payload: OpenTabPayload) => void;
  onTabLoading?: (id: number, loading: boolean) => void;
};

export async function listenBrowserEvents(handlers: BrowserEventHandlers): Promise<UnlistenFn> {
  const unlistenFns = await Promise.all([
    listen<string>("peek-request",({payload})=>handlers.onPreview(payload)),
    listen("peek-dismiss",()=>handlers.onPreview(null)),
    listen<string>("peek-location",({payload})=>handlers.onLocation(payload)),
    listen("return-video",handlers.onReturnVideo),
    listen<number>("floating-tab",({payload})=>handlers.onFloating(payload)),
    listen<[string,string,boolean]>("page-icon",({payload})=>handlers.onIcon(payload)),
    listen<string>("private-link",({payload})=>handlers.onPrivateLink(payload)),
    listen<string>("link-tab",({payload})=>handlers.onLink(payload)),
    listen<string>("link-copy",({payload})=>navigator.clipboard.writeText(payload).catch(console.error)),

    listen<[string,boolean]>("download-result",({payload})=>handlers.onDownloadResult(payload)),
    listen<import("./api").Downloads>("downloads-changed", ({payload})=>handlers.onDownloads(payload)),
    listen<Action>("browser-shortcut", ({ payload }) => handlers.onShortcut(payload)),
    listen<boolean>("vertical-tabs", ({ payload }) => handlers.onVerticalTabs(payload)),
    listen<["group",number[]]>("organizer",({payload})=>handlers.onOrganizer(payload)),
    listen<[boolean,boolean]>("bookmark-bar",({payload})=>handlers.onBar(payload)),
    listen<string>("saved-page",({payload})=>handlers.onSavedPage(payload)),
    listen<Tab[]>("bookmark-selection",({payload})=>handlers.onBookmarkSelection(payload)),
    listen<Tab>("bookmark-tab", ({ payload }) => handlers.onBookmark(payload)),
    listen<BrowserState>("browser-state", (event) => handlers.onBrowserState?.(event.payload)),
    listen<OpenTabPayload>("tab-open-request", (event) => handlers.onOpenRequest?.(event.payload)),
    listen<[number, boolean]>("tab-load-state", (event) =>
      handlers.onTabLoading?.(event.payload[0], event.payload[1]),
    ),
  ]);

  return () => {
    for (const unlisten of unlistenFns) unlisten();
  };
}

export type Playback = [paused:boolean, muted:boolean, elapsed:number, duration:number, seekable:boolean];
export const onPlayback=(update:(state:Playback)=>void)=>listen<Playback>("playback",event=>update(event.payload));
