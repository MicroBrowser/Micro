// Reuse one sheet while typing. The page's own sheets stay in their original order.
function siteStyle(origin, css, preview) {
  if (window !== top || location.origin !== origin) return;
  const key = Symbol.for("micro.siteStyle");
  let state = window[key];
  if (css === null) {
    if (!state?.preview) return;
    css = state.saved;
  }
  if (!css && !preview) {
    if (state) document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== state.sheet);
    delete window[key];
    return;
  }
  if (!state) state = window[key] = {sheet:new CSSStyleSheet(), saved:""};
  state.sheet.replaceSync(css);
  if (!document.adoptedStyleSheets.includes(state.sheet)) document.adoptedStyleSheets.push(state.sheet);
  state.preview = preview;
  if (!preview) state.saved = css;
}
