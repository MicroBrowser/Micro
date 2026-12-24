import { useEffect, useRef, useState } from "react";
import { desktopPetReady, desktopPetSearch, petMenu } from "../../browser/api";
import { browserEdge, desktopBounds, dismissPet, petCursor, movePet, showPet } from "../../browser/desktopPet";
import { listenDesktopPet, type DesktopPetState } from "../../browser/events";
import { gaits, landing, perch, trip, type Point } from "../petMotion";
import { petFlight } from "../../browser/petFlight";
import { Companion } from "./Pets";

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
  const enabled = motion && state?.pet.motion;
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
    void desktopBounds().then(({left, right, bottom, scale}) =>
      movePet(Math.max(left, right - 80 * scale), bottom)
    ).then(showPet).catch(failed);
  }, [initialized]);

  useEffect(() => {
    setWalking(false);
    if (!character || !roam) return;
    let cancelled = false;
    let timer: number;
    const name = character;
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
        const x = cursor.x > bounds.right - bounds.width ? cursor.x-bounds.width-18 : cursor.x+18;
        target = {
          x:Math.max(bounds.left,Math.min(bounds.right,x)),
          y:Math.max(bounds.top,Math.min(bounds.bottom,cursor.y + 12)),
        };
      }
      const distance = Math.hypot(target.x-bounds.x,target.y-bounds.y);
      if (follow && !flick && distance<10) {
        setWalking(false);
        return later(220);
      }
      const crossing = !!follow || distance>1;
      const seconds = path ? (path.length-1)/60 : follow ? .24 : crossing ? .58 : gaits[name].seconds;
      const point = trip(name, perch(bounds, edge), Math.random() < .5 ? -1 : 1);
      setWalking(!path);
      const start = performance.now();
      async function step() {
        if (cancelled) return;
        const t = Math.min(1, (performance.now() - start) / (seconds * 1000));
        const u = follow ? 1-(1-t)**2 : t*t;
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
        else if (follow) later(30);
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
  }, [character, roam, flick, follow]);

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
  return <div ref={stage} className="size-full select-none" onContextMenu={e => {
    e.preventDefault();
    void petMenu().catch(console.error);
  }} onPointerEnter={() => setHover(true)}
    onPointerLeave={() => setHover(false)}
    onClickCapture={e=>{if(dragged.current) e.stopPropagation()}}
    onPointerDown={e => {
      if (e.button!==0) return;
      e.currentTarget.querySelector("button")?.setPointerCapture(e.pointerId);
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
    <Companion desktop walking={walking} pet={{...state.pet, size: state.pet.size * 2}} loading={state.loading}
      listening={state.listening} onSearch={state.search?()=>void desktopPetSearch().catch(failed):undefined}
      sleeping={!hover && !walking && state.sleeping} event={event}/>
  </div>;
}
