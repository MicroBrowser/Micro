import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { stepZoom, defaults, chord, loadShortcuts } from "../src/browser/shortcuts.ts";

const source = readFileSync(new URL("../src-tauri/src/engine/shortcuts.js", import.meta.url), "utf8");

function dispatch(overrides, shortcuts = defaults) {
  let listener;
  const sent = [];
  const window = {
    __microBindings: Object.fromEntries(Object.entries(shortcuts).map(([name,key]) => [key,name])),
    addEventListener(name, handle) { assert.equal(name, "keydown"); listener = handle; },
  };
  vm.runInNewContext(source, {window, send: action => sent.push(action)});
  const event = {
    key:"r", ctrlKey:true, target:{}, isTrusted:true, getModifierState:()=>false,
    preventDefault(){}, stopPropagation(){}, ...overrides,
  };
  listener(event);
  return {sent, key: chord(event)};
}

test("new tabs and private sessions respect the configured shortcuts",()=>{
  assert.deepEqual(dispatch({key:"n"}).sent,[]);
  assert.deepEqual(dispatch({key:"t"}).sent,["newTab"]);
  assert.deepEqual(dispatch({key:"n",shiftKey:true}).sent,["privateWindow"]);
  assert.deepEqual(dispatch({key:"n"},{...defaults,newTab:"Ctrl+N"}).sent,["newTab"]);
});

test("held shortcuts navigate and zoom without repeatedly toggling tools or closing tabs", () => {
  for (const key of ["t","w",","]) assert.deepEqual(dispatch({key,repeat:true}).sent,[]);
  assert.deepEqual(dispatch({key:"s",altKey:true,repeat:true}).sent,[]);
  assert.deepEqual(dispatch({key:"Tab",repeat:true}).sent,["next"]);
  assert.deepEqual(dispatch({key:"-",repeat:true}).sent,["zoomOut"]);
});

test("element picker shortcuts are editable and leave normal undo alone", () => {
  assert.deepEqual(dispatch({key:"h",shiftKey:true}).sent, ["hideElements"]);
  assert.deepEqual(dispatch({key:"u",shiftKey:true}).sent, ["showHidden"]);
  assert.deepEqual(dispatch({key:"y",shiftKey:true}).sent, ["siteStyle"]);
  assert.deepEqual(dispatch({key:"z"}).sent, []);
  const custom=loadShortcuts({home:"Ctrl+Shift+H",showHidden:"Ctrl+Alt+U"});
  assert.deepEqual(dispatch({key:"h",shiftKey:true},custom).sent, ["home"]);
  assert.deepEqual(dispatch({key:"u",altKey:true},custom).sent, ["showHidden"]);
  assert.notEqual(custom.hideElements, custom.home);
});

test("Web Inspector follows the configured shortcut and ignores synthetic input", () => {
  const original = { key: "i", shiftKey: true };
  const custom = loadShortcuts({ inspect: "Ctrl+Shift+Y" });
  assert.deepEqual(dispatch(original).sent, ["inspect"]);
  assert.deepEqual(dispatch(original, custom).sent, []);
  assert.deepEqual(dispatch({ key: "y", shiftKey: true }, custom).sent, ["inspect"]);
  assert.deepEqual(dispatch({ ...original, isTrusted: false }).sent, []);
});

test("page and shell agree on normal reload, hard reload and address focus", () => {
  for (const [event,action] of [[{}, "reload"], [{shiftKey:true}, "hardReload"], [{key:"l"}, "address"]]) {
    const {sent,key}=dispatch(event);
    assert.deepEqual(sent,[action]);
    assert.equal(defaults[action],key);
  }
});

test("split preview reuses a transparent overlay and removes it on cancellation",()=>{
 const script=readFileSync(new URL("../src/browser/splitGuide.js",import.meta.url),"utf8");
 const attached=[];
 const document={
  createElement:()=>({style:{setProperty(key,value){this[key]=value}},setAttribute(){},
    attachShadow(){return this.shadowRoot={append(child){this.firstChild=child}}},
    remove(){this.isConnected=false;attached.pop()}}),
  documentElement:{append(node){node.isConnected=true;attached.push(node)}}
 };
 const preview=vm.runInNewContext("("+script+")",{window:{},document,matchMedia:()=>({matches:false})});
 preview("left");
 assert.equal(attached[0].style.inset,"10px 50% 10px 10px");
 preview("bottom");
 assert.equal(attached.length,1);
 assert.equal(attached[0].style.inset,"50% 10px 10px 10px");
 preview("center");
 assert.equal(attached[0].style.backgroundColor,"transparent");
 preview(null);
 assert.equal(attached.length,0);
});

