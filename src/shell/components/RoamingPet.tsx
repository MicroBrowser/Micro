import { useEffect, useRef, useState, type ComponentProps } from "react";
import { gaits } from "../petMotion";
import { petFlight } from "../../browser/petFlight";
import { Companion, Portrait } from "./Pets";
import {placePagePet,type PetArt} from "../../browser/api";

// Serialize only the pet's drawing primitives. Never send profile settings,
// search history, or a nickname into the page.
function drawing(node:Element):PetArt {
  return [node.localName,Array.from(node.attributes,a=>[a.name,a.value]),Array.from(node.children,drawing)];
}

type Props=ComponentProps<typeof Companion> & {pageId?:number};
function PagePet({pet,pageId,onSearch}:Props & {pageId:number}) {
  const container=useRef<HTMLDivElement>(null);
  const {character,follow,motion}=pet;
  const full=!!pet.fullBody[character];
  const size=pet.size*2;
  const search=!!onSearch;
  useEffect(()=>{
    const portrait=container.current?.firstElementChild;
    if (!portrait) return;
    const gait=Array.from({length:61},(_,i)=>gaits[character].path(i/60));
    void placePagePet(pageId,{art:drawing(portrait),size,motion,follow,gait,search}).catch(console.error);
    return ()=>{void placePagePet(pageId,null).catch(console.error)};
  },[pageId,character,size,motion,follow,full,search]);
  return <div hidden ref={container}><Portrait name={character} size={size} full={full}/></div>;
}

export default function RoamingPet(props:Props) {
  return props.pageId===undefined ? <LanePet {...props}/> : <PagePet {...props} pageId={props.pageId}/>;
}

