import { invoke } from "@tauri-apps/api/core";
import type { Tab } from "./types";

export async function loadPage(id: number, url: string, dark: boolean): Promise<void> {
  await invoke("load_page", { id, url, dark });
}

export async function setWebviewBackground(dark: boolean): Promise<void> {
  await invoke("set_webview_background", { dark });
}

export async function activateTab(id: number): Promise<void> {
  await invoke("activate_tab", { id });
}

export async function hideWebviews(): Promise<void> {
  await invoke("hide_webviews");
}

export async function closeWebview(id: number): Promise<void> {
  await invoke("close_webview", { id });
}

export async function reloadPage(id: number): Promise<void> {
  await invoke("reload_page", { id });
}

export async function webviewHistory(id: number, delta: -1 | 1): Promise<void> {
  await invoke("webview_history", { id, delta });
}

/** Helper to create a local tab record (engine owns webviews; shell owns tab list for now). */
export function createTabRecord(id: number, url = "", title = "New Tab"): Tab {
  return { id, title, url };
}
