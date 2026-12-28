import {Glyph as UiMark} from "./Glyph";
import { useEffect, useRef, useState } from "react";
import type { browserUpdates, UpdateStatus } from "../../browser/api";
import {appName} from "../../browser/api";
import {useTranslate} from "../locale";
import Toggle from "./Toggle";

type Props = {
  updates: typeof browserUpdates;
  releases: (dev?:boolean) => void;
  checkOnOpen?:boolean;
  consumed?:()=>void;
};

export default function UpdateSettings({updates, releases,checkOnOpen,consumed}: Props) {
  const requested=useRef(false);
  const [dev,setDev]=useState(false);
  const t = useTranslate();
  const [status, setStatus] = useState<UpdateStatus | null>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    async function refresh() {
      try {
        const next = await updates("status");
        if (!active) return;
        if(next===null){
          const name=await appName();
          if(!active)return;
          setDev(name==="Micro Dev");
        }
        setStatus(next);
        if (next) timer = window.setTimeout(refresh, working||next.checking ? 500 : 30000);
      } catch {
        if (active) setError(t("Could not read update settings."));
      }
    }
    void refresh();
    return () => { active = false; window.clearTimeout(timer); };
  }, [updates, working]);

  async function run(action: "enable" | "disable" | "check") {
    setError("");
    if(action==="check")setWorking(true);
    try {
      setStatus(await updates(action));
    } catch (reason) {
      setError(String(reason));
    } finally {
      setWorking(false);
    }
  }

  useEffect(()=>{
    if(!checkOnOpen||requested.current||status===undefined)return;
    requested.current=true;consumed?.();
    if(!status)releases(dev);
    else if(!status.checking&&!status.version)void run("check");
  },[checkOnOpen,status,releases,consumed]);
  const busy = working || status?.checking;
  const downloading=busy && !!status?.received;
  const percent=downloading && status?.total ? Math.min(100,Math.floor(status.received/status.total*100)) : null;
  const message = dev ? "Download the latest Micro Dev installer from Browser checks. Stable updates are separate." : status === null ? t("This build has no signed update channel. Check GitHub for releases.")
    : status?.version ? t("Ready to install when you close Micro.") + " " + status.version
    : downloading ? (percent===100?"Verifying update…":"Downloading update…"+(percent===null?"":" "+percent+"%"))
    : busy ? t("Checking for updates…")
    : status?.checked && !status.error ? t("Micro is up to date.")
    : t("Checking downloads an available signed update and installs it when you close Micro.");
  return <section className="settings-card mt-6">
    <div className="update-row">
      <div className="flex-1">
        <h3 className="font-medium">{t("Browser updates")}</h3>
        <small role="status" aria-live="polite">{error || (!busy && status?.error) || message}</small>
        {busy&&<progress aria-label="Browser update progress" className="mt-2 block h-1.5 w-full accent-indigo-500" value={percent??undefined} max={100}/>}
      </div>
      <button type="button" className="upgrade-button" disabled={status === undefined || busy || !!status?.version}
        onClick={() => status ? void run("check") : releases(dev)}>
        {t(dev?"Dev builds":status?.version ? "Ready" : busy ? downloading?"Updating…":"Checking…" : error||status?.error?"Try again":"Check for updates")}
        {status === null && <UiMark name="external" className="inline-block"/>}
      </button>
    </div>
    {!dev&&<label className="update-row">
      <span className="flex-1">{t("Update automatically")}
        <small>{t(status ? "Check after startup and daily. Available signed updates download in the background and install when you close Micro." : "Available in builds configured for signed updates.")}</small>
      </span>
      <Toggle checked={!!status?.automatic} disabled={!status || busy}
        onChange={event=>void run(event.target.checked ? "enable" : "disable")}/>
    </label>}
  </section>;
}
