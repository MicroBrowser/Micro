import {Glyph as UiMark} from "./Glyph";
import {useTranslate} from "../locale";
import Toggle from "./Toggle";
import {LetterIcons} from "./Tabs";
import { useContext,useState } from "react";
import { defaultSites, validSite, type SearchSite } from "../../browser/search";

const field="min-w-0 rounded-lg border border-zinc-400/30 bg-white/60 px-2 py-1.5 dark:bg-black/20";
const button="rounded-lg bg-zinc-500/10 px-3 py-2 hover:bg-zinc-500/20";
export default function SearchSites({sites,save}:{sites:SearchSite[];save:(sites:SearchSite[])=>void}) {
  const t=useTranslate();
  const letters=useContext(LetterIcons);
  const [adding,add]=useState(false);
  const [more,expand]=useState(false);
  const [error,report]=useState("");
  const hidden=sites.filter(s=>!s.enabled).length;
  function update(index:number,site:SearchSite) {
    if(!validSite(site,sites.filter((_,i)=>i!==index)))return false;
    const next=sites.slice();
    next[index]=site;
    save(next);
    report("");
    return true;
  }
  return <section className="mt-6 text-sm">
    <h3 className="general-heading">{t("Search shortcuts")}</h3>
    <div className="settings-card search-shortcuts">
    {sites.map((site,i)=>(more||site.enabled)&&<div key={site.url+i+site.keys} className="flex min-h-12 items-center gap-3 border-b border-zinc-500/15 px-1">
      {site.icon&&!letters?<img alt="" src={"/"+site.icon+".png"} className="size-4"/>:<span className="grid size-5 place-items-center rounded-md bg-zinc-500/10 text-xs">{site.name[0]}</span>}
      <span className="min-w-0 flex-1 truncate">{site.name}<small className="ml-2 opacity-55">{new URL(site.url).hostname}</small></span>
      <input className={field+" min-w-0 w-2/5 max-w-40 rounded-full"} defaultValue={site.keys} aria-label={"Keywords for "+site.name}
        onKeyDown={e=>{if(e.key==="Escape")e.currentTarget.value=site.keys;if(e.key==="Enter"||e.key==="Escape")e.currentTarget.blur();}}
        onBlur={e=>{
          const keys=e.target.value.trim().replace(/\s+/g," ");
          if(keys!==site.keys&&!update(i,{...site,keys})){
            e.target.value=site.keys;report("Use up to eight unique keywords with letters, numbers, hyphens or underscores.");
          }
        }}/>
      <Toggle aria-label={"Enable "+site.name} checked={site.enabled}
        onChange={e=>update(i,{...site,enabled:e.target.checked})}/>
      {site.custom&&<button aria-label={"Remove "+site.name} onClick={()=>save(sites.filter((_,j)=>i!==j))}><UiMark name="clear"/></button>}
    </div>)}
    </div>
    {adding&&<form className="mt-4 grid gap-2" onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const get=(key:string)=>String(data.get(key)).trim();
      if(update(sites.length,{custom:true,name:get("name"),keys:get("keys"),url:get("url"),enabled:true}))add(false);
      else report("Choose unused keywords and an HTTPS address with one {query} in its path or search parameters.");
    }}>
      <input autoFocus className={field} name="name" required placeholder={t("Site name")} aria-label={t("Site name")}/>
      <input className={field} name="keys" required placeholder={t("Keywords")} aria-label={t("Keywords")}/>
      <input className={field} name="url" required placeholder="https://example.org/search?q={query}" aria-label={t("Search URL")}/>
      <button className={button}>{t("Save shortcut")}</button>
    </form>}
    {error&&<p className="mt-2 text-red-500" role="alert">{error}</p>}
    <div className="mt-4 flex flex-wrap gap-2">
      {!!hidden&&<button className={button} onClick={()=>expand(!more)}>{more?t("Show fewer"):"Show disabled ("+hidden+")"}</button>}
      <button disabled={!adding&&sites.length>=128} className={button} onClick={()=>{report("");add(!adding);}}>{adding?t("Cancel"):t("Add shortcut")}</button>
      <button className={button+" ml-auto"} onClick={()=>{report("");save(defaultSites);}}>{t("Restore defaults")}</button>
    </div>
  </section>;
}
