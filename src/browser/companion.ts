import { SEARCH_URLS, SEARCH_LABELS, type BrowserSettings } from "./types";
import type { SearchSite } from "./search";

export type SearchEntry = {query:string; provider:string; count:number; time:number};
export type SearchLog = {recent:SearchEntry[]; frequent:SearchEntry[]};

export function matchingSearches(log:SearchLog, text:string, available:SearchSite[], provider:string, history:boolean){
  const term=text.trim().toLowerCase();
  if(!term)return [];
  const allowed=new Set(available.map(site=>site.url));
  const seen=new Set<string>();
  const matches:SearchEntry[]=[];
  for(const item of history?[...log.frequent,...log.recent]:log.frequent){
    const query=item.query.toLowerCase();
    const key=item.provider+"\\n"+query;
    if(!allowed.has(item.provider)||(provider&&provider!==item.provider)||!query.includes(term)||query===term||seen.has(key))continue;
    seen.add(key);
    matches.push(item);
  }
  return matches.sort((a,b)=>Number(b.query.toLowerCase().startsWith(term))-Number(a.query.toLowerCase().startsWith(term))
    || b.count-a.count || b.time-a.time).slice(0,3);
}

export function frequentSites(entries:SearchEntry[],available:SearchSite[]) {
  const counts=new Map<string,number>();
  for (const {provider,count} of entries) counts.set(provider,(counts.get(provider)??0)+count);
  return available.filter(site=>(counts.get(site.url)??0)>1)
    .sort((a,b)=>counts.get(b.url)!-counts.get(a.url)!).slice(0,3);
}

export function companionSites(s:BrowserSettings) {
  const sites = [...s.searchSites];
  const engine = s.provider?.enabled ? s.provider : {
    name:SEARCH_LABELS[s.searchEngine], url:SEARCH_URLS[s.searchEngine]+"{query}",
  };
  if (!sites.some(site=>site.url===engine.url)) sites.push({...engine, enabled:true, keys:""});
  return sites;
}

export function providerMatches(raw:string, sites:SearchSite[]){
  const token=raw.trimStart().replace(/^!/,"").toLowerCase();
  if(!token||/\s/.test(token))return [];
  return sites.filter(site=>site.enabled && (site.name.toLowerCase().startsWith(token) ||
    site.keys.toLowerCase().split(/\s+/).some(key=>key.startsWith(token))));
}

export function typedSite(raw:string, sites:SearchSite[]) {
  const key=raw.trimStart().split(/\s+/,1)[0].replace(/^!/,"").toLowerCase();
  return key ? sites.find(site=>site.keys.toLowerCase().split(/\s+/).includes(key)) : undefined;
}

export function companionQuery(raw:string, s:BrowserSettings, selected="") {
  const sites=companionSites(s);
  let query=raw.trim().replace(/\s+/g," ");
  if (!query) throw Error("Enter a search first.");
  let site: SearchSite|undefined;
  if (selected) {
    site=sites.find(item=>item.url===selected);
    if (!site) throw Error("This provider is no longer available. Choose another.");
  } else {
    const words=query.split(" ");
    const index=words.findIndex(word=>word.startsWith("!"));
    const key= index>=0 ? words[index].slice(1) : words[0];
    site=sites.find(item=>item.keys && item.keys.toLowerCase().split(/\s+/).includes(key.toLowerCase()));
    if (index>=0 && !site) throw Error("Unknown search shortcut. Choose a provider or check Settings > Search.");
    if (index>=0 || (site && words.length>1)) {
      words.splice(Math.max(0,index),1);
      query=words.join(" ");
    } else {
      site=undefined;
      const spoken=query.replace(/^(?:search|find|look up)\s+/i,"")
        .replace(/\bgit hub\b/ig,"GitHub").replace(/\byou tube\b/ig,"YouTube");
      const lower=spoken.toLowerCase();
      for (const item of [...sites].sort((a,b)=>b.name.length-a.name.length)) {
        const name=item.name.toLowerCase();
        if (lower.startsWith(name+" for ")) {
          site=item; query=spoken.slice(name.length+5); break;
        }
        if (lower.endsWith(" on "+name)) {
          site=item; query=spoken.slice(0,-name.length-4); break;
        }
      }
      if (!site && /^play\s+/i.test(query)) {
        site=sites.find(item=>item.name==="YouTube");
        if (!site) throw Error("YouTube is unavailable. Check Settings > Search.");
      }
      if (site?.name==="YouTube") query=query.replace(/^play\s+/i,"");
    }
  }
  if (!site) {
    const url=s.provider?.enabled ? s.provider.url : SEARCH_URLS[s.searchEngine]+"{query}";
    site=sites.find(item=>item.url===url);
  }
  if (!site || !site.enabled || s.companion.excluded.includes(site.url))
    throw Error(`${site?.name ?? "This provider"} is disabled. Choose an enabled provider or change Settings > Pets.`);
  if (!query.trim()) throw Error("Add a search after the provider name.");
  return {query,provider:site.url,url:site.url.replace("{query}",encodeURIComponent(query))};
}

export function readLog(value:string|null): SearchLog {
  const data=value?JSON.parse(value):null;
  function entries(list:unknown) {
    if (!Array.isArray(list)) return [];
    return list.filter((e):e is SearchEntry=>typeof e?.query==="string" && typeof e.provider==="string" &&
      Number.isFinite(e.time) && Number.isSafeInteger(e.count) && e.count>0).slice(0,50);
  }
  return {recent:entries(data?.recent),frequent:entries(data?.frequent)};
}

export function recordSearch(log:SearchLog, prefs:BrowserSettings["companion"], query:string,provider:string) {
  const same=(e:SearchEntry)=>e.provider===provider && e.query.toLowerCase()===query.toLowerCase();
  const item={query,provider,count:1,time:Date.now()};
  const frequent={...item,count:1+(log.frequent.find(same)?.count??0)};
  return {
    recent:prefs.history ? [item,...log.recent].slice(0,50) : log.recent,
    frequent:prefs.recommend ? [frequent,...log.frequent.filter(e=>!same(e))]
      .sort((a,b)=>b.count-a.count || b.time-a.time).slice(0,50) : log.frequent,
  };
}
