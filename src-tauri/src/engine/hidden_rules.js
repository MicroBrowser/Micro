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
  // One constructed stylesheet also covers late content and replacement nodes.
  // Only explicit inline !important declarations need a separate override.
  function apply(paths) {
    clear();
    if (!paths.length) return;
    if (!sheet) {
      sheet = new CSSStyleSheet();
      document.adoptedStyleSheets.push(sheet);
    }
    sheet.replaceSync(paths.map(selector => selector + "{display:none!important}").join("\n"));
    sheet.disabled = false;
    for (const selector of paths) {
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
  const rules = {selectors, apply, dispose};
  window[key] = rules;
  apply(selectors);
  return rules;
}
