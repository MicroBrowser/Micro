const channel = window.chrome.webview.hostObjects["micro_"+token];
// WebView2's host proxy requires both callbacks. Await supplies both,
// while calling catch directly omits the fulfillment handler.
const emit = async action => {
  try { await channel(action); }
  catch { /* The view may close before the native call completes. */ }
};
let since=performance.now(), count=0;
const send = action => {
  if (action.length>16384) return;
  const now=performance.now();
  if (now-since>=1000) { since=now; count=0; }
  if (++count<=64) emit(action);
};
