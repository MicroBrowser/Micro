import {createContext, useCallback, useLayoutEffect, useMemo, useRef, useState} from "react";
import {pageIcons} from "../browser/api";
import type {BrowserEventHandlers} from "../browser/events";

type Images = Record<string,string>;

// Leave room for the disk batch and newer live icons, even across space changes.
function bounded(images:Images) {
  const keys=Object.keys(images);
  for(let i=0;i<keys.length-1024;i++)delete images[keys[i]];
  return images;
}
type RequestIcon = (origin:string, host?:string)=>void;
export const IconRequests = createContext<RequestIcon | undefined>(undefined);

// Coalesce tab previews, history, bookmarks and Time into one local read per render.
export function useSiteIcons(scope:number, space:number|undefined, isPrivate:boolean, enabled:boolean, hasSites:boolean, seed?:Images) {
  const [icons,setIcons]=useState<Images>(seed ?? {});
  const cache=useRef(icons);
  const owner=useRef({scope,isPrivate});
  const generation=useRef(0);

  const batch=useMemo(()=>{
    const origins=new Set<string>();
    const hosts=new Set<string>();
    let sidebar=false;
    let queued=false;
    function schedule() {
      if(queued || !enabled || !scope || space===undefined)return;
      queued=true;
      queueMicrotask(()=>{
        queued=false;
        if(!batch.live)return;
        const current=generation.current;
        const read=pageIcons({scope,space,private:isPrivate,sidebar,
          origins:[...origins],hosts:[...hosts],known:Object.keys(cache.current)});
        origins.clear();
        hosts.clear();
        sidebar=false;
        void read.then(rows=>{
          if(!batch.live || generation.current!==current || !Object.keys(rows).length)return;
          // A live update that arrived during the read takes precedence.
          const next={...cache.current};
          for(const [origin,png] of Object.entries(rows))next[origin]??=png;
          cache.current=bounded(next);
          setIcons(cache.current);
        }).catch(console.error);
      });
    }
    const batch={
      live:false,
      start(){sidebar=true; schedule();},
      request(origin:string,host?:string){
        if(origin)origins.add(origin);
        if(host)hosts.add(host);
        schedule();
      },
    };
    return batch;
  },[scope,space,isPrivate,enabled]);

  useLayoutEffect(()=>{
    if(owner.current.scope!==scope || owner.current.isPrivate!==isPrivate || !enabled){
      owner.current={scope,isPrivate};
      cache.current={};
      setIcons(cache.current);
    }
    batch.live=true;
    if (hasSites) batch.start();
    return ()=>{batch.live=false;};
  },[batch,scope,isPrivate,enabled,hasSites]);

  const onIcon=useCallback<BrowserEventHandlers["onIcon"]>(([origin,png,privateIcon,source])=>{
    if(!enabled || owner.current.scope!==source || owner.current.isPrivate!==privateIcon)return;
    if(!origin){
      generation.current++;
      cache.current={};
    }else{
      if(cache.current[origin]===png)return;
      const next={...cache.current};
      delete next[origin];
      next[origin]=png;
      cache.current=bounded(next);
    }
    setIcons(cache.current);
  },[enabled]);
  return {icons,onIcon,requestIcon:enabled ? batch.request : undefined};
}
