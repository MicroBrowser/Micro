(() => {
  const key = Symbol.for("micro.night.tint");
  document[key]?.remove?.();
  delete document[key];
  if (!WARMTH || !document.documentElement) return;
  const tint = document.createElement("div");
  tint.setAttribute("aria-hidden", "true");
  tint.style.cssText = "all:initial!important;display:block!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;background:rgb(255 157 54 / WARMTH%)!important;mix-blend-mode:multiply!important";
  document[key] = tint;
  document.documentElement.append(tint);
})();
