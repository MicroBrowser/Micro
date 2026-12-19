export const actions = {
  newTab: ["New tab", "Ctrl+T"],
  close: ["Close tab", "Ctrl+W"],
  next: ["Next tab", "Ctrl+Tab"],
  previous: ["Previous tab", "Ctrl+Shift+Tab"],
  address: ["Address bar", "Ctrl+L"],
  find: ["Find in page", "Ctrl+F"],
  reload: ["Reload", "Ctrl+R"],
  hardReload: ["Reload without cache", "Ctrl+Shift+R"],
  back: ["Back", "Alt+ArrowLeft"],
  forward: ["Forward", "Alt+ArrowRight"],
  bookmark: ["Bookmark page", "Ctrl+D"],
  downloads: ["Downloads", "Ctrl+J"],
  settings: ["Settings", "Ctrl+,"],
  split: ["Split with previous tab / unsplit", "Ctrl+Shift+S"],
  swap: ["Swap split panes", "Ctrl+Shift+X"],
} as const;

export type Action = keyof typeof actions;
export type Shortcuts = Record<Action, string>;
export const actionNames = Object.keys(actions) as Action[];
export const defaults = Object.fromEntries(actionNames.map(id => [id, actions[id][1]])) as Shortcuts;

export function loadShortcuts(raw?: Partial<Shortcuts>): Shortcuts {
  const result = { ...defaults };
  for (const id of actionNames) {
    const value = raw?.[id];
    if (typeof value === "string" && /^(Ctrl\+(Alt\+)?|Alt\+)(Shift\+)?([A-Z0-9,]|Tab|ArrowLeft|ArrowRight)$/.test(value)) result[id] = value;
  }
  return new Set(Object.values(result)).size === actionNames.length ? result : defaults;
}

export function chord(event: KeyboardEvent) {
  const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
  return [event.ctrlKey || event.metaKey ? "Ctrl" : "", event.altKey ? "Alt" : "",
    event.shiftKey ? "Shift" : "", key].filter(Boolean).join("+");
}
