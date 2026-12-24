import {useLayoutEffect, useRef, useState} from "react";
import type {Browser} from "./ChromePanel";
import "./BrowserTour.css";

type Stop=readonly [string,string,string];
const stops:Stop[] = [
  ['.tool-launch', "Start with your profile", "Open the profile menu and select your name to manage profiles. Use separate profiles for work and home so each keeps its own sign-ins and history."],
  ['[data-tour="spaces"]', "One space per project", "Inside your work profile, choose New space for a project. Switch spaces here to change tabs while staying signed in."],
  ['[role="tablist"]', "Group related tabs", "In a project space, Ctrl-click related tabs, then right-click to group them. Collapse the group to set your research aside."],
  ['[data-tab-id][data-active="true"]', "Keep a tab handy", "Right-click a tab to pin it. When a tab plays audio, click its speaker to mute it."],
  ['input[name="home-search"]', "Start with a search", "Type a website or a question here and press Enter. On a page, use the address bar to search again."],
  ['.split-add', "See two pages at once", "Choose Add, then pick an open tab or a new page. Drag the divider to give either side more room."],
  ['[data-tool="settings"], .sidebar-glass > footer button[aria-label="Settings"]', "Make Micro yours", "Open Settings, then Appearance to move your tabs or restore hidden toolbar buttons. You can replay this tour from Help."],
];

function visible(selector:string){
  const node=document.querySelector<HTMLElement>(selector);
  const rect=node?.getBoundingClientRect();
  return rect && rect.width && rect.height && rect.right>0 && rect.bottom>0 &&
    rect.left<innerWidth && rect.top<innerHeight ? node : null;
}

export default function BrowserTour({browser:b}:{browser:Browser}){
  const dialog=useRef<HTMLDialogElement>(null);
  const ring=useRef<HTMLDivElement>(null);
  const tip=useRef<HTMLElement>(null);
  const [step,go]=useState(0);
  const [items,setItems]=useState<Stop[]>([]);
  const exit=()=>b.setSetup(false);
  const stop=items[step];
  const last=step===items.length-1;

  useLayoutEffect(()=>{
    if(b.active.url || b.active.private || b.split){exit();return}
    const root=dialog.current!;
    root.showModal();
    function refresh(){
      const available=stops.filter(([selector])=>visible(selector));
      if(!visible('[data-tool="settings"], .sidebar-glass > footer button[aria-label="Settings"]')&&visible(".tool-launch")){
        available.push([".tool-launch","Find Settings","Open the profile menu and choose Settings. In Appearance you can restore hidden buttons. Replay this tour from Help."]);
      }
      if(!available.length){exit();return}
      setItems(available);
      go(index=>Math.min(index,available.length-1));
    }
    refresh();
    const frame=requestAnimationFrame(refresh);
    window.addEventListener("resize",refresh);
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener("resize",refresh);
      root.close();
    };
  },[b.active.id,b.active.url,b.active.private,b.split,b.vertical,b.iconRail]);

  useLayoutEffect(()=>{
    if(!stop)return;
    const node=visible(stop[0]);
    if(!node)return;
    const highlight=ring.current!, card=tip.current!;
    function place(){
      const r=node!.getBoundingClientRect();
      const x=Math.max(3,r.left-6), y=Math.max(3,r.top-6);
      const right=Math.min(innerWidth-3,r.right+6), bottom=Math.min(innerHeight-3,r.bottom+6);
      Object.assign(highlight.style,{left:x+"px",top:y+"px",width:right-x+"px",height:bottom-y+"px"});
      const w=card.offsetWidth,h=card.offsetHeight;
      const side=b.vertical && node!.closest(".sidebar-glass") && (innerWidth-right>w+26 || x>w+26);
      const left=side ? (x>w+26 ? x-w-16 : right+16) : (x+right-w)/2;
      const top=side ? (y+bottom-h)/2 : innerHeight-bottom>=h+26 || innerHeight-bottom>y ? bottom+16 : y-h-16;
      card.style.left=Math.max(10,Math.min(innerWidth-w-10,left))+"px";
      card.style.top=Math.max(10,Math.min(innerHeight-h-10,top))+"px";
    }
    place();
    const observer=new ResizeObserver(place);
    observer.observe(node);
    observer.observe(card);
    return ()=>observer.disconnect();
  },[items,step,b.vertical]);

  return <dialog ref={dialog} className="browser-tour" aria-label="Micro tour"
    onCancel={event=>{event.preventDefault();exit()}}
    onKeyDown={event=>{
      event.stopPropagation();
      if(event.key==="Escape"){event.preventDefault();exit()}
      if(event.key==="ArrowLeft"&&step)go(step-1);
      if(event.key==="ArrowRight"&&!last&&stop)go(step+1);
    }}>
    {stop&&<>
      <div ref={ring} className="tour-ring" aria-hidden/>
      <section ref={tip}>
        <div aria-live="polite" aria-atomic="true">
          <small>Micro tour · {step+1} of {items.length}</small>
          <h2>{stop[1]}</h2>
          <p>{stop[2]}</p>
        </div>
        <footer>
          <button onClick={exit}>Skip tour</button>
          {step>0&&<button onClick={()=>go(step-1)}>Back</button>}
          <button className="tour-next" autoFocus onClick={()=>last?exit():go(step+1)}>{last?"Finish":"Next"}</button>
        </footer>
      </section>
    </>}
  </dialog>;
}
