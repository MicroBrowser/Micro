import {withSetupDeadline} from "../browser/importDeadline";
import { numberedTabs, tabIndex } from "../browser/tabNumbers";
import {afterPaint} from "./afterPaint";
import {useSiteIcons} from "./useSiteIcons";
import {usePetEvents} from "./usePetEvents";
import {useDesktopPet} from "./useDesktopPet";
import {useCompanionSearch} from "./useCompanionSearch";
import { shellStorage, transfer } from "../browser/profiles";
import {warmth} from "../browser/night";
import { flushShell } from "../browser/profiles";
import type { ClosePrompt } from "./components/CloseDialog";
import {loginStart,quitMicro,acceptClose} from "../browser/api";
import { resolveLocale } from "./locale";
import { migrationProfiles, importProfile, exportDataFile, type MigrationProfile } from "../browser/api";
import { flushNotes } from "../browser/notes";
import type { BackupSection } from "../browser/backup";
import {useNotices} from "./components/Notices";
import { bookmarkTarget } from "../browser/bookmarks";
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  siteStyle, siteCustomizations, type StyleTarget,
  noticeBounds,muteTabs,isDefaultBrowser,defaultBrowser,appVersion,browserUpdates,video,pageTool,blockedCount,setPageZoom,blockerSettings,forgetVisits,recentVisits,suggestionBounds,sitePermissions, organizeTabs, checkInactiveTabs, sharedPlayback, type SharedPlayback, downloads, type Downloads, popupSites, siteData, clearProfile, activateTab, addSplit, type SplitTarget, fillSplit, setStartup, configurePages, chooseEngine, splitTabs, unsplitTabs, reverseSplit,
  closeTab,
  createTab,privateTab,privateWindow,
  navigate as navigateEngine,
  openUrl,
  reloadPage,
  getBrowserState,
  showSplitMenu, showBookmarkMenu, reopenTab,
  windowGlass, setFrameDark,
  setInsets,
  peek,splitGuide,searchBackdrop,setSearchOpen,setSplitOrientation,resizeSplit,petMenu,
  webviewHistory,
  stopPage,
  findInPage,
} from "../browser/api";
import { latestSnapshot, listenBrowserEvents, type BrowserEventHandlers } from "../browser/events";
import { stepZoom, actionNames, chord, type Action } from "../browser/shortcuts";
import { useFocus } from "./useFocus";
import { useTasks } from "./useTasks";
import { taskLink } from "../browser/tasks";
import { configureBrowsingTime } from "../browser/focus";
import { ENGINE, SEARCH_URLS } from "../browser/types";
import { resolveInput } from "../browser/url";
import type { BrowserSettings, BrowserState, Tab } from "../browser/types";
import {useProfiles} from "./useProfiles";
import { loadSettings, saveSettings, sidebarLayout } from "./settings";

const INITIAL_STATE: BrowserState = {
  sequence:0, iconScope:0,
  spaces:[],groups:[], tabs: [{ id: 1,space:0,group:null,pinned:false, title: "New Tab", url: "" }],
  activeId: 1, privateCount:0, canReturn:false, canReopen:false,
  navigation:{},failed:[],sleeping: [],
  split: null,
};

export function refreshTab(
  tab: Pick<Tab,"id"|"url">, failed: readonly number[], hard: boolean,
  navigate: (url:string,id:number)=>void, reload: typeof reloadPage,
) {
  if (!tab.url || tab.url.startsWith("micro://")) return;
  if (failed.includes(tab.id)) return navigate(tab.url,tab.id);
  return reload(tab.id,hard);
}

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
  return { shown, hide: () => { cancel(); setShown(false); }, onPointerEnter: reveal, onPointerLeave: dismiss, onPointerDown: reveal };
}

