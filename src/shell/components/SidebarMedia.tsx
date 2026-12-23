import {useState} from "react";
import type {Browser} from "./ChromePanel";

export default function SidebarMedia({browser:b}:{browser:Browser}) {
  const [paused,setPaused] = useState<Record<number,string>>({});
  const [error,setError] = useState<number>();
  const players = b.allTabs.filter(tab => !!tab.private === !!b.active.private && tab.id !== b.activeId &&
    (tab.audible || (tab.url && paused[tab.id] === tab.url)));
  if (!players.length) return null;
  return <section aria-label="Playing in other tabs" className="mx-2 max-h-[15vh] overflow-y-auto border-t border-zinc-500/20 py-1">
    {players.map(tab => {
      const resume = !tab.audible;
      const label = (resume ? "Play " : "Pause ") + tab.title;
      return <div key={tab.id} className="flex items-center gap-1 text-xs">
        <button className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-zinc-500/15"
          aria-label={label} title={label} onClick={async () => {
            setError(undefined);
            try {
              await b.pageTool(tab.id, resume ? "resumeMedia" : "pauseMedia");
              setPaused(prev => {
                const next = {...prev};
                if (resume) delete next[tab.id];
                else next[tab.id] = tab.url;
                return next;
              });
            } catch { setError(tab.id); }
          }}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
            <path d={resume ? "M4 2v12l10-6z" : "M3 2h4v12H3zm6 0h4v12H9z"}/>
          </svg>
        </button>
        <button className="min-w-0 flex-1 truncate rounded-lg p-1.5 text-left hover:bg-zinc-500/15"
          title={"Go to " + tab.title} onClick={()=>b.selectTab(tab.id)}>
          {error===tab.id ? "Open tab to control playback" : tab.title}
        </button>
      </div>;
    })}
  </section>;
}
