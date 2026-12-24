import {useRef} from "react";

const kinds={
  Images:"jpg jpeg png gif webp svg ico avif bmp tif tiff heic",
  Video:"mp4 mkv webm avi mov m4v mpg mpeg wmv",
  Audio:"mp3 wav flac m4a aac opus ogg wma",
  Documents:"pdf txt md doc docx xls xlsx ppt pptx csv epub rtf odt ods",
  Archives:"zip rar tar gz bz2 xz 7z tgz zst",
  Apps:"exe msi msix appx apk dmg pkg deb rpm appimage"
};
export type DownloadFilter={types:string[];when:string};
export function accepts(file:string,time:number|undefined,filter:DownloadFilter,now=new Date()){
  const ext=file.includes(".")?file.split(".").pop()!.toLowerCase():"";
  if(filter.types.length&&!filter.types.some(t=>kinds[t as keyof typeof kinds].split(" ").includes(ext)))return false;
  if(!filter.when)return true;
  const start=new Date(now);
  start.setHours(0,0,0,0);
  if(filter.when==="This week")start.setDate(start.getDate()-(start.getDay()+6)%7);
  if(filter.when==="This month")start.setDate(1);
  return !!time&&time>=start.getTime()&&time<=now.getTime();
}
export function Filters({filter,change,count}:{filter:DownloadFilter;change:(next:DownloadFilter)=>void;count:number}){
  const dialog=useRef<HTMLDialogElement>(null);
  const active=filter.types.length+Number(!!filter.when);
  return <>
    <button aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}>Filter{active?" · "+active:""}</button>
    <dialog ref={dialog} className="download-filters" aria-label="Filter downloads"
      onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <section>
        <div><strong>Filter downloads</strong><button onClick={()=>dialog.current?.close()}>Done</button></div>
        <fieldset><legend>File type</legend>
          {Object.keys(kinds).map(type=><button key={type} aria-pressed={filter.types.includes(type)}
            onClick={()=>change({...filter,types:filter.types.includes(type)?filter.types.filter(t=>t!==type):[...filter.types,type]})}>{type}</button>)}
        </fieldset>
        <fieldset><legend>Downloaded</legend>
          {["Today","This week","This month"].map(when=><button key={when} aria-pressed={filter.when===when}
            onClick={()=>change({...filter,when:filter.when===when?"":when})}>{when}</button>)}
        </fieldset>
        <div><small role="status">{count?count+(count===1?" download":" downloads"):"No downloads found"}</small>
          <button disabled={!active} onClick={()=>change({types:[],when:""})}>Reset</button></div>
      </section>
    </dialog>
  </>;
}
