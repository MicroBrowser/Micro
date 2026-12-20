import { actions, type Action } from "./shortcuts.ts";
import type { Bookmark, Tab } from "./types";

export type Visit = Bookmark & { time?:number; visits: number };
export type Suggestion = Bookmark & { source: "Tab" | "Bookmark" | "History" | "Command" | "Search"; command?:Action; id?: number };

// Tab completes an address without invoking the suggestion's navigation action.
export function completion(options:Suggestion[],cursor:number,value:string,current?:string) {
  const typed=value.trim() && value!==current;
  const option=cursor<0 ? (typed ? options[0] : undefined) : options[cursor];
  return option?.url!==value ? option : undefined;
}

export function suggest(query:string, tabs:Tab[], bookmarks:Bookmark[], history:Visit[]):Suggestion[] {
  if(query.trimStart().startsWith(">")){
    const text=query.trim().slice(1).trim().toLowerCase();
    return (Object.keys(actions) as Action[])
      .filter(id=>id!=="close" && (id+" "+actions[id][0]).toLowerCase().includes(text))
      .slice(0,6).map(command=>({source:"Command",command,title:actions[command][0],url:">"+actions[command][0]}));
  }
  const terms = query.trim().toLowerCase().split(/\s+/);
  const matches = new Map<string,Suggestion & {score:number}>();
  function add(item:Bookmark, source:Suggestion["source"], weight:number, id?:number) {
    if (!/^https?:\/\//i.test(item.url)) return;
    const url = item.url.replace(/^https?:\/\/(www\.)?/i,"").toLowerCase();
    const title = item.title.toLowerCase();
    if (!terms.every(term => url.includes(term) || title.includes(term))) return;
    const score = weight + (url.startsWith(terms[0]) ? 80 : title.startsWith(terms[0]) ? 40 : 0);
    if ((matches.get(item.url)?.score ?? -1) < score)
      matches.set(item.url,{url:item.url,title:item.title,source,id,score});
  }
  history.forEach((visit,i)=>add(visit,"History",20/(1+i/8)+Math.min(visit.visits,10)));
  bookmarks.forEach(item=>add(item,"Bookmark",32));
  tabs.forEach(tab=>add(tab,"Tab",36,tab.id));
  return [...matches.values()].sort((a,b)=>b.score-a.score).slice(0,6);
}
