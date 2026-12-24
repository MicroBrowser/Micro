export const actions = {
  petSearch:["Companion search","Ctrl+Alt+P"],
  petVoice:["Companion microphone","Ctrl+Shift+M"],
  petHistory:["Companion search history","Ctrl+Alt+H"],
  petListening:["Companion listening controls","Ctrl+Alt+M"],
  capture:["Capture visible page","Ctrl+Alt+E"],
  inspect:["Web Inspector","Ctrl+Shift+I"],
  hideElements:["Hide or move page elements","Ctrl+Shift+H"],
  siteStyle:["Edit site style","Ctrl+Shift+Y"],
  showHidden:["Restore hidden or moved elements","Ctrl+Shift+U"],
  keepAwake:["Keep this site awake","Ctrl+Alt+K"],
  floatVideo:["Float video","Ctrl+Shift+P"],
  privateWindow:["Toggle private browsing","Ctrl+Shift+N"],
  notes: ["Notes", "Ctrl+Shift+E"],
  tasks: ["Tasks", "Ctrl+Shift+K"],
  time: ["Time", "Ctrl+Shift+F"],
  newNote: ["New note", "Ctrl+Alt+N"],
  newTab: ["New tab", "Ctrl+T"],
  quit: ["Quit Micro","Ctrl+Q"],
  close: ["Close tab", "Ctrl+W"],
  reopenTab: ["Reopen closed tab", "Ctrl+Shift+T"],
  tab1: ["Tab 1", "Ctrl+1"],
  tab2: ["Tab 2", "Ctrl+2"],
  tab3: ["Tab 3", "Ctrl+3"],
  tab4: ["Tab 4", "Ctrl+4"],
  tab5: ["Tab 5", "Ctrl+5"],
  tab6: ["Tab 6", "Ctrl+6"],
  tab7: ["Tab 7", "Ctrl+7"],
  tab8: ["Tab 8", "Ctrl+8"],
  tab9: ["Tab 9", "Ctrl+9"],
  lastTab: ["Last tab", "Ctrl+Shift+9"],
  searchTabs: ["Search open tabs", "Ctrl+Shift+A"],
  next: ["Next tab", "Ctrl+Tab"],
  previous: ["Previous tab", "Ctrl+Shift+Tab"],
  address: ["Address bar", "Ctrl+L"],
  find: ["Find in page", "Ctrl+F"],
  zoomIn: ["Zoom in", "Ctrl++"],
  zoomOut: ["Zoom out", "Ctrl+-"],
  zoomReset: ["Reset zoom", "Ctrl+0"],
  reload: ["Reload", "Ctrl+R"],
  hardReload: ["Reload without cache", "Ctrl+Shift+R"],
  home: ["Home page","Alt+Home"],
  back: ["Back", "Alt+ArrowLeft"],
  forward: ["Forward", "Alt+ArrowRight"],
  bookmark: ["Bookmark page", "Ctrl+D"],
  copyLink: ["Copy page link", "Ctrl+Shift+C"],
  bookmarks:["Bookmarks manager","Ctrl+Shift+O"],
  bookmarkBar:["Toggle bookmarks bar","Ctrl+Shift+B"],
  bookmarkAll:["Bookmark all tabs","Ctrl+Shift+D"],
  history:["History","Ctrl+H"],
  downloadPanel:["Recent downloads","Ctrl+Shift+J"],
  downloads: ["Downloads", "Ctrl+J"],
  settings: ["Settings", "Ctrl+,"],
  sidebar:["Toggle sidebar","Ctrl+Alt+S"],
  split: ["Split with previous tab / unsplit", "Ctrl+Shift+S"],
  swap: ["Swap split panes", "Ctrl+Shift+X"],
} as const;

export type Action = keyof typeof actions;
export type Shortcuts = Record<Action, string>;
export const actionNames = Object.keys(actions) as Action[];
export const defaults = Object.fromEntries(actionNames.map(id => [id, actions[id][1]])) as Shortcuts;

export function loadShortcuts(raw?: Partial<Shortcuts>, legacy = false): Shortcuts {
  const result = { ...defaults };
  if (legacy && raw?.capture === "Ctrl+Shift+E" && (!raw.notes || raw.notes === "Ctrl+Alt+E") &&
      !Object.entries(raw).some(([key, value]) => key !== "notes" && value === "Ctrl+Alt+E")) {
    raw = { ...raw, capture: defaults.capture, notes: defaults.notes };
  }
  for (const id of actionNames) {
    const value = raw?.[id];
    if (typeof value === "string" && /^(Ctrl\+(Alt\+)?|Alt\+)(Shift\+)?([A-Z0-9,+-]|Tab|Home|ArrowLeft|ArrowRight)$/.test(value)) result[id] = value;
  }
  // Give older custom bindings precedence over newly introduced defaults.
  const added:Action[] = ["lastTab","searchTabs","quit","bookmarkBar","hideElements","showHidden","siteStyle","tab1","tab2","tab3","tab4","tab5","tab6","tab7","tab8","tab9","reopenTab","copyLink","petSearch","petVoice","petHistory","petListening"];
  const used = new Set(actionNames.filter(id => !added.includes(id) || raw?.[id]).map(id => result[id]));
  for (const id of added) {
    if (!raw?.[id] && used.has(result[id])) {
      for (const key of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
        const candidate = "Ctrl+Alt+Shift+" + key;
        if (used.has(candidate)) continue;
        result[id] = candidate;
        break;
      }
    }
    used.add(result[id]);
  }
  return new Set(Object.values(result)).size === actionNames.length ? result : defaults;
}

export function chord(event: KeyboardEvent) {
  const key = event.key === "=" ? "+" : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  return [event.ctrlKey || event.metaKey ? "Ctrl" : "", event.altKey ? "Alt" : "",
    event.shiftKey && key!=="+" ? "Shift" : "", key].filter(Boolean).join("+");
}

export const zoomLevels=[50,67,75,80,90,100,110,125,150,175,200];
export function stepZoom(current:number,direction:number) {
  if(direction>0) return zoomLevels.find(level=>level>current) ?? 200;
  for(let i=zoomLevels.length-1;i>=0;i--) if(zoomLevels[i]<current)return zoomLevels[i];
  return 50;
}
