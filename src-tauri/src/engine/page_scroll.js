// Only the top-level viewport gets browser defaults. Preserve site-specific
// scrollbars, nested scrollers, horizontal gestures and forced colors.
document.addEventListener("DOMContentLoaded", () => {
  if (!("adoptedStyleSheets" in document)) {
    document.documentElement.style.overscrollBehaviorY = "none";
    return;
  }
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :root { overscroll-behavior-y: none; }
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
}, { once: true });
