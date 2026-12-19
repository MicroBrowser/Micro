import { defaults, type Shortcuts } from "./shortcuts";
export type Tab = {
  id: number;
  title: string;
  url: string;
};

export type BrowserState = {
  tabs: Tab[];
  activeId: number;
  split: {
    firstId: number;
    secondId: number;
    ratio: number;
    orientation: "sideBySide" | "stacked";
  } | null;
};

export type SearchEngine = "duckduckgo" | "google" | "bing" | "brave" | "startpage";
export type Theme = "light" | "dark" | "system";
export type WallpaperMode = "color" | "image" | "landscape";

export type BrowserSettings = {
  tabLayout: "horizontal" | "expanded" | "compact";
  sidebarWidth: number;
  shortcuts: Shortcuts;
  zoom: number;
  showBookmarks: boolean;
  siteIcons: boolean;
  showFavorites: boolean;
  searchEngine: SearchEngine;
  theme: Theme;
  focusAddressOnNewTab: boolean;
  openLinksInNewTab: boolean;
  wallpaperMode: WallpaperMode;
  wallpaperColor: string;
  wallpaperImage: string;
  bookmarks: Bookmark[];
};

export type Bookmark = { title: string; url: string };

export const DEFAULT_SETTINGS: BrowserSettings = {
  tabLayout: "expanded",
  sidebarWidth: 224,
  shortcuts: defaults,
  zoom: 100,
  showBookmarks: true,
  siteIcons: true,
  showFavorites: true,
  searchEngine: "duckduckgo",
  theme: "system",
  focusAddressOnNewTab: true,
  openLinksInNewTab: true,
  wallpaperMode: "landscape",
  wallpaperColor: "#111113",
  wallpaperImage: "",
  bookmarks: [],
};

export const SEARCH_URLS: Record<SearchEngine, string> = {
  duckduckgo: "https://duckduckgo.com/?q=",
  google: "https://www.google.com/search?q=",
  bing: "https://www.bing.com/search?q=",
  brave: "https://search.brave.com/search?q=",
  startpage: "https://www.startpage.com/sp/search?query=",
};

export const SEARCH_LABELS: Record<SearchEngine, string> = {
  duckduckgo: "DuckDuckGo",
  google: "Google",
  bing: "Bing",
  brave: "Brave Search",
  startpage: "Startpage",
};

export type OpenTabPayload = { url: string };

export const ENGINE = {
  CHROME_HEIGHT: 108,
} as const;
