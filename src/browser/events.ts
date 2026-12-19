import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { BrowserState, NavigatedPayload, OpenTabPayload, TitlePayload } from "./types";

export type BrowserEventHandlers = {
  onBrowserState?: (state: BrowserState) => void;
  onNavigated?: (payload: NavigatedPayload) => void;
  onTitle?: (payload: TitlePayload) => void;
  onOpenRequest?: (payload: OpenTabPayload) => void;
  onShortcutNewTab?: () => void;
  onShortcutFocusSearch?: () => void;
};

export async function listenBrowserEvents(handlers: BrowserEventHandlers): Promise<UnlistenFn> {
  const unlistenFns = await Promise.all([
    listen<BrowserState>("browser-state", (event) => handlers.onBrowserState?.(event.payload)),
    listen<NavigatedPayload>("tab-navigated", (event) => handlers.onNavigated?.(event.payload)),
    listen<TitlePayload>("tab-title", (event) => handlers.onTitle?.(event.payload)),
    listen<OpenTabPayload>("tab-open-request", (event) => handlers.onOpenRequest?.(event.payload)),
    listen("shortcut-new-tab", () => handlers.onShortcutNewTab?.()),
    listen("shortcut-focus-search", () => handlers.onShortcutFocusSearch?.()),
  ]);

  return () => {
    for (const unlisten of unlistenFns) unlisten();
  };
}
