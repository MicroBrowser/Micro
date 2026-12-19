import type { BrowserState } from "./types";

/** Opening a saved page should preserve both the current space and any work in the active tab. */
export function bookmarkTarget({tabs,activeId}:BrowserState,url:string) {
  const current=tabs.find(tab=>tab.id===activeId);
  const match=current?.url===url ? current : tabs.find(tab=>tab.space===current?.space && tab.url===url);
  return match ? {kind:"focus" as const,id:match.id} : {kind:"open" as const,newTab:!!current?.url};
}
