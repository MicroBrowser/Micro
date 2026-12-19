import { invoke } from "@tauri-apps/api/core";
import type { BrowserState } from "./types";

export async function getBrowserState(): Promise<BrowserState> {
  return invoke("get_browser_state");
}

export async function createTab(): Promise<BrowserState> {
  return invoke("create_tab");
}

export async function closeTab(id: number): Promise<BrowserState> {
  return invoke("close_tab", { id });
}

export async function activateTab(id: number): Promise<BrowserState> {
  return invoke("activate_tab", { id });
}

export async function reorderTab(sourceId: number, targetId: number): Promise<BrowserState> {
  return invoke("reorder_tab", { sourceId, targetId });
}

export async function splitTabs(firstId: number, secondId: number): Promise<BrowserState> {
  return invoke("split_tabs", { firstId, secondId });
}

export async function unsplitTabs(): Promise<BrowserState> {
  return invoke("unsplit_tabs");
}

export async function reverseSplit(): Promise<BrowserState> {
  return invoke("reverse_split");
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

export async function setWebviewBackground(dark: boolean): Promise<void> {
  await invoke("set_webview_background", { dark });
}

export async function setSearchOpen(open: boolean): Promise<void> {
  await invoke("set_search_open", { open });
}

export async function setInsets(left: number, top: number, overlay: number, controls: boolean): Promise<void> {
  await invoke("set_insets", { left, top, overlay, controls });
}

export async function reloadPage(id: number): Promise<void> {
  await invoke("reload_page", { id });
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
