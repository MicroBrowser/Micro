import { invoke } from "@tauri-apps/api/core";
import type { BrowserState, Tab } from "./types";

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

export async function navigate(id: number, url: string, dark: boolean): Promise<BrowserState> {
  return invoke("navigate", { id, url, dark });
}

export async function openUrl(url: string, dark: boolean, newTab: boolean): Promise<BrowserState> {
  return invoke("open_url", { url, dark, newTab });
}

export async function setWebviewBackground(dark: boolean): Promise<void> {
  await invoke("set_webview_background", { dark });
}

export async function hideWebviews(): Promise<void> {
  await invoke("hide_webviews");
}

export async function reloadPage(id: number): Promise<void> {
  await invoke("reload_page", { id });
}

export async function webviewHistory(id: number, delta: -1 | 1): Promise<void> {
  await invoke("webview_history", { id, delta });
}

// Legacy wrappers kept until the shell switches to engine-owned tab state.
export async function loadPage(id: number, url: string, dark: boolean): Promise<void> {
  await invoke("load_page", { id, url, dark });
}

export async function closeWebview(id: number): Promise<void> {
  await invoke("close_webview", { id });
}

/** Helper to create a local tab record (engine owns webviews; shell owns tab list for now). */
export function createTabRecord(id: number, url = "", title = "New Tab"): Tab {
  return { id, title, url };
}
