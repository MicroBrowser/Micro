import {Glyph as UiMark} from "./Glyph";
import { useEffect, useRef, useState } from "react";
import type { browserUpdates, UpdateStatus } from "../../browser/api";
import {useTranslate} from "../locale";
import Toggle from "./Toggle";

type Props = {
  updates: typeof browserUpdates;
  releases: () => void;
  checkOnOpen?:boolean;
  consumed?:()=>void;
};

export default function UpdateSettings({updates, releases,checkOnOpen,consumed}: Props) {
  const requested=useRef(false);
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
        setStatus(next);
        if (next?.checking) timer = window.setTimeout(refresh, 1500);
      } catch {
        if (active) setError(t("Could not read update settings."));
      }
    }
    if (!working) void refresh();
    return () => { active = false; window.clearTimeout(timer); };
  }, [updates, working]);

  async function run(action: "enable" | "disable" | "check") {
    setError("");
    setWorking(true);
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
    if(!status)releases();
    else if(!status.checking&&!status.version)void run("check");
  },[checkOnOpen,status,releases,consumed]);
  const busy = working || status?.checking;
  const message = status === null ? t("This build has no signed update channel. Check GitHub for releases.")
    : status?.version ? t("Ready to install when you close Micro.") + " " + status.version
    : busy ? t("Checking for updates…")
    : status?.checked && !status.error ? t("Micro is up to date.")
    : t("Upgrade downloads a signed update and installs it when you close Micro.");
  return <section className="settings-card mt-6">
    <div className="update-row">
      <div className="flex-1">
        <h3 className="font-medium">{t("Browser updates")}</h3>
        <small role="status">{error || status?.error || message}</small>
      </div>
      <button type="button" className="upgrade-button" disabled={status === undefined || busy || !!status?.version}
        onClick={() => status ? void run("check") : releases()}>
        {t(status?.version ? "Ready" : "Upgrade")}
        {status === null && <UiMark name="external" className="inline-block"/>}
      </button>
    </div>
    <label className="update-row">
      <span className="flex-1">{t("Update automatically")}
        <small>{t(status ? "Check daily starting next launch. Updates install on exit without reopening Micro." : "Available in builds configured for signed updates.")}</small>
      </span>
      <Toggle checked={!!status?.automatic} disabled={!status || busy}
        onChange={event=>void run(event.target.checked ? "enable" : "disable")}/>
    </label>
  </section>;
}
