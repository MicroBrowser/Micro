import {validHome} from "../../browser/languages";
import {useEffect, useState} from "react";
import type {BrowserSettings} from "../../browser/types";
import type {loginStart} from "../../browser/api";
import {useTranslate} from "../locale";
import Toggle from "./Toggle";

type Props = {
  settings:BrowserSettings;
  update:(patch:Partial<BrowserSettings>)=>void;
  login:typeof loginStart;
};

export default function Startup({settings,update,login}: Props) {
  const t=useTranslate();
  const [enabled,setEnabled]=useState<boolean>();
  const [busy,setBusy]=useState(false);
  const [error,report]=useState("");
  const [home,setHome]=useState(settings.homePage);
  const [invalid,setInvalid]=useState(false);
  const windows=navigator.userAgent.includes("Windows");
  useEffect(()=>{setHome(settings.homePage)},[settings.homePage]);
  useEffect(()=>{
    if(!windows)return;
    let live=true;
    login().then(value=>{if(live)setEnabled(value)}).catch(e=>{if(live)report(String(e))});
    return ()=>{live=false};
  },[windows,login]);
  async function setLogin(next:boolean) {
    setBusy(true);report("");
    try {setEnabled(await login(next));}
    catch(e){report(String(e));}
    finally {setBusy(false);}
  }
  return <>
    <h3 className="general-heading">{t("Startup")}</h3>
    <section className="general-card startup-card">
      {windows&&<label><span>{t("Open Micro at login")}<small>{t("Start when you sign in to Windows.")}</small></span>
        <Toggle disabled={busy||enabled===undefined} checked={!!enabled} onChange={e=>void setLogin(e.target.checked)}/>
      </label>}
      {error&&<p role="alert">{error}</p>}
      <label><span>{t("On startup")}<small>{t("Choose what opens when Micro starts.")}</small></span>
        <select className="preference-select" value={settings.startup} onChange={e=>update({startup:e.target.value==="new"?"new":"restore"})}>
          <option value="new">{t("Open a new tab")}</option>
          <option value="restore">{t("Continue where you left off")}</option>
        </select>
      </label>
      <form onSubmit={event=>{
        event.preventDefault();
        const url=validHome(home);
        if(url===null){setInvalid(true);return;}
        setHome(url);update({homePage:url});
      }}>
        <label htmlFor="home-page"><span>{t("Home page")}<small>{settings.shortcuts.home} · {t("Leave empty for a new tab.")}</small></span></label>
        <div><input id="home-page" inputMode="url" autoComplete="off" placeholder="https://example.com" value={home}
          aria-invalid={invalid} onChange={event=>{setInvalid(false);setHome(event.target.value)}}/>
          <button disabled={home===settings.homePage}>{t("Save")}</button></div>
        {invalid&&<small role="alert">{t("Enter an HTTP or HTTPS address.")}</small>}
      </form>
    </section>
    <h3 className="general-heading">{t("Ask before closing")}</h3>
    <section className="general-card">
      {([["askQuit","Quitting with the keyboard"],["askMany","Closing a window with multiple tabs"],
        ["askLast","Closing the last tab in a profile"],["askGroup","Closing a tab group"]] as const).map(([key,name])=>
        <label key={key}><span>{t(name)} {key==="askQuit"&&<kbd>{settings.shortcuts.quit}</kbd>}</span>
          <Toggle checked={settings[key]} onChange={e=>update({[key]:e.target.checked})}/></label>)}
    </section>
  </>;
}
