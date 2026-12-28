import {useLayoutEffect,useRef,useState} from "react";
import {useTranslate} from "../locale";
import {saveCapture} from "../../browser/api";
import {useToolRect} from "./useToolRect";

type Box = {left:number;top:number;right:number;bottom:number};
const clamp=(n:number,max:number)=>Math.max(0,Math.min(max,n));

export function adjust(box:Box, handle:string, dx:number, dy:number, width:number,height:number):Box {
  const {left,top,right,bottom}=box;
  if(handle==="move"){
    const x=clamp(left+dx,width-(right-left)), y=clamp(top+dy,height-(bottom-top));
    return {left:x,top:y,right:x+right-left,bottom:y+bottom-top};
  }
  const x1=handle.includes("w")?clamp(left+dx,width):left;
  const x2=handle.includes("e")?clamp(right+dx,width):right;
  const y1=handle.includes("n")?clamp(top+dy,height):top;
  const y2=handle.includes("s")?clamp(bottom+dy,height):bottom;
  return {left:Math.min(x1,x2),right:Math.max(x1,x2),top:Math.min(y1,y2),bottom:Math.max(y1,y2)};
}

export default function Capture({image,close}:{image:string;close:(message?:string)=>void}){
  const t=useTranslate();
  const dialog=useToolRect<HTMLDialogElement>(true,true,"capture");
  const photo=useRef<HTMLImageElement>(null);
  const drag=useRef<{box:Box;handle:string;x:number;y:number;id:number}|null>(null);
  const [box,select]=useState<Box>();
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[dialog]);
  const width=box?box.right-box.left:photo.current?.naturalWidth;
  const height=box?box.bottom-box.top:photo.current?.naturalHeight;
  async function save(choose:boolean){
    if(!width||!height||busy)return;
    setBusy(true);
    setError("");
    try{
      let data=image;
      if(box){
        const canvas=document.createElement("canvas");
        canvas.width=width;
        canvas.height=height;
        canvas.getContext("2d")!.drawImage(photo.current!,box.left,box.top,width,height,0,0,width,height);
        data=canvas.toDataURL("image/jpeg",0.95).split(",")[1];
        if(!data)throw new Error("Unable to crop this image.");
      }
      const message=await saveCapture(data,choose);
      if(message)close(message);
    }catch(e){setError(String(e))}
    finally{setBusy(false)}
  }
  function point(e:React.PointerEvent){
    const img=photo.current!, rect=img.getBoundingClientRect();
    return {x:Math.round((e.clientX-rect.left)*img.naturalWidth/rect.width),
      y:Math.round((e.clientY-rect.top)*img.naturalHeight/rect.height)};
  }
  const img=photo.current;
  return <dialog ref={dialog} data-capture="" aria-label="Page capture"
    style={{maxWidth:"100vw",maxHeight:"100vh",background:"var(--panel)",color:"inherit"}}
    className="fixed inset-0 m-0 h-screen w-screen p-4 select-none"
    onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <div className="flex h-full flex-col items-center justify-center gap-4">
      <p aria-live="polite">{error || (box?"Move the selection or drag a handle to resize":"Drag to select an area or save the visible page")}</p>
      <div className="relative touch-none cursor-crosshair overflow-hidden rounded shadow-lg"
        onPointerDown={e=>{
          if(!ready||busy||!e.isPrimary||e.button!==0)return;
          const {x,y}=point(e);
          const handle=(e.target as HTMLElement).dataset.handle;
          const start=handle&&box?box:{left:x,right:x,top:y,bottom:y};
          drag.current={x,y,handle:handle||"se",box:start,id:e.pointerId};
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e=>{
          const d=drag.current;
          if(!d||d.id!==e.pointerId||!img)return;
          const {x,y}=point(e);
          const next=adjust(d.box,d.handle,x-d.x,y-d.y,img.naturalWidth,img.naturalHeight);
          if(next.right>next.left&&next.bottom>next.top)select(next);
        }}
        onLostPointerCapture={()=>{drag.current=null}}>
        <img ref={photo} draggable={false} alt="Visible page" src={"data:image/jpeg;base64,"+image}
          style={{maxHeight:"calc(100vh - 160px)",maxWidth:"calc(100vw - 32px)"}}
          onLoad={()=>setReady(true)} onError={()=>setError("Unable to display this capture.")}/>
        {box&&img&&<div className="absolute cursor-move" data-handle="move" style={{
          inset:[box.top/img.naturalHeight,1-box.right/img.naturalWidth,1-box.bottom/img.naturalHeight,box.left/img.naturalWidth].map(v=>100*v+"%").join(" "),
          boxShadow:"0 0 0 9999px #0008, inset 0 0 0 2px white"}}>
          {["nw","n","ne","e","se","s","sw","w"].map(h=>
            <span key={h} data-handle={h} className="absolute size-3 -translate-1/2 rounded-full border border-black bg-white"
              style={{cursor:h+"-resize",left:h.includes("w")?0:h.includes("e")?"100%":"50%",
                top:h.includes("n")?0:h.includes("s")?"100%":"50%"}}/>)}
        </div>}
      </div>
      <fieldset disabled={busy} className="flex flex-wrap items-center justify-center gap-4">
        <output>{ready&&width+" × "+height+" px"}</output>
        <button disabled={!box} className="disabled:opacity-50" onClick={()=>select(undefined)}>{t("Reset")}</button>
        <button onClick={()=>close()}>{t("Cancel")}</button>
        <button disabled={!ready} onClick={()=>void save(true)}>{t("Choose folder and save")}</button>
        <button className="rounded-lg bg-blue-600 px-4 py-2 text-white" disabled={!ready}
          onClick={()=>void save(false)}>{t(box?"Save selection":"Save visible page")}</button>
      </fieldset>
    </div>
  </dialog>;
}
