// Keep the native compositor scrollbar and site styles. Only the top-level
// viewport needs the vertical overscroll rule.
(() => {
  if (window !== window.top) return;
  if (!("adoptedStyleSheets" in document)) {
    const apply = () => document.documentElement.style.setProperty("overscroll-behavior-y", "none", "important");
    if (document.documentElement) apply();
    else document.addEventListener("DOMContentLoaded", apply, { once: true });
    return;
  }
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :root { overscroll-behavior-y: none !important; }
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
})();