test("page shortcuts can open library views and toggle the sidebar",()=>{
 for(const [key,options,action] of [["h",{},"history"],["j",{},"downloads"],["o",{shiftKey:true},"bookmarks"],["b",{shiftKey:true},"bookmarkBar"],["d",{shiftKey:true},"bookmarkAll"],["s",{altKey:true},"sidebar"]]){
   assert.deepEqual(dispatch({key,...options}).sent,[action]);
 }
});

test("Peek intercepts trusted Shift clicks and link menus only",()=>{
 const listeners={},sent=[];
 class HTMLAnchorElement{}
 const anchor=Object.assign(new HTMLAnchorElement(),{href:"https://example.org/a?q=1#two",protocol:"https:",hasAttribute:()=>false});
 const script=readFileSync(new URL("../src-tauri/src/engine/links.js",import.meta.url),"utf8");
 const install=nativeLinkMenu=>vm.runInNewContext(script,{nativeLinkMenu,window:{addEventListener:(name,fn)=>listeners[name]=fn},HTMLAnchorElement,send:x=>sent.push(x)});
 install(false);
 const click={button:0,isTrusted:true,composedPath:()=>[{},anchor],preventDefault(){},stopImmediatePropagation(){}};
 listeners.click(click);
 listeners.click({...click,shiftKey:true,isTrusted:false});
 listeners.contextmenu({...click,shiftKey:true});
 listeners.click({...click,shiftKey:true,ctrlKey:true});
 assert.equal(sent.length,0);
 listeners.click({...click,shiftKey:true});
 listeners.contextmenu(click);
 anchor.protocol="file:";
 listeners.click({...click,shiftKey:true});
 assert.deepEqual(sent,["peek:"+anchor.href,"link-menu:"+anchor.href]);
 delete listeners.contextmenu;
 install(true);
 assert.equal(listeners.contextmenu,undefined);
 anchor.protocol="https:";
 listeners.click({...click,shiftKey:true});
 assert.equal(sent[2],"peek:"+anchor.href);
});

test("changing hard refresh leaves regular reload intact", () => {
  const bindings=loadShortcuts({hardReload:"Alt+Shift+R"});
  assert.deepEqual(dispatch({shiftKey:true},bindings).sent,[]);
  assert.deepEqual(dispatch({ctrlKey:false,altKey:true,shiftKey:true},bindings).sent,["hardReload"]);
  assert.equal(bindings.reload,"Ctrl+R");
});

test("ignore untrusted events, IME composition and AltGraph", () => {
  for (const event of [{isTrusted:false},{isComposing:true},{getModifierState:()=>true}])
    assert.deepEqual(dispatch(event).sent,[]);
});

test("slash focuses the address only outside editable content", () => {
  const slash={key:"/",ctrlKey:false};
  assert.deepEqual(dispatch(slash).sent,["address"]);
  assert.deepEqual(dispatch({...slash,target:{isContentEditable:true}}).sent,[]);
  assert.deepEqual(dispatch({...slash,target:{closest:()=>true}}).sent,[]);
});

test("both keyboard paths support zoom keys and every discrete step",()=>{
  assert.equal(stepZoom(113,1),125);
  assert.equal(stepZoom(113,-1),110);
  for(const [key,shiftKey,action] of [["+",false,"zoomIn"],["+",true,"zoomIn"],["=",false,"zoomIn"],["-",false,"zoomOut"],["0",false,"zoomReset"]]){
    const result=dispatch({key,shiftKey});
    assert.deepEqual(result.sent,[action]);
    assert.equal(result.key,defaults[action]);
  }
  const levels=[50,67,75,80,90,100,110,125,150,175,200];
  for(const [i,z] of levels.entries()){
    assert.equal(stepZoom(z,1),levels[i+1]??200);
    assert.equal(stepZoom(z,-1),levels[i-1]??50);
  }
});

test("new browser menu shortcuts preserve existing custom bindings", () => {
  assert.deepEqual(dispatch({key: "t", shiftKey: true}).sent, ["reopenTab"]);
  assert.deepEqual(dispatch({key: "c", shiftKey: true}).sent, ["copyLink"]);
  const updated = loadShortcuts({tasks: "Ctrl+Shift+T", notes: "Ctrl+Shift+C"});
  assert.equal(updated.tasks, "Ctrl+Shift+T");
  assert.equal(updated.notes, "Ctrl+Shift+C");
  assert.equal(new Set(Object.values(updated)).size, Object.keys(defaults).length);
});

test("the old Notes and capture defaults migrate only once", () => {
  const old = { ...defaults, capture: "Ctrl+Shift+E", notes: "Ctrl+Alt+E", tasks: "Ctrl+Alt+Y" };
  assert.deepEqual(loadShortcuts(old, true), { ...defaults, tasks: old.tasks });
  assert.deepEqual(loadShortcuts(old), old);
  const customized = { ...old, notes: "Ctrl+Alt+Z" };
  assert.deepEqual(loadShortcuts(customized, true), customized);
});
