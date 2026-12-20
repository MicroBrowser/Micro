import { useState } from "react";
import { BookmarkIcon, ChevronDownIcon } from "./Icons";
import ChromePanel, { type Browser } from "./ChromePanel";
import { displayUrl } from "./AddressInput";

export default function BookmarkButton({browser}:{browser:Browser}) {
  const {active,vertical,bookmarks,isBookmarked,toggleBookmark,setPanel,panel}=browser;
  const open=panel?.kind==="bookmarks";
  const canSave=/^https?:/.test(active.url);
  const label=isBookmarked?"Remove bookmark":"Bookmark page";
  const showList=()=>setPanel(open?null:{kind:"bookmarks",ids:[]});
  return <>
    <div className={"flex min-w-0 items-center rounded-[10px] transition-colors "+
      (isBookmarked?"bg-amber-500/15 text-amber-700 dark:text-amber-300":"text-zinc-600 dark:text-zinc-300")}
      onContextMenu={event=>{
        if(!vertical)return;
        event.preventDefault();event.stopPropagation();showList();
      }}>
      <button type="button" aria-label={canSave?label:"Bookmarks"} aria-pressed={isBookmarked}
        title={canSave?label+" ("+browser.settings.shortcuts.bookmark+")":"Bookmarks"}
        className="flex h-8 min-w-0 items-center gap-1 rounded-lg px-2 hover:bg-zinc-500/10"
        onClick={canSave?toggleBookmark:showList}>
        <BookmarkIcon key={String(isBookmarked)} className={"size-[17px] shrink-0 "+(isBookmarked?"bookmark-saved fill-current":"")}/>
        {vertical && isBookmarked && browser.settings.sidebarWidth>=212 &&
          <span role="status" className="text-xs font-semibold">Saved</span>}
      </button>
      {vertical && <button aria-label="Show bookmarks" title="Show bookmarks" aria-haspopup="dialog" aria-expanded={open}
        className="grid h-8 w-5 shrink-0 place-items-center rounded-lg hover:bg-zinc-500/10" onClick={showList}>
        <ChevronDownIcon className={"size-3.5 transition-transform "+(open?"":"rotate-180")}/>
      </button>}
    </div>
    {vertical && open && <ChromePanel browser={browser} align="above" label="Bookmarks">
      <BookmarkList browser={browser} key={bookmarks.length}/>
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
    {matches.map(bookmark=><button key={bookmark.url} type="button" title={bookmark.url}
      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-zinc-500/10 aria-current:bg-amber-500/10"
      aria-current={browser.active.url===bookmark.url?"page":undefined}
      onClick={()=>browser.openBookmark(bookmark.url)}>
      <BookmarkIcon className="size-3.5 shrink-0 fill-current text-amber-500"/>
      <span className="min-w-0"><span className="block truncate font-medium">{bookmark.title}</span>
        <span className="block truncate text-[11px] opacity-65">{displayUrl(bookmark.url)}</span></span>
    </button>)}
  </>;
}
