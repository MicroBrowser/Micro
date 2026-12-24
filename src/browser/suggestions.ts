import type { Bookmark, Tab } from "./types";

export type Visit = Bookmark & { time?:number; visits: number; search?:string };
export type Suggestion = Bookmark & { source: "Tab" | "Bookmark" | "History"; id?: number; search?:string };

// Tab completes an address without invoking the suggestion's navigation action.
export function completion(options:Suggestion[],cursor:number,value:string,current?:string) {
  const typed=value.trim() && value!==current;
  const option=cursor<0 ? (typed ? options[0] : undefined) : options[cursor];
  return option?.url!==value ? option : undefined;
}

// Decode searches from the active engine once per local history read.
export function withSearchTerms(visits:Visit[],template:string){
  if(!template?.includes("{query}"))return visits;
  let engine:URL;
  try{engine=new URL(template)}catch{return visits}
  const key=Array.from(engine.searchParams).find(([,value])=>value==="{query}")?.[0];
  if(!key)return visits;
  return visits.map(visit=>{
    if(!visit.url.startsWith(engine.origin))return visit;
    try{
      const page=new URL(visit.url);
      if(page.origin!==engine.origin||page.pathname!==engine.pathname)return visit;
      const search=page.searchParams.get(key)?.trim();
      if(search&&search.length<=512&&!/[\r\n]/.test(search))return {...visit,search};
    }catch{ /* Ignore malformed history entries. */ }
    return visit;
  });
}

// Only preview a matching prefix. Keep the typed query intact until acceptance.
export function inlineSuffix(value:string,option?:Suggestion){
  if(!option || !value)return "";
  if(option.search?.toLowerCase().startsWith(value.toLowerCase()))return option.search.slice(value.length);
  if(/\s/.test(value)||/^https?:\/\/[^/]*@/i.test(option.url))return "";
  const target=option.url.replace(/[?#].*$/,"").replace(/\/$/,"");
  const forms=[target,target.replace(/^https?:\/\//i,""),target.replace(/^https?:\/\/(www\.)?/i,"")];
  const match=forms.find(form=>form.toLowerCase().startsWith(value.toLowerCase()));
  return match?.slice(value.length)??"";
}

export function suggest(query:string, tabs:Tab[], bookmarks:Bookmark[], history:Visit[]):Suggestion[] {
  const terms = query.trim().toLowerCase().split(/\s+/);
  const matches = new Map<string,Suggestion & {score:number}>();
  function add(item:Bookmark & {search?:string}, source:Suggestion["source"], weight:number, id?:number) {
    if (!/^https?:\/\//i.test(item.url)) return;
    const url = item.url.replace(/^https?:\/\/(www\.)?/i,"").toLowerCase();
    const title = (item.search?item.search+" "+item.title:item.title).toLowerCase();
    if (!terms.every(term => url.includes(term) || title.includes(term))) return;
    const score = weight + (url.startsWith(terms[0]) ? 80 : title.startsWith(terms[0]) ? 40 : 0);
    if ((matches.get(item.url)?.score ?? -1) < score)
      matches.set(item.url,{url:item.url,title:item.search||item.title,source,id,score,...(item.search?{search:item.search}:{})});
  }
  history.forEach((visit,i)=>add(visit,"History",20/(1+i/8)+Math.min(visit.visits,10)));
  bookmarks.forEach(item=>add(item,"Bookmark",32));
  tabs.forEach(tab=>add(tab,"Tab",36,tab.id));
  return [...matches.values()].sort((a,b)=>b.score-a.score).slice(0,6);
}
