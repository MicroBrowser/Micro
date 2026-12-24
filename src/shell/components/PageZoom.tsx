import {useEffect, useState} from "react";
import ChromePanel, {type Browser} from "./ChromePanel";
import ShortcutIcon from "./ShortcutIcon";

export default function PageZoom({browser:b}:{browser:Browser}) {
  const {pageZoom:percent,settings,panel,setPanel,changeZoom}=b;
  const open=panel?.kind==="zoom";
  const automatic=open&&panel.id!=null;
  const [held,hold]=useState(false);
  useEffect(()=>{
    if(!open)hold(false);
    if(!automatic||held)return;
    const timer=setTimeout(()=>setPanel(old=>old===panel?null:old),2500);
    return ()=>clearTimeout(timer);
  },[panel,open,automatic,held,percent,setPanel]);
  if(!/^https?:/.test(b.active.url))return null;
  const label="Page zoom, "+percent+"%";
  return <>
    <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={label} title={label}
      className="zoom-trigger grid size-7 shrink-0 place-items-center rounded-lg hover:bg-zinc-500/15 aria-expanded:bg-zinc-500/20"
      data-default={percent===settings.zoom||undefined}
      onClick={()=>setPanel(open?null:{kind:"zoom",ids:[]})}>
      <ShortcutIcon id={percent<settings.zoom?"zoomOut":"zoomIn"}/>
    </button>
    {open&&<ChromePanel floating={b.vertical} browser={b} label="Page zoom" align="right" passive={automatic}>
      <div className="zoom-actions flex items-center gap-1" onPointerEnter={()=>hold(true)}
        onPointerLeave={e=>{if(!e.currentTarget.contains(document.activeElement))hold(false)}}
        onFocus={()=>hold(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))hold(false)}}>
        <output className="me-auto px-2 font-medium tabular-nums">{percent}%</output>
        <button type="button" aria-label="Zoom out" title={settings.shortcuts.zoomOut} disabled={percent<=50} onClick={()=>changeZoom(-1)}>−</button>
        <button type="button" aria-label="Zoom in" title={settings.shortcuts.zoomIn} disabled={percent>=200} onClick={()=>changeZoom(1)}>+</button>
        <button type="button" title={settings.shortcuts.zoomReset} disabled={percent===settings.zoom} onClick={()=>changeZoom(0)}>Reset</button>
      </div>
    </ChromePanel>}
  </>;
}
