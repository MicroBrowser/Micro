import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useToolRect } from "./useToolRect";
import type { Browser } from "./ChromePanel";

export default function TabJump({browser}: {browser: Browser}) {
  const {setTabSearch, allTabs, spaces, selectTab} = browser;
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const panel = useToolRect<HTMLDivElement>(true, true, "search");
  const names = useMemo(() => new Map(spaces.map(space => [space.id, space.name])), [spaces]);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    return allTabs.filter(t => !term ||
      [t.title, t.url, names.get(t.space)].some(value => value?.toLowerCase().includes(term)));
  }, [query, allTabs, names]);
  const current = Math.min(index, matches.length - 1);
  useLayoutEffect(() => {
    panel.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:"nearest"});
  }, [current, panel]);
  useEffect(() => {
    const exit = () => setTabSearch(false);
    const outside = (event: PointerEvent) => { if (!panel.current?.contains(event.target as Node)) exit(); };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("blur", exit);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("blur", exit);
    };
  }, [panel, setTabSearch]);

  function choose(id: number) {
    setTabSearch(false);
    selectTab(id);
  }
  return <div ref={panel} className="tab-picker tab-search-all" role="dialog" aria-label="Search open tabs"
    onKeyDown={e=>{
      e.stopPropagation();
      if(e.key==="Escape") setTabSearch(false);
      if(e.key==="ArrowDown" || e.key==="ArrowUp") {
        e.preventDefault();
        if(matches.length) setIndex((current + (e.key==="ArrowDown"?1:-1) + matches.length)%matches.length);
      }
      if(e.key==="Enter" && !e.nativeEvent.isComposing && matches[current]) choose(matches[current].id);
    }}>
    <input autoFocus type="search" role="combobox" aria-label="Search tabs and spaces" placeholder="Search tabs and spaces"
      aria-expanded="true" aria-controls="tab-results" aria-activedescendant={current>=0?"result-"+current:undefined}
      value={query} onChange={e=>{setQuery(e.target.value);setIndex(0);}}/>
    <div id="tab-results" role="listbox" aria-label="Open tabs">
      {matches.map((tab,i)=><button tabIndex={-1} role="option" aria-selected={i===current} key={tab.id} id={"result-"+i}
        title={tab.url} onClick={()=>choose(tab.id)}>
        <span className="truncate">{tab.title || tab.url || "New tab"}</span>
        <small className="ms-auto truncate opacity-65">{names.get(tab.space)}</small>
      </button>)}
      {!matches.length && <p className="p-2">No matching tabs</p>}
    </div>
  </div>;
}
