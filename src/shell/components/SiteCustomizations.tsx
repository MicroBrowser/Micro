import {useContext, useEffect, useLayoutEffect, useRef, useState} from "react";
import type {CustomizationAction, ElementChange, SiteChanges, SiteCounts, siteCustomizations} from "../../browser/api";
import type {Shortcuts} from "../../browser/shortcuts";
import {Locale, useTranslate} from "../locale";
import {Favicon} from "./Tabs";
import {Glyph} from "./Glyph";
import {SearchIcon} from "./Icons";
import ShortcutIcon from "./ShortcutIcon";
import "./SiteCustomizations.css";

// Keep panel-only strings in the on-demand Settings bundle.
const spanish:Record<string,string>={
  "Homepage":"Página de inicio","CSS selector":"Selector CSS","Open page":"Abrir página",
  "All websites": "Todos los sitios",
  "Search websites": "Buscar sitios",
  "Change type": "Tipo de cambio",
  "Hidden": "Ocultos",
  "Moved": "Movidos",
  "hidden": "ocultos",
  "moved": "movidos",
  "Reset site": "Restablecer sitio",
  "Save CSS": "Guardar CSS",
  "Remove CSS": "Eliminar CSS",
  "Custom CSS": "CSS personalizado",
  "Restore": "Restaurar",
  "Restore visibility": "Restaurar visibilidad",
  "Restore position": "Restaurar posición",
  "No saved changes yet": "Aún no hay cambios guardados",
  "No matching websites.": "No hay sitios que coincidan.",
  "Restore every hidden and moved element and remove custom CSS for this site?": "¿Restaurar todos los elementos ocultos y movidos y eliminar el CSS personalizado de este sitio?",
  "Remove the saved stylesheet? Hidden and moved elements will stay as they are.": "¿Eliminar la hoja de estilo guardada? Los elementos ocultos y movidos se conservarán.",
  "Discard your unsaved CSS changes?": "¿Descartar los cambios de CSS sin guardar?",
  "Use these shortcuts on a website. Your changes will appear here.": "Usa estos atajos en un sitio web. Tus cambios aparecerán aquí.",
  "Revert": "Revertir",
  "Discard changes": "Descartar cambios",
  "Element restored.": "Elemento restaurado.",
  "CSS saved.": "CSS guardado.",
  "Site reset.": "Sitio restablecido.",
  "Custom CSS removed.": "CSS personalizado eliminado.",
  "Hide or move an element": "Ocultar o mover un elemento",
  "Review page changes": "Revisar cambios de la página",
  "Use CSS you trust. Styles can load external resources.": "Usa CSS de confianza. Los estilos pueden cargar recursos externos.",
  "Applies to every page on this site.": "Se aplica a todas las páginas de este sitio.",
};
function useSiteTranslate() {
  const t=useTranslate();
  return useContext(Locale)==="es" ? (text:string)=>spanish[text]??t(text) : t;
}

type Props = {openPage:(url:string)=>void;owner:string; run:typeof siteCustomizations; shortcuts:Shortcuts};
type Filter = "All"|"Hidden"|"Moved"|"CSS";

function Counts({counts}:{counts:SiteCounts}) {
  const t=useSiteTranslate();
  return <span className="site-counts">
    {counts.hidden>0 && <span>{counts.hidden} {t("hidden")}</span>}
    {counts.moved>0 && <span>{counts.moved} {t("moved")}</span>}
    {counts.css && <span>CSS</span>}
  </span>;
}

