import type { Tab } from "./types";

// The expanded sidebar places folders above loose tabs. Split panes share
// one position in the strip, in left-to-right or top-to-bottom order.
export function numberedTabs(tabs: Tab[], foldersFirst: boolean, split?: { firstId: number; secondId: number } | null) {
  const first = split && tabs.find(t => t.id === split.firstId);
  const second = split && tabs.find(t => t.id === split.secondId);
  const pins: Tab[] = [], grouped: Tab[] = [], loose: Tab[] = [];
  let paired = false;
  for (const tab of tabs) {
    const lane = foldersFirst && tab.group !== null ? grouped : loose;
    if (first && second && (tab === first || tab === second)) {
      if (!paired) lane.push(first, second);
      paired = true;
    } else if (tab.pinned) pins.push(tab);
    else lane.push(tab);
  }
  return pins.concat(grouped, loose);
}

export function tabIndex(digits: string, extended: boolean, count: number) {
  if (!/^[1-9][0-9]*$/.test(digits)) return -1;
  if (!extended && digits.length > 1) return -1;
  const number = !extended && digits === "9" ? count : Number(digits);
  return number <= count ? number - 1 : -1;
}
