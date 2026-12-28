import { useEffect, useRef, useState, type ComponentProps } from "react";
import { selectedPets } from "../../browser/types";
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
  const group=selectedPets(pet);
  const appearance=group.map(name=>name+!!pet.fullBody[name]).join(",");
  const size=pet.size*2;
  const search=!!onSearch;
  useEffect(()=>{
    const portrait=container.current;
    if (!portrait) return;
    const paths=group.map(name=>Array.from({length:61},(_,i)=>gaits[name].path(i/60)));
    void placePagePet(pageId,{art:Array.from(portrait.children,drawing),size,motion,follow,gaits:paths,search}).catch(console.error);
    return ()=>{void placePagePet(pageId,null).catch(console.error)};
  },[pageId,character,size,motion,follow,appearance,search]);
  return <div hidden ref={container}>{group.map(name=><Portrait key={name} name={name} size={size} full={pet.fullBody[name]}/>)}</div>;
}

export default function RoamingPet(props:Props) {
  if(props.pageId!==undefined)return <PagePet {...props} pageId={props.pageId}/>;
  const group=selectedPets(props.pet);
  return <Group {...props} group={group}/>;
}

function Group({group,...props}:Props & {group:Props["pet"]["character"][]}) {
  const container=useRef<HTMLDivElement>(null);
  const [limit,setLimit]=useState(72);
  useEffect(()=>{
    const node=container.current!;
    const resize=()=>setLimit(Math.max(1,Math.floor(Math.min(node.clientWidth/group.length,innerHeight*.88))));
    const observer=new ResizeObserver(resize);
    observer.observe(node);
    window.addEventListener("resize",resize);
    resize();
    return ()=>{observer.disconnect();window.removeEventListener("resize",resize)};
  },[group.length]);
  const size=Math.min(limit,props.pet.size);
  const together=props.pet.follow && props.pet.motion;
  return <div ref={container} className="grid min-w-0" style={{gridTemplateColumns:together?"1fr":"repeat("+group.length+",minmax(0,1fr))"}}>
    {group.map((character,index)=><LanePet key={character} {...props} lightweight={index>0} slot={together?index:0} count={together?group.length:1}
      pet={{...props.pet,size,character,nickname:index?"":props.pet.nickname}}/>)}
  </div>;
}

function LanePet({slot,count,...props}: ComponentProps<typeof Companion> & {slot:number;count:number}) {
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
      if (pet.follow || !movable() || sleeping || drag) return;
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
      (e.target as Element).closest("button")?.setPointerCapture(e.pointerId);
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
      } else if (!flying && pet.follow && movable() && e.timeStamp-lastFollow>110 && !actor.matches(":hover")) {
        lastFollow=e.timeStamp;
        const step=count===1?0:Math.min(actor.offsetWidth+12,width()/(count-1));
        const span=step*(count-1);
        const center=e.clientX-track.getBoundingClientRect().left-actor.offsetWidth/2;
        const x=Math.max(0,Math.min(width()-span,center-span/2))+step*slot;
        if (Math.abs(x-position())>3) travel(x,"follow");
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
      place(count>1?slot*width()/(count-1):position());
      schedule(450);
    }
    function leave() { if (!animation) schedule(650); }
    const resize = new ResizeObserver(reset);
    resize.observe(track);
    resize.observe(actor);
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
  }, [pet.character,pet.size,pet.motion,pet.follow,sleeping,slot,count]);
  return <div className="pet-route" ref={route} style={{height:pet.size,gridArea:count>1?"1 / 1":undefined}}>
    <div className="touch-none select-none"><Companion {...props} walking={walking}/></div>
  </div>;
}
