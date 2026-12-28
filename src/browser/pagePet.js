// Installed in the active document only. Only layout boxes are inspected.
// No page text, URLs, or element data are sent back to Micro.
(config, css, flight, flock) => {
  const key = Symbol.for("micro.page.pet");
  window[key]?.();
  if (!config || !document.documentElement || window !== window.top) return;
  const {size:requested, art, motion, search} = config;
  const host = document.createElement("div");
  host.style.cssText = "all:initial!important;position:fixed!important;inset:0 auto auto 0!important;z-index:2147483646!important;pointer-events:none!important";
  const shadow = host.attachShadow({mode:"closed"});
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  shadow.adoptedStyleSheets = [sheet];
  document.documentElement.append(host);
  const media=matchMedia("(prefers-reduced-motion: reduce)");
  const controller=new AbortController();
  const options={signal:controller.signal,passive:true};
  const dispose=art.map(mount);
  window[key]=()=>{
    controller.abort();
    for(const stop of dispose)stop();
    host.remove();
    delete window[key];
  };
  window.addEventListener("pagehide",window[key],{...options,once:true});

  function mount(portrait,index) {
    const follow=config.follow;
    let size=requested;
    const gait=config.gaits[index];
    const actor = document.createElement("button");
    actor.type="button";
    actor.className="pet-buddy";
    actor.setAttribute("aria-label", search ? "Companion search" : "Pet companion");
    actor.style.cssText = "all:unset;position:absolute;top:0;left:0;display:block;pointer-events:auto;touch-action:none;user-select:none;cursor:grab;line-height:0";
    const pose = document.createElement("span");
    pose.dataset.pose="idle";
    function draw([tag,attrs,children]) {
      const node=tag==="span" ? document.createElement("span") : document.createElementNS("http://www.w3.org/2000/svg",tag);
      for(const [name,value] of attrs) node.setAttribute(name,value);
      for(const child of children) node.append(draw(child));
      return node;
    }
    pose.append(draw(portrait));
    actor.append(pose);
    shadow.append(actor);
    const enabled=()=>motion && !media.matches && !document.hidden && !document.fullscreenElement && innerWidth>=size && innerHeight>=size;
    const clamp=(v,max)=>Math.min(Math.max(0,max),Math.max(0,v));
    const right=()=>Math.max(0,document.documentElement.clientWidth-size);
    const bottom=()=>Math.max(0,innerHeight-size);
    let animation,timer,drag,thrown=false,hover=false,lastFollow=0,lastActivity=performance.now(),moved=false;
    let position={x:0,y:0}, cursor;
    function destination() {
      if(cursor) return flock(cursor,index,art.length,size,{left:0,top:0,right:right(),bottom:bottom()});
      const step=Math.min(size+20,right()/Math.max(1,art.length-1));
      return {x:right()-Math.min(24,right()-step*(art.length-1))-(art.length-1-index)*step,y:bottom()};
    }
    function transform({x,y,angle=0,squash=1}) {
      return `translate3d(${x}px,${y}px,0) rotate(${angle}deg) scale(${2-squash},${squash})`;
    }
    function place(x,y) {
      position={x:clamp(x,right()),y:clamp(y,bottom())};
      actor.style.transform=transform(position);
    }
    function stop() {
      clearTimeout(timer);
      if (animation) {
        const box=actor.getBoundingClientRect();
        animation.cancel();
        animation=null;
        place(box.left,box.top);
      }
      thrown=false;
      actor.dataset.walking="false";
    }
    function schedule(delay) {
      clearTimeout(timer);
      if (!follow && enabled() && !drag && !hover) timer=setTimeout(roam,delay);
    }
    function play(frames,duration,flying=false) {
      stop();
      thrown=flying;
      actor.dataset.walking=String(!flying);
      animation=actor.animate(frames.map(frame=>({transform:transform(frame)})),{duration,fill:"forwards"});
      animation.onfinish=()=>{
        const end=frames.at(-1);
        stop();
        place(end.x,end.y);
        schedule(flying?1600:4200);
      };
    }
    // Sample a bounded grid at rest. Avoid covering links and form controls.
    function perches() {
      const spots=[];
      const seen=new Set();
      const width=right()+size;
      for(const u of [.2,.5,.8]) for(const v of [.22,.48,.74,.92]) {
        const item=document.elementFromPoint(width*u,innerHeight*v);
        const el=item?.closest("video,img,figure,article,main,section,form,iframe,table,pre,[role=region]");
        if(!el || seen.has(el)) continue;
        seen.add(el);
        const r=el.getBoundingClientRect();
        if(r.width<size+20 || r.height<48 || r.top<size || r.top>innerHeight-24) continue;
        const left=Math.max(0,r.left+6), end=Math.min(right(),r.right-size-6);
        if(end<left) continue;
        for(const x of [left,end]) {
          const y=r.top-size;
          const behind=document.elementFromPoint(x+size/2,y+size/2);
          if(!behind?.closest("a,button,input,textarea,select,[contenteditable],[role=button]")) spots.push({x,y});
        }
      }
      return spots;
    }
    function travel(target,duration) {
      const start=position;
      const frames=gait.map(([u,lift],i)=>{
        const t=i/(gait.length-1);
        return {x:clamp(start.x+(target.x-start.x)*u,right()),
          y:clamp(start.y+(target.y-start.y)*t*t*(3-2*t)-lift,bottom())};
      });
      play(frames,duration);
    }
    let next=index;
    function roam() {
      if(!enabled() || hover || drag) return;
      if(performance.now()-lastActivity>90000) {
        pose.dataset.pose="sleep";
        return;
      }
      const spots=perches();
      const x=position.x<right()/2 ? Math.min(right(),position.x+190) : Math.max(0,position.x-190);
      spots.push({x,y:bottom()});
      const target=spots[next++%spots.length];
      const distance=Math.hypot(target.x-position.x,target.y-position.y);
      travel(target,Math.min(3600,Math.max(900,distance*5)));
    }
    function wake() {
      lastActivity=performance.now();
      if(pose.dataset.pose==="sleep") {pose.dataset.pose="idle";schedule(800)}
    }
    function reset() {
      stop();
      size=Math.max(1,Math.floor(Math.min(requested,innerHeight*.92,document.documentElement.clientWidth*.96/art.length)));
      for(const svg of pose.querySelectorAll("svg")) {
        svg.setAttribute("width",size);
        svg.setAttribute("height",size);
      }
      actor.dataset.motion=String(enabled());
      actor.style.visibility=document.fullscreenElement || innerWidth<size || innerHeight<size ? "hidden":"visible";
      const target=destination();
      place(target.x,target.y);
      if(!drag && enabled()) schedule(450+index*550);
    }
    function scroll() {
      if(drag || thrown || !enabled()) return;
      wake();
      stop();
      // Wait for scrolling to settle before measuring any new ledges.
      schedule(350);
    }
    actor.addEventListener("pointerenter",()=>{hover=true;wake();if(!thrown)stop()});
    actor.addEventListener("pointerleave",()=>{hover=false;if(!animation)schedule(950)});
    actor.addEventListener("pointerdown",e=>{
      if(e.button!==0)return;
      stop();
      moved=false;
      actor.setPointerCapture(e.pointerId);
      drag={x:e.clientX,y:e.clientY,dx:e.clientX-position.x,dy:e.clientY-position.y,time:e.timeStamp,moved:false};
    });
    const pointerArea=follow ? window : actor;
    pointerArea.addEventListener("pointermove",e=>{
      if(drag) {
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(!drag.moved && Math.hypot(dx,dy)<4)return;
        moved=true;
        const dt=Math.max(6,e.timeStamp-drag.time);
        Object.assign(drag,{x:e.clientX,y:e.clientY,time:e.timeStamp,vx:dx/dt,vy:dy/dt,moved:true});
        place(e.clientX-drag.dx,e.clientY-drag.dy);
      } else if(follow && enabled() && !hover && !thrown && e.timeStamp-lastFollow>48) {
        wake();
        lastFollow=e.timeStamp;
        stop();
        cursor={x:e.clientX,y:e.clientY};
        const target=destination();
        const start=position;
        play(Array.from({length:21},(_,i)=>{
          const t=i/20, u=1-(1-t)**3;
          return {x:start.x+(target.x-start.x)*u,y:start.y+(target.y-start.y)*u};
        }),240+index*35);
      }
    },options);
    actor.addEventListener("pointerup",e=>{
      const last=drag;
      drag=null;
      if(!last?.moved)return;
      if(enabled() && e.timeStamp-last.time<120 && Math.hypot(last.vx,last.vy)>.45) {
        const frames=flight(position,{x:last.vx,y:last.vy},{left:0,right:right(),top:0,bottom:bottom()});
        play(frames,frames.length*1000/60,true);
      } else schedule(750);
    });
    actor.addEventListener("pointercancel",()=>{drag=null;schedule(750)});
    actor.addEventListener("contextmenu",e=>{
      if (!e.isTrusted) return;
      e.preventDefault();
      e[Symbol.for("micro.pet.menu")]=true;
    });
    actor.addEventListener("click",e=>{
      if(!e.isTrusted || thrown || (moved && e.detail))return;
      if(search) {
        const r=actor.getBoundingClientRect();
        const scale=(p,total)=>Math.round(1000*Math.max(0,Math.min(1,p/total)));
        e[Symbol.for("micro.pet.click")]=[scale(r.left+r.width/2,innerWidth),scale(r.top,innerHeight)];
      }
      wake();
      pose.dataset.pose="click";
      setTimeout(()=>pose.dataset.pose="idle",800);
    });
    window.addEventListener("resize",reset,options);
    window.addEventListener("scroll",scroll,options);
    window.addEventListener("keydown",wake,options);
    document.addEventListener("visibilitychange",reset,options);
    document.addEventListener("fullscreenchange",reset,options);
    media.addEventListener("change",reset,options);
    reset();
    return stop;
  }
}
