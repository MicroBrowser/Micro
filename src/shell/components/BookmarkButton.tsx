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
      <span className={isBookmarked?"bookmark-saved [&_svg]:fill-current":""}><svg aria-hidden width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill={isBookmarked?"currentColor":"none"} strokeWidth="1.7" strokeLinejoin="round"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1Z"/></svg></span>
    </button>
    {open && <ChromePanel browser={browser} align={vertical?"above":"right"} label="Bookmarks">
      <BookmarkList browser={browser}/>
    </ChromePanel>}
  </>;
}

function BookmarkList({browser}:{browser:Browser}) {
  const keys=browser.settings.shortcuts;
  return <div className="library-actions">
    <button disabled={!/^https?:/.test(browser.active.url)} onClick={browser.toggleBookmark}>{browser.isBookmarked?"Remove bookmark":"Bookmark this tab"} <kbd>{keys.bookmark}</kbd></button>
    <button onClick={browser.bookmarkAll}>Bookmark all tabs <kbd>{keys.bookmarkAll}</kbd></button>
    <button aria-pressed={browser.vertical?browser.settings.sidebarBookmarks:browser.settings.bookmarkBar}
      onClick={()=>browser.setSettings(s=>browser.vertical?{...s,sidebarBookmarks:!s.sidebarBookmarks}:{...s,bookmarkBar:!s.bookmarkBar})}>
      {browser.vertical?"Show bookmarks in sidebar":"Show bookmarks bar"} <kbd>{keys.bookmarkBar}</kbd></button>
    <button onClick={()=>browser.openLibrary("bookmarks")}>Open bookmarks manager <kbd>{keys.bookmarks}</kbd></button>
  </div>;
}
