// WebView2 supplies the target element for Inspect and the link commands.
for (const type of nativeLinkMenu ? ["click"] : ["click","contextmenu"]) {
  window.addEventListener(type,event=>{
    if(!event.isTrusted || event.altKey || event.metaKey || event.ctrlKey)return;
    if(type==="click" ? !event.shiftKey || event.button!==0 : event.shiftKey)return;
    const anchor=event.composedPath().find(node=>node instanceof HTMLAnchorElement);
    if(!anchor || anchor.hasAttribute("download") || !/^https?:$/.test(anchor.protocol)
      || anchor.username || anchor.password || anchor.hostname==="micro.internal")return;
    event.preventDefault();
    event.stopImmediatePropagation();
    send((type==="click"?"peek:":"link-menu:")+anchor.href);
  },true);
}
