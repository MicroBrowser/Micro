import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  activateTab,
  closeWebview,
  hideWebviews,
  loadPage,
  reloadPage,
  setWebviewBackground,
  webviewHistory,
} from "../browser/api";
import { listenBrowserEvents } from "../browser/events";
import { resolveInput, titleFor } from "../browser/url";
import type { BrowserSettings, Tab } from "../browser/types";
import { loadSettings, saveSettings } from "./settings";

const FIRST_TAB: Tab = { id: 1, title: "New Tab", url: "" };

export function initialResolvedTheme(theme: BrowserSettings["theme"]): "light" | "dark" {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return theme;
}

export function useBrowser() {
  const nextId = useRef(2);
  const addressRef = useRef<HTMLInputElement>(null);
  const [tabs, setTabs] = useState<Tab[]>([FIRST_TAB]);
  const [activeId, setActiveId] = useState(FIRST_TAB.id);
  const [address, setAddress] = useState("");
  const [settings, setSettings] = useState<BrowserSettings>(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">(() =>
    initialResolvedTheme(settings.theme),
  );

  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const openLinksInNewTab = settings.openLinksInNewTab;
  const focusOnNewTab = settings.focusAddressOnNewTab;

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
    setWebviewBackground(resolvedTheme === "dark").catch(console.error);
  }, [resolvedTheme]);

  const focusSearch = useCallback(() => {
    addressRef.current?.focus();
    addressRef.current?.select();
  }, []);

  const load = useCallback(
    (id: number, url: string) => loadPage(id, url, resolvedTheme === "dark"),
    [resolvedTheme],
  );

  const addTab = useCallback(() => {
    const tab = { id: nextId.current++, title: "New Tab", url: "" };
    setTabs((prev) => [...prev, tab]);
    setActiveId(tab.id);
  }, []);

  const selectTab = useCallback((id: number) => setActiveId(id), []);

  const reorderTabs = useCallback((sourceId: number, targetId: number) => {
    setTabs((current) => {
      const sourceIndex = current.findIndex((tab) => tab.id === sourceId);
      const targetIndex = current.findIndex((tab) => tab.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0) return current;
      const reordered = [...current];
      const [moved] = reordered.splice(sourceIndex, 1);
      reordered.splice(targetIndex, 0, moved);
      return reordered;
    });
  }, []);

  const closeTab = useCallback(
    (id: number) => {
      closeWebview(id).catch(console.error);
      const remaining = tabs.filter((tab) => tab.id !== id);
      if (remaining.length === 0) {
        const fresh = { id: nextId.current++, title: "New Tab", url: "" };
        setActiveId(fresh.id);
        setTabs([fresh]);
        return;
      }
      if (id === activeId) {
        const index = tabs.findIndex((tab) => tab.id === id);
        setActiveId(remaining[Math.min(index, remaining.length - 1)].id);
      }
      setTabs(remaining);
    },
    [activeId, tabs],
  );

  const navigate = useCallback(
    (raw: string) => {
      const input = raw.trim();
      if (!input) return;
      const url = resolveInput(input, settings.searchEngine);
      const title = titleFor(url);
      const id = activeId;
      setTabs((prev) => prev.map((tab) => (tab.id === id ? { ...tab, title, url } : tab)));
      load(id, url);
    },
    [activeId, load, settings.searchEngine],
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
    if (settingsOpen) {
      hideWebviews().catch(console.error);
    } else {
      activateTab(activeId).catch(console.error);
    }
  }, [activeId, settingsOpen]);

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
      onNavigated: ({ id, url }) => {
        setTabs((prev) =>
          prev.map((tab) => (tab.id === id ? { ...tab, url, title: titleFor(url) } : tab)),
        );
      },
      onTitle: ({ id, title }) => {
        if (!title) return;
        setTabs((prev) => prev.map((tab) => (tab.id === id ? { ...tab, title } : tab)));
      },
      onOpenRequest: ({ url }) => {
        if (!openLinksInNewTab) {
          setTabs((prev) =>
            prev.map((tab) => (tab.id === activeId ? { ...tab, title: titleFor(url), url } : tab)),
          );
          load(activeId, url);
          return;
        }
        const tab = { id: nextId.current++, title: titleFor(url), url };
        setTabs((prev) => [...prev, tab]);
        setActiveId(tab.id);
        load(tab.id, url);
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
  }, [activeId, addTab, focusSearch, load, openLinksInNewTab]);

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
    closeTab,
    reorderTabs,
    navigate,
    goHistory,
    reload,
  };
}
