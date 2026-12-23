// Leave the first frame to the address bar, tab strip and active page.
export function afterPaint(run: () => void) {
  let idle: number | undefined;
  let timer: number | undefined;
  const frame = requestAnimationFrame(() => {
    if (typeof requestIdleCallback === "function") {
      idle = requestIdleCallback(run, { timeout: 500 });
    } else {
      timer = window.setTimeout(run, 0);
    }
  });
  return () => {
    cancelAnimationFrame(frame);
    if (idle !== undefined) cancelIdleCallback(idle);
    if (timer !== undefined) window.clearTimeout(timer);
  };
}
