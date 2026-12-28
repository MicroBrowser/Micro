// ExecuteScript can grant transient activation without a user click.
// Embedded documents only report input, never browser commands or link URLs.
const watchPopupInput = report => {
  for (const kind of ["pointerdown","keydown","click"]) {
    window.addEventListener(kind,event=>{
      if(!event.isTrusted || event.repeat || event.isComposing)return;
      if(kind==="click" && event.detail!==0)return;
      if(kind==="keydown" && event.key!=="Enter" && event.key!==" ")return;
      report();
    },true);
  }
};
if (window !== window.top) {
  const host = window.chrome?.webview;
  if (host) {
    const post = host.postMessage.bind(host);
    watchPopupInput(()=>post(frameSignal));
  }
  return;
}
watchPopupInput(()=>emit("popup-input"));