function ElementLabel({rule}:{rule:ElementChange}) {
  const t=useSiteTranslate();
  const hidden=typeof rule==="string";
  const selector=hidden?rule:rule.selector;
  const name=selector.slice(selector.lastIndexOf(">")+1).trim();
  const [tag]=name.split(":")[0].split(/[.#]/);
  const kind:Record<string,string>={a:"Link",img:"Image",video:"Video",p:"Paragraph",button:"Button",
    header:"Header",nav:"Navigation",footer:"Footer",aside:"Sidebar",section:"Section",form:"Form",input:"Input",li:"List item"};
  const label=t(kind[tag]??(/^h[1-6]$/.test(tag)?"Heading":"Page block"));
  const number=name.match(/:nth-of-type[(](\d+)[)]/)?.[1];
  const region=selector.split(">").map(part=>part.trim().split(/[.:#]/)[0]).find(el=>["nav","header","footer","aside"].includes(el));
  return <div className="site-rule">
    <svg aria-hidden className="shrink-0" style={{width:42,height:32}} viewBox="0 0 42 32" fill="none">
      <rect x="1" y="1" width="40" height="30" rx="4" stroke="currentColor" opacity=".5"/>
      <path stroke="currentColor" opacity=".35" d="M1 9h40M1 24h40M12 9v15"/>
      <rect rx="2" fill="currentColor" x={region==="aside"?3:region==="footer"||region==="header"?4:15}
        y={region==="header"?3:region==="footer"?26:12} width={region==="aside"?7:region==="footer"||region==="header"?34:23}
        height={region==="footer"||region==="header"?4:9}/>
    </svg>
    <div>
      <div className="rule-info">
        <strong>{label}{number&&" "+number}</strong>
        {region&&region!==tag&&<span>{t(kind[region])}</span>}
        <span className="rule-state">{t(hidden?"Hidden":"Moved")}</span>
        {!hidden&&<span dir="ltr">{rule.x}px, {rule.y}px</span>}
      </div>
      <details><summary>{t("CSS selector")}</summary><code dir="ltr">{selector}</code></details>
    </div>
  </div>;
}

export default function SiteCustomizations({openPage,owner,run,shortcuts}:Props) {
  const t=useSiteTranslate();
  const [data,setData]=useState<SiteChanges>();
  const [filter,setFilter]=useState<Filter>("All");
  const [query,setQuery]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [draft,setDraft]=useState("");
  const [confirm,setConfirm]=useState<"site"|"css"|"leave">();
  const [limit,setLimit]=useState(40);
  const root=useRef<HTMLDivElement>(null);
  const lastSite=useRef<string>("");
  const detail=data?.detail;
  const site=detail?.site;
  const dirty=draft!==(detail?.css??"");

  useEffect(()=>{
    let current=true;
    run(owner,{kind:"list"}).then(snapshot=>{if(current)setData(snapshot)})
      .catch(reason=>{if(current)setError(String(reason))});
    return ()=>{current=false};
  },[owner,run]);

  useLayoutEffect(()=>{
    const panel=root.current;
    if(!panel)return;
    if(site) {
      lastSite.current=site;
      panel.closest(".settings-body")?.scrollTo({top:0});
      panel.querySelector<HTMLButtonElement>(".site-back")?.focus({preventScroll:true});
    } else if(lastSite.current) {
      const item=Array.from(panel.querySelectorAll<HTMLButtonElement>(".site-item"))
        .find(row=>row.dataset.site===lastSite.current);
      (item??panel.querySelector<HTMLElement>("input,.site-empty"))?.focus();
      lastSite.current="";
    }
  },[site]);

  useEffect(()=>{
    if(!data||busy||dirty||confirm)return;
    const refresh=()=>{if(!document.hidden)void execute(site?{kind:"inspect",site}:{kind:"list"})};
    window.addEventListener("focus",refresh);
    return ()=>window.removeEventListener("focus",refresh);
  },[data,busy,dirty,confirm,site,owner,run]);

  async function execute(action:CustomizationAction,success="") {
    if(busy)return;
    const index=action.kind==="restore" ? Array.from(root.current?.querySelectorAll(".site-entry button")??[])
      .findIndex(item=>item===document.activeElement) : -1;
    setBusy(true);setError("");setMessage("");setConfirm(undefined);
    try {
      const next=await run(owner,action);
      setData(next);
      if(action.kind!=="restore" || !next.detail)setDraft(next.detail?.css??"");
      setMessage(success);
      if(action.kind==="restore" && next.detail) {
        requestAnimationFrame(()=>{
          const buttons=root.current?.querySelectorAll<HTMLButtonElement>(".site-entry button");
          const nextButton=buttons?.[Math.min(index,buttons.length-1)];
          (nextButton??root.current?.querySelector<HTMLButtonElement>(".site-back"))?.focus();
        });
      }
    } catch(reason) {
      setError(String(reason));
      root.current?.closest(".settings-body")?.scrollTo({top:0});
      if(site && action.kind!=="inspect"){
        // A two-file reset can leave just the stylesheet if its write fails.
        try {
          const current=await run(owner,{kind:"inspect",site});
          setData(current);
          if(!dirty)setDraft(current.detail?.css??"");
        } catch { /* Keep the original error visible. */ }
      }
    } finally {setBusy(false)}
  }

  function back(discard=false) {
    if(dirty && !discard){setConfirm("leave");return;}
    void execute({kind:"list"});
    setConfirm(undefined);setDraft("");setMessage("");setError("");
  }

  function confirmation(kind:typeof confirm) {
    if(!kind || confirm!==kind || !site)return null;
    const label=kind==="site"?"Reset site":kind==="css"?"Remove CSS":"Discard changes";
    return <div className="site-confirm" role="alertdialog" aria-label={t(label)}>
      <p>{t(kind==="site"?"Restore every hidden and moved element and remove custom CSS for this site?":
        kind==="css"?"Remove the saved stylesheet? Hidden and moved elements will stay as they are.":"Discard your unsaved CSS changes?")}</p>
      <bdi>{site}</bdi>
      <div className="site-actions">
        <button autoFocus onClick={()=>setConfirm(undefined)}>{t("Cancel")}</button>
        <button className="danger" onClick={()=>{
          if(kind==="leave")back(true);
          else if(kind==="css")void execute({kind:"saveCss",site,css:""},t("Custom CSS removed."));
          else void execute({kind:"reset",site},t("Site reset.")+" "+site);
        }}>{t(label)}</button>
      </div>
    </div>;
  }

  const key=query.trim().toLowerCase();
  const sites=Object.entries(data?.sites??{});
  const matches=sites.filter(([origin,counts])=>origin.includes(key) &&
    (filter==="All" || (filter==="CSS"?counts.css:filter==="Hidden"?counts.hidden:counts.moved)));
  return <div ref={root} className="site-changes" aria-busy={!data&&!error || busy}
    onKeyDown={event=>{
      if(event.key==="Escape"&&confirm){event.preventDefault();event.stopPropagation();setConfirm(undefined);}
    }}>
    {error && <p role="alert">{error} <button onClick={()=>void execute(site?{kind:"inspect",site}:{kind:"list"})}>{t("Refresh")}</button></p>}
    <span className="site-feedback" role="status">{message}</span>
    {data && <fieldset disabled={busy} className="min-w-0">
      <div className="site-nav">
        {detail&&<button className="site-back" onClick={()=>back()}><Glyph name="left"/>{t("All websites")}</button>}
        <button disabled={dirty} onClick={()=>void execute(site?{kind:"inspect",site}:{kind:"list"})}><Glyph name="refresh"/>{t("Refresh")}</button>
      </div>
      {!detail ? <>
        {!!sites.length && <>
          <div className="site-toolbar">
            <label className="shortcut-filter">
              <SearchIcon className="size-4 opacity-60"/>
              <input type="search" className="min-w-0 flex-1 bg-transparent text-sm" placeholder={t("Search websites")} aria-label={t("Search websites")}
                value={query} onChange={e=>{setQuery(e.target.value);setLimit(40)}}/>
            </label>
            <div className="site-filters" role="group" aria-label={t("Change type")}>
              {(["All","Hidden","Moved","CSS"] as const).map(type=>
                <button key={type} aria-pressed={filter===type} onClick={()=>{setFilter(type);setLimit(40)}}>{t(type)}</button>)}
            </div>
          </div>
          {matches.length ? <div className="settings-card site-list">
            {matches.slice(0,limit).map(([origin,counts])=><button key={origin} data-site={origin} className="site-item"
              onClick={()=>void execute({kind:"inspect",site:origin})}>
              <span aria-hidden className="site-initial"><Favicon url={origin}/></span>
              <bdi>{origin}</bdi>
              <Counts counts={counts}/>
              <span aria-hidden className="site-arrow"><Glyph name="right"/></span>
            </button>)}
          </div> : <p className="py-6 text-center opacity-70">{t("No matching websites.")}</p>}
          {matches.length>limit && <button className="mt-3" onClick={()=>setLimit(n=>n+40)}>{t("Show more")}</button>}
        </>}
        {!sites.length && <div className="settings-card site-empty" tabIndex={-1}>
          <h3 className="font-medium">{t("No saved changes yet")}</h3>
          <p>{t("Use these shortcuts on a website. Your changes will appear here.")}</p>
          {(["hideElements","showHidden","siteStyle"] as const).map((id,i)=>
            <div key={id}><ShortcutIcon id={id}/><span>{t(["Hide or move an element","Review page changes","Edit site style"][i])}</span><kbd>{shortcuts[id]}</kbd></div>)}
        </div>}
      </> : <>
        {confirmation("leave")}
        <div className="site-title">
          <span className="site-initial"><Favicon url={detail.site}/></span>
          <div className="site-identity"><h3 dir="ltr">{detail.site.replace(/^https?:\/\//,"")}</h3>
            {data.sites[detail.site]&&<Counts counts={data.sites[detail.site]}/>}
          </div>
          <button onClick={()=>setConfirm("site")}>{t("Reset site")}</button>
        </div>
        {confirmation("site")}
        {detail.css!==null && <>
          <h3 className="general-heading">{t("Custom CSS")}</h3>
          <div className="settings-card site-css">
            <label>{t("Applies to every page on this site.")} {t("Use CSS you trust. Styles can load external resources.")}
              <textarea aria-label={t("Custom CSS")} dir="ltr" spellCheck={false} rows={6} value={draft}
                onKeyDown={event=>{
                  if(event.ctrlKey && event.key.toLowerCase()==="s") {
                    event.preventDefault();event.stopPropagation();
                    if(dirty && draft.trim())void execute({kind:"saveCss",site:detail.site,css:draft},t("CSS saved."));
                  }
                }}
                onChange={e=>{setDraft(e.target.value);setConfirm(undefined);setMessage("")}}/>
            </label>
            <div className="site-actions">
              <button onClick={()=>setConfirm("css")}>{t("Remove CSS")}</button>
              {dirty && <button onClick={()=>setDraft(detail.css??"")}>{t("Revert")}</button>}
              <button className="save" disabled={!dirty||!draft.trim()} onClick={()=>void execute({kind:"saveCss",site:detail.site,css:draft},t("CSS saved."))}>{t("Save CSS")}</button>
            </div>
            {confirmation("css")}
          </div>
        </>}
        {Object.keys(detail.pages).length>0&&<p className="site-tip">{t("Review page changes")} <kbd>{shortcuts.showHidden}</kbd></p>}
        {Object.entries(detail.pages).map(([path,rules])=><section key={path}>
          <div className="site-page">
          <h3 dir="ltr">{path===detail.site+"/"?t("Homepage"):path.slice(detail.site.length)}</h3>
          {path.startsWith(detail.site+"/")&&/^https?:\/\//.test(path)&&<button data-href={path} onClick={()=>openPage(path)}>{t("Open page")}<Glyph name="external"/></button>}
          </div>
          <div className="settings-card">
            {rules.map(rule=>{
              const selector=typeof rule==="string"?rule:rule.selector;
              return <div className="site-entry" key={typeof rule+selector}>
                <ElementLabel rule={rule}/>
                <button aria-label={t(typeof rule==="string"?"Restore visibility":"Restore position")+" "+selector}
                  onClick={()=>void execute({kind:"restore",site:detail.site,path,rule},t("Element restored."))}>{t("Restore")}</button>
              </div>;
            })}
          </div>
        </section>)}
      </>}
    </fieldset>}
  </div>;
}
