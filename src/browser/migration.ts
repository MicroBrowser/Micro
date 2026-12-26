import { unlockBackup } from "./backup.ts";
import type { Bookmark } from "./types";
import type { Visit } from "./suggestions";

export function mergeBookmarks(existing: Bookmark[], incoming: Bookmark[]) {
  const result = [...existing];
  const seen = new Set(existing.map(item => URL.canParse(item.url) ? new URL(item.url).href : item.url));
  for (const item of incoming) {
    if (!URL.canParse(item.url)) continue;
    const url = new URL(item.url);
    if (!["http:", "https:"].includes(url.protocol) || url.hostname === "micro.internal" ||
        url.username || url.password || url.href.length > 2048 || seen.has(url.href)) continue;
    seen.add(url.href);
    result.push({ url: url.href, title: item.title.trim().slice(0, 256) || url.hostname });
  }
  return result;
}

export async function readBookmarks(file: File): Promise<Bookmark[]> {
  if (file.size > 16 * 1024 * 1024) throw Error("Choose a bookmarks file under 16 MB.");
  // Template contents stay inert. Only plain text and literal URLs leave the fragment.
  const template = document.createElement("template");
  template.innerHTML = await file.text();
  const links = Array.from(template.content.querySelectorAll("a[href]"));
  if (!links.length) throw Error("No bookmarks found. Choose a browser bookmarks HTML file.");
  return links.map(link => ({url: link.getAttribute("href")!, title: link.textContent ?? ""}));
}

const escapeHTML = (s:string) => s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");

export function bookmarkHTML(items: Bookmark[]) {
  return ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>', '<H1>Bookmarks</H1>', '<DL><p>',
    ...items.map(item => '<DT><A HREF="' + escapeHTML(item.url) + '">' + escapeHTML(item.title) + '</A>'),
    '</DL><p>'].join("\r\n");
}

export function historyCSV(items: Visit[]) {
  const quote = (s:string) => '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : "") + s.replace(/"/g,'""') + '"';
  return ["Last visited,Title,URL,Visits", ...items.map(item =>
    [item.time ? new Date(item.time).toISOString() : "", quote(item.title), quote(item.url), item.visits].join(",")
  )].join("\r\n");
}

export type ImportRow=[url:string,title:string,time:number,visits:number];

// CSV with quoted commas, embedded line breaks and doubled quotes.
function* records(text:string) {
  let fields:string[]=[], field="", quoted=false, ended=false;
  for(let i=0;i<=text.length;i++){
    const ch=text[i]??"\n";
    if(quoted){
      if(ch!=='"')field+=ch;
      else if(text[i+1]==='"'){field+='"';i++;}
      else {quoted=false;ended=true;}
    }else if(ch==="," || ch==="\r" || ch==="\n"){
      fields.push(field);
      if(fields.length>128)throw Error("Too many columns in history file.");
      field="";ended=false;
      if(ch!==","){
        if(fields.some(Boolean))yield fields;
        fields=[];
        if(ch==="\r" && text[i+1]==="\n")i++;
      }
    }else if(ch==='"' && !field && !ended)quoted=true;
    else if(ended || ch==='"')throw Error("Invalid quoting in history CSV.");
    else field+=ch;
  }
  if(quoted)throw Error("Unclosed quote in history CSV.");
}

export function parseHistory(text:string){
  const csv=records(text.replace(/^\uFEFF/,""));
  const header:string[]=csv.next().value??[];
  const col=(...names:string[])=>header.findIndex(h=>names.includes(h.trim().toLowerCase()));
  const address=col("url","address"), date=col("date","last visited","last visit time","time"), title=col("title"), count=col("visits","visit count");
  if(address<0||date<0)throw Error("Expected URL and Date or Last visited columns.");
  const visits=new Map<string,ImportRow>();
  let total=0;
  for(const row of csv){
    if(++total>250000)throw Error("Choose a history file with at most 250,000 rows.");
    const raw=row[address]?.trim(), stamp=row[date]?.trim();
    const time=stamp===""?0:Date.parse(stamp);
    const n=count<0?1:Number(row[count]);
    if(!raw||raw.length>2048||!URL.canParse(raw)||!Number.isFinite(time)||!Number.isInteger(n)||n<1||n>4294967295)continue;
    const url=new URL(raw);
    if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.hostname==="micro.internal")continue;
    url.hash="";
    const old=visits.get(url.href);
    const label=(row[title]||url.hostname).replace(/^'(?=\s*[=+@-])/,"").slice(0,160);
    visits.set(url.href,[url.href,old&&old[2]>time?old[1]:label,Math.max(time,old?.[2]??0),
      Math.min(4294967295,(old?.[3]??0)+n)]);
  }
  if(!visits.size)throw Error("No usable history entries found.");
  return {rows:[...visits.values()].sort((a,b)=>b[2]-a[2]),total};
}

type PortableProfile={sites?:Record<string,{css?:string;pages:unknown}>};
export function reviewSites(text:string,selection:string){
  const {profiles}:{profiles:PortableProfile[]}=JSON.parse(text);
  return profiles.flatMap((profile,index)=>selection!==""&&Number(selection)!==index ? [] :
    Object.entries(profile.sites??{}).map(([site,edits])=>({
      index,site,key:JSON.stringify([index,site]),css:!!edits?.css,pages:Object.keys(edits?.pages??{}).length
    })));
}
export function approvedArchive(text:string,selected:readonly string[]){
  const data=JSON.parse(text);
  const allowed=new Set(selected);
  data.profiles.forEach((profile:PortableProfile,index:number)=>{
    for(const site of Object.keys(profile.sites??{})){
      if(!allowed.has(JSON.stringify([index,site])))delete profile.sites![site];
    }
  });
  return JSON.stringify(data);
}

export async function readArchive(file:File,password:string){
  const text=await unlockBackup(file,password);
  let data;
  try {data=JSON.parse(text);} catch {throw Error("Invalid Micro backup.");}
  if(data?.version!==1 || !Array.isArray(data.profiles) || !data.profiles.length ||
    !data.profiles.every((p:{name?:unknown})=>typeof p?.name==="string" && p.name.trim()))
    throw Error("Unsupported Micro backup.");
  return {text,names:data.profiles.map((p:{name:string})=>p.name) as string[]};
}

export function microFiles(files:File[]) {
  const backup=files.find(file=>/\.micro$/i.test(file.name));
  const bookmarks=files.find(file=>/\.html?$/i.test(file.name));
  const history=files.find(file=>/\.csv$/i.test(file.name));
  const plain=[bookmarks,history].filter((file):file is File=>!!file);
  if (backup ? files.length!==1 : plain.length!==files.length)
    throw Error("Choose one .micro backup, or one bookmarks HTML file and one history CSV file, together or separately.");
  return {backup,plain};
}
