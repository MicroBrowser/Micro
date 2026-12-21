import {useTranslate} from "../locale";
import { useState } from "react";
import { readProvider, type Provider } from "../../browser/search";

export default function ProviderForm({provider,save}:{provider?:Provider;save:(value?:Provider)=>void}){
  const t=useTranslate();
  const [error,setError]=useState(false);
  return <details className="border-y border-zinc-500/15 py-4 text-sm">
    <summary className="cursor-pointer font-medium">{t("Custom search engine")}</summary>
    <form className="mt-4 grid gap-3" key={JSON.stringify(provider)} onSubmit={event=>{
      event.preventDefault();
      const next=readProvider({...Object.fromEntries(new FormData(event.currentTarget)),enabled:true});
      setError(!next);
      if(next){save(next);event.currentTarget.closest("details")?.removeAttribute("open")}
    }}>
      {([["name","Name","Example"],["url","Search URL","https://example.org/search?q={query}"]] as const).map(([key,label,placeholder])=>
        <label key={key}>{t(label)}<input className="mt-1 w-full rounded-lg border border-zinc-500/20 bg-zinc-500/5 p-2"
          required name={key} defaultValue={provider?.[key]} placeholder={placeholder}/></label>)}
      <p className="text-xs opacity-75">Use HTTPS and {"{query}"} for the search text.</p>
      {error&&<p role="alert">Enter a name and an HTTPS URL with one {"{query}"} placeholder.</p>}
      <div className="flex justify-end gap-3">{provider&&<button type="button" onClick={()=>save()}>{t("Remove")}</button>}
        <button className="rounded-lg bg-indigo-600 px-3 py-2 text-white">{t("Save and use")}</button></div>
    </form>
  </details>;
}
