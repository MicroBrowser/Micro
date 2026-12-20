// Only the top-level viewport gets browser defaults. Preserve site-specific
// scrollbars, nested scrollers, horizontal gestures and forced colors.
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
    @layer micro-viewport {
      @media (forced-colors: none) {
        :root::-webkit-scrollbar { width: 10px; height: 10px; }
        :root::-webkit-scrollbar-track { background: transparent; margin: 5px; }
        :root::-webkit-scrollbar-thumb {
          border: 2px solid transparent;
          border-radius: 999px;
          background: color-mix(in srgb, currentColor 32%, transparent) padding-box;
        }
        :root::-webkit-scrollbar-thumb:hover {
          background-color: color-mix(in srgb, currentColor 52%, transparent);
        }
        :root::-webkit-scrollbar-corner { background: transparent; }
        @supports not selector(::-webkit-scrollbar) {
          :root { scrollbar-color: color-mix(in srgb, currentColor 32%, transparent) transparent; }
        }
      }
    }
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
})();
