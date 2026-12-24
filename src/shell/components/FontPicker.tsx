import {useEffect,useRef,useState} from "react";
import {browserFonts,type BrowserSettings} from "../../browser/types";
import {useTranslate} from "../locale";
import {decodeFont,fontStore,maxBytes,type LocalFont} from "./fonts";

type Font=BrowserSettings["font"];
export default function FontPicker({owner,value,change,row,field}:{
  owner?:string;value:Font;change:(font:Font)=>void;row:string;field:string;
}){
  const t=useTranslate();
  const input=useRef<HTMLInputElement>(null);
  const [saved,setSaved]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [preview,setPreview]=useState<{file:LocalFont;face:FontFace}>();
  useEffect(()=>{
    if(!owner)return;
    let live=true;
    fontStore(owner).then(f=>{if(live)setSaved(f?.name??"")},()=>{if(live)setError("Could not read the saved font.")});
    return ()=>{live=false};
  },[owner]);
  useEffect(()=>{
    if(!preview)return;
    document.fonts.add(preview.face);
    return ()=>{document.fonts.delete(preview.face)};
  },[preview]);
  async function choose(source:File){
    setPreview(undefined);setError("");
    if(!/\.(ttf|otf|woff2?)$/i.test(source.name)){setError("Choose a TTF, OTF, WOFF or WOFF2 font.");return}
    if(source.size>maxBytes){setError("Choose a file up to 8 MB.");return}
    setBusy(true);
    try{
      const file={name:source.name,bytes:await source.arrayBuffer()};
      setPreview({file,face:await decodeFont(file,true)});
    }catch{setError("Micro couldn’t read this font. Try another font file.")}
    finally{setBusy(false)}
  }
  async function save(file:LocalFont|null){
    if(!owner)return;
    setBusy(true);setError("");
    try{
      await fontStore(owner,file);
      setSaved(file?.name??"");setPreview(undefined);
      if(file||value==="MicroImported")change(file?"MicroImported":"system-ui");
      window.dispatchEvent(new Event("micro-font-changed"));
    }catch{setError("Could not save the change. Check available storage.")}
    finally{setBusy(false)}
  }
  return <div className="font-options">
    <label className={row}>{t("Browser font")}
      <select disabled={busy} className={field} value={value} onChange={e=>{
        if(e.target.value==="import"){
          e.currentTarget.value=value;
          input.current?.click();
        }else change(e.target.value as Font);
      }}>
        {browserFonts.map(f=><option key={f} value={f}>{f==="system-ui"?t("System"):f}</option>)}
        {(saved||value==="MicroImported")&&<option value="MicroImported">{saved||t("Imported font")}</option>}
        <option value="import" disabled={!owner}>{t("Import font")}…</option>
      </select>
    </label>
    <input hidden type="file" ref={input} accept=".ttf,.otf,.woff,.woff2" onChange={e=>{
      const f=e.target.files?.[0];e.target.value="";if(f)void choose(f);
    }}/>
    {preview?<div className="font-preview">
      <bdi>{preview.file.name}</bdi>
      <p style={{fontFamily:"MicroPreview, system-ui"}}>The quick brown fox jumps over the lazy dog. 0123456789</p>
      <button disabled={busy} onClick={()=>setPreview(undefined)}>{t("Cancel")}</button>
      <button disabled={busy} onClick={()=>save(preview.file)}>{t(saved?"Replace saved font":"Use font")}</button>
    </div>:saved&&<div className="font-actions"><bdi>{saved}</bdi><button disabled={busy} onClick={()=>save(null)}>{t("Remove font")}</button></div>}
    {error&&<p role="alert">{t(error)}</p>}
  </div>;
}
