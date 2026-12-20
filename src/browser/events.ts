import type { Action } from "./shortcuts";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { BrowserState, OpenTabPayload, Tab } from "./types";

export type BrowserEventHandlers = {
  onDownloads: (value: import("./api").Downloads) => void;
  onShortcut: (action: Action) => void;
  onVerticalTabs: (enabled: boolean) => void;
  onOrganizer: (value:["group"|"move",number[]])=>void;
  onBar: (state:[boolean,boolean])=>void;
  onSavedPage: (url:string)=>void;
  onBookmark: (tab: Tab) => void;
  onBrowserState?: (state: BrowserState) => void;
  onOpenRequest?: (payload: OpenTabPayload) => void;
  onTabLoading?: (id: number, loading: boolean) => void;
};

export async function listenBrowserEvents(handlers: BrowserEventHandlers): Promise<UnlistenFn> {
  const unlistenFns = await Promise.all([
    listen<import("./api").Downloads>("downloads-changed", ({payload})=>handlers.onDownloads(payload)),
    listen<Action>("browser-shortcut", ({ payload }) => handlers.onShortcut(payload)),
    listen<boolean>("vertical-tabs", ({ payload }) => handlers.onVerticalTabs(payload)),
    listen<["group"|"move",number[]]>("organizer",({payload})=>handlers.onOrganizer(payload)),
    listen<[boolean,boolean]>("bookmark-bar",({payload})=>handlers.onBar(payload)),
    listen<string>("saved-page",({payload})=>handlers.onSavedPage(payload)),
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
