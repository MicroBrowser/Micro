import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  activateTab,
  closeTab,
  createTab,
  getBrowserState,
  navigate as navigateEngine,
  openUrl,
  reloadPage,
  reorderTab,
  showSplitMenu,
  setWebviewBackground,
  setInsets,
  setSearchOpen,
  webviewHistory,
  stopPage,
  findInPage,
} from "../browser/api";
import { listenBrowserEvents } from "../browser/events";
import { ENGINE } from "../browser/types";
import { resolveInput } from "../browser/url";
import type { BrowserSettings, BrowserState, Tab } from "../browser/types";
import { loadSettings, saveSettings } from "./settings";

const INITIAL_STATE: BrowserState = {
  tabs: [{ id: 1, title: "New Tab", url: "" }],
  activeId: 1,
  split: null,
};

export function initialResolvedTheme(theme: BrowserSettings["theme"]): "light" | "dark" {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return theme;
}

// Keep a short grace period when crossing the boundary of a native page.
function useEdgeReveal() {
  const [shown, setShown] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => cancel, []);
  function reveal() {
    cancel();
    setShown(true);
  }
  function dismiss() {
    cancel();
    timer.current = window.setTimeout(() => setShown(false), 240);
  }
  return { shown, onPointerEnter: reveal, onPointerLeave: dismiss, onPointerDown: reveal };
}

