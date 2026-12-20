import type { Browser } from "./ChromePanel";
import { ArrowLeftIcon, CloseIcon } from "./Icons";

function Incognito() {
  return <svg width="16" height="16" viewBox="0 0 24 24" className="shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M2 12h20M5 12l3-9 4 1.5L16 3l3 9M6 9h12M10 17q2-2 4 0"/>
    <circle cx="6.5" cy="17.5" r="3.5"/><circle cx="17.5" cy="17.5" r="3.5"/>
  </svg>;
}

export default function PrivateBar({browser,onClose}:{browser:Browser;onClose:()=>void}) {
  const {active,vertical,privateCount,canReturn,switchSession}=browser;
  const button="flex h-8 shrink-0 items-center gap-2 rounded-lg px-2 text-[13px] font-medium transition-colors hover:bg-black/10 dark:hover:bg-white/10";
  if(!active.private) {
    if(!privateCount)return null;
    const label=`Back to private window. Open tabs: ${privateCount}`;
    return <button title={label} aria-label={label} onClick={()=>switchSession()}
      className={button+" bg-black/5 dark:bg-white/[.07] "+(vertical?"mx-2 mt-1.5":"mr-1")}>
      <Incognito/>{vertical&&<span className="flex-1 truncate text-left">Back to private window</span>}
      <span className="rounded-md bg-black/5 px-1.5 text-xs tabular-nums dark:bg-white/10">{privateCount}</span>
    </button>;
  }
  return <div role="group" aria-label="Private" className={"flex shrink-0 gap-1.5 rounded-xl bg-black/5 dark:bg-white/[.06] "+(vertical?"mx-2 mb-1 flex-col p-2":"mr-1 items-center pl-2")}>
    <div className="flex items-start gap-2 p-0.5">
      <Incognito/>
      {vertical&&<div className="grid gap-px"><span className="text-[13px] font-medium leading-4">Private</span>
        <span className="text-xs leading-[15px] opacity-70">{canReturn?"Going back keeps these tabs. Closing erases them.":"Closing this window erases these tabs."}</span>
      </div>}
    </div>
    {canReturn&&<button className={button+" bg-white/60 dark:bg-white/[.06]"} title="Return to Micro and keep private tabs open" aria-label="Back to Micro" onClick={()=>switchSession()}>
      <ArrowLeftIcon className="size-4"/>{vertical&&"Back to Micro"}
    </button>}
    <button className={button+" text-red-700 dark:text-red-300 hover:bg-red-500/10"} aria-label="Close private window" title="Close private window and erase private tabs" onClick={onClose}>
      <CloseIcon className="size-4"/>{vertical&&"Close private window"}
    </button>
  </div>;
}
