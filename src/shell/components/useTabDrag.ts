import { useEffect, useRef, type PointerEvent } from "react";

export function splitEdge(x:number,y:number) {
  if(Math.min(x,y)<0 || Math.max(x,y)>1)return null;
  const d=[x,1-x,y,1-y];
  const nearest=Math.min(...d);
  return nearest<=.32?(["left","right","top","bottom"] as const)[d.indexOf(nearest)]:"center";
}
export type Edge=ReturnType<typeof splitEdge>;
export type SplitDrag={
  swap:()=>void;
  eligible:(id:number)=>boolean;
  preview:(edge:Edge)=>void;
  commit:(id:number,edge:Edge)=>void;
}
function edgeAt(x:number,y:number){
  const rect=document.querySelector("main")?.getBoundingClientRect();
  return rect?splitEdge((x-rect.left)/rect.width,(y-rect.top)/rect.height):null;
}
type Drag = {
  pointer:number; ids:number[]; x:number; y:number; source:HTMLElement;
  split?:SplitDrag; frame?:number; marker?:HTMLElement; preview?:HTMLElement;
};

export function dropSide(position:number,start:number,size:number) {
  return position >= start + size / 2 ? "after" : "before";
}

function destination(list:HTMLElement, vertical:boolean, x:number, y:number, drag:Drag) {
  const hit=document.elementFromPoint(x,y);
  if(!hit || !list.contains(hit))return;
  const slot=hit.closest<HTMLElement>(".pin-target");
  if(slot)return {node:slot,side:"pin",outside:false};
  // A split has two independent hit targets but moves as one unit elsewhere.
  const pane=hit.closest<HTMLElement>("[data-pane]");
  if(pane && drag.ids.length===1 && drag.source.hasAttribute("data-pane") &&
     pane!==drag.source && pane.closest(".split-pair")?.contains(drag.source)) {
    return {node:pane,side:"swap",outside:false};
  }
  // Expanded pins run across each row. The collapsed rail runs down.
  const grid=hit.closest<HTMLElement>(".pin-grid");
  if(grid && !grid.closest("[data-icon-rail]")){
    let pin=hit.closest<HTMLElement>("[data-pin]");
    if(!pin){
      let nearest=Infinity;
      for(const child of Array.from(grid.children)){
        const r=child.getBoundingClientRect();
        const distance=(x-r.left-r.width/2)**2+(y-r.top-r.height/2)**2;
        if(distance<nearest){nearest=distance;pin=child as HTMLElement;}
      }
    }
    if(!pin)return;
    const rect=pin.getBoundingClientRect();
    return {node:pin,side:dropSide(x,rect.left,rect.width),outside:false};
  }
  const pos=vertical?y:x;
  const bounds=(node:Element):[number,number]=>{
    const r=node.getBoundingClientRect();
    return vertical?[r.top,r.height]:[r.left,r.width];
  };
  const group=hit.closest<HTMLElement>("[data-collection]");
  if(group) {
    const [start,size]=bounds(group);
    // Reserve a narrow band on each outer edge for dropping outside the group.
    if(pos<start+6 || pos>start+size-6)
      return {node:group,side:dropSide(pos,start,size),outside:true};
    if(hit.closest(".collection-heading"))return {node:group,side:"join",outside:false};
  }
  const unit=hit.closest<HTMLElement>(".split-pair")??hit.closest<HTMLElement>("[data-tab-id]");
  if(unit)return {node:unit,side:dropSide(pos,...bounds(unit)),outside:false};

  // Gaps and empty space below the last tab are valid insertion points.
  const children=(group?.querySelector(".collection-tabs")??hit.closest(".pin-grid, .pin-strip, .scrolling-tabs, .scrolling-rail")??list).children;
  let nearest:HTMLElement|undefined;
  let distance=Infinity;
  for(const node of Array.from(children)){
    const [start,size]=bounds(node);
    const delta=Math.min(Math.abs(pos-start),Math.abs(pos-start-size));
    if(delta<distance){nearest=node as HTMLElement;distance=delta;}
  }
  if(nearest?.matches(".pin-grid, .pin-strip, .scrolling-tabs, .scrolling-rail"))return;
  if(nearest)return {node:nearest,side:dropSide(pos,...bounds(nearest)),outside:!group};
}

