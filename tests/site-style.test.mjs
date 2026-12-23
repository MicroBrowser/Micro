import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../src-tauri/src/engine/site_style.js", import.meta.url), "utf8");
const site = "https://example.org";

function fixture() {
  const window = {};
  const original = {};
  const document = { adoptedStyleSheets: [original] };
  const location = {origin: site};
  const apply = vm.runInNewContext("(" + source + ")", {
    window, top: window, document, location,
    CSSStyleSheet: class { replaceSync(css) { this.css = css; } },
  });
  return {apply, document, location, original};
}

test("live edits reuse one sheet, cancel restores saved CSS and reset leaves the site's sheets intact", () => {
  const {apply, document, original} = fixture();
  apply(site, "a {color: red}", false);
  const sheet = document.adoptedStyleSheets[1];
  for (const css of ["p {", "p {color: blue}", ""]) {
    apply(site, css, true);
    assert.equal(document.adoptedStyleSheets.length, 2);
    assert.equal(document.adoptedStyleSheets[1], sheet);
    assert.equal(sheet.css, css);
  }
  apply(site, null, false);
  assert.equal(sheet.css, "a {color: red}");
  apply(site, "body {}", false);
  apply(site, null, false);
  assert.equal(sheet.css, "body {}");
  apply(site, "", false);
  assert.deepEqual(document.adoptedStyleSheets, [original]);
});

test("an unsaved preview leaves no sheet and stale edits cannot cross origins", () => {
  const {apply, document, location, original} = fixture();
  apply(site, "h1 {}", true);
  apply(site, null, false);
  assert.deepEqual(document.adoptedStyleSheets, [original]);
  location.origin = "https://example.org.evil.test";
  apply(site, "a {}", true);
  apply(site, "b {}", false);
  assert.deepEqual(document.adoptedStyleSheets, [original]);
});
