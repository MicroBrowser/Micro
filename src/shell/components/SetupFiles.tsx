import {useMemo,useState} from "react";
import {approvedArchive,microFiles,readArchive,reviewSites} from "../../browser/migration";
import type {Browser} from "./ChromePanel";

export function useSetupFiles(browser:Browser, report:(text:string)=>void) {
  const [files,setFiles]=useState<File[]>([]);
  const [password,setPassword]=useState("");
  const [archive,setArchive]=useState<Awaited<ReturnType<typeof readArchive>>>();
  const [selection,setSelection]=useState("");
  const [approved,setApproved]=useState<string[]>([]);
  const {backup,plain}=microFiles(files);
  const review=useMemo(()=>archive?reviewSites(archive.text,selection):[],[archive,selection]);

  function reset(next:File[]=[]){
    setFiles(next);
    setPassword("");
    setArchive(undefined);
    setSelection("");
    setApproved([]);
    report("");
  }

  async function submit(){
    if(backup&&!archive){
      try {setArchive(await readArchive(backup,password));}
      finally {setPassword("");}
      return;
    }
    if(archive){
      return browser.restoreBackup(approvedArchive(archive.text,approved),selection===""?null:Number(selection));
    }
    const results:string[]=[];
    for(const file of plain){
      try {results.push(await browser.bringData(undefined,false,false,file));}
      catch(error){
        if(results.length) setFiles([file]);
        throw Error([...results,String(error)].join(" "));
      }
    }
    return results.join(" ");
  }

  const controls=<div className="setup-files">
    <label>Micro exports
      <input type="file" multiple accept=".micro,.html,.htm,.csv" onChange={event=>{
        const next=Array.from(event.target.files??[]);
        event.target.value="";
        reset();
        try {microFiles(next);setFiles(next);}
        catch(error){report(String(error));}
      }}/>
    </label>
    {files.map(file=><small key={file.name}>{file.name}</small>)}
    {!backup?<small>Choose bookmarks (HTML), history (CSV) or both to add to this profile. For a full restore, select a .micro backup instead.</small>:<>
      <small>Restore into new profiles. Your existing profiles stay unchanged.</small>
      {!archive?<label>Backup password
        <input type="password" autoComplete="off" value={password} onChange={event=>setPassword(event.target.value)}/>
      </label>:<>
        <label>Profiles to restore
          <select value={selection} onChange={event=>{setSelection(event.target.value);setApproved([])}}>
            <option value="">All profiles ({archive.names.length})</option>
            {archive.names.map((name,index)=><option key={index} value={index}>{name}</option>)}
          </select>
        </label>
        {review.length>0&&<>
          <small>Only include site changes you trust. Custom CSS can load external resources.</small>
          {review.map(({key,index,site})=><label key={key} className="setup-site">
            <input type="checkbox" checked={approved.includes(key)} onChange={event=>setApproved(event.target.checked?[...approved,key]:approved.filter(k=>k!==key))}/>
            {archive.names[index]} · {site}
          </label>)}
        </>}
      </>}
    </>}
  </div>;
  return {controls,reset,submit,ready:!!files.length&&(!backup||!!archive||!!password),
    action:archive?"Restore profiles":backup?"Unlock backup":"Import now"};
}
