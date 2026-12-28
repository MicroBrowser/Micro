import type {FailureReason} from "../../browser/types";
import {useTranslate} from "../locale";

function message(url:string, reason:FailureReason, t:(text:string)=>string) {
  const address = URL.canParse(url) ? new URL(url) : null;
  const host = address?.host || t("this site");
  if (address && ["localhost","127.0.0.1","[::1]"].includes(address.hostname)) {
    return [t("Local server unavailable"), t("Check that your local server is running at {host}.").replace("{host}",host)];
  }
  switch (reason) {
    case "offline":
      return [t("You’re offline"), t("Reconnect to Wi-Fi or another network, then try again.")];
    case "hostNotFound":
      return [t("Address not found"), t("Micro couldn’t find {host}. Check the spelling in the address bar.").replace("{host}",host)];
    case "timedOut":
      return [t("Connection timed out"), t("{host} took too long to respond. Try again in a moment.").replace("{host}",host)];
    case "unreachable":
      return [t("Site unreachable"), t("Micro couldn’t connect to {host}. The site may be temporarily unavailable.").replace("{host}",host)];
    case "redirect":
      return [t("Redirect failed"), t("Micro couldn’t follow a redirect from {host}.").replace("{host}",host)];
    default:
      return [t("Micro couldn’t load this page"), t("Try loading {host} again.").replace("{host}",host)];
  }
}

export function FailureMessage({url,reason="other"}:{url:string;reason?:FailureReason}) {
  const [title,detail] = message(url,reason,useTranslate());
  return <>
    <h2 className="text-lg font-semibold">{title}</h2>
    <p className="max-w-md text-sm opacity-70 [overflow-wrap:anywhere]">{detail}</p>
  </>;
}
