import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  activateTab,
  closeTab,
  createTab,
  getBrowserState,
  hideWebviews,
  navigate as navigateEngine,
  openUrl,
  reloadPage,
  reorderTab,
  splitTabs,
  reverseSplit,
  unsplitTabs,
  setSplitOrientation,
  setWebviewBackground,
  webviewHistory,
} from "../browser/api";
import { listenBrowserEvents } from "../browser/events";
import { resolveInput } from "../browser/url";
import type { BrowserSettings, BrowserState } from "../browser/types";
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

export function useBrowser() {
  const addressRef = useRef<HTMLInputElement>(null);
  const [browserState, setBrowserState] = useState<BrowserState>(INITIAL_STATE);
  const [hasLoadedBrowserState, setHasLoadedBrowserState] = useState(false);
  const [address, setAddress] = useState("");
  const [settings, setSettings] = useState<BrowserSettings>(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">(() =>
    initialResolvedTheme(settings.theme),
  );

  const tabs = browserState.tabs;
  const activeId = browserState.activeId;
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const dark = resolvedTheme === "dark";
  const openLinksInNewTab = settings.openLinksInNewTab;
  const focusOnNewTab = settings.focusAddressOnNewTab;

  const applyState = useCallback((state: BrowserState) => setBrowserState(state), []);

  useEffect(() => {
    getBrowserState()
      .then((state) => {
        applyState(state);
        setHasLoadedBrowserState(true);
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
    addressRef.current?.focus();
    addressRef.current?.select();
  }, []);

  const addTab = useCallback(() => {
    createTab().then(applyState).catch(console.error);
  }, [applyState]);

  const selectTab = useCallback(
    (id: number) => {
      activateTab(id).then(applyState).catch(console.error);
    },
    [applyState],
  );

  const reorderTabs = useCallback(
    (sourceId: number, targetId: number) => {
      reorderTab(sourceId, targetId).then(applyState).catch(console.error);
    },
    [applyState],
  );

  const splitSelectedTabs = useCallback((ids: number[]) => {
    if (ids.length !== 2) return;
    splitTabs(ids[0], ids[1]).then(applyState).catch(console.error);
  }, [applyState]);

  const unsplit = useCallback(() => {
    unsplitTabs().then(applyState).catch(console.error);
  }, [applyState]);

  const reverseSplitView = useCallback(() => {
    reverseSplit().then(applyState).catch(console.error);
  }, [applyState]);

  const arrangeSplitView = useCallback((orientation: "sideBySide" | "stacked") => {
    setSplitOrientation(orientation).then(applyState).catch(console.error);
  }, [applyState]);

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

  useEffect(() => setAddress(active.url), [activeId, active.url]);

  useEffect(() => {
    if (active.url || !focusOnNewTab || settingsOpen) return;
    const frame = requestAnimationFrame(focusSearch);
    return () => cancelAnimationFrame(frame);
  }, [activeId, active.url, focusSearch, focusOnNewTab, settingsOpen]);

  useEffect(() => {
    if (!hasLoadedBrowserState) return;
    if (settingsOpen) {
      hideWebviews().catch(console.error);
    } else {
      activateTab(activeId).then(applyState).catch(console.error);
    }
  }, [activeId, applyState, hasLoadedBrowserState, settingsOpen]);

  useEffect(() => {
    if (!settingsOpen) return;
    function onEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setSettingsOpen(false);
    }
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [settingsOpen]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (settingsOpen) return;
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        event.key.toLowerCase() === "n"
      ) {
        event.preventDefault();
        addTab();
        return;
      }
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
  }, [addTab, focusSearch, settingsOpen]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listenBrowserEvents({
      onBrowserState: applyState,
      onOpenRequest: ({ url }) => {
        openUrl(url, dark, openLinksInNewTab).then(applyState).catch(console.error);
      },
      onShortcutNewTab: addTab,
      onShortcutFocusSearch: focusSearch,
    }).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [addTab, applyState, dark, focusSearch, openLinksInNewTab]);

  return {
    tabs,
    active,
    activeId,
    address,
    setAddress,
    settings,
    setSettings,
    settingsOpen,
    setSettingsOpen,
    resolvedTheme,
    addressRef,
    focusSearch,
    addTab,
    selectTab,
    closeTab: closeTabAt,
    reorderTabs,
    split: browserState.split,
    splitSelectedTabs,
    unsplit,
    reverseSplitView,
    arrangeSplitView,
    navigate,
    goHistory,
    reload,
  };
}
