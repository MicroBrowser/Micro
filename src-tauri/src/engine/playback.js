// Only the active floating page's typed status is accepted by the engine.
window.addEventListener("micro-playback", event => {
  if (typeof event.detail === "string" && event.detail.length <= 96) send("playback:" + event.detail);
});
