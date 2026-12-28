enabled => {
  const key = Symbol.for("micro.docs.paper");
  const previous = document[key];
  if (!enabled) {
    if (previous) {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== previous);
      delete document[key];
    }
    return;
  }
  if (previous) return;
  const paper = new CSSStyleSheet();
  // Docs draws text and paper on separate layers. Transform the composed
  // editor once, keeping images and video in their original colors.
  paper.replaceSync(`
    @media screen and (forced-colors: none) {
      :root {
        color-scheme: only light !important;
        background: white !important;
        filter: invert(1) hue-rotate(180deg) contrast(.86) !important;
      }
      :is(img,video) { filter: contrast(1.16279) hue-rotate(180deg) invert(1) !important; }
    }
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, paper];
  document[key] = paper;
}
