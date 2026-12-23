import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src-tauri/src/engine/hide_elements.js", import.meta.url), "utf8");

const ruleSource = readFileSync(new URL("../src-tauri/src/engine/hidden_rules.js", import.meta.url), "utf8");

function picker(saved = []) {
  const nodes = [];
  const window = new EventTarget();
  const document = new EventTarget();
  let controls, target;
  class Node extends EventTarget {
    constructor(localName) {
      super();
      this.localName = localName;
      this.id = localName;
      this.isConnected = true;
      this.style = {
        display:"", priority:"",
        setProperty(key,value,priority) { this[key]=value; this.priority=priority; },
        getPropertyPriority() { return this.priority; },
      };
      this.children = [];
    }
    append(child) { this.children.push(child); }
    replaceChildren() { this.children = []; }
    attachShadow() { return controls = new Node("shadow"); }
    setAttribute() {}
    getAttribute() { return null; }
    hasAttribute() { return !!this.style.display; }
    removeAttribute() {}
    showPopover() {}
    remove() { this.isConnected = false; }
    focus() {}
    matches(selector) { return selector === this.localName + "#" + this.id; }
    closest(selector) { return this.matches(selector) ? this : null; }
    contains(el) { return el === this; }
  }
  document.documentElement = new Node("html");
  document.body = new Node("body");
  document.createElement = tag => new Node(tag);
  document.elementsFromPoint = () => [target, document.body, document.documentElement];
  document.adoptedStyleSheets = [];
  document.querySelectorAll = selector => nodes.filter(n => n.isConnected && (selector === "#" + n.id || n.matches(selector)));
  document.querySelector = selector => document.querySelectorAll(selector)[0];
  const location = {protocol:"https:", origin:"https://example.test", pathname:"/article"};
  const context = vm.createContext({
    window, top:window, document, location, AbortController,
    CSSStyleSheet:class { replaceSync(css) { this.css = css; } }, cancelAnimationFrame() {},
  });
  const init = vm.runInContext("("+ruleSource+")", context);
  const pick = vm.runInContext("("+source+")", context);
  const applySaved = () => init(location.origin + location.pathname, [...saved]);
  return {
    applySaved,
    node(tag) {
      const node = new Node(tag);
      nodes.push(node);
      return node;
    },
    hidden(node) {
      return document.adoptedStyleSheets.some(sheet =>
        !sheet.disabled && sheet.css.includes(node.localName + "#" + node.id + "{display:none!important}"));
    },
    open(review) {
      pick(review, applySaved(), change => {
        if (change === "clear") saved.length = 0;
        if (change[0] === "+") saved.push(change.slice(1));
        if (change[0] === "-") saved.splice(saved.indexOf(change.slice(1)), 1);
      });
    },
    click(el) {
      target = el;
      const event = new Event("click", {cancelable:true});
      controls.children[0].onclick(event);
      assert.ok(event.defaultPrevented);
    },
    press(key) {
      const event = Object.assign(new Event("keydown",{cancelable:true}),{key,ctrlKey:key==="z"});
      window.dispatchEvent(event);
      return event.defaultPrevented;
    },
    restoreAll() { controls.children[2].children[0].children[1].dispatchEvent(new Event("click")); },
  };
}

test("element hiding preserves inline priority and limits undo to the active picker",()=>{
  const p = picker(), link = p.node("a"), banner = p.node("aside");
  link.style.setProperty("display","flex","important");
  p.open(false);
  p.click(link);
  p.click(banner);
  assert.equal(link.style.display,"none");
  assert.ok(p.hidden(banner));
  assert.ok(p.press("z"));
  assert.ok(!p.hidden(banner));
  assert.equal(link.style.display,"none");
  assert.ok(p.press("Escape"));
  assert.equal(p.press("z"),false);
  p.open(true);
  assert.equal(link.style.display,"flex");
  assert.equal(p.press("z"),false);
  p.press("Escape");
  assert.equal(link.style.display,"none");
  p.open(true);
  p.click(link);
  p.press("Escape");
  assert.equal(link.style.display,"flex");
  assert.equal(link.style.priority,"important");
});

test("rules survive reload, cover late content and allow restoring even absent items",()=>{
  const saved = [];
  const p = picker(saved);
  const a = p.node("button"), b = p.node("div"), c = p.node("aside");
  p.open(false);
  for (const el of [a,b,c]) p.click(el);
  p.press("Escape");
  assert.deepEqual(saved, ["button#button", "div#div", "aside#aside"]);

  const next = picker(saved);
  next.applySaved();
  const late = next.node("button");
  const other = next.node("div");
  assert.ok(next.hidden(late));
  next.open(true);
  assert.ok(!next.hidden(late));
  next.click(other);
  next.press("Escape");
  assert.ok(next.hidden(late));
  assert.ok(!next.hidden(other));
  assert.deepEqual(saved, ["button#button", "aside#aside"]);
  next.open(true);
  next.restoreAll();
  assert.deepEqual(saved, []);
  assert.ok(!next.hidden(late));
  assert.equal(next.press("Escape"),false);
});