export function useBrowser() {
  const addressRef = useRef<HTMLInputElement>(null);
  const [browserState, setBrowserState] = useState<BrowserState>(INITIAL_STATE);
  const latest = useRef(browserState);
  useLayoutEffect(() => { latest.current = browserState; }, [browserState]);
  const [address, setAddress] = useState("");
  const [settings, setSettings] = useState<BrowserSettings>(loadSettings);
  const [narrow, setNarrow] = useState(() => window.matchMedia("(max-width: 720px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 720px)");
    const update = () => setNarrow(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const vertical = settings.tabLayout !== "horizontal";
  const autoHide = vertical && (narrow || settings.tabLayout === "compact");
  const sidebar = useEdgeReveal();
  const caption = useEdgeReveal();
  const sidebarHidden = autoHide && !sidebar.shown;
  const cardRef = useRef<HTMLDivElement>(null);
  const nativeOverlay = navigator.userAgent.includes("Windows");
  const sidebarWidth = !vertical ? 0 : autoHide && (nativeOverlay || sidebarHidden) ? 6 : settings.sidebarWidth + 6;
  const [editing, setEditing] = useState(false);
  const homeRef = useRef<HTMLInputElement>(null);

  const [loadingTabs, setLoadingTabs] = useState<Record<number, boolean>>({});
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const findRef = useRef<HTMLInputElement>(null);
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">(() =>
    initialResolvedTheme(settings.theme),
  );

  const tabs = browserState.tabs;
  const activeId = browserState.activeId;
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const settingsOpen = active.url === "micro://settings";
  const searchOpen = editing && vertical && Boolean(active.url);
  const headerHeight = !vertical ? ENGINE.CHROME_HEIGHT : findOpen || (!nativeOverlay && caption.shown) ? 40 : 6;
  useLayoutEffect(() => {
    const card = cardRef.current;
    let frame = 0;
    let previous = -1;
    const sync = () => {
      const right = autoHide && nativeOverlay && card
        ? Math.max(0, Math.round(card.getBoundingClientRect().right)) : 0;
      if (right !== previous) {
        previous = right;
        setInsets(sidebarWidth, headerHeight, right, vertical && caption.shown).catch(console.error);
      }
      // Only track the card while its CSS transition is actually running.
      if (autoHide && nativeOverlay && card?.getAnimations().some((a) => a.playState === "running")) {
        frame = requestAnimationFrame(sync);
      }
    };
    sync();
    return () => cancelAnimationFrame(frame);
  }, [sidebarWidth, headerHeight, autoHide, nativeOverlay, sidebarHidden, vertical, caption.shown, settings.sidebarWidth]);

  useLayoutEffect(() => {
    if (!searchOpen) return;
    setSearchOpen(true).catch(console.error);
    return () => { setSearchOpen(false).catch(console.error); };
  }, [searchOpen]);

  const dark = resolvedTheme === "dark";
  const openLinksInNewTab = settings.openLinksInNewTab;
  const focusOnNewTab = settings.focusAddressOnNewTab;

  const applyState = useCallback((state: BrowserState) => setBrowserState(state), []);

  useEffect(() => {
    getBrowserState()
      .then((state) => {
        applyState(state);
      })
      .catch(console.error);
  }, [applyState]);

  useEffect(() => saveSettings(settings), [settings]);

  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const resolved =
        settings.theme === "system"
          ? media.matches
            ? "dark"
            : "light"
          : settings.theme;
      setResolvedTheme(resolved);
      document.documentElement.classList.toggle("dark", resolved === "dark");
      document.documentElement.style.colorScheme = resolved;
    };
    apply();
    if (settings.theme === "system") {
      media.addEventListener("change", apply);
      return () => media.removeEventListener("change", apply);
    }
  }, [settings.theme]);

  useEffect(() => {
    setWebviewBackground(dark).catch(console.error);
  }, [dark]);

  const focusSearch = useCallback(() => {
    setFindOpen(false);
    const state = latest.current;
    const url = state.tabs.find((tab) => tab.id === state.activeId)?.url ?? "";
    setEditing(vertical && !!url);
    requestAnimationFrame(() => {
      const input = vertical && !url ? homeRef.current : addressRef.current;
      input?.focus();
      input?.select();
    });
  }, [vertical]);

  const dismissSearch = useCallback(() => {
    setEditing(false);
    setAddress(active.url);
  }, [active.url]);

  const addTab = useCallback(() => {
    createTab().then(applyState).catch(console.error);
  }, [applyState]);

  const selectTab = useCallback(
    (id: number) => {
      activateTab(id).then((state) => {
        setBrowserState(state);
        setAddress(state.tabs.find((tab) => tab.id === state.activeId)?.url ?? "");
      }).catch(console.error);
    },
    [applyState],
  );

  const reorderTabs = useCallback(
    (sourceId: number, targetId: number) => {
      reorderTab(sourceId, targetId).then(applyState).catch(console.error);
    },
    [applyState],
  );

  const openSplitMenu = useCallback((x: number, y: number, selectedIds: number[], targetId = latest.current.activeId) => {
    const url = latest.current.tabs.find((tab) => tab.id === targetId)?.url;
    const saved = settings.bookmarks.some((item) => item.url === url);
    showSplitMenu(x, y, selectedIds, targetId, vertical, saved).catch(console.error);
  }, [settings.bookmarks, vertical]);

  const openSettings = useCallback(() => {
    openUrl("micro://settings", dark, true).then(applyState).catch(console.error);
  }, [dark, applyState]);

  const closeTabAt = useCallback(
    (id: number) => {
      closeTab(id).then(applyState).catch(console.error);
    },
    [applyState],
  );

  const navigate = useCallback(
    (raw: string) => {
      const input = raw.trim();
      if (!input) return;
      setEditing(false);
      const url = resolveInput(input, settings.searchEngine);
      navigateEngine(activeId, url, dark).then(applyState).catch(console.error);
    },
    [activeId, applyState, dark, settings.searchEngine],
  );

  const goHistory = useCallback(
    (delta: -1 | 1) => {
      if (!active.url) return;
      webviewHistory(activeId, delta).catch(console.error);
    },
    [active.url, activeId],
  );

  const reload = useCallback(() => {
    if (!active.url) return;
    reloadPage(activeId).catch(console.error);
  }, [active.url, activeId]);

  const loading = Boolean(loadingTabs[activeId]);
  const stopLoading = useCallback(() => stopPage(activeId).catch(console.error), [activeId]);
  const openFind = useCallback(() => {
    const state = latest.current;
    const url = state.tabs.find((tab) => tab.id === state.activeId)?.url;
    if (!url || url === "micro://settings") return;
    setEditing(false);
    setFindOpen(true);
    requestAnimationFrame(() => findRef.current?.focus());
  }, []);
  const closeFind = useCallback(() => {
    setFindOpen(false);
    setFindQuery("");
    findInPage(activeId, "").catch(console.error);
    addressRef.current?.focus();
  }, [activeId]);
  const searchPage = useCallback((query: string, backwards = false) => {
    setFindQuery(query);
    findInPage(activeId, query, backwards).catch(console.error);
  }, [activeId]);
  const bookmarkTab = useCallback(({url, title}: Tab) => {
    if (!/^https?:\/\//.test(url)) return;
    setSettings((current) => ({
      ...current,
      bookmarks: current.bookmarks.some((item) => item.url === url)
        ? current.bookmarks.filter((item) => item.url !== url)
        : [...current.bookmarks, { url, title: title || new URL(url).hostname }],
    }));
  }, []);
  const toggleBookmark = () => bookmarkTab(active);
  const openBookmark = useCallback((url: string) => {
    navigateEngine(activeId, url, dark).then(applyState).catch(console.error);
  }, [activeId, applyState, dark]);

  useEffect(() => {
    setEditing(false);
    setFindOpen(false);
    setFindQuery("");
  }, [activeId, vertical]);

  useEffect(() => setAddress(active.url), [activeId, active.url]);

  useEffect(() => {
    if (active.url || !focusOnNewTab || settingsOpen) return;
    const frame = requestAnimationFrame(focusSearch);
    return () => cancelAnimationFrame(frame);
  }, [activeId, active.url, focusSearch, focusOnNewTab, settingsOpen]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey) {
        const key = event.key.toLowerCase();
        if (key === "n" || key === "t") { event.preventDefault(); addTab(); return; }
        if (key === "l") { event.preventDefault(); focusSearch(); return; }
        if (key === "f") { event.preventDefault(); openFind(); return; }
        if (key === "w") { event.preventDefault(); closeTabAt(activeId); return; }
        if (key === "r") { event.preventDefault(); reload(); return; }
        if (event.key === "Tab") {
          event.preventDefault();
          const index = tabs.findIndex((tab) => tab.id === activeId);
          const direction = event.shiftKey ? -1 : 1;
          const next = tabs[(index + direction + tabs.length) % tabs.length];
          if (next) selectTab(next.id);
          return;
        }
      }
      if (event.altKey && event.key === "ArrowLeft") { event.preventDefault(); goHistory(-1); return; }
      if (event.altKey && event.key === "ArrowRight") { event.preventDefault(); goHistory(1); return; }
      if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName;
        const editable =
          tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable;
        if (!editable) {
          event.preventDefault();
          focusSearch();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeId, addTab, closeTabAt, focusSearch, goHistory, openFind, reload, selectTab, settingsOpen, tabs]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listenBrowserEvents({
      onBookmark: bookmarkTab,
      onVerticalTabs: (enabled) => setSettings((current) => ({
        ...current, tabLayout: enabled ? "expanded" : "horizontal",
      })),
      onBrowserState: applyState,
      onOpenRequest: ({ url }) => {
        openUrl(url, dark, openLinksInNewTab).then(applyState).catch(console.error);
      },
      onShortcutNewTab: addTab,
      onShortcutFocusSearch: focusSearch,
      onShortcutFocusAddress: focusSearch,
      onShortcutCloseTab: closeTabAt,
      onShortcutFind: openFind,
      onShortcutReload: (id) => reloadPage(id).catch(console.error),
      onShortcutCycleTab: (backwards) => {
        const { tabs, activeId } = latest.current;
        const index = tabs.findIndex((tab) => tab.id === activeId);
        const direction = backwards ? -1 : 1;
        const next = tabs[(index + direction + tabs.length) % tabs.length];
        if (next) selectTab(next.id);
      },
      onTabLoading: (id, isLoading) => setLoadingTabs((current) => ({ ...current, [id]: isLoading })),
    }).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [bookmarkTab, addTab, applyState, closeTabAt, dark, focusSearch, openFind, openLinksInNewTab, selectTab]);

  return {
    vertical,
    autoHide,
    sidebar,
    caption,
    sidebarHidden,
    cardRef,
    headerHeight,
    searchOpen,
    dismissSearch,
    homeRef,
    narrow,
    sidebarWidth,
    tabs,
    active,
    activeId,
    address,
    setAddress,
    settings,
    setSettings,
    settingsOpen,
    openSettings,
    resolvedTheme,
    addressRef,
    focusSearch,
    addTab,
    selectTab,
    closeTab: closeTabAt,
    reorderTabs,
    split: browserState.split,
    openSplitMenu,
    navigate,
    goHistory,
    reload,
    loading,
    stopLoading,
    findOpen,
    findQuery,
    findRef,
    openFind,
    closeFind,
    searchPage,
    bookmarks: settings.bookmarks,
    isBookmarked: settings.bookmarks.some((bookmark) => bookmark.url === active.url),
    toggleBookmark,
    openBookmark,
  };
}