export function useTabDrag(vertical:boolean, selected:number[],
  reorder:(ids:number[],target:number,after:boolean,outside:boolean)=>void,
  assign:(ids:number[],group:number|null)=>void, split:SplitDrag, pin?:(ids:number[])=>void) {
  const list=useRef<HTMLDivElement>(null);
  const current=useRef<Drag|null>(null);
  const suppressClick=useRef(false);

  function finish() {
    const drag=current.current;
    if(!drag)return;
    current.current=null;
    if(drag.frame!==undefined)cancelAnimationFrame(drag.frame);
    if(drag.marker)delete drag.marker.dataset.drop;
    delete drag.source.dataset.dragging;
    drag.preview?.remove();
    drag.split?.preview(null);
    if(drag.source.hasPointerCapture(drag.pointer))drag.source.releasePointerCapture(drag.pointer);
  }

  useEffect(()=>{
    const cancel=(e:KeyboardEvent)=>{if(e.key==="Escape"&&current.current?.preview){e.preventDefault();finish();}};
    window.addEventListener("keydown",cancel);
    window.addEventListener("blur",finish);
    return ()=>{
      window.removeEventListener("keydown",cancel);
      window.removeEventListener("blur",finish);
      finish();
    };
  },[vertical]);

  function paint(drag:Drag) {
    drag.frame=undefined;
    if(!list.current||!drag.preview)return;
    const {x,y}=drag;
    drag.split?.preview(edgeAt(x,y));
    const pins=list.current.firstElementChild;
    const viewport=pins?.matches(".pin-strip, .pin-grid") && pins.contains(document.elementFromPoint(x,y))
      ? pins : list.current.lastElementChild!;
    const rect=viewport.getBoundingClientRect();
    if(x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom){
      const edge=vertical?[y-rect.top,rect.bottom-y]:[x-rect.left,rect.right-x];
      const speed=Math.max(0,24-edge[1])-Math.max(0,24-edge[0]);
      const axis=vertical?"scrollTop":"scrollLeft";
      const old=viewport[axis];
      if(speed)viewport[axis]+=speed/2;
      if(old!==viewport[axis])drag.frame=requestAnimationFrame(()=>paint(drag));
    }
    drag.preview.style.transform="translate("+Math.max(0,Math.min(x+10,innerWidth-172))+"px,"+(y+12)+"px)";
    const target=destination(list.current,vertical,x,y,drag);
    if(drag.marker)delete drag.marker.dataset.drop;
    if(target && (target.outside || !target.node.contains(drag.source))){
      drag.marker=target.node;
      drag.marker.dataset.drop=target.side;
    }
  }

  function move(e:PointerEvent<HTMLDivElement>) {
    const drag=current.current;
    if(!drag||drag.pointer!==e.pointerId)return;
    if(!drag.preview){
      if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
      suppressClick.current=true;
      if(drag.ids.length===1&&split.eligible(drag.ids[0]))drag.split=split;
      drag.source.dataset.dragging="true";
      drag.preview=document.createElement("div");
      drag.preview.className="tab-drag-preview";
      drag.preview.setAttribute("aria-hidden","true");
      drag.preview.textContent=drag.ids.length>1?drag.ids.length+" tabs":drag.source.title;
      document.body.append(drag.preview);
    }
    drag.x=e.clientX;
    drag.y=e.clientY;
    if(drag.frame===undefined)drag.frame=requestAnimationFrame(()=>paint(drag));
  }

  function drop(e:PointerEvent<HTMLDivElement>) {
    const drag=current.current;
    if(!drag||drag.pointer!==e.pointerId)return;
    // Resolve before clearing the drag state, which hides the empty pin slot.
    const target=drag.preview&&list.current?destination(list.current,vertical,e.clientX,e.clientY,drag):undefined;
    finish();
    if(!drag.preview||!list.current)return;
    const edge=edgeAt(e.clientX,e.clientY);
    if(drag.split&&edge&&edge!=="center")return drag.split.commit(drag.ids[0],edge);
    if(target?.side==="pin")return pin?.(drag.ids);
    if(!target||(!target.outside&&target.node.contains(drag.source)))return;
    const {node,side,outside}=target;
    if(side==="swap")return split.swap();
    if(side==="join")assign(drag.ids,Number(node.dataset.collection));
    else reorder(drag.ids,Number(node.dataset.anchor??node.dataset.tabId),side==="after",outside);
  }

  return {list,suppressClick,handlers:(id:number)=>({
    onDragStart:(e:React.DragEvent)=>e.preventDefault(),
    onPointerDown:(e:PointerEvent<HTMLDivElement>)=>{
      if(current.current||e.button!==0||!e.isPrimary||(e.target as HTMLElement).closest("button"))return;
      suppressClick.current=false;
      current.current={pointer:e.pointerId,ids:selected.includes(id)?selected:[id],x:e.clientX,y:e.clientY,source:e.currentTarget};
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove:move,onPointerUp:drop,onPointerCancel:finish,onLostPointerCapture:finish,
  })};
}
