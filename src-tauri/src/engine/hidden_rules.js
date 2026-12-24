function pageRules(path, selectors) {
  if (window !== top || location.origin + location.pathname !== path) return;
  const key = Symbol.for("micro.pageRules");
  window[key]?.dispose();
  let sheet;
  let overrides = [];
  function clear() {
    if (sheet) sheet.disabled = true;
    for (const {ref, value} of overrides) {
      const node = ref.deref();
      if (node?.style.display === "none" && node.style.getPropertyPriority("display") === "important") {
        node.style.setProperty("display", value, "important");
      }
    }
    overrides = [];
  }
  // Save offsets from the natural layout so the page can still scroll and
  // reflow. Non-replaced inline boxes cannot use CSS transforms.
  function moveStyle({x, y, inline}) {
    const offset = inline
      ? `position:relative!important;left:${x}px!important;top:${y}px!important`
      : `translate:${x}px ${y}px!important`;
    return offset + ";z-index:2147483646!important";
  }
  // One constructed stylesheet also covers late content and replacement nodes.
  // Only explicit inline !important declarations need a separate override.
  function apply(paths) {
    clear();
    if (!paths.length) return;
    if (!sheet) {
      sheet = new CSSStyleSheet();
      document.adoptedStyleSheets.push(sheet);
    }
    sheet.replaceSync(paths.map(rule => typeof rule === "string"
      ? rule + "{display:none!important}"
      : rule.selector + "{" + moveStyle(rule) + "}").join("\n"));
    sheet.disabled = false;
    for (const selector of paths) {
      if (typeof selector !== "string") continue;
      const node = document.querySelector(selector);
      if (node?.style.getPropertyPriority("display") === "important" && node.style.display !== "none") {
        overrides.push({ref:new WeakRef(node), value:node.style.display});
        node.style.setProperty("display","none","important");
      }
    }
  }
  function dispose() {
    window[Symbol.for("micro.hiddenElements")]?.();
    clear();
    if (sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== sheet);
    delete window[key];
  }
  const rules = {selectors, apply, dispose, moveStyle};
  window[key] = rules;
  apply(selectors);
  return rules;
}
