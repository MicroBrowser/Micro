import type { Action } from "./shortcuts";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { BrowserState, OpenTabPayload, Tab } from "./types";

export type BrowserEventHandlers = {
  onShortcut: (action: Action) => void;
  onVerticalTabs: (enabled: boolean) => void;
  onBookmark: (tab: Tab) => void;
  onBrowserState?: (state: BrowserState) => void;
  onOpenRequest?: (payload: OpenTabPayload) => void;
  onTabLoading?: (id: number, loading: boolean) => void;
};

export async function listenBrowserEvents(handlers: BrowserEventHandlers): Promise<UnlistenFn> {
  const unlistenFns = await Promise.all([
    listen<Action>("browser-shortcut", ({ payload }) => handlers.onShortcut(payload)),
    listen<boolean>("vertical-tabs", ({ payload }) => handlers.onVerticalTabs(payload)),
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
