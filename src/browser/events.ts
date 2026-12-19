import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { BrowserState, OpenTabPayload, Tab } from "./types";

export type BrowserEventHandlers = {
  onVerticalTabs: (enabled: boolean) => void;
  onBookmark: (tab: Tab) => void;
  onBrowserState?: (state: BrowserState) => void;
  onOpenRequest?: (payload: OpenTabPayload) => void;
  onShortcutNewTab?: () => void;
  onShortcutFocusSearch?: () => void;
  onTabLoading?: (id: number, loading: boolean) => void;
  onShortcutFocusAddress?: () => void;
  onShortcutCloseTab?: (id: number) => void;
  onShortcutFind?: () => void;
  onShortcutReload?: (id: number) => void;
  onShortcutCycleTab?: (backwards: boolean) => void;
};

export async function listenBrowserEvents(handlers: BrowserEventHandlers): Promise<UnlistenFn> {
  const unlistenFns = await Promise.all([
    listen<boolean>("vertical-tabs", ({ payload }) => handlers.onVerticalTabs(payload)),
    listen<Tab>("bookmark-tab", ({ payload }) => handlers.onBookmark(payload)),
    listen<BrowserState>("browser-state", (event) => handlers.onBrowserState?.(event.payload)),
    listen<OpenTabPayload>("tab-open-request", (event) => handlers.onOpenRequest?.(event.payload)),
    listen("shortcut-new-tab", () => handlers.onShortcutNewTab?.()),
    listen("shortcut-focus-search", () => handlers.onShortcutFocusSearch?.()),
    listen<[number, boolean]>("tab-load-state", (event) =>
      handlers.onTabLoading?.(event.payload[0], event.payload[1]),
    ),
    listen("shortcut-focus-address", () => handlers.onShortcutFocusAddress?.()),
    listen<number>("shortcut-close-tab", (event) => handlers.onShortcutCloseTab?.(event.payload)),
    listen("shortcut-find", () => handlers.onShortcutFind?.()),
    listen<number>("shortcut-reload", (event) => handlers.onShortcutReload?.(event.payload)),
    listen<boolean>("shortcut-cycle-tab", (event) => handlers.onShortcutCycleTab?.(event.payload)),
  ]);

  return () => {
    for (const unlisten of unlistenFns) unlisten();
  };
}
