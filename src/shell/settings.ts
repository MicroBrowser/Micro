import { flushShell, shellStorage, shellStorageKey, writeShell } from "../browser/profiles";
import {readNight} from "../browser/night";
import {readLanguage,validHome} from "../browser/languages";
import { readProvider, readSites } from "../browser/search";
import { loadShortcuts, zoomLevels } from "../browser/shortcuts";
import type { BrowserSettings, SearchEngine, Theme } from "../browser/types";
import { toolbarActions, petSizes, petNames, selectedPets, browserFonts, DEFAULT_SETTINGS, SEARCH_URLS } from "../browser/types";

export { DEFAULT_SETTINGS, SEARCH_URLS };

const SETTINGS_KEY = "micro-settings";
const LEGACY_SETTINGS_KEY = "mordo-settings";

function readSiteDarkening(raw: unknown): BrowserSettings["siteDarkening"] {
  const sites: BrowserSettings["siteDarkening"] = {};
  if (!raw || typeof raw !== "object") return sites;
  for (const [origin, mode] of Object.entries(raw)) {
    if (mode !== "site" && mode !== "force") continue;
    try {
      const url = new URL(origin);
      if (/^https?:$/.test(url.protocol) && url.origin === origin) sites[origin] = mode;
    } catch { /* Ignore malformed entries from imported settings. */ }
  }
  return sites;
}

// The shell and the native page use the same column, including both gutters.
export function sidebarLayout(settings: BrowserSettings, narrow: boolean, showFull: boolean) {
  const vertical = settings.tabLayout !== "horizontal";
  const collapsed = vertical && !showFull && (narrow || settings.tabLayout === "compact");
  const iconRail = collapsed && settings.sidebarCollapse === "icons";
  const sidebarHidden = collapsed && !iconRail;
  const cardWidth = iconRail ? 48 : narrow ? 176 : settings.sidebarWidth;
  const sidebarWidth = !vertical ? 0 : sidebarHidden ? 8 : cardWidth + 16;
  return {vertical, collapsed, iconRail, sidebarHidden, sidebarWidth};
}

function storedBreak(value: number | undefined, max: number, fallback: number) {
  return value && Number.isInteger(value) && value >= 1 && value <= max ? value : fallback;
}

