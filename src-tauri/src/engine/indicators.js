(() => {
  let held = false;
  const release = (cancel = false) => {
    if (held) send(cancel ? "ctrl-cancel" : "ctrl-up");
    held = false;
  };
  window.addEventListener("keydown", e => {
    if (e.isTrusted && e.key === "Escape") release(true);
    if (!e.isTrusted || held || e.key !== "Control") return;
    held = true;
    send("ctrl-down");
  }, true);
  window.addEventListener("keyup", e => {
    if (e.isTrusted && e.key === "Control") release();
  }, true);
  window.addEventListener("blur", () => release(true));

  let frame = 0, last = -1;
  function sample() {
    frame = 0;
    const root = document.scrollingElement;
    if (!root || document.hidden) return;
    const range = root.scrollHeight - root.clientHeight;
    const value = range > 0 ? Math.min(100, Math.max(0, Math.round(100 * root.scrollTop / range))) : 0;
    if (value !== last) send("read:" + value);
    last = value;
  }
  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(sample);
  }
  function refresh() {
    last = -1;
    schedule();
  }
  window.addEventListener("micro-reading", event => {
    const listen = event.detail === true ? "addEventListener" : "removeEventListener";
    window[listen]("scroll", schedule, { passive:true });
    window[listen]("resize", schedule);
    window[listen]("pageshow", refresh);
    window[listen]("focus", refresh);
    document[listen]("visibilitychange", refresh);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (event.detail === true) refresh();
  });
})();
