import {useLayoutEffect,useRef,useState,type HTMLAttributes,type ReactNode} from "react";
import {DEFAULT_SETTINGS,toolbarActions,type ToolbarAction} from "../../browser/types";
import ChromePanel,{type Browser} from "./ChromePanel";
import {ToolIcon} from "./ToolIcon";
import {SearchIcon} from "./Icons";
import {Glyph} from "./Glyph";
import {useTranslate} from "../locale";

const labels={history:"History",downloads:"Downloads",bookmarks:"Bookmarks",find:"Find in page",settings:"Settings"};
function move(order:ToolbarAction[],from:number,to:number){
  const next=order.slice();
  next.splice(to,0,...next.splice(from,1));
  return next;
}

function useToolbarDrag(order:ToolbarAction[],save:(next:ToolbarAction[])=>void){
  const drag=useRef<{x:number;id:number;target:number;items?:HTMLElement[];slots:number[]} | null>(null);
  const suppressClick=useRef(false);
  const release=useRef<Map<HTMLElement,number>|null>(null);
  function settle(){
    const starts=release.current;
    release.current=null;
    if(!starts)return;
    // Measure the new slots before re-enabling transitions on the buttons.
    const offsets=Array.from(starts,([item,left])=>[item,left-item.getBoundingClientRect().left] as const);
    const motion=!matchMedia("(prefers-reduced-motion: reduce)").matches;
    for(const [item,offset] of offsets){
      item.removeAttribute("data-dragging");
      item.style.transition="";
      if(Math.abs(offset)>0.5&&motion)
        item.animate([{translate:offset+"px"},{translate:"0px"}],{duration:155,easing:"cubic-bezier(.2,.8,.3,1)"});
    }
  }
  useLayoutEffect(settle,[order]);
  function finish(commit:boolean,index:number){
    const d=drag.current;
    drag.current=null;
    if(!d?.items)return;
    release.current=new Map(d.items.map(item=>[item,item.getBoundingClientRect().left]));
    for(const item of d.items){
      item.style.transition="none";
      item.style.translate="";
    }
    if(commit&&index!==d.target)save(move(order,index,d.target));
    else settle();
  }
  return (index:number):HTMLAttributes<HTMLDivElement>=>({
      onPointerDown:e=>{
        if(e.button!==0||!e.isPrimary)return;
        suppressClick.current=false;
        if((e.target as Element).closest("[data-reorder-controls],.chrome-panel"))return;
        const handle=(e.target as Element).closest("button")??e.currentTarget;
        handle.setPointerCapture(e.pointerId);
        drag.current={x:e.clientX,id:e.pointerId,target:index,slots:[]};
      },
      onClickCapture:e=>{
        if(e.detail&&suppressClick.current){e.preventDefault();e.stopPropagation()}
      },
      onPointerMove:e=>{
        const d=drag.current;
        if(!d||d.id!==e.pointerId||!(e.buttons&1))return;
        const el=e.currentTarget;
        if(!d.items){
          if(Math.abs(d.x-e.clientX)<5)return;
          suppressClick.current=true;
          d.items=Array.from(el.parentElement!.querySelectorAll<HTMLElement>(":scope > [data-tool]"));
          for(const item of d.items)item.getAnimations().forEach(animation=>animation.cancel());
          d.slots=d.items.map(item=>item.offsetLeft);
          el.setAttribute("data-dragging","");
        }
        const {slots,items}=d;
        const x=Math.max(Math.min(...slots),Math.min(Math.max(...slots),slots[index]+e.clientX-d.x));
        const target=slots.reduce((best,pos,i)=>Math.abs(pos-x)<Math.abs(slots[best]-x)?i:best,0);
        if(target!==d.target){
          items.forEach((item,i)=>{
            if(i===index)return;
            const to=i>index&&i<=target?i-1:i<index&&i>=target?i+1:i;
            item.style.translate=(slots[to]-slots[i])+"px";
          });
          d.target=target;
        }
        el.style.translate=(x-slots[index])+"px";
      },
      onLostPointerCapture:e=>{if(drag.current?.id===e.pointerId)finish(false,index)},
      onPointerCancel:e=>{if(drag.current?.id===e.pointerId)finish(false,index)},
      onPointerUp:e=>{if(drag.current?.id===e.pointerId)finish(true,index)}
  });
}

