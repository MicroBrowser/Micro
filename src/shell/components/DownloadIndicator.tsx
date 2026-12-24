import {useLayoutEffect,useState} from "react";
import type {Browser} from "./ChromePanel";
import {ToolIcon} from "./ToolIcon";

function size(n:number){
  const unit=n>=1073741824?3:n>=1048576?2:n>=1024?1:0;
  return (n/(1024**unit)).toFixed(unit?1:0)+" "+["B","KB","MB","GB"][unit];
}

export default function DownloadIndicator({browser}:{browser:Browser}){
  const {progress,downloadList}=browser;
  const [samples,setSamples]=useState<Record<string,[number,number]>>({});
  useLayoutEffect(()=>{
    const keys=new Set(downloadList.entries.filter(e=>e.status==="Downloading").map(e=>e.time+":"+e.path));
    setSamples(old=>Object.fromEntries(Object.entries(old).filter(([key])=>keys.has(key))));
    progress.current=([path,time,received,total])=>{
      const key=time+":"+path;
      if(keys.has(key))setSamples(old=>({...old,[key]:[received,total]}));
    };
    return ()=>{progress.current=null};
  },[progress,downloadList]);
  const files=downloadList.entries.filter(entry=>entry.status==="Downloading");
  let done=0,total=0,known=true;
  const details=files.map(({path,time})=>{
    const [received,length]=samples[time+":"+path]??[0,-1];
    done+=received;
    if(length<=0)known=false;else total+=length;
    return path.split(/[\\/]/).pop()+" · "+size(received)+(length>0?" of "+size(length):"");
  });
  const fraction=known&&total?Math.min(1,done/total):null;
  const label=files.length+" active download"+(files.length===1?"":"s")+" · "+size(done)+
    (fraction===null?" received":" of "+size(total)+" ("+Math.floor(fraction*100)+"%)");
  return <button className="relative grid size-8 shrink-0 place-items-center rounded-lg hover:bg-zinc-500/10"
    title={[label,...details].join("\n")} aria-label={label} onClick={browser.openDownloads}>
    <svg className="absolute inset-0 size-8 -rotate-90" viewBox="0 0 32 32" aria-hidden fill="none" stroke="currentColor" strokeWidth={2}>
      <circle cx="16" cy="16" r="13" opacity=".15"/>
      <circle className={fraction===null?"origin-center motion-safe:animate-spin":""} cx="16" cy="16" r="13" strokeLinecap="round"
        pathLength="1" strokeDasharray={(fraction??.22)+" 1"}/>
    </svg>
    <span className="[&_svg]:size-4"><ToolIcon name="downloads"/></span>
  </button>;
}
