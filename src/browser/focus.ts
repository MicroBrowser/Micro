import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type FocusSettings = {
  showOnNewTab: boolean;
  minutes: number;
  repeat: boolean;
  detectIdle: boolean;
  shortBreak: number;
  longBreak: number;
  sites: string;
  goalMinutes: number;
  trackTime: boolean;
  retentionDays: number;
};

export type TimeDay = {
  day: number;
  hoursMs: number[];
  focusMs: number;
  opens: Record<string, number>;
  sites: Record<string, number>;
};

export type TimeOverview = { today: number; todayFocusMs: number; days: TimeDay[] };

export const readBrowsingTime = (end: number | null, days: number) =>
  invoke<TimeOverview>("browsing_time", { end, days });
export const configureBrowsingTime = (track: boolean, retention: number) =>
  invoke<void>("configure_browsing_time", { track, retention });

export type FocusSession = {
  phase: "focus" | "break" | "longBreak";
  round: number;
  remainingMs: number;
  durationMs: number;
  blockedSites: string[];
};

export type FocusAction =
  | { kind: "start"; minutes: number; repeat: boolean; detectIdle: boolean; shortBreak: number; longBreak: number; sites: string[] }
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
