import {useEffect,useRef,useState} from "react";
import {appName} from "../../browser/api";
import type {Browser} from "./ChromePanel";

const preference="micro.dev.hideDefaultPrompt";
let dismissed=false;

export default function DefaultPrompt({browser}:{browser:Browser}){
  const [show,setShow]=useState(false);
  const [hide,setHide]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const dialog=useRef<HTMLDialogElement>(null);
  const {isDefaultBrowser,defaultBrowser}=browser;
  useEffect(()=>{
    if(dismissed||!navigator.userAgent.includes("Windows")||localStorage.getItem(preference))return;
    let active=true;
    void appName().then(async name=>{
      if(name==="Micro Dev" && !await isDefaultBrowser() && active)setShow(true);
    }).catch(()=>{});
    return ()=>{active=false};
  },[isDefaultBrowser]);
  useEffect(()=>{
    if(!show)return;
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[show]);

  function close(){
    if(hide)localStorage.setItem(preference,"1");
    dismissed=true;
    setShow(false);
  }
  async function choose(){
    setBusy(true);
    try{await defaultBrowser();close()}
    catch(e){setError(String(e))}
    finally{setBusy(false)}
  }
  if(!show)return null;
  return <dialog ref={dialog} aria-labelledby="default-title" onCancel={e=>{e.preventDefault();close()}}
    onKeyDown={e=>e.stopPropagation()} className="m-auto w-[min(450px,92vw)] rounded-2xl border border-zinc-500/30 bg-white p-7 text-sm text-zinc-900 shadow-xl backdrop:bg-black/30 dark:bg-zinc-900 dark:text-zinc-100">
    <h2 id="default-title" className="flex items-center gap-2 font-semibold"><img src="/micro-icon.png" alt="" className="size-5"/>Make Micro Dev your default browser?</h2>
    <p className="my-4">Open links in Micro Dev. Choose Micro Dev in Windows Settings, then select Set default.</p>
    <label className="flex items-center gap-2"><input type="checkbox" checked={hide} onChange={e=>setHide(e.target.checked)}/>Don’t show this again</label>
    {error&&<p role="alert">{error}</p>}
    <div className="mt-6 flex flex-wrap justify-end gap-2">
      <button disabled={busy} onClick={()=>void choose()} className="rounded-lg bg-zinc-900 px-4 py-2 text-white dark:bg-zinc-100 dark:text-zinc-900">Set as default</button>
      <button disabled={busy} onClick={close} className="rounded-lg bg-zinc-500/15 px-4 py-2">Not now</button>
    </div>
  </dialog>;
}