function LanePet(props: ComponentProps<typeof Companion>) {
  const {pet, sleeping} = props;
  const route = useRef<HTMLDivElement>(null);
  const [walking,setWalking] = useState(false);
  useEffect(() => {
    const track = route.current!;
    const actor = track.firstElementChild as HTMLElement;
    const media = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const gait = gaits[pet.character];
    let animation: Animation | undefined;
    let timer: number;
    let drag: {offset:number; start:number; x:number; y:number; time:number; speed:number; dy:number} | undefined;
    let flying=false;
    let dragged = false;
    let direction = 1;
    const width = () => Math.max(0,track.clientWidth - actor.offsetWidth);
    const clamp = (x:number) => Math.max(0,Math.min(width(),x));
    const position = () => actor.getBoundingClientRect().left - track.getBoundingClientRect().left;
    const movable = () => pet.motion && media.matches;
    function place(x:number) {
      actor.style.transform = `translateX(${clamp(x)}px)`;
    }
    function stop() {
      clearTimeout(timer);
      flying=false;
      if (animation) {
        place(position());
        animation.cancel();
        animation = undefined;
      }
      setWalking(false);
    }
    function schedule(delay=2600) {
      clearTimeout(timer);
      if (!movable() || sleeping || drag) return;
      timer = window.setTimeout(() => {
        if (actor.matches(":hover")) return;
        const x = position();
        if (x>=width()-2) direction=-1;
        else if (x<=2) direction=1;
        const end = direction===1 ? width() : 0;
        travel(x + Math.sign(end-x)*Math.min(Math.abs(end-x),gait.distance*1.5));
      },delay);
    }
    function travel(target:number, kind:"walk"|"follow"="walk") {
      const start = position();
      const delta = clamp(target) - start;
      if (Math.abs(delta)<2) return schedule();
      stop();
      const duration = kind==="follow" ? 360 :
        Math.max(1100, gait.seconds*1000*Math.abs(delta)/gait.distance);
      const frames = Array.from({length:61},(_,i) => {
        const t=i/60;
        const [progress,lift] = gait.path(t);
        const u = kind==="walk" ? progress : 1-(1-t)**3;
        const y = Math.min(5,lift*.2);
        return {transform:`translate(${clamp(start + u*delta)}px,${-y}px)`};
      });
      setWalking(true);
      animation = actor.animate(frames,{duration,fill:"forwards"});
      animation.onfinish = () => {stop();schedule()};
    }
    function down(e:PointerEvent) {
      if (e.button!==0) return;
      stop();
      dragged=false;
      drag={offset:e.clientX-position(),start:e.clientX,x:e.clientX,y:e.clientY,time:e.timeStamp,speed:0,dy:0};
      actor.querySelector("button")?.setPointerCapture(e.pointerId);
    }
    let lastFollow = 0;
    function move(e:PointerEvent) {
      if (drag) {
        if (!dragged && Math.hypot(e.clientX-drag.start,e.clientY-drag.y)<4) return;
        dragged=true;
        drag.speed=(e.clientX-drag.x)/Math.max(1,e.timeStamp-drag.time);
        drag.dy=(e.clientY-drag.y)/Math.max(1,e.timeStamp-drag.time);
        drag.y=e.clientY;
        drag.time=e.timeStamp;
        drag.x=e.clientX;
        place(e.clientX-drag.offset);
      } else if (!flying && pet.follow && movable() && !sleeping && e.timeStamp-lastFollow>110 && !actor.matches(":hover")) {
        lastFollow=e.timeStamp;
        const x=e.clientX-track.getBoundingClientRect().left-actor.offsetWidth/2;
        if (Math.abs(x-position())>24) travel(x,"follow");
      }
    }
    function up(e:PointerEvent) {
      if (!drag) return;
      const {speed,time,dy}=drag;
      drag=undefined;
      if (dragged && movable() && e.type==="pointerup" && e.timeStamp-time<120 && Math.hypot(speed,dy)>.45) {
        const height=Math.min(track.getBoundingClientRect().top,pet.size*1.6);
        const path=petFlight({x:position(),y:0},{x:speed,y:dy || -.45},
          {left:0,right:width(),top:-Math.max(0,height),bottom:0});
        flying=true;
        animation=actor.animate(path.map(({x,y,angle,squash})=>({
          transform:`translate(${x}px,${y}px) rotate(${angle}deg) scale(${2-squash},${squash})`
        })),{duration:path.length*1000/60,fill:"forwards"});
        animation.onfinish=()=>{stop();schedule()};
      } else schedule();
    }
    function click(e:MouseEvent) {
      if (dragged && e.detail) e.stopPropagation();
      dragged=false;
    }
    function reset() {
      stop();
      place(position());
      schedule(450);
    }
    function leave() { if (!animation) schedule(650); }
    const resize = new ResizeObserver(reset);
    resize.observe(track);
    media.addEventListener("change",reset);
    function enter() { if (!flying) stop(); }
    actor.addEventListener("pointerenter",enter);
    actor.addEventListener("pointerleave",leave);
    actor.addEventListener("pointerdown",down);
    actor.addEventListener("click",click,true);
    const pointerArea = pet.follow ? window : actor;
    pointerArea.addEventListener("pointermove",move as EventListener);
    window.addEventListener("pointerup",up);
    window.addEventListener("pointercancel",up);
    return () => {
      stop();
      resize.disconnect();
      media.removeEventListener("change",reset);
      actor.removeEventListener("pointerenter",enter);
      actor.removeEventListener("pointerleave",leave);
      actor.removeEventListener("pointerdown",down);
      actor.removeEventListener("click",click,true);
      pointerArea.removeEventListener("pointermove",move as EventListener);
      window.removeEventListener("pointerup",up);
      window.removeEventListener("pointercancel",up);
    };
  }, [pet.character,pet.size,pet.motion,pet.follow,sleeping]);
  return <div className="pet-route" ref={route} style={{height:pet.size}}>
    <div className="touch-none select-none"><Companion {...props} walking={walking}/></div>
  </div>;
}
