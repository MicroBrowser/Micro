export type SearchSite = {
  name:string;
  keys:string;
  url:string;
  enabled:boolean;
  icon?:string;
  custom?:boolean;
};

const providers = [
  ["Google","g google","www.google.com/search?q=","google"],
  ["DuckDuckGo","d ddg duckduckgo","duckduckgo.com/?q=","duckduckgo"],
  ["Bing","b bing","www.bing.com/search?q=","bing"],
  ["Brave","br brave","search.brave.com/search?q=","brave"],
  ["Kagi","k kagi","kagi.com/search?q="],
  ["Perplexity","pplx perplexity","www.perplexity.ai/search?q="],
  ["ChatGPT","gpt chatgpt","chatgpt.com/?q="],
  ["Claude","cl claude","claude.ai/new?q="],
  ["Wikipedia","w wiki wikipedia","en.wikipedia.org/wiki/Special:Search?search="],
  ["YouTube","yt youtube","www.youtube.com/results?search_query="],
  ["Google Images","gi images","www.google.com/search?tbm=isch&q=","google"],
  ["Google Maps","gm maps","www.google.com/maps/search/?api=1&query=","google"],
  ["GitHub","gh github","github.com/search?q="],
  ["Reddit","r reddit","www.reddit.com/search/?q="],
  ["X","x twitter","x.com/search?q="],
  ["Amazon","a amazon","www.amazon.com/s?k="],
  ["MDN","mdn","developer.mozilla.org/en-US/search?q="],
  ["Stack Overflow","so stackoverflow","stackoverflow.com/search?q="],
  ["Hacker News","hn hackernews","hn.algolia.com/?query="],
  ["Translate","tr translate","translate.google.com/?sl=auto&tl=en&text="],
  ["eBay","e ebay","www.ebay.com/sch/i.html?_nkw="],
  ["Wolfram Alpha","wa wolfram","www.wolframalpha.com/input?i="],
  ["ArchWiki","aw archwiki","wiki.archlinux.org/index.php?search="],
  ["docs.rs","docsrs","docs.rs/releases/search?query="],
  ["Twitch","tw twitch","www.twitch.tv/search?term="],
  ["Spotify","sp spotify","open.spotify.com/search/"],
  ["Startpage","startpage","www.startpage.com/sp/search?query=","startpage"],
  ["Internet Archive","ia archive","archive.org/search?query="],
];

export const defaultSites:SearchSite[]=providers.map(([name,keys,base,icon])=>({
  name,keys,url:"https://"+base+"{query}",icon,enabled:true,
}));

export function validSite(site:SearchSite, others:SearchSite[]) {
  if(!site || typeof site.keys!=="string" || typeof site.name!=="string" || typeof site.url!=="string"
    || typeof site.enabled!=="boolean" || !site.name.trim() || new TextEncoder().encode(site.name).length>80
    || /[\x00-\x1f\x7f]/.test(site.name+site.url) || new TextEncoder().encode(site.url).length>2048) return false;
  const keys=site.keys.trim().toLowerCase().split(/\s+/);
  const taken=new Set(others.flatMap(item=>item.keys.toLowerCase().split(/\s+/)));
  if(keys.length>8 || new Set(keys).size!==keys.length || keys.some(k=>taken.has(k)||!/^[a-z0-9_-]{1,32}$/.test(k)))return false;
  if(site.url.split("{query}").length!==2)return false;
  try {
    const url=new URL(site.url.replace("{query}","micro-query"));
    return url.protocol==="https:"&&!url.username&&!url.password&&!url.hash
      && !/^(?:(?:tauri|ipc|asset)\.localhost|micro\.internal)\.*$/i.test(url.hostname)
      && !url.hostname.includes("micro-query") && (url.pathname+url.search).includes("micro-query");
  } catch {return false;}
}

export function readSites(raw:unknown):SearchSite[] {
  if(!Array.isArray(raw)||!raw.length||raw.length>128)return defaultSites;
  const sites:SearchSite[]=[];
  for(const site of raw){
    if(!validSite(site,sites))return defaultSites;
    sites.push(site);
  }
  return sites;
}

// Common words and abbreviations require an explicit ! to avoid hijacking prose.
const explicit=new Set("so aw gm gl gr tw wa ia tr sp ok hi no yo go to in on at it is me my we us or an as be do he if of up ya lol omg idk brb btw hey yes google brave perplexity wiki images maps twitter crates crate translate rust twitch archive".split(" "));
export function shortcutURL(input:string,sites:SearchSite[]) {
  const words=input.trim().split(/\s+/);
  const first=words[0].toLowerCase();
  const lookup=(key:string)=>sites.find(s=>s.enabled&&s.keys.toLowerCase().split(/\s+/).includes(key));
  let site=words.length>1&&first.length>1&&!explicit.has(first)?lookup(first):undefined;
  let index=0;
  if(!site) {
    index=words.findIndex(word=>word.startsWith("!")&&!!lookup(word.slice(1).toLowerCase()));
    if(index<0)return;
    site=lookup(words[index].slice(1).toLowerCase());
  }
  if(!site)return;
  words.splice(index,1);
  return words.length?site.url.replace("{query}",encodeURIComponent(words.join(" "))):new URL(site.url).origin+"/";
}

export type Provider={name:string;url:string;suggestions:string;enabled:boolean};
export function readProvider(value:unknown):Provider|undefined{
  if(!value||typeof value!=="object")return;
  const {name,url,suggestions,enabled}=value as Provider;
  const valid=(url:string)=>validSite({name,url,keys:"custom",enabled},[]);
  if(valid(url)&&typeof suggestions==="string"&&(!suggestions||valid(suggestions)))return {name,url,suggestions,enabled};
}

// Only send plain searches. Keep address, command and shortcut input local.
export function suggestible(input:string,sites:SearchSite[]){
  return input.length>=3&&input.length<=120&&/^[\p{L}\p{N} '-]+$/u.test(input)
    && !/^localhost\b/i.test(input)&&!shortcutURL(input,sites);
}
export async function remoteSearch(provider:Provider,input:string,sites:SearchSite[],signal:AbortSignal){
  if(!provider.enabled||!provider.suggestions||!suggestible(input,sites))return [];
  const response=await fetch(provider.suggestions.replace("{query}",encodeURIComponent(input)),{
    credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",redirect:"error",signal
  });
  if(!response.ok||!response.body)return [];
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let bytes=0,text="";
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    bytes+=value.byteLength;
    if(bytes>65536){await reader.cancel();return []}
    text+=decoder.decode(value,{stream:true});
  }
  const data=JSON.parse(text+decoder.decode());
  if(!Array.isArray(data)||!Array.isArray(data[1]))return [];
  return [...new Set<string>(data[1].filter((v:unknown)=>typeof v==="string"&&v!==input&&suggestible(v,sites)))].slice(0,3);
}
