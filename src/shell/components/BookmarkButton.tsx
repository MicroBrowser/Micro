import { useState } from "react";
import { BookmarkIcon } from "./Icons";
import ChromePanel, { type Browser } from "./ChromePanel";
import { displayUrl } from "./AddressInput";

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
  const [query,setQuery]=useState("");
  const matches=browser.bookmarks.filter(b=>(b.title+" "+b.url).toLowerCase().includes(query.trim().toLowerCase())).reverse();
  return <>
    <div className="flex items-center justify-between px-2 py-1.5 font-semibold">
      Bookmarks <span className="text-xs font-normal opacity-60">{browser.bookmarks.length}</span>
    </div>
    {browser.bookmarks.length>5 && <input type="search" placeholder="Search bookmarks" aria-label="Search bookmarks"
      className="mb-1 w-full rounded-lg bg-zinc-500/10 p-2" value={query} onChange={event=>setQuery(event.target.value)}/>}
    {!matches.length && <p className="p-2 text-xs opacity-70">{query?"No matches":"Bookmark a page to save it here."}</p>}
    {matches.map(bookmark=><div key={bookmark.url} className="flex items-center rounded-lg hover:bg-zinc-500/10"
      onContextMenu={event=>browser.bookmarkMenu(event,bookmark.url)}>
      <button type="button" title={bookmark.url}
      className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-2 text-left aria-current:bg-amber-500/10"
      aria-current={browser.active.url===bookmark.url?"page":undefined}
      onClick={()=>browser.openBookmark(bookmark.url)}>
      <BookmarkIcon className="size-3.5 shrink-0 fill-current text-amber-500"/>
      <span className="min-w-0"><span className="block truncate font-medium">{bookmark.title}</span>
        <span className="block truncate text-[11px] opacity-65">{displayUrl(bookmark.url)}</span></span>
      </button>
      <button type="button" aria-label={"Actions for "+bookmark.title} aria-haspopup="menu" title="More actions"
        className="size-7 shrink-0 rounded-lg hover:bg-zinc-500/15" onClick={event=>browser.bookmarkMenu(event,bookmark.url)}>⋯</button>
    </div>)}
  </>;
}