export function useBrowser(initialView?:import("../browser/profiles").ProfileView) {
  const notices=useNotices(noticeBounds);
  const {notify}=notices;
  const focus = useFocus(notify);
  const [preview,setPreview]=useState<string|null>(null);
  const [previewLocation,setPreviewLocation]=useState("");

  const addressRef = useRef<HTMLInputElement>(null);
  const [browserState, applyState] = useReducer(latestSnapshot, initialView?.browser ?? INITIAL_STATE);
  const latest = useRef(browserState);
  useLayoutEffect(() => { latest.current = browserState; }, [browserState]);
  const [address, setAddress] = useState(() => browserState.tabs.find(tab => tab.id === browserState.activeId)?.url ?? "");
  const isPrivate=!!browserState.tabs[0]?.private;
  const storage = useRef(shellStorage()).current;
  const [setup,setSetup]=useState<boolean|"tour">(()=>!isPrivate && !!storage?.offerSetup &&
    browserState.tabs.length===1 && !browserState.tabs[0].url);
  const [settings, setSettings] = useState<BrowserSettings>(loadSettings);
  const [tone,setTone]=useState(()=>warmth(settings.night,new Date()));
  useEffect(()=>{
    const refresh=()=>setTone(warmth(settings.night,new Date()));
    if(settings.night.mode!=="schedule"){refresh();return;}
    let timer:number;
    const schedule=()=>{
      clearTimeout(timer);refresh();
      const now=new Date();
      const boundary=(time:string)=>{
        const date=new Date(now);
        date.setHours(+time.slice(0,2),+time.slice(3),0,0);
        if(date<=now)date.setDate(date.getDate()+1);
        return date.getTime();
      };
      timer=window.setTimeout(schedule,Math.min(boundary(settings.night.start),boundary(settings.night.end))-now.getTime()+50);
    };
    schedule();
    window.addEventListener("focus",schedule);
    document.addEventListener("visibilitychange",schedule);
    return ()=>{clearTimeout(timer);window.removeEventListener("focus",schedule);document.removeEventListener("visibilitychange",schedule)};
  },[settings.night]);
  const profileControls=useProfiles(settings,setSettings);
  const tasks = useTasks(settings.tasksEnabled && !isPrivate, notify);

  const [capturedTaskPage, setCapturedTaskPage] = useState<{ title: string; url: string } | null>(null);
  const [taskStartScope, setTaskStartScope] = useState<"inbox" | "today">("inbox");
  const { retentionDays } = settings.focus;
  const trackTime = settings.timeEnabled && settings.focus.trackTime;
  useEffect(() => {
    if (!settings.timeEnabled && focus.session) void focus.act({kind:"stop"});
  }, [settings.timeEnabled, focus.session, focus.act]);
  useEffect(() => {
    void configureBrowsingTime(trackTime, retentionDays).catch(console.error);
  }, [trackTime, retentionDays]);
  const preferences=useRef(settings);
  useLayoutEffect(()=>{preferences.current=settings},[settings]);
  const [narrow, setNarrow] = useState(() => window.matchMedia("(max-width: 720px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 720px)");
    const update = () => setNarrow(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const nativeNavigation = navigator.userAgent.includes("Windows");
  const [narrowExpanded, setNarrowExpanded] = useState(false);
  useEffect(() => { if (!narrow) setNarrowExpanded(false); }, [narrow]);
  const caption = useEdgeReveal();
  const sidebarReveal = useEdgeReveal();
  const [closePrompt, setClosePrompt] = useState<ClosePrompt | null>(null);
  const [panel,setPanel] = useState<{kind:"zoom"|"toolbar"|"downloads"|"history"|"bookmarks"|"spaces"|"group"|"edit"|"site";ids:number[];id?:number}|null>(null);
  const [capture,setCapture] = useState<string>();
  const [toolsOpen, setToolsOpen] = useState(false);
  const {vertical,collapsed,iconRail,sidebarHidden,sidebarWidth} =
    sidebarLayout(settings,narrow,(setup==="tour" && settings.sidebarCollapse==="hidden") || (narrow && narrowExpanded) || (!!panel && panel.kind!=="zoom" && settings.sidebarCollapse === "icons"));
  const overlay = sidebarHidden && (sidebarReveal.shown || (!!panel && panel.kind!=="zoom") || toolsOpen)
    ? (narrow ? 176 : settings.sidebarWidth) + 8 : 0;
  function toggleSidebar() {
    if (!vertical) return;
    sidebarReveal.hide();
    setPanel(null);
    setToolsOpen(false);
    if (narrow) setNarrowExpanded(collapsed);
    else setSettings(s=>({...s,tabLayout:collapsed ? "expanded" : "compact"}));
  }
  const [editing, setEditing] = useState(false);
  const homeRef = useRef<HTMLInputElement>(null);

  const [loadingTabs, setLoadingTabs] = useState<Record<number, boolean>>({});
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const findRef = useRef<HTMLInputElement>(null);
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">(() =>
    initialResolvedTheme(settings.theme),
  );

  const {space, tabs, groups, hasSites} = useMemo(() => {
    const current = browserState.tabs.find(tab => tab.id === browserState.activeId);
    const space = browserState.spaces.find(item => item.id === current?.space);
    const tabs = browserState.tabs.filter(tab => tab.space === (space?.id ?? 0));
    const groupIds = new Set(tabs.map(tab => tab.group));
    for (const group of browserState.groups) {
      if (group.parent!=null && groupIds.has(group.id)) groupIds.add(group.parent);
    }
    const groups = browserState.groups.filter(group => groupIds.has(group.id));
    const hasSites = browserState.tabs.some(tab => /^https?:/.test(tab.url));
    return {space, tabs, groups, hasSites};
  }, [browserState]);
  const appearance = settings.theme;
  const [palettePreview,previewPalette]=useState<string|null>();
  const {icons,onIcon,requestIcon}=useSiteIcons(browserState.iconScope,space?.id,isPrivate,settings.siteIcons && !settings.letterIcons,hasSites,initialView?.icons);
  const activeId = browserState.activeId;
  const [tabSearch, setTabSearch] = useState(false);
  const orderedTabs = useMemo(() => numberedTabs(tabs, vertical && !iconRail, browserState.split),
    [tabs, vertical, iconRail, browserState.split]);
  const [ctrlHeld,setCtrlHeld] = useState(false);
  useEffect(() => {
    if (!settings.tabNumbers) return;
    const down = (e:KeyboardEvent) => { if (e.key === "Control") setCtrlHeld(true); };
    const reset = () => setCtrlHeld(false);
    const up = (e:KeyboardEvent) => { if (e.key === "Control") reset(); };
    window.addEventListener("keydown",down,true);
    window.addEventListener("keyup",up,true);
    window.addEventListener("blur",reset);
    return () => {
      window.removeEventListener("keydown",down,true);
      window.removeEventListener("keyup",up,true);
      window.removeEventListener("blur",reset);
      reset();
    };
  }, [settings.tabNumbers]);

  const [glassStatus, setGlassStatus] = useState<"off" | "ready" | "reduced" | "unavailable">("off");
  useEffect(() => {
    if (nativeNavigation) void setFrameDark(resolvedTheme==="dark").catch(console.warn);
  }, [nativeNavigation,resolvedTheme]);
  const glassEnabled = settings.glass !== "off";
  useEffect(() => {
    if (!glassEnabled) {
      setGlassStatus("off");
      return;
    }
    const reduced = matchMedia("(prefers-reduced-transparency: reduce), (forced-colors: active)");
    let request = 0;
    let applied = false;
    const sync = () => {
      const current = ++request;
      if (reduced.matches) {
        setGlassStatus("reduced");
        if (applied) void windowGlass(false).catch(() => {});
        applied = false;
        return;
      }
      applied = true;
      windowGlass(true).then(
        () => { if (current === request) setGlassStatus("ready"); },
        () => { if (current === request) setGlassStatus("unavailable"); },
      );
    };
    sync();
    reduced.addEventListener("change", sync);
    return () => {
      request++;
      reduced.removeEventListener("change", sync);
      if (applied) void windowGlass(false).catch(() => {});
    };
  }, [glassEnabled]);

  const [floating,setFloating]=useState(0);
  const previous=useRef(activeId);
  const suggested=useRef(new Set<number>());
  const [shared,setShared]=useState<SharedPlayback|null>(null);
  useEffect(()=>{
    if(isPrivate){setShared(null);return}
    let live=true;
    sharedPlayback().then(value=>{if(live)setShared(value)}).catch(console.error);
    return ()=>{live=false};
  },[isPrivate]);
  async function stopShared(id:number){setShared(await sharedPlayback(id))}
  const playerSource=useRef(0);
  const returningTo=useRef(0);
  const returnVideo=useCallback(()=>{
    returningTo.current=playerSource.current;
    return video("return").catch(error=>{returningTo.current=0;console.error(error)});
  },[]);
  useEffect(()=>{
    const id=previous.current;
    previous.current=activeId;
    if(id===activeId)return;
    // Returning to the source is a player action, even if the outgoing tab plays video too.
    const returning=returningTo.current===activeId;
    returningTo.current=0;
    if(returning||floating||!settings.autoFloat||browserState.split?.firstId===id||browserState.split?.secondId===id)return;
    if(browserState.tabs.some(t=>t.id===id&&/^https?:/.test(t.url))){
      void video("auto",id).catch(()=>{});
    }
  },[activeId,floating,settings.autoFloat,browserState.split,browserState.tabs]);
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const [noteMode, setNoteMode] = useState<BrowserSettings["notesView"] | null>(null);
  const [newNote, requestNote] = useState(false);
  const canDock = !narrow;
  const notesInSplit = !!browserState.split && tabs.some(tab => tab.url === "micro://notes" &&
    (tab.id === browserState.split?.firstId || tab.id === browserState.split?.secondId));
  const notesView = !settings.notesEnabled || isPrivate || notesInSplit || active.url === "micro://notes" ? null
    : (noteMode === "side" || noteMode === "right") && !canDock ? "preview" : noteMode;
  const [editor, setEditor] = useState<StyleTarget | null>(null);
  const styleTarget = editor && editor.id === activeId && editor.private === isPrivate && !notesView
    && (active.url === editor.site || active.url.startsWith(editor.site + "/")) ? editor : null;
  useEffect(() => {
    if (editor && !styleTarget) setEditor(null);
  }, [editor, styleTarget]);
  const dockRight = notesView === "right";
  const dockWidth = dockRight || notesView === "side" || (styleTarget && canDock) ? 348 : 0;
  useEffect(() => {
    if (isPrivate || !settings.notesEnabled || active.url === "micro://notes") setNoteMode(null);
  }, [isPrivate, settings.notesEnabled, active.url]);
  const settingsOpen = active.url === "micro://settings";
  useEffect(() => {
    sidebarReveal.hide();
  }, [sidebarHidden, settings.sidebarRight, settingsOpen]);
  const [dropEdge,setDropEdge]=useState<import("./components/useTabDrag").Edge>(null);
  // Child webviews sit above the React surface. Update only on zone changes.
  const dragPage=useRef<number|null>(null);
  useLayoutEffect(()=>{
    const id=dropEdge&&active.url&&!browserState.failed.includes(activeId)?activeId:null;
    if(dragPage.current!==null&&dragPage.current!==id)void splitGuide(dragPage.current,null).catch(console.error);
    dragPage.current=id;
    if(id!==null)void splitGuide(id,dropEdge).catch(console.error);
  },[activeId,active.url,dropEdge]);
  useEffect(()=>()=>{if(dragPage.current!==null)void splitGuide(dragPage.current,null).catch(console.error)},[]);
  const companionSearch=useCompanionSearch(settings,isPrivate,notify);
  const searchOpen = !!companionSearch.view || (!panel && !preview && editing && Boolean(active.url));
  const [backdrop,setBackdrop]=useState<Record<number,string>>({});
  const split = browserState.split;
  useEffect(()=>{setPanel(null);},[activeId, active.url]);
  const hasPage = split
    ? tabs.some(tab => (tab.id === split.firstId || tab.id === split.secondId) && tab.url && !tab.url.startsWith("micro://"))
    : Boolean(active.url) && !active.url.startsWith("micro://");
  const [popupBlocks,setPopupBlocks]=useState<Record<number,{origin:string;embedded:boolean}>>({});
  const popupBlock=popupBlocks[active.id];
  const popupBlocked=popupBlock && /^https?:/.test(active.url) && new URL(active.url).origin===popupBlock.origin
    ? popupBlock : undefined;
  useEffect(()=>setPopupBlocks({}),[browserState.iconScope]);
  useEffect(()=>{
    setPopupBlocks(current=>{
      const ids=new Set(browserState.tabs.map(tab=>tab.id));
      if(Object.keys(current).every(id=>ids.has(Number(id))))return current;
      return Object.fromEntries(Object.entries(current).filter(([id])=>ids.has(Number(id))));
    });
  },[browserState.tabs]);
  const managePopupSites=useCallback(async(change?:Parameters<typeof popupSites>[0])=>{
    const allowed=await popupSites(change);
    if(change?.allow)setPopupBlocks(current=>Object.fromEntries(Object.entries(current)
      .filter(([,entry])=>entry.embedded || !allowed.includes(entry.origin))));
    return allowed;
  },[]);
  const [blocked,setBlocked]=useState(0);
  const newTabVisible=!active.url || !!split && tabs.some(t=>!t.url&&(t.id===split.firstId||t.id===split.secondId));
  const showBlockedCount = settings.showBlockedCount && newTabVisible;
  useEffect(()=>{
    if(!showBlockedCount)return;
    let generation=0;
    let midnight:number;
    const refresh=()=>{
      window.clearTimeout(midnight);
      const request=++generation;
      if(document.hidden)return;
      void blockedCount().then(n=>{
        if(request===generation)setBlocked(n);
      }).catch(console.error);
      // Schedule only the calendar rollover. Navigation and focus events
      // already refresh the visible count, including in a split view.
      const next=new Date();
      next.setHours(24,0,0,0);
      midnight=window.setTimeout(refresh,Math.max(1,next.getTime()-Date.now()));
    };
    const cancel = afterPaint(() => { if (!generation) refresh(); });
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("focus",refresh);
    return ()=>{
      cancel();
      generation++;
      window.clearTimeout(midnight);
      document.removeEventListener("visibilitychange",refresh);
      window.removeEventListener("focus",refresh);
    };
  },[showBlockedCount,activeId,loadingTabs]);
  // Apply the theme before measuring the rail and native page insets.
  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const resolved =
        appearance === "system"
          ? media.matches
            ? "dark"
            : "light"
          : appearance;
      setResolvedTheme(resolved);
      document.documentElement.classList.toggle("dark", resolved === "dark");
      document.documentElement.style.colorScheme = resolved;
    };
    apply();
    if (appearance === "system") {
      media.addEventListener("change", apply);
      return () => media.removeEventListener("change", apply);
    }
  }, [appearance]);

  const railRef=useRef<HTMLDivElement>(null);
  const headerRef=useRef<HTMLElement>(null);
  const slidePage = vertical && !settingsOpen && !findOpen && hasPage;
  const previousLayout=useRef(settings.tabLayout);
  const animateCaption=slidePage && previousLayout.current===settings.tabLayout;
  useLayoutEffect(()=>{previousLayout.current=settings.tabLayout},[settings.tabLayout]);
  const headerHeight = !vertical ? (!isPrivate && settings.bookmarkBar ? ENGINE.CHROME_HEIGHT : 80) : findOpen || (slidePage && (caption.shown || (panel?.kind==="zoom" && panel.id==null))) ? 40 : 8;
  useLayoutEffect(() => {
    let frame = 0;
    let lastTop = -1, lastWidth = -1, lastCut = -1;
    const rail = railRef.current;
    const track = rail?.parentElement;
    const header = headerRef.current;
    const sync = () => {
      const top = slidePage && header ? Math.round(header.getBoundingClientRect().height) : headerHeight;
      // Match the native page cutout to the moving edge on both sides.
      const width = track ? Math.round(track.getBoundingClientRect().width) : vertical ? sidebarWidth : 8;
      const rect = rail?.getBoundingClientRect();
      const edge = rect ? Math.round(settings.sidebarRight ? innerWidth - rect.left : rect.right) : overlay;
      const cut = edge > width ? edge : 0;
      if (top !== lastTop || width !== lastWidth || cut !== lastCut) {
        lastWidth = width;
        lastCut = cut;
        lastTop = top;
        setInsets(width,top,cut,slidePage && top>8,dockWidth,vertical && settings.sidebarRight,dockRight).catch(console.error);
      }
      if ((slidePage && header?.getAnimations().length) || track?.getAnimations().length ||
          rail?.getAnimations().some(a => a instanceof CSSTransition && a.transitionProperty === "translate")) {
        frame = requestAnimationFrame(sync);
      }
    };
    sync();
    return () => cancelAnimationFrame(frame);
  }, [dockWidth, dockRight, sidebarWidth, sidebarHidden, overlay, headerHeight, vertical, slidePage, settings.sidebarRight, settingsOpen]);

  useLayoutEffect(() => {
    if (!searchOpen) return;
    let cancelled = false;
    // Keep the native panes visible until their in-memory stand-ins are ready.
    const show = async () => {
      const frames = await searchBackdrop().catch(()=>({} as Record<number,string>));
      if(cancelled)return;
      const urls:Record<number,string>={};
      await Promise.all(Object.entries(frames).map(async ([id,data])=>{
        const image=new Image();
        image.src="data:image/jpeg;base64,"+data;
        try {await image.decode(); urls[Number(id)]=image.src;} catch { /* Use the theme surface. */ }
      }));
      if(cancelled)return;
      setBackdrop(urls);
      await setSearchOpen(true);
    };
    show().catch(error=>{
      if (cancelled) return;
      setEditing(false);
      companionSearch.close();
      notify("Could not open search. "+String(error));
    });
    return () => {
      cancelled=true;
      setBackdrop({});
      setSearchOpen(false).catch(console.error);
    };
  }, [searchOpen,activeId]);

  const dark = resolvedTheme === "dark";
  const openLinksInNewTab = settings.openLinksInNewTab;
  const focusOnNewTab = settings.focusAddressOnNewTab;

  const showPreview=useCallback((action:"open"|"resize",url:string,bounds:number[])=>{
    peek(action,url,bounds).catch(()=>{
      setPreview(null);
      notify("Could not preview this link.");
      void peek("close").catch(console.error);
    });
  },[notify]);
  const endPreview=useCallback(async(mode?:"tab"|"split")=>{
    setPreview(null);
    try{
      const url=await peek("close");
      if(!mode||!preview)return;
      const state=await openUrl(url||preview,dark,true);
      const id=state.activeId;
      if(mode==="split"){
        if(active.pinned)await organizeTabs({kind:"pin",ids:[id],pinned:true});
        if(active.group!==null)await organizeTabs({kind:"assign",ids:[id],group:active.group});
        applyState(await splitTabs(active.id,id));
      }else applyState(state);
    }catch(e){notify("Could not finish Peek. Try opening the link again.");console.error(e)}
  },[active,dark,preview,notify,applyState]);
  useEffect(()=>{
    if(!preview)return;
    const key=(e:KeyboardEvent)=>{
      if(e.key==="Escape"||e.ctrlKey&&e.key.toLowerCase()==="w"){
        e.preventDefault();void endPreview();
      }
    };
    window.addEventListener("keydown",key,true);
    return ()=>window.removeEventListener("keydown",key,true);
  },[preview,endPreview]);

  useEffect(() => {
    configurePages(settings.shortcuts, settings.zoom, dark&&settings.darkenPages,settings.strictTracking,settings.blockNotifications,settings.siteDarkening,settings.readingProgress,tone,settings.askMany,settings.askLast,settings.smartTabs&&!vertical,settings.sharePlaying).catch(console.error);
  }, [settings.shortcuts, settings.zoom,dark,settings.darkenPages,settings.strictTracking,settings.blockNotifications,settings.siteDarkening,settings.readingProgress,tone,settings.askMany,settings.askLast,settings.smartTabs,vertical,settings.sharePlaying]);

  function openEngineMenu(button: HTMLButtonElement) {
    const rect = button.getBoundingClientRect();
    chooseEngine(rect.left, rect.bottom + 4, searchEngine => {
      setSettings(current => ({ ...current, searchEngine:searchEngine==="custom"?current.searchEngine:searchEngine,
        provider:current.provider&&{...current.provider,enabled:searchEngine==="custom"} }));
      button.form?.querySelector("input")?.focus();
    },settings.provider?.name).catch(console.error);
  }

  useEffect(() => {
    setStartup(settings.startup === "new").catch(console.error);
  }, [settings.startup]);

  useEffect(() => {
    if (!navigator.userAgent.includes("Windows")) return;
    let live=true;
    const {cleanupHours:hours,suggestCleanup:suggest}=settings;
    const check=async()=>{
      try{
        const ids=await checkInactiveTabs(settings.sleep,!isPrivate&&(hours||suggest)?{hours,suggest}:undefined);
        if(!live||!ids?.length||!suggest)return;
        const fresh=ids.filter(id=>!suggested.current.has(id));
        if(!fresh.length)return;
        suggested.current=new Set(ids);
        notify("Some tabs haven’t been used for a day.",{label:"Review",run:()=>{
          if(!live)return;
          const tabs=latest.current.tabs.filter(t=>ids.includes(t.id)&&!t.private&&!t.audible&&!t.pinned&&!t.group&&t.id!==latest.current.activeId);
          if(!tabs.length)return;
          const names=tabs.slice(0,6).map(t=>t.title.slice(0,70)).join("\n");
          if(window.confirm("Close up to "+tabs.length+" unused tabs? Pages with unsaved input stay open.\n\n"+names+(tabs.length>6?"\nAnd "+(tabs.length-6)+" more":"")))
            void checkInactiveTabs(settings.sleep,{hours:0,suggest:false,approved:tabs.map(t=>t.id)}).catch(()=>notify("Could not clean up tabs."));
        }},"cleanup");
      }catch(error){console.error(error)}
    };
    const cancel = afterPaint(check);
    const timer = window.setInterval(check, 30000);
    return () => {
      live=false;
      cancel();
      window.clearInterval(timer);
    };
  }, [settings.sleep,settings.cleanupHours,settings.suggestCleanup,isPrivate,notify]);

  useLayoutEffect(() => saveSettings(settings, storage), [settings, storage]);

  const focusSearch = useCallback(() => {
    setFindOpen(false);
    const state = latest.current;
    const url = state.tabs.find((tab) => tab.id === state.activeId)?.url ?? "";
    setPanel(null);
    if(preview){setPreview(null);void peek('close').catch(console.error);}
    setEditing(Boolean(url));
    requestAnimationFrame(() => {
      const input = vertical && !url ? homeRef.current : addressRef.current;
      input?.focus();
      input?.select();
    });
  }, [vertical,preview]);

  const dismissSearch = useCallback(() => {
    companionSearch.close();
    setEditing(false);
    setAddress(active.url);
  }, [active.url]);

  const addTab = useCallback(() => {
    createTab().then(applyState).catch(console.error);
  }, [applyState]);

  const selectTab = useCallback(
    (id: number) => {
      activateTab(id).then(applyState).catch(console.error);
    },
    [applyState],
  );

  const [clearSite, setClearSite] = useState<string>();
  const openSplitMenu = useCallback((x: number, y: number, selectedIds: number[], targetId = latest.current.activeId) => {
    const url = latest.current.tabs.find((tab) => tab.id === targetId)?.url;
    const saved = settings.bookmarks.some((item) => item.url === url);
    showSplitMenu(x, y, selectedIds, targetId, vertical, saved).catch(console.error);
  }, [settings.bookmarks, vertical]);

  useEffect(()=>{
    document.documentElement.lang = resolveLocale(settings.language);
  },[settings.language]);
  async function bringData(source:MigrationProfile|undefined,bookmarks:boolean,history:boolean,file?:File) {
    if (isPrivate) throw Error("Import is unavailable in private browsing.");
    const {mergeBookmarks,readBookmarks,parseHistory}=await import("../browser/migration");
    if(!source && file?.name.toLowerCase().endsWith(".csv")){
      if(!storage || file.size>32*1024*1024)throw Error("Choose a CSV under 32 MB in a regular profile.");
      const {rows,total}=parseHistory(await file.text());
      const added=await transfer(storage.id,{kind:"history",rows});
      return "History addresses added: "+added+". Rows skipped or combined: "+(total-added)+".";
    }
    const data = source ? await withSetupDeadline(importProfile(source.id, bookmarks && source.bookmarks, history && source.history))
      : {bookmarks: file ? await readBookmarks(file) : [], history:0, skipped:0};
    const current = preferences.current;
    const merged = mergeBookmarks(current.bookmarks,data.bookmarks);
    const added = merged.length-current.bookmarks.length;
    if (added) {
      const next = {...current, bookmarks:merged};
      try {saveSettings(next, storage);}
      catch {throw Error("Not enough local space for these bookmarks. Imported history entries: "+data.history+".");}
      setSettings(next);
    }
    return "Bookmarks added: "+added+". History entries added: "+data.history+". Skipped: "+(data.skipped+data.bookmarks.length-added)+".";
  }
  async function exportBackup(id:string|null,password:string,sections:readonly BackupSection[]){
    if(isPrivate||!storage)throw Error("Open a regular profile first.");
    const {protectBackup}=await import("../browser/backup");
    if(sections.includes("notes")) await flushNotes();
    const content=await transfer(storage.id,{kind:"export",id,sections});
    return await exportDataFile("backup",await protectBackup(content,password))?"Encrypted Micro backup saved.":"";
  }
  async function restoreBackup(text:string,selection:number|null){
    if(isPrivate||!storage)throw Error("Open a regular profile first.");
    const names=await transfer(storage.id,{kind:"restore",text,selection});
    await profileControls.refreshProfiles();
    return "Restored as new profiles: "+names.join(", ")+". Open the profile menu to switch.";
  }
  async function exportData(kind:"bookmarks"|"history") {
    if (isPrivate) throw Error("Export is unavailable in private browsing.");
    const {bookmarkHTML,historyCSV}=await import("../browser/migration");
    const content=kind==="bookmarks" ? bookmarkHTML(settings.bookmarks) : historyCSV(await recentVisits());
    return await exportDataFile(kind,content) ? "Export saved." : "";
  }
  const [samples,setSamples]=useState<Record<string,[number,number]>>({});
  const [downloadList, setDownloadList] = useState<Downloads>({separate:false,entries:[]});
  useEffect(()=>{
    const active=new Set(downloadList.entries.filter(e=>e.status==="Downloading").map(e=>e.time+":"+e.path));
    setSamples(old=>Object.fromEntries(Object.entries(old).filter(([key])=>active.has(key))));
  },[downloadList]);
  type Destination="General"|"Pets"|"Privacy"|"Time"|"Profiles"|"Shortcuts"|"Backup & transfer"|"Help"|"About"|"Appearance";
  const [settingsRequest, setSettingsRequest] = useState<{page:Destination;checkUpdates?:boolean}>({page:"General"});
  const openSettings = useCallback(() => {
    void import("./components/Settings").catch(console.error);
    setSettingsRequest({page:"General"});
    openUrl("micro://settings", dark, true).then(applyState).catch(console.error);
  }, [dark, applyState]);

  function goSettings(page:Destination,checkUpdates=false){
    if(isPrivate)return;
    closeNotes();setPanel(null);setToolsOpen(false);
    openSettings();setSettingsRequest({page,checkUpdates});
  }
  const openLibrary=(page:"downloads"|"history"|"bookmarks"|"time"|"tasks"|"notes")=>{
    setPanel(null);
    openUrl("micro://"+page,dark,true).then(applyState).catch(console.error);
  };
  const openDownloads=()=>openLibrary("downloads");
  const closeNotes = () => setNoteMode(null);
  const openNotes = () => {
    if (settings.notesEnabled && !isPrivate) setNoteMode(settings.notesView);
  };
  const toggleNotes = (alternate = false) => {
    if (!settings.notesEnabled || isPrivate) return;
    if (active.url === "micro://notes") { closeTabAt(active.id); return; }
    if (notesInSplit) { openLibrary("notes"); return; }
    if (alternate) setNoteMode(notesView === "full" ? (settings.notesView==="right"?"right":"side") : "full");
    else if (notesView) closeNotes();
    else openNotes();
  };
  const openTasks=(startScope: "inbox" | "today" = "inbox")=>{
    if (!settings.tasksEnabled || isPrivate) return;
    setTaskStartScope(startScope);
    const url = taskLink(active.url);
    if (active.url !== "micro://tasks") setCapturedTaskPage(url ? { title: active.title, url } : null);
    openLibrary("tasks");
  };
  async function addPane(target: SplitTarget) {
    if (split || (target === "notes" && (!settings.notesEnabled || isPrivate)) ||
        (target === "tasks" && (!settings.tasksEnabled || isPrivate))) return;
    closeNotes();
    setPanel(null);
    setToolsOpen(false);
    sidebarReveal.hide();
    if (target === "tasks") {
      setTaskStartScope("inbox");
      setCapturedTaskPage(taskLink(active.url) ? { title: active.title, url: active.url } : null);
    }
    try {
      applyState(await addSplit(active.id, target));
    } catch (error) {
      notify("Could not open split view. Try another tab.");
      console.error(error);
    }
  }
  const openPrivacy=()=>{openSettings();setSettingsRequest({page:"Privacy"});};
  const openTimeSettings=()=>{openSettings();setSettingsRequest({page:"Time"});};
  const savePages=(selection: Tab[])=>{
    if(latest.current.tabs[0]?.private)return;
    setPanel(null);
    setSettings(s=>{
      const pages=new Map(s.bookmarks.map(b=>[b.url,b]));
      for(const {url,title} of selection)if(/^https?:/.test(url)&&!pages.has(url))pages.set(url,{title,url});
      return {...s,bookmarks:[...pages.values()]};
    });
    openLibrary("bookmarks");
  };
  const bookmarkAll=()=>savePages(tabs);
  const manageDownloads = useCallback(async (...args:Parameters<typeof downloads>)=>{
    setDownloadList(await downloads(...args));
  },[]);

  const closeTabAt = useCallback(
    (id: number) => {
      closeTab(id).then(applyState).catch(console.error);
    },
    [applyState],
  );

  const navigate = useCallback(
    (raw: string, targetId = activeId) => {
      const input = raw.trim();
      if (!input) return;
      setEditing(false);
      const url = resolveInput(input, settings.searchEngine, settings.searchAliases, settings.searchSites,settings.provider);
      setLoadingTabs(current=>({...current,[targetId]:true}));
      navigateEngine(targetId, url, dark).then(next=>{
        applyState(next);
        if(url.startsWith("micro:"))setLoadingTabs(current=>({...current,[targetId]:false}));
      }).catch(error=>{
        setLoadingTabs(current=>({...current,[targetId]:false}));
        const message = String(error);
        notify(message.startsWith("All 64") || message === "This site is blocked during Focus."
          ? message : "Could not open this address. Check the URL and try again.");
      });
    },
    [activeId, applyState, dark,notify, settings.searchEngine, settings.searchAliases, settings.searchSites,settings.provider],
  );

  const goHistory = useCallback(
    (delta: -1 | 1) => {
      if (!active.url) return;
      webviewHistory(activeId, delta).catch(console.error);
    },
    [active.url, activeId],
  );

  const reload = useCallback((hard=false, tab=active) => {
    refreshTab(tab,browserState.failed,hard,navigate,reloadPage)?.catch(error=>notify(String(error)));
  }, [active,browserState.failed,navigate,notify]);

  const loading = Boolean(loadingTabs[activeId]);
  const petEvents = usePetEvents(settings.pet.enabled, browserState, loading);
  const desktopShortcut=useDesktopPet(settings,isPrivate,dark,loading,companionSearch.enabled,companionSearch.listening,petEvents,setSettings,notify);
  const stopLoading = useCallback(() => stopPage(activeId).catch(console.error), [activeId]);
  const openFind = useCallback(() => {
    const state = latest.current;
    const url = state.tabs.find((tab) => tab.id === state.activeId)?.url;
    if (!url || url.startsWith("micro://")) return;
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
    if(latest.current.tabs[0]?.private)return;
    const previous=preferences.current.bookmarks.find(item=>item.url===url);
    const saved={url,title:title||new URL(url).hostname};
    setSettings(current=>({...current,bookmarks:previous?current.bookmarks.filter(item=>item.url!==url):[...current.bookmarks,saved]}));
    if(preferences.current.bookmarkAlerts){
      notify(previous?"Bookmark removed":"Bookmark saved",{
        label:"Undo",
        run:()=>setSettings(current=>{
          const rest=current.bookmarks.filter(item=>item.url!==url);
          return {...current,bookmarks:previous?[...rest,previous]:rest};
        })
      },"bookmark:"+url);
    }
  }, [notify]);
  const toggleBookmark = () => {
    setPanel(null);
    bookmarkTab(active);
  };
  const bookmarkMenu=(event:React.MouseEvent,url:string)=>{
    event.stopPropagation();
    event.preventDefault();
    const rect=event.currentTarget.getBoundingClientRect();
    const x=event.clientX||rect.left;
    const y=event.clientY||rect.bottom;
    showBookmarkMenu(x,y,()=>setSettings(current=>({
      ...current,bookmarks:current.bookmarks.filter(b=>b.url!==url),
    }))).catch(console.error);
  };
  const openBookmark = useCallback((url: string) => {
    setPanel(null);
    const target=bookmarkTarget(latest.current,url);
    if(target.kind==="focus")return selectTab(target.id);
    openUrl(url,dark,target.newTab).then(applyState).catch(error=>notify(String(error)));
  }, [selectTab, applyState, dark, notify]);

  useEffect(() => {
    setEditing(false);
    setFindOpen(false);
    setFindQuery("");
  }, [activeId, vertical, browserState.split?.firstId, browserState.split?.secondId, browserState.split?.orientation]);

  useLayoutEffect(() => setAddress(active.url), [activeId, active.url]);

  useEffect(() => {
    if (active.url || !focusOnNewTab || settingsOpen) return;
    const frame = requestAnimationFrame(focusSearch);
    return () => cancelAnimationFrame(frame);
  }, [activeId, active.url, focusSearch, focusOnNewTab, settingsOpen]);

  const zooms=useRef(new Map<number,number>());
  const [,refreshZoom]=useState(0);
  useLayoutEffect(()=>{zooms.current.clear();refreshZoom(n=>n+1);},[settings.zoom]);
  const pageZoom=zooms.current.get(activeId)??settings.zoom;
  useLayoutEffect(()=>{
    if(panel?.kind==="zoom" && pageZoom===settings.zoom)setPanel(null);
  },[panel,pageZoom,settings.zoom]);
  function showZoom(id:number,percent:number){
    if(percent===settings.zoom)zooms.current.delete(id);
    else zooms.current.set(id,percent);
    if(id!==latest.current.activeId)return;
    refreshZoom(n=>n+1);
    if(percent!==settings.zoom&&!settingsOpen&&!findOpen)setPanel(old=>old?.kind==="zoom"?old:old??{kind:"zoom",ids:[],id});
  }
  function changeZoom(direction:number){
    if(settingsOpen||!/^https?:/.test(active.url))return;
    const before=zooms.current.get(activeId)??settings.zoom;
    const next=direction===0?settings.zoom:stepZoom(before,direction);
    showZoom(activeId,next);
    void setPageZoom(activeId,next).catch(()=>{
      if((zooms.current.get(activeId)??settings.zoom)!==next)return;
      zooms.current.set(activeId,before);
      refreshZoom(n=>n+1);
      notify("Could not change page zoom.");
    });
  }
  useEffect(()=>{
    for(const id of zooms.current.keys())if(!browserState.tabs.some(tab=>tab.id===id))zooms.current.delete(id);
  },[browserState.tabs]);
  const [sessionMotion,animateSession]=useState(false);
  const previousSession=useRef(isPrivate);
  useLayoutEffect(()=>{
    if(previousSession.current===isPrivate)return;
    previousSession.current=isPrivate;
    animateSession(true);
  },[isPrivate]);
  useEffect(()=>{
    if(!sessionMotion)return;
    const timer=setTimeout(()=>animateSession(false),260);
    return ()=>clearTimeout(timer);
  },[sessionMotion,isPrivate]);
  const switchSession=(close=false)=>{
    setPanel(null);
    if(preview)void endPreview();
    if(searchOpen)dismissSearch();
    if(findOpen)closeFind();
    privateWindow(close).then(state=>applyState(state)).catch(()=>notify("Could not switch browsing sessions."));
  };
  const run = useRef<(action: Action) => void>(() => {});
  function findSplitPartner() {
    const index = tabs.findIndex(tab => tab.id === activeId);
    for (let offset = 1; offset < tabs.length; offset++) {
      const other = tabs[(index + tabs.length - offset) % tabs.length];
      if (other.group === active.group && other.pinned === active.pinned && !other.url.startsWith("micro://")) return other;
    }
  }

  function microCommands(){
    return [
      {label:"About Micro",run:()=>goSettings("About")},
      {label:"Check for updates…",run:()=>goSettings("About",true)},
      {label:"Settings…",icon:"settings",inProfile:true,shortcut:settings.shortcuts.settings,run:()=>goSettings("General")},
      {label:"Import from another browser…",icon:"M4 4h16v16H4zM4 9h16M12 11v6m-3-3 3 3 3-3",inProfile:false,run:()=>goSettings("Backup & transfer")},
      {label:"Help",icon:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3l-1 1v1M12 17v1",inProfile:true,run:()=>goSettings("Help")},
      {label:"Quit Micro",icon:"M12 2v10M6 5a9 9 0 1 0 12 0",inProfile:true,shortcut:settings.shortcuts.quit,run:()=>quitMicro().catch(e=>notify(String(e)))},
    ];
  }
  function chromeMenuItems(failure?:number) {
    if(failure!==undefined)return [[
      {id:"inspect",label:"Inspect",shortcut:settings.shortcuts.inspect,enabled:true,run:()=>{
        void pageTool(failure,"inspect").catch(e=>notify(String(e)));
      }},
      {id:"retry",label:"Try again",enabled:true,run:()=>{
        const tab=tabs.find(t=>t.id===failure);
        if(tab)reload(false,tab);
      }},
    ]];
    const webPage = /^https?:/.test(active.url);
    const item = (id: Action, label: string, enabled = true) => ({
      id, label, enabled, shortcut: settings.shortcuts[id], run: () => run.current(id),
    });
    return [
      [
        item("newTab", "New tab"),
        item("privateWindow", isPrivate ? "Leave private browsing" : "Private browsing", !isPrivate || browserState.canReturn),
        item("reopenTab", "Reopen closed tab", browserState.canReopen),
      ],
      [
        item("bookmark", settings.bookmarks.some(bookmark => bookmark.url === active.url) ? "Remove bookmark" : "Bookmark this page", !isPrivate && webPage),
        item("copyLink", "Copy link", webPage),
        item("hideElements", "Hide or move page elements", webPage),
        item("showHidden", "Restore hidden or moved elements", webPage),
        item("siteStyle", "Edit site style", webPage),
      ],
      [
        item("split", browserState.split ? "Unsplit tabs" : "Split view", !!browserState.split ||
          (!active.url.startsWith("micro://") && !!findSplitPartner())),
        ...(vertical ? [item("sidebar", "Toggle sidebar")] : []),
        {
          id: "layout", label: "Browser layout", enabled: true,
          choices: (["left","right","top"] as const).map(side=>({
            id:side, label:side==="top"?"Top tab bar":side==="right"?"Sidebar on right":"Sidebar on left",
            checked:side==="top"?!vertical:vertical && settings.sidebarRight===(side==="right"),
            run:()=>setSettings(current=>side==="top"?{...current,tabLayout:"horizontal"}:
              {...current,tabLayout:"expanded",sidebarRight:side==="right"}),
          })),
          run:()=>{},
        },
      ],
      [
        ...(!isPrivate ? [{
          ...item("bookmarkBar", vertical?"Show bookmarks in sidebar":"Show bookmarks bar"),
          checked:vertical?settings.sidebarBookmarks:settings.bookmarkBar,
        }] : []),
        item("bookmarks", "Show bookmarks", !isPrivate),
        ...(!isPrivate?[{id:"micro",label:"Micro",enabled:true,run:()=>{},commands:microCommands()}]:[]),
      ],
    ];
  }
  useLayoutEffect(() => {
    run.current = (action) => {
      if (closePrompt) return;
      if (action==="petSearch" || action==="petVoice" || action==="petHistory" || action==="petListening") {
        if(desktopShortcut(action))return;
        setEditing(false);
        setPanel(null);
        if (action==="petSearch" && companionSearch.view==="search") return companionSearch.close();
        return companionSearch.open(action==="petHistory"?"history":action==="petListening"?"listening":"search",action==="petVoice");
      }
      if (searchOpen && action !== "address") dismissSearch();
      const index = tabs.findIndex(tab => tab.id === activeId);
      if(isPrivate&&["settings","bookmark","bookmarkAll","bookmarkBar","bookmarks","downloads","downloadPanel","history","keepAwake"].includes(action))return;
      if (action === "searchTabs") {
        setPanel(null);
        setTabSearch(open => !open);
        return;
      }
      if (/^tab[1-9]$/.test(action)) {
        const n = Number(action[3]);
        const target = orderedTabs[tabIndex(n, orderedTabs.length)];
        if (target) selectTab(target.id);
        return;
      }
      switch (action) {
        case "notes": return toggleNotes();
        case "tasks": if (!isPrivate && settings.tasksEnabled) { closeNotes(); openTasks(); } return;
        case "time": if (!isPrivate && settings.timeEnabled) { closeNotes(); openLibrary("time"); } return;
        case "newNote":
          if (!isPrivate && settings.notesEnabled) {
            requestNote(true);
            if (!notesView && !notesInSplit && active.url !== "micro://notes") openNotes();
          }
          return;
        case "zoomIn": case "zoomOut": case "zoomReset": {
          changeZoom(action==="zoomReset"?0:action==="zoomIn"?1:-1);
          return;
        }
        case "floatVideo":if(floating)return void returnVideo();
          if(!/^https?:/.test(active.url))return;
          return void video("toggle",activeId).catch(e=>{if(!String(e).includes("No supported video"))notify(String(e))});
        case "siteStyle":
          if (!/^https?:/.test(active.url)) return notify("Open a website first");
          closeNotes();
          setPanel(null);
          setEditor(styleTarget ? null : { id:activeId, site:new URL(active.url).origin, private:isPrivate });
          return;
        case "hideElements":case "showHidden":
          if (!/^https?:/.test(active.url)) return notify("Open a website first");
          void pageTool(activeId, action).catch(error => notify(String(error)));
          return;
        case "capture":
          setPanel(null);
          setToolsOpen(false);
          void pageTool(activeId,action).then(setCapture).catch(e=>notify(String(e)));
          return;
        case "inspect":
          void pageTool(activeId,action).then(message=>{if(message)notify(message)}).catch(e=>notify(String(e)));
          return;
        case "keepAwake": {
          if(!/^https?:/.test(active.url))return notify("Open a website first");
          const host=new URL(active.url).hostname;
          const list=settings.sleep.exceptions;
          const exists=list.includes(host);
          setSettings(s=>({...s,sleep:{...s.sleep,exceptions:exists?list.filter(x=>x!==host):[...list,host]}}));
          notify(exists?"Removed sleep exception for "+host:"Keeping "+host+" awake");
          return;
        }
        case "privateWindow":return isPrivate&&!browserState.canReturn?addTab():switchSession();
        case "home": {
          const url=preferences.current.homePage;
          if(!url) return addTab();
          return openUrl(url,dark,false).then(applyState).catch(e=>notify(String(e)));
        }
        case "newTab": return addTab();
        case "quit":
          if (settings.askQuit && !(settings.askMany && browserState.tabs.length > 1)) {
            setPanel(null);
            setClosePrompt({ key: "askQuit", title: "Quit Micro?", detail: "This browser window will close.",
              action: "Quit Micro", confirm: quitMicro });
            return;
          }
          return void quitMicro().catch(e=>notify(String(e)));
        case "close": return closeTabAt(activeId);
        case "reopenTab":
          if (browserState.canReopen) reopenTab().then(applyState).catch(error => notify(String(error)));
          return;
        case "copyLink":
          if (/^https?:/.test(active.url)) navigator.clipboard.writeText(active.url).catch(() => notify("Could not copy the link."));
          return;
        case "address": return focusSearch();
        case "find": return openFind();
        case "reload": return reload();
        case "hardReload": return reload(true);
        case "back": return goHistory(-1);
        case "forward": return goHistory(1);
        case "bookmark": return toggleBookmark();
        case "sidebar":return toggleSidebar();
        case "bookmarkBar":
          setSettings(s=>s.tabLayout==="horizontal"?{...s,bookmarkBar:!s.bookmarkBar}:{...s,sidebarBookmarks:!s.sidebarBookmarks});
          return;
        case "bookmarkAll":return bookmarkAll();
        case "history":return openLibrary("history");
        case "bookmarks":return openLibrary("bookmarks");
        case "downloadPanel":return setPanel(p=>p?.kind==="downloads"?null:{kind:"downloads",ids:[]});
        case "downloads": return openDownloads();
        case "settings": return openSettings();
        case "next": case "previous":
          return selectTab(tabs[(index + (action === "next" ? 1 : -1) + tabs.length) % tabs.length].id);
        case "swap":
          if (browserState.split) reverseSplit().then(applyState).catch(console.error);
          return;
        case "split": {
          if (browserState.split) unsplitTabs().then(applyState).catch(console.error);
          else if (!active.url.startsWith("micro://")) {
            const partner = findSplitPartner();
            if (partner) splitTabs(partner.id, activeId).then(applyState).catch(console.error);
          }
        }
      }
    };
  });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.getModifierState("AltGraph")) return;
      if(document.querySelector("dialog[open][data-capture]"))return;
      if(panel?.kind==="downloads" && chord(event)===settings.shortcuts.downloadPanel){
        event.preventDefault();
        if (!event.repeat) setPanel(null);
        return;
      }
      if ((panel && panel.kind!=="zoom" && !companionSearch.view) || (event.target instanceof HTMLInputElement && event.target.getAttribute("role")==="combobox" && event.key==="Escape")) return;
      if (searchOpen && event.key === "Escape") {
        event.preventDefault();
        dismissSearch();
        return;
      }
      const key = chord(event);
      let action = actionNames.find(id => settings.shortcuts[id] === key);
      if (key === "/" && !(event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable]"))) action = "address";
      if (action) {
        event.preventDefault();
        if (event.repeat && !["next","previous","zoomIn","zoomOut"].includes(action)) return;
        run.current(action);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settings.shortcuts, searchOpen, dismissSearch,panel,companionSearch.view]);

  const handlers = useRef<BrowserEventHandlers | null>(null);
  useLayoutEffect(() => {
    handlers.current = {
      onConfirmClose: ([wholeWindow, scope, ids]) => {
        setPanel(null);
        if (searchOpen) dismissSearch();
        setClosePrompt(current => current ?? {
          key: wholeWindow ? "askMany" : "askLast",
          title: wholeWindow ? "Close all tabs?" : "Close the last tab?",
          detail: wholeWindow ? "You have " + ids.length + " tabs open in this browser window."
            : "This is the last tab in this profile.",
          action: wholeWindow ? "Close all" : "Close tab",
          confirm: () => acceptClose(wholeWindow, scope, ids),
        });
      },
      onPreview:url=>{
        setPreviewLocation("");
        setPreview(url);
        if(!url)void peek("close").catch(console.error);
      },
      onLocation:url=>{if(/^https?:/.test(url))setPreviewLocation(url)},
      onReturnVideo:returnVideo,
      onFloating:id=>{playerSource.current=id;setFloating(id)},
      onIcon,
      onPrivateLink:url=>{privateTab(dark,url).then(applyState).catch(console.error)},
      onLink:url=>{openUrl(url,dark,true).then(applyState).catch(console.error)},

      onDownloadResult:([name,success])=>{
        if (preferences.current.pet.enabled) petEvents.downloadResult(success);
        if(preferences.current.downloadAlerts)notify((success?"Downloaded ":"Download failed · ")+name,
          {label:"Downloads",run:openDownloads},"download:"+name);
      },
      onProgress:([path,time,received,total])=>setSamples(old=>({...old,[time+":"+path]:[received,total]})),
      onDownloads: setDownloadList,
      onOrganizer: ([kind,ids])=>setPanel({kind,ids}),
      onBookmarkSelection:savePages,
      onBookmark: bookmarkTab,
      onCopyLink: ({url}) => {
        navigator.clipboard.writeText(url).catch(() => notify("Could not copy the link."));
      },
      onClearSite: ({url, private: privateTab}) => {
        if (!privateTab && /^https?:/.test(url)) setClearSite(new URL(url).hostname);
      },
      onSavedPage: openBookmark,
      onBrowserState: applyState,
      onSharedPlayback:value=>{if(!isPrivate)setShared(value)},
      onPopupBlocked: (id,origin,embedded)=>setPopupBlocks(current=>
        current[id]?.origin===origin && current[id].embedded===embedded ? current : {...current,[id]:{origin,embedded}}),
      onOpenRequest: ({ url }) => {
        openUrl(url, dark, openLinksInNewTab).then(applyState).catch(console.error);
      },
      onPageZoom: (id,percent)=>{
        if((zooms.current.get(id)??settings.zoom)!==percent)showZoom(id,percent);
      },
      onShortcut: action => run.current(action),
      onTabHints: held => setCtrlHeld(settings.tabNumbers && held),
      onFocusElapsed: message=>notify(message,undefined,"focus-elapsed"),
      onPetCommand: command=>{
        if (!settings.pet.enabled) return;
        companionSearch.close();
        if (command === "hide") setSettings(current=>({...current,pet:{...current.pet,enabled:false,desktop:false}}));
        else if(!isPrivate) { openSettings(); setSettingsRequest({page:"Pets"}); }
        else notify("Open a regular window to change pet settings.");
      },
      onPetAt: (id,x,y)=>{
        if (id!==activeId || !companionSearch.enabled || settings.pet.desktop) return;
        const pane=document.querySelector<HTMLElement>(`[data-content-id="${id}"]`)?.getBoundingClientRect();
        companionSearch.open("search",false,pane ? {x:pane.left+pane.width*x/1000,y:pane.top+pane.height*y/1000} : undefined);
      },
      onReading: (id,percent) => {
        if (settings.readingProgress && id === activeId) {
          document.querySelector<HTMLElement>(`[role=tab][data-tab-id="${id}"]`)?.style.setProperty("--read",percent+"%");
        }
      },
      onTabUnresponsive: id => {
        if (id !== activeId) return;
        const url = active.url;
        notify("Page not responding. Reloading may lose edits.", {
          label:"Reload",
          run:()=>void getBrowserState().then(state=>{
            if(state.iconScope===browserState.iconScope && state.activeId===id &&
              state.tabs.some(tab=>tab.id===id && tab.url===url)) return reloadPage(id);
          }).catch(error=>notify(String(error))),
        }, "unresponsive:"+id);
      },
      onTabLoading: (id, isLoading) => {
        if(isLoading)setPopupBlocks(current=>{
          if(!current[id])return current;
          const next={...current};
          delete next[id];
          return next;
        });
        if (isLoading && settings.readingProgress) {
          document.querySelector<HTMLElement>(`[role=tab][data-tab-id="${id}"]`)?.style.removeProperty("--read");
        }

        setLoadingTabs((current) => ({ ...current, [id]: isLoading }));
      },
    };
  });

  // Keep subscriptions stable when theme, shortcut or tab callbacks change.
  useEffect(() => {
    let disposed = false;
    const subscription = listenBrowserEvents(() => disposed ? null : handlers.current);
    void subscription.catch(console.error);
    return () => {
      disposed = true;
      void subscription.then(stop => stop(), () => {});
    };
  }, []);

  return {
    sessionMotion,switchSession,privateCount:browserState.privateCount,canReturn:browserState.canReturn,
    styleTarget,siteStyle,siteCustomizations,closeStyle:()=>setEditor(null),
    capture,setCapture,toolsOpen,setToolsOpen,notesView,setNoteMode,closeNotes,dockWidth,dockRight,toggleNotes,canDock,newNote,requestNote,focus,tasks,openNotes,openTasks,taskStartScope,capturedTaskPage,icons,requestIcon,muteTabs,floating,returnVideo,failed:browserState.failed,failureReasons:browserState.failureReasons,notices,notify:settings.privacyFeedback?notify:()=>{},preview,previewLocation,showPreview,endPreview,dropEdge,
    splitDrag:{
      swap:()=>void reverseSplit().then(applyState).catch(()=>notify("Could not swap panes.")),
      preview:setDropEdge,
      eligible:(id:number)=>!split && id!==activeId && !active.url.startsWith("micro://") &&
        tabs.some(t=>t.id===id && t.group===active.group && t.pinned===active.pinned && !t.url.startsWith("micro://")),
      commit:async (id:number,edge:import("./components/useTabDrag").Edge)=>{
        try{
          const before=edge==="left"||edge==="top";
          let state=await splitTabs(before?id:activeId,before?activeId:id);
          if(edge==="top"||edge==="bottom")state=await setSplitOrientation("stacked");
          applyState(state);
        }catch(error){console.error(error);}
      }
    },
    loginStart,migrationProfiles,bringData,exportData,exportBackup,restoreBackup,isDefaultBrowser,defaultBrowser,appVersion,browserUpdates,openLibrary,openPrivacy,openTimeSettings,bookmarkAll,forgetVisits,blocked,manageDownloads, downloadList, openDownloads, settingsRequest,
    suggestions: { autocomplete:settings.autocomplete,
      engine:settings.provider?.enabled?settings.provider.url:SEARCH_URLS[settings.searchEngine]+"{query}", recentVisits:isPrivate?async()=>[]:recentVisits, suggestionBounds, tabs:tabs.filter(t=>t.id!==activeId), bookmarks:isPrivate?[]:settings.bookmarks,
      switchTo:(id:number)=>{setEditing(false);selectTab(id);} },
    blockerSettings,sitePermissions, popupSites:managePopupSites, popupBlocked, siteData, clearProfile,
    vertical,
    pageZoom,changeZoom,
    closePrompt, setClosePrompt,
    confirmClosing: async (prompt: ClosePrompt, remember: boolean) => {
      if (prompt.key !== "askGroup") await flushNotes();
      if (remember && !isPrivate) {
        const next = { ...preferences.current, [prompt.key]: false };
        saveSettings(next, storage);
        setSettings(next);
        await flushShell();
      }
      await prompt.confirm();
      setClosePrompt(null);
    },
    collapsed, iconRail, toggleSidebar, sidebarReveal, overlay, addPane,
    glassStatus, ctrlHeld, orderedTabs, tabSearch, setTabSearch, pageTool, palettePreview,previewPalette,allTabs:browserState.tabs,panel,setPanel,space,spaces:browserState.spaces,groups,
    organize: async (action:import("../browser/types").Organization) => {
      applyState(await organizeTabs(action));
      if(action.kind!=="order") setPanel(null);
    },
    caption,
    sidebarHidden,
    railRef,headerRef,headerHeight,
    slidePage,animateCaption,
    searchOpen,backdrop,companionSearch,showPetMenu:()=>void petMenu().catch(error=>notify(String(error))),
    submitCompanion:()=>companionSearch.submit(async url=>applyState(await openUrl(url,dark,true))),
    dismissSearch,
    homeRef,
    openEngineMenu,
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
    ...profileControls,
    openProfiles:()=>{closeNotes();openSettings();setSettingsRequest({page:"Profiles"})},
    openSettings,
    resolvedTheme,
    addressRef,
    focusSearch,
    addTab,
    selectTab,
    bringIntoSplit(blankId: number, partnerId: number, id: number) {
      fillSplit(blankId, partnerId, id).then(applyState).catch(error => {
        notify("Could not bring that tab into split view. Try another open tab.");
        console.error(error);
      });
    },
    closeTab: closeTabAt,
    shared:isPrivate?null:shared,stopShared,
    sleeping: browserState.sleeping,
    split: browserState.split, resizeSplit,
    openSplitMenu,
    setup,setSetup,
    async startTour(){
      // Use a shell page so a native website cannot cover the guide.
      const state=latest.current;
      const home=state.tabs.find(tab=>!tab.url&&!tab.private&&tab.space===active.space&&!tab.group&&!tab.pinned);
      try{
        if(!home)applyState(await createTab());
        else if(home.id!==state.activeId)applyState(await activateTab(home.id));
        setSetup("tour");
      }catch{notify("Could not open the tour. Try again from Settings > Help.")}
    },
    async pinSites(urls:string[]){
      for(const url of urls){
        const existing=latest.current.tabs.find(t=>t.space===active.space&&t.url===url);
        if(existing?.pinned)continue;
        const id=existing?.id??(await openUrl(url,dark,true)).activeId;
        applyState(await organizeTabs({kind:"pin",ids:[id],pinned:true}));
      }
    },
    chromeMenuItems, microCommands, goSettings, samples, tone, clearSite, setClearSite,
    navigate,
    navigation:browserState.navigation[activeId]??[!nativeNavigation,!nativeNavigation],goHistory,
    reload,
    loading, loadingTabs, petEvents,
    stopLoading,
    findOpen,
    findQuery,
    findRef,
    openFind,
    closeFind,
    searchPage,
    bookmarks: settings.bookmarks,
    isBookmarked: settings.bookmarks.some((bookmark) => bookmark.url === active.url),
    toggleBookmark,bookmarkMenu,
    openBookmark,
  };
}
