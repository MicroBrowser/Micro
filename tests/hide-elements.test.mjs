import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src-tauri/src/engine/hide_elements.js", import.meta.url), "utf8");

function picker() {
  const window = new EventTarget();
  const document = new EventTarget();
  let controls, target;
  class Node extends EventTarget {
    constructor(localName) {
      super();
      this.localName = localName;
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
    closest() { return null; }
    contains(el) { return el === this; }
  }
  document.documentElement = new Node("html");
  document.body = new Node("body");
  document.createElement = tag => new Node(tag);
  document.elementsFromPoint = () => [target, document.body, document.documentElement];
  const open = vm.runInNewContext("("+source+")", {
    window, top:window, document, location:{protocol:"https:"}, AbortController,
    CSSStyleSheet:class { replaceSync() {} }, cancelAnimationFrame() {},
  });
  return {
    open, node:tag=>new Node(tag),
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
  assert.equal(banner.style.display,"none");
  assert.ok(p.press("z"));
  assert.equal(banner.style.display,"");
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

test("preview restores only selected nodes and drops detached items",()=>{
  const p = picker(), a = p.node("button"), b = p.node("div"), c = p.node("aside");
  p.open(false);
  for (const el of [a,b,c]) p.click(el);
  c.isConnected = false;
  p.open(true);
  p.click(b);
  p.press("Escape");
  assert.equal(a.style.display,"none");
  assert.equal(b.style.display,"");
  p.open(true);
  p.restoreAll();
  assert.equal(a.style.display,"");
  assert.equal(c.style.display,"none");
  assert.equal(p.press("Escape"),false);
});