export function Toolbar({browser:b,actions}:{browser:Browser;actions:Record<ToolbarAction,ReactNode>}){
  const order=b.settings.toolbar;
  const [menu,choose]=useState<ToolbarAction>("history");
  const t=useTranslate();
  const save=(toolbar:ToolbarAction[])=>b.setSettings(old=>({...old,toolbar}));
  const dragProps=useToolbarDrag(order,save);
  const close=()=>b.setPanel(null);
  return <>
    {order.map((id,index)=><div key={id} data-tool={id} className="toolbar-item flex touch-none select-none"
      onContextMenuCapture={e=>{
        if((e.target as Element).closest(".chrome-panel"))return;
        e.stopPropagation();e.preventDefault();choose(id);b.setToolsOpen(false);b.setPanel({kind:"toolbar",ids:[]});
      }}
      {...dragProps(index)}>
      {actions[id]}
    </div>)}
    {b.panel?.kind==="toolbar"&&<ChromePanel label="Toolbar buttons" browser={b} align={b.vertical?"above":"right"}>
      {menu==="bookmarks"&&<button className="block w-full rounded-lg p-2 text-start hover:bg-zinc-500/10" onClick={()=>b.setPanel({kind:"bookmarks",ids:[]})}>Show bookmarks</button>}
      <button className="block w-full rounded-lg p-2 text-start hover:bg-zinc-500/10" onClick={()=>{close();save(order.filter(id=>id!==menu))}}>Hide {t(labels[menu])}</button>
      <button className="block w-full rounded-lg p-2 text-start hover:bg-zinc-500/10" onClick={()=>{close();b.goSettings("Appearance")}}>Customize toolbar…</button>
    </ChromePanel>}
  </>;
}

function ToolSymbol({id}:{id:ToolbarAction}){
  if(id==="find")return <SearchIcon className="size-[18px]"/>;
  if(id==="bookmarks")return <Glyph name="bookmark" className="size-[18px]"/>;
  return <ToolIcon name={id}/>;
}

export function ToolbarSettings({order,save,layout}:{
  order:ToolbarAction[];save:(next:ToolbarAction[])=>void;layout:"left"|"right"|"top";
}){
  const t=useTranslate();
  const dragProps=useToolbarDrag(order,save);
  const location=layout==="top"?"To the right of the address bar.":"At the bottom of the "+layout+" sidebar.";
  return <>
    <h3 className="general-heading flex flex-wrap items-center justify-between gap-2">Toolbar buttons
      <button className="text-xs font-normal hover:underline" onClick={()=>save([...DEFAULT_SETTINGS.toolbar])}>Restore defaults</button>
    </h3>
    <div className="settings-card">
      <p className="py-3 text-sm">{location} Drag visible buttons left or right to reorder them. <strong className="toolbar-hint">Click to show or hide.</strong></p>
      <div className="toolbar-map" data-side={layout} aria-hidden>
        <div className="toolbar-map-rail"/>
        <div className="toolbar-map-buttons">{order.map(id=><ToolSymbol key={id} id={id}/>)}</div>
      </div>
      <div className="toolbar-picks" role="group" aria-label="Toolbar buttons">
        {[...order,...toolbarActions.filter(id=>!order.includes(id))].map((id,i)=>{
          const visible=i<order.length;
          const title=t(labels[id]);
          return <div key={id} data-tool={visible?id:undefined} {...(visible?dragProps(i):{})}>
            <button type="button" aria-label={"Show "+title} aria-pressed={visible}
              title={(visible?"Hide ":"Show ")+title} onClick={()=>save(visible?order.filter(item=>item!==id):[...order,id])}>
              <ToolSymbol id={id}/><span>{title}</span>
            </button>
            {visible&&<div data-reorder-controls className="flex justify-center">{[-1,1].map(by=>{
              const label="Move "+title+(by<0?" earlier":" later");
              return <button type="button" key={by} aria-label={label} title={label} className="grid size-7 place-items-center rounded-md hover:bg-zinc-500/10 disabled:opacity-25"
                disabled={i+by<0||i+by>=order.length} onClick={()=>save(move(order,i,i+by))}>
                <Glyph name={by<0?"left":"right"} className="rtl:rotate-180"/>
              </button>
            })}</div>}
          </div>
        })}
      </div>
    </div>
  </>
}
