import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../src-tauri/src/engine/page_scroll.js", import.meta.url), "utf8");

function loadPage(properties) {
  const document = {
    ...properties,
    addEventListener(name, ready, options) {
      assert.equal(name, "DOMContentLoaded");
      assert.equal(options.once, true);
      ready();
    },
  };
  class CSSStyleSheet {
    replaceSync(css) { this.css = css; }
  }
  const window={};
  window.top=window;
  vm.runInNewContext(source, {window,document, CSSStyleSheet});
  return document;
}

test("viewport defaults preserve existing site styles and forced colors", () => {
  const existing = {};
  const {adoptedStyleSheets} = loadPage({adoptedStyleSheets:[existing]});
  assert.equal(adoptedStyleSheets.length, 2);
  assert.equal(adoptedStyleSheets[0], existing);
  const {css} = adoptedStyleSheets[1];
  assert.match(css, /:root \{ overscroll-behavior-y: none !important/);
  assert.match(css, /@media \(forced-colors: none\)/);
  assert.match(css, /:root::-webkit-scrollbar-thumb/);
});

test("older webviews retain horizontal gestures", () => {
  const writes=[];
  loadPage({documentElement:{style:{setProperty(...args){writes.push(args)}}}});
  assert.deepEqual(writes,[["overscroll-behavior-y","none","important"]]);
});

test("install before first paint without intercepting gestures or changing frames",()=>{
  const page=loadPage({adoptedStyleSheets:[],addEventListener:assert.fail});
  assert.doesNotMatch(page.adoptedStyleSheets[0].css,/overscroll-behavior-x|touch-action/);
  vm.runInNewContext(source,{window:{top:{}}});
});
