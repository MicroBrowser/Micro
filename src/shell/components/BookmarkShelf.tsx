import {useState} from "react";
import {Favicon} from "./Tabs";
import {useTranslate} from "../locale";
import type {Browser} from "./ChromePanel";

export default function BookmarkShelf({browser,onContextMenu}:{browser:Browser;onContextMenu?:React.MouseEventHandler}) {
  const t=useTranslate();
  const {bookmarks,vertical,settings}=browser;
  const [limit,setLimit]=useState(64);
  return <nav onContextMenu={onContextMenu} className="bookmark-shelf" data-vertical={vertical||undefined} aria-label={t("Saved bookmarks")}>
    <div className="bookmark-links" onWheel={event=>{
      if(!vertical && !event.deltaX && !event.ctrlKey && !event.shiftKey){
        event.currentTarget.scrollLeft+=event.deltaY;
      }
    }} onScroll={event=>{
      const node=event.currentTarget;
      if(limit<bookmarks.length && (vertical?node.scrollHeight-node.scrollTop-node.clientHeight:
          node.scrollWidth-Math.abs(node.scrollLeft)-node.clientWidth)<160)setLimit(n=>n+32);
    }}>
      {bookmarks.slice(0,limit).map(item=><button key={item.url} type="button" title={item.title+"\n"+item.url}
        onContextMenu={event=>browser.bookmarkMenu(event,item.url)} data-href={item.url} onClick={()=>browser.openBookmark(item.url)}>
        {(settings.siteIcons||settings.letterIcons)&&<Favicon url={item.url}/>}
        <span className="truncate">{item.title||item.url}</span>
      </button>)}
      {!bookmarks.length && <span className="bookmark-hint truncate">{t("Bookmark page")} <kbd>{settings.shortcuts.bookmark}</kbd></span>}
    </div>
    <button className="bookmark-all" title={t("All bookmarks")} onClick={()=>browser.openLibrary("bookmarks")}>
      <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
        <path d="M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
      </svg>{t("All bookmarks")}
    </button>
  </nav>;
}
