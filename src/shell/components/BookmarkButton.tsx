import { BookmarkIcon } from "./Icons";
import ChromePanel, { type Browser } from "./ChromePanel";

export default function BookmarkButton({browser}:{browser:Browser}) {
  const {active,vertical,isBookmarked,toggleBookmark,setPanel,panel}=browser;
  const open=panel?.kind==="bookmarks";
  const canSave=/^https?:/.test(active.url);
  const label=isBookmarked?"Remove bookmark":"Bookmark page";
  const showList=()=>setPanel(open?null:{kind:"bookmarks",ids:[]});
  return <>
    <button type="button" aria-label={label} aria-pressed={isBookmarked}
      aria-disabled={!canSave} aria-expanded={open} aria-haspopup="dialog"
      title={(canSave?label+" · ":"")+"Right-click for bookmarks"}
      onContextMenu={event=>{event.preventDefault();event.stopPropagation();showList();}}
      onKeyDown={event=>{if(event.key==="ArrowDown"){event.preventDefault();showList();}}}
      onClick={canSave?toggleBookmark:undefined}
      className={"grid size-8 shrink-0 place-items-center rounded-lg transition-colors hover:bg-zinc-500/10 aria-disabled:opacity-55 "+
        (isBookmarked?"bg-amber-500/15 text-amber-700 dark:text-amber-300":"text-zinc-600 dark:text-zinc-300")}>
      <BookmarkIcon key={String(isBookmarked)} className={"size-[17px] "+(isBookmarked?"bookmark-saved fill-current":"")}/>
    </button>
    {open && <ChromePanel browser={browser} align={vertical?"above":"right"} label="Bookmarks">
      <BookmarkList browser={browser}/>
    </ChromePanel>}
  </>;
}

function BookmarkList({browser}:{browser:Browser}) {
  const keys=browser.settings.shortcuts;
  return <div className="library-actions">
    <button disabled={!/^https?:/.test(browser.active.url)||browser.isBookmarked} onClick={browser.toggleBookmark}>Bookmark this tab <kbd>{keys.bookmark}</kbd></button>
    <button onClick={browser.bookmarkAll}>Bookmark all tabs <kbd>{keys.bookmarkAll}</kbd></button>
    {!browser.vertical&&<button onClick={()=>browser.setSettings(s=>({...s,bookmarkBar:!s.bookmarkBar}))}>Show bookmarks bar {browser.settings.bookmarkBar?"✓":""}</button>}
    <button onClick={()=>browser.openLibrary("bookmarks")}>Open bookmarks manager <kbd>{keys.bookmarks}</kbd></button>
  </div>;
}