export function loadSettings(): BrowserSettings {
  try {
    const raw = shellStorage()?.data.settings ?? localStorage.getItem(SETTINGS_KEY) ?? localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return DEFAULT_SETTINGS;
    const profile = shellStorage();
    if (profile) {
      try {
        const pending = JSON.parse(localStorage.getItem(shellStorageKey("micro-pending-appearance", profile.id)) ?? "null");
        if (pending) {
          parsed.theme = pending.theme ?? parsed.theme;
          parsed.glass = pending.glass ?? parsed.glass;
        }
      } catch { /* The profile remains authoritative when storage is unavailable. */ }
    }
    // Earlier versions persisted both defaults automatically on every launch.
    const oldTexture = !parsed.textureVersion && parsed.edgeTexture==="bold" && parsed.edgeStrength===65;
    const themes: Theme[] = ["light", "dark", "system"];
    return {
      companion: {
        enabled: parsed.companion?.enabled !== false,
        voice: parsed.companion?.voice !== false,
        history: parsed.companion?.history !== false,
        recommend: parsed.companion?.recommend !== false,
        excluded: Array.isArray(parsed.companion?.excluded)
          ? parsed.companion.excluded.filter((s:unknown)=>typeof s==="string").slice(0,129) : [],
      },
      pet: {
        enabled: parsed.pet?.enabled === true,
        desktop: parsed.pet?.desktop === true && parsed.pet?.enabled === true,
        character: petNames.includes(parsed.pet?.character) ? parsed.pet.character : DEFAULT_SETTINGS.pet.character,
        ...(Array.isArray(parsed.pet?.companions) && {companions:selectedPets({
          character:petNames.includes(parsed.pet.character)?parsed.pet.character:DEFAULT_SETTINGS.pet.character,
          companions:parsed.pet.companions,
        }).slice(1)}),
        nickname: typeof parsed.pet?.nickname === "string" ? parsed.pet.nickname.slice(0,32) : "",
        size: petSizes.includes(parsed.pet?.size) ? parsed.pet.size : DEFAULT_SETTINGS.pet.size,
        motion: parsed.pet?.motion !== false,
        follow: parsed.pet?.follow === true,
        fullBody: {...DEFAULT_SETTINGS.pet.fullBody, ...Object.fromEntries(petNames
          .filter(name => typeof parsed.pet?.fullBody?.[name] === "boolean")
          .map(name => [name, parsed.pet.fullBody[name]]))},
      },
      focus: {
        showOnNewTab: parsed.focus?.showOnNewTab !== false,
        minutes: Number.isInteger(parsed.focus?.minutes) && parsed.focus.minutes>=5 && parsed.focus.minutes<=90 ? parsed.focus.minutes : 25,
        repeat: parsed.focus?.repeat === true,
        detectIdle: parsed.focus?.detectIdle === true,
        shortBreak: storedBreak(parsed.focus?.shortBreak, 30, 5),
        longBreak: Math.max(storedBreak(parsed.focus?.shortBreak, 30, 5), storedBreak(parsed.focus?.longBreak, 60, 15)),
        sites: typeof parsed.focus?.sites === "string" ? parsed.focus.sites : "",
        goalMinutes: Number.isInteger(parsed.focus?.goalMinutes) && parsed.focus.goalMinutes>=15 && parsed.focus.goalMinutes<=1440 ? parsed.focus.goalMinutes : 120,
        trackTime: parsed.focus?.trackTime !== false,
        retentionDays: [30, 90, 365].includes(parsed.focus?.retentionDays) ? parsed.focus.retentionDays : 90,
      },
      showBlockedCount: parsed.showBlockedCount !== false,
      notesView: parsed.notesView === "right" || parsed.notesView === "preview" || parsed.notesView === "full" ? parsed.notesView : "side",
      notesEnabled: parsed.notesEnabled !== false,
      timeEnabled: parsed.timeEnabled !== false,
      tasksEnabled: parsed.tasksEnabled !== false,
      showDueToday: parsed.showDueToday !== false,
      tabLayout: parsed.tabLayout === "horizontal" || parsed.tabLayout === "compact"
        ? parsed.tabLayout : DEFAULT_SETTINGS.tabLayout,
      sleep: {
        enabled: parsed.sleep?.enabled !== false,
        minutes: [1,5,15,30,60,120].includes(parsed.sleep?.minutes) ? parsed.sleep.minutes : 30,
        preference: ["speed","memory"].includes(parsed.sleep?.preference) ? parsed.sleep.preference : "balanced",
        exceptions: Array.isArray(parsed.sleep?.exceptions) ? parsed.sleep.exceptions.filter((s:unknown) => typeof s==="string") : [],
      },
      night:readNight(parsed.night),askQuit:parsed.askQuit===true,askMany:parsed.askMany!==false,
      askLast:parsed.askLast!==false,askGroup:parsed.askGroup!==false,
      startup: parsed.startup === "new" ? "new" : "restore",
      font: parsed.font==="MicroImported" || browserFonts.includes(parsed.font) ? parsed.font : "system-ui",
      fontSize: [12,13,14,15,16,17,18].includes(parsed.fontSize) ? parsed.fontSize : 14,
      edgeTexture: !oldTexture && (parsed.edgeTexture==="off"||parsed.edgeTexture==="bold")?parsed.edgeTexture:DEFAULT_SETTINGS.edgeTexture,
      edgeStrength: !oldTexture && Number.isInteger(parsed.edgeStrength)?Math.max(10,Math.min(100,parsed.edgeStrength)):DEFAULT_SETTINGS.edgeStrength,
      greetingName: typeof parsed.greetingName === "string" ? parsed.greetingName.trim().slice(0,60) : "",
      greeting: typeof parsed.greeting==="boolean" ? parsed.greeting : DEFAULT_SETTINGS.greeting,
      showTime: parsed.showTime!==false && parsed.clock!=="off",
      clock: ["12","24"].includes(parsed.clock) ? parsed.clock : "system",
      clockStyle: parsed.clockStyle === "classic" ? "classic" : "modern",
      showDate: parsed.showDate !== false,
      provider:readProvider(parsed.provider),
      searchSites: readSites(parsed.searchSites),
      searchAliases: { ...DEFAULT_SETTINGS.searchAliases, ...parsed.searchAliases },
      shortcuts: loadShortcuts(parsed.shortcuts, parsed.shortcutVersion !== 2),
      zoom: zoomLevels.includes(parsed.zoom) ? parsed.zoom : 100,
      strictTracking:parsed.strictTracking===true,
      autoFloat:parsed.autoFloat!==false,
      sharePlaying:parsed.sharePlaying===true,
      cleanupHours:Number.isInteger(parsed.cleanupHours)&&parsed.cleanupHours>=1&&parsed.cleanupHours<=8760?parsed.cleanupHours:0,
      suggestCleanup:parsed.suggestCleanup===true,
      darkenPages:parsed.darkenPages===true,
      siteDarkening:readSiteDarkening(parsed.siteDarkening),
      sidebarBookmarks:parsed.sidebarBookmarks===true,
      bookmarkBar: parsed.bookmarkBar === true,
      siteIcons: (parsed.nativeIcons ?? parsed.siteIcons) !== false,
      letterIcons: (parsed.nativeIcons ?? parsed.siteIcons) !== false && parsed.letterIcons === true,
      showFavorites: parsed.showFavorites === true,
      showSplitTabs: parsed.showSplitTabs === true,
      toolbar:Array.isArray(parsed.toolbar) ? Array.from(new Set<BrowserSettings["toolbar"][number]>(
        parsed.toolbar.filter((id:unknown)=>toolbarActions.some(key=>key===id)))) : [...DEFAULT_SETTINGS.toolbar],
      autocomplete:parsed.autocomplete!==false,
      showAddButton: parsed.showAddButton !== false,
      sidebarRight: parsed.sidebarRight === true,
      sidebarCollapse: parsed.sidebarCollapse === "icons" ? "icons" : "hidden",
      glass: parsed.glass === "frosted" || parsed.glass === "liquid" ? parsed.glass : "off",
      sidebarMedia: parsed.sidebarMedia !== false,
      readingProgress: parsed.readingProgress !== false,
      tabNumbers: parsed.tabNumbers !== false,
      sidebarWidth: Number.isInteger(parsed.sidebarWidth)
        ? Math.min(360, Math.max(176, parsed.sidebarWidth)) : DEFAULT_SETTINGS.sidebarWidth,
      searchEngine:
        parsed.searchEngine in SEARCH_URLS
          ? (parsed.searchEngine as SearchEngine)
          : DEFAULT_SETTINGS.searchEngine,
      blockNotifications:parsed.blockNotifications===true,
      downloadAlerts:parsed.downloadAlerts!==false,
      bookmarkAlerts:parsed.bookmarkAlerts!==false,
      smartTabs:parsed.smartTabs===true,
      pinBadges:parsed.pinBadges!==false,
      privacyFeedback:parsed.privacyFeedback!==false,
      palette:typeof parsed.palette==="string" && /^#[a-f0-9]{6}$/i.test(parsed.palette) ? parsed.palette : null,
      language: readLanguage(parsed.language),
      homePage: typeof parsed.homePage==="string" ? validHome(parsed.homePage) ?? "" : "",
      theme: themes.includes(parsed.theme) ? (parsed.theme as Theme) : DEFAULT_SETTINGS.theme,
      focusAddressOnNewTab:
        typeof parsed.focusAddressOnNewTab === "boolean"
          ? parsed.focusAddressOnNewTab
          : DEFAULT_SETTINGS.focusAddressOnNewTab,
      openLinksInNewTab:
        typeof parsed.openLinksInNewTab === "boolean"
          ? parsed.openLinksInNewTab
          : DEFAULT_SETTINGS.openLinksInNewTab,
      wallpaperMode: parsed.wallpaperMode === "color" || parsed.wallpaperMode === "image" || parsed.wallpaperMode === "theme"
        ? parsed.wallpaperMode : DEFAULT_SETTINGS.wallpaperMode,
      wallpaperPreset: DEFAULT_SETTINGS.wallpaperPreset,
      wallpaperColor: /^#[0-9a-f]{6}$/i.test(parsed.wallpaperColor)
        ? parsed.wallpaperColor
        : DEFAULT_SETTINGS.wallpaperColor,
      wallpaperImage:
        typeof parsed.wallpaperImage === "string" && parsed.wallpaperImage.startsWith("data:image/")
          ? parsed.wallpaperImage
          : DEFAULT_SETTINGS.wallpaperImage,
      bookmarks: Array.isArray(parsed.bookmarks)
        ? parsed.bookmarks.filter((item: unknown) =>
            item && typeof item === "object" &&
            typeof (item as { title?: unknown }).title === "string" &&
            typeof (item as { url?: unknown }).url === "string" &&
            /^https?:\/\//.test((item as { url: string }).url),
          )
        : DEFAULT_SETTINGS.bookmarks,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function serializeSettings(settings: BrowserSettings): string {
  return JSON.stringify({...settings,wallpaperVersion:2,shortcutVersion:2,textureVersion:2,nativeIcons:settings.siteIcons});
}

export function saveSettings(settings: BrowserSettings, storage = shellStorage()): void {
  const serialized = serializeSettings(settings);
  if (!storage) {
    localStorage.setItem(SETTINGS_KEY, serialized);
    return;
  }
  if (storage !== shellStorage()) return;
  // Keep the last choice across a close while the native profile write is queued.
  const key = shellStorageKey("micro-pending-appearance", storage.id);
  const appearance = JSON.stringify({theme:settings.theme, glass:settings.glass});
  try {
    const previous = JSON.parse(storage.data.settings);
    if (previous.theme !== settings.theme || previous.glass !== settings.glass)
      localStorage.setItem(key, appearance);
  } catch { /* Native saving works independently of WebView storage. */ }
  writeShell(storage, "settings", serialized);
  void flushShell().then(() => {
    if (localStorage.getItem(key) === appearance) localStorage.removeItem(key);
  }).catch(() => { /* Keep the choice for recovery on the next launch. */ });
}
