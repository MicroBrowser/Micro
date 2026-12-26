const channel = window.chrome.webview.hostObjects["micro_"+token];
// WebView2's host proxy requires both callbacks. Await supplies both,
// while calling catch directly omits the fulfillment handler.
const emit = async action => {
  try { await channel(action); }
  catch { /* The view may close before the native call completes. */ }
};
// ExecuteScript can grant transient activation without a user click.
// Report real input before page handlers run, including keyboard activation.
for (const kind of ["pointerdown","keydown","click"]) {
  window.addEventListener(kind,event=>{
    if(!event.isTrusted || event.repeat || event.isComposing)return;
    if(kind==="click" && event.detail!==0)return;
    if(kind==="keydown" && event.key!=="Enter" && event.key!==" ")return;
    emit("popup-input");
  },true);
}
let since=performance.now(), count=0;
const send = action => {
  if (action.length>16384) return;
  const now=performance.now();
  if (now-since>=1000) { since=now; count=0; }
  if (++count<=64) emit(action);
};
