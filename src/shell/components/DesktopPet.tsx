import { flock } from "../../browser/flock";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { DEFAULT_SETTINGS } from "../../browser/types";
import { useCompanionSearch } from "../useCompanionSearch";
import { desktopPetPanel, desktopPetReady, desktopPetSearch, petMenu } from "../../browser/api";
import { browserEdge, desktopBounds, dismissPet, petCursor, movePet, showPet } from "../../browser/desktopPet";
import { listenDesktopPet, listenPetChatClose, type DesktopPetState } from "../../browser/events";
import { gaits, landing, perch, trip, type Point } from "../petMotion";
import { petFlight } from "../../browser/petFlight";
import { Companion } from "./Pets";

const CompanionDialog=lazy(()=>import("./CompanionSearch"));

function failed(error: unknown) {
  console.error(error);
  void dismissPet().catch(console.error);
}

export default function DesktopPet() {
  const [state, setState] = useState<DesktopPetState>();
  const [event, setEvent] = useState<{action: NonNullable<DesktopPetState["action"]>}>();
  const [hover, setHover] = useState(false);
  const [motion, setMotion] = useState(false);
  const [walking,setWalking] = useState(false);
  const [dragging,setDragging] = useState(false);
  const [flick,setFlick] = useState<Point>();
  const press = useRef<{offset:Point; start:Point; last:Point; time:number; velocity:Point} | null>(null);
  const dragged = useRef(false);
  const stage=useRef<HTMLDivElement>(null);
  const character = state?.pet.character;
  const pet=state?.pet??DEFAULT_SETTINGS.pet;
  const [diameter,setDiameter]=useState(72);
  const count=state?.count??1;
  const slot=state?.slot??0;
  const settings={...DEFAULT_SETTINGS,...state?.options,pet};
  const search=useCompanionSearch(settings,state?.privateMode??true,console.error,state?.logKey);
  const open=!!search.view;
  const enabled = motion && state?.pet.motion && !open;
  const origin=useRef<Point|undefined>(undefined);
  const layout=useRef(Promise.resolve());
  const placed=useRef("");
  const [anchor,setAnchor]=useState<Point>();
  useEffect(()=>{
    document.documentElement.classList.toggle("dark",!!state?.dark);
    document.documentElement.style.colorScheme=state?.dark?"dark":"light";
  },[state?.dark]);
  useEffect(()=>{
    const command=state?.shortcut;
    if(!command)return;
    if(command==="petSearch"&&search.view==="search")search.close();
    else search.open(command==="petHistory"?"history":command==="petListening"?"listening":"search",command==="petVoice");
  },[state]);
  useEffect(()=>{
    const stop=listenPetChatClose(()=>{search.setAlways(false);search.close()});
    return ()=>{void stop.then(unlisten=>unlisten()).catch(console.error)};
  },[search.close,search.setAlways]);
  const follow = enabled && state?.pet.follow;
  const roam = enabled && !dragging && (!!flick || (!hover && (!state.sleeping || follow)));

  useEffect(() => {
    let disposed = false;
    let stop: (() => void) | undefined;
    const preference = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const update = () => setMotion(preference.matches);
    update();
    preference.addEventListener("change", update);
    void listenDesktopPet(next => {
      setState(next);
      if (next.action) setEvent({action:next.action});
    }).then(unlisten => {
      if (disposed) return unlisten();
      stop = unlisten;
      return desktopPetReady();
    }).catch(failed);
    return () => {
      disposed = true;
      stop?.();
      preference.removeEventListener("change", update);
    };
  }, []);

  const initialized = !!state;
  useEffect(() => {
    if (!initialized) return;
    let cancelled=false;
    layout.current=layout.current.then(async()=>{
      if(cancelled)return;
      const b=await desktopBounds();
      if(open&&!origin.current)origin.current={x:b.x,y:b.y};
      const side=Math.max(80,Math.floor(Math.min(pet.size*2+8,
        (b.right+b.width-b.left)/b.scale/count*.96,(b.bottom+b.height-b.top)/b.scale*.94)));
      setDiameter(Math.min(pet.size*2,side-8));
      const width=(open?410:side)*b.scale;
      const height=(open?380:side)*b.scale;
      const right=b.right+b.width-width,bottom=b.bottom+b.height-height;
      const layoutKey=side+"/"+count;
      const point=origin.current??(placed.current===layoutKey?b:{x:right-(slot*(side+8)+12)*b.scale,y:bottom});
      const x=point.x+(open?(side*b.scale-width)/2:0);
      const y=point.y+(open?side*b.scale-height:0);
      if(cancelled)return;
      await desktopPetPanel(open,side);
      const left=Math.max(b.left,Math.min(right,x));
      await movePet(left,Math.max(b.top,Math.min(bottom,y)));
      if(open)setAnchor({x:(point.x-left)/b.scale+side/2,y:322});
      if(!open)origin.current=undefined;
      placed.current=layoutKey;
      await showPet();
      if(open)document.querySelector<HTMLInputElement>(".pet-composer input")?.focus();
    }).catch(failed);
    return ()=>{cancelled=true};
  }, [initialized,slot,open,pet.size,count]);

  useEffect(() => {
    setWalking(false);
    if (!character || !roam) return;
    let cancelled = false;
    let timer: number;
    const name = character;
    let velocity={x:0,y:0}, last=performance.now();
    const later = (ms:number) => {
      if (!cancelled) timer = window.setTimeout(() => void walk().catch(failed), ms);
    };
    async function walk() {
      const [bounds, edge] = await Promise.all([desktopBounds(), follow || flick ? null : browserEdge()]);
      if (cancelled) return;
      const path = flick && petFlight(bounds,flick,bounds,bounds.scale);
      let target = landing(bounds, edge);
      if (follow && !flick) {
        const cursor = await petCursor();
        if (cancelled) return;
        target=flock(cursor,slot,count,bounds.width,bounds);
        const now=performance.now(), dt=Math.min(.08,(now-last)/1000);
        last=now;
        // Exact critically damped spring update, stable across frame rates.
        const omega=17-slot*1.6, decay=Math.exp(-omega*dt);
        const next={x:0,y:0};
        for(const axis of ["x","y"] as const) {
          const delta=bounds[axis]-target[axis];
          const impulse=velocity[axis]+omega*delta;
          velocity[axis]=(velocity[axis]-omega*impulse*dt)*decay;
          next[axis]=target[axis]+(delta+impulse*dt)*decay;
        }
        const resting=Math.hypot(target.x-bounds.x,target.y-bounds.y)<4;
        setWalking(!resting);
        if(resting)velocity={x:0,y:0};
        else await movePet(Math.max(bounds.left,Math.min(bounds.right,next.x)),Math.max(bounds.top,Math.min(bounds.bottom,next.y)));
        return later(resting?120:24);
      }
      const distance = Math.hypot(target.x-bounds.x,target.y-bounds.y);

      const crossing = distance>1;
      const seconds = path ? (path.length-1)/60 : crossing ? .58 : gaits[name].seconds;
      const point = trip(name, perch(bounds, edge), Math.random() < .5 ? -1 : 1);
      setWalking(!path);
      const start = performance.now();
      async function step() {
        if (cancelled) return;
        const t = Math.min(1, (performance.now() - start) / (seconds * 1000));
        const u = t*t;
        const frame=path?.[Math.round(t*(path.length-1))];
        if (stage.current && frame) {
          const {angle,squash}=frame;
          stage.current.style.transform=`rotate(${angle}deg) scale(${(2-squash)*.88},${squash*.88})`;
        }
        const {x,y} = frame ?? (crossing ? {
          x:bounds.x + (target.x-bounds.x)*u,
          y:bounds.y + (target.y-bounds.y)*u,
        } : point(t));
        await movePet(x, y);
        if (cancelled) return;
        if (t<1) timer = window.setTimeout(() => void step().catch(failed), flick ? 15 : 32);
        else if (flick) setFlick(undefined);

        else {
          setWalking(false);
          later(crossing ? 1800 : 6000 + Math.random()*6000);
        }
      }
      await step();
    }
    later(flick ? 0 : follow ? 200 : 1500);
    return () => {
      cancelled = true;
      if (stage.current) stage.current.style.transform="";
      window.clearTimeout(timer);
    };
  }, [character, roam, flick, follow, count, slot, diameter]);

  useEffect(() => {
    if (!dragging) return;
    let stopped=false;
    let timer:number;
    async function track() {
      const cursor=await petCursor();
      const p=press.current;
      if (!p || stopped) return;
      const now=performance.now();
      if (Math.hypot(cursor.x-p.start.x,cursor.y-p.start.y)>5) dragged.current=true;
      if (dragged.current && (cursor.x!==p.last.x || cursor.y!==p.last.y)) {
        const dt=Math.max(10,now-p.time);
        p.velocity={x:(cursor.x-p.last.x)/dt,y:(cursor.y-p.last.y)/dt};
        p.last=cursor;
        p.time=now;
        await movePet(cursor.x-p.offset.x,cursor.y-p.offset.y);
      }
      if (!stopped) timer=window.setTimeout(()=>void track().catch(failed),16);
    }
    void track().catch(failed);
    return ()=>{stopped=true;clearTimeout(timer)};
  },[dragging]);

  if (!state) return null;
  if(open)return <Suspense fallback={null}><CompanionDialog settings={settings} search={{...search,anchor}}
    submit={()=>search.submit(url=>desktopPetSearch(url,state.dark))}/></Suspense>;
  return <div ref={stage} className="flex size-full select-none" onContextMenu={e => {
    e.preventDefault();
    void petMenu().catch(console.error);
  }} onPointerEnter={() => setHover(true)}
    onPointerLeave={() => setHover(false)}
    onClickCapture={e=>{if(dragged.current) e.stopPropagation()}}
    onPointerDown={e => {
      if (e.button!==0) return;
      (e.target as Element).closest("button")?.setPointerCapture(e.pointerId);
      dragged.current=false;
      setFlick(undefined);
      const offset={x:e.clientX*devicePixelRatio,y:e.clientY*devicePixelRatio};
      const start={x:e.screenX*devicePixelRatio,y:e.screenY*devicePixelRatio};
      press.current={offset,start,last:start,time:performance.now(),velocity:{x:0,y:0}};
      setDragging(true);
    }}
    onPointerUp={()=>{
      const p=press.current;
      if (p && enabled && dragged.current && performance.now()-p.time<110 && Math.hypot(p.velocity.x,p.velocity.y)>.6*devicePixelRatio)
        setFlick(p.velocity);
      press.current=null;
      setDragging(false);
    }}
    onLostPointerCapture={()=>{
      press.current=null;
      setDragging(false);
    }}>
    <Companion desktop lightweight={slot>0} walking={walking} pet={{...pet,size:diameter}} loading={state.loading}
      listening={search.listening} onSearch={state.search?()=>{setHover(false);search.open()}:undefined}
      sleeping={!hover && !walking && state.sleeping} event={event}/>
  </div>;
}
