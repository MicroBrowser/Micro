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
  let controls, target, hold, frame;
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
    setPointerCapture(id) { this.pointer = id; }
    hasPointerCapture(id) { return this.pointer === id; }
    releasePointerCapture() { this.pointer = null; }
    getBoundingClientRect() { return {left:0, top:0, width:100, height:20}; }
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
    CSSStyleSheet:class { replaceSync(css) { this.css = css; this.cssRules = [{style:{}}]; } },
    scrollX:0, scrollY:0, getComputedStyle:node=>node.style,
    setTimeout(fn) { hold = fn; return 1; }, clearTimeout() { hold = null; },
    requestAnimationFrame(fn) { frame = fn; return 1; }, cancelAnimationFrame() { frame = null; },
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
        if (change[0] === "@" || change[0] === "~") {
          const move = change[0] === "@" ? JSON.parse(change.slice(1)) : null;
          const index = saved.findIndex(m => m.selector === (move?.selector || change.slice(1)));
          if (index >= 0) saved.splice(index, 1);
          if (move) saved.push(move);
        }
        if (change === "clear") saved.length = 0;
        if (change[0] === "+") saved.push(change.slice(1));
        if (change[0] === "-") saved.splice(saved.indexOf(change.slice(1)), 1);
      });
    },
    moved(node, x, y) {
      return document.adoptedStyleSheets.some(sheet => !sheet.disabled &&
        sheet.css.includes(node.localName + "#" + node.id + "{translate:" + x + "px " + y + "px!important"));
    },
    drag(el, x, y, cancel = false) {
      target = el;
      const shield = controls.children[0];
      const event = {pointerId:1, button:0, isPrimary:true, clientX:0, clientY:0};
      shield.onpointerdown(event);
      hold();
      event.clientX = x;
      event.clientY = y;
      shield.onpointermove(event);
      frame();
      if (cancel) shield.onpointercancel(event);
      else {
        shield.onpointerup(event);
        this.click(el);
      }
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

test("drag offsets accumulate, undo and survive reload until explicitly restored",()=>{
  const saved = [];
  const p = picker(saved), card = p.node("section");
  p.open(false);
  p.drag(card, 50, 30, true);
  assert.deepEqual(saved, []);
  p.drag(card, 50, 30);
  assert.ok(p.moved(card, 50, 30));
  assert.ok(!p.hidden(card));
  p.drag(card, -80, 10);
  assert.ok(p.moved(card, -30, 40));
  p.press("z");
  assert.ok(p.moved(card, 50, 30));
  p.click(card);
  assert.ok(p.hidden(card));
  p.press("z");
  assert.ok(!p.hidden(card));
  p.press("Escape");
  assert.equal(saved.length, 1);

  const next = picker(saved);
  next.applySaved();
  const late = next.node("section");
  assert.ok(next.moved(late, 50, 30));
  next.open(true);
  next.click(late);
  next.press("Escape");
  assert.deepEqual(saved, []);
  assert.ok(!next.moved(late, 50, 30));
});
