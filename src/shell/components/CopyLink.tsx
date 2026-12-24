import {useState,useEffect} from "react";
export default function CopyLink({url}:{url:string}){
  const [result,setResult]=useState("");
  useEffect(()=>{if(!result)return;const timer=setTimeout(()=>setResult(""),1700);return ()=>clearTimeout(timer)},[result]);
  if(!/^https?:\/\//.test(url))return null;
  return <button className="copy-destination" type="button" title={result||"Copy link"} aria-label={result||"Copy link"}
    onClick={()=>navigator.clipboard.writeText(url).then(()=>setResult("Copied"),()=>setResult("Copy failed"))}>
    <svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" width="16" height="16" strokeLinecap="round" fill="none" aria-hidden>
      <path d={result==="Copied"?"M4 12l5 5L20 6":result?"M6 6l12 12M18 6L6 18":"M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2"}/>
    </svg><span role="status" className="sr-only">{result}</span>
  </button>
}
