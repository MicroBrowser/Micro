import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type FocusSettings = {
  showOnNewTab: boolean;
  minutes: number;
  repeat: boolean;
  sites: string;
};

export type FocusSession = {
  phase: "focus" | "break" | "longBreak";
  round: number;
  remainingMs: number;
  blockedSites: string[];
};

export type FocusAction =
  | { kind: "start"; minutes: number; repeat: boolean; sites: string[] }
  | { kind: "skipBreak" }
  | { kind: "stop" };

export const getFocus = () => invoke<FocusSession | null>("focus_status");
export const changeFocus = (action: FocusAction) => invoke<void>("change_focus", { action });
export const onFocusChanged = (handler: (value: FocusSession | null) => void) =>
  listen<FocusSession | null>("focus-changed", ({ payload }) => handler(payload));
export const onFocusBlocked = (handler: () => void) => listen("focus-blocked", handler);

export function matchesFocusSite(url: string, session: FocusSession | null) {
  if (!session?.blockedSites.length || !URL.canParse(url)) return false;
  const { hostname, protocol } = new URL(url);
  if (protocol !== "http:" && protocol !== "https:") return false;
  const host = hostname.replace(/\.$/, "");
  return session.blockedSites.some(site => host === site || host.endsWith("." + site));
}
