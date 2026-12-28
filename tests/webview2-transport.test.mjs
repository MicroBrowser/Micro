import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { setImmediate } from "node:timers/promises";

const transport = readFileSync(new URL("../src-tauri/src/engine/webview2_transport.js", import.meta.url), "utf8");
const popupInput = readFileSync(new URL("../src-tauri/src/engine/popup_input.js", import.meta.url), "utf8");
const script = `(()=>{const frameSignal="frame-fixture";
${popupInput}
${transport}
return send;
})()`;

function sender(channel, listeners = {}) {
  const window = { addEventListener:(kind, listener)=>{listeners[kind]=listener}, chrome: { webview: { hostObjects: { micro_fixture: channel } } } };
  window.top=window;
  return vm.runInNewContext(script, { window, token: "fixture", performance });
}

test("embedded account menus report trusted input without the main command bridge",()=>{
  const calls=[], listeners={};
  const window={top:{},addEventListener:(kind,handler)=>{listeners[kind]=handler},
    chrome:{webview:{postMessage:value=>calls.push(value)}}};
  assert.equal(vm.runInNewContext(script,{window}),undefined);
  window.chrome.webview.postMessage=()=>assert.fail("page replaced the input channel");
  listeners.pointerdown({isTrusted:false});
  listeners.click({isTrusted:false,detail:0});
  listeners.keydown({isTrusted:true,key:"Tab"});
  assert.deepEqual(calls,[]);
  listeners.pointerdown({isTrusted:true});
  listeners.click({isTrusted:true,detail:1});
  listeners.keydown({isTrusted:true,key:"Enter"});
  assert.deepEqual(calls,["frame-fixture","frame-fixture"]);
});

test("WebView2 receives both completion callbacks for each page message", async () => {
  const calls = [];
  const send = sender(action => ({
    then(resolve, reject) {
      calls.push([action, typeof resolve, typeof reject]);
      if (action === "storage") reject(new Error("view closed"));
      else resolve();
    },
  }));
  send("storage");
  send("activate");
  await setImmediate();
  assert.deepEqual(calls, [
    ["storage", "function", "function"],
    ["activate", "function", "function"],
  ]);
});

test("a synchronous failure from a detached host does not escape the page event", () => {
  const send = sender(() => { throw new Error("host detached"); });
  assert.doesNotThrow(() => send("activate"));
});

test("popup input requires trusted activation", () => {
  const calls = [];
  const listeners = {};
  sender(action => calls.push(action), listeners);
  listeners.pointerdown({isTrusted:false});
  listeners.click({isTrusted:false,detail:0});
  listeners.keydown({isTrusted:true,key:"Tab"});
  listeners.keydown({isTrusted:true,key:"Enter",repeat:true});
  assert.deepEqual(calls, []);
  listeners.pointerdown({isTrusted:true});
  listeners.click({isTrusted:true,detail:1});
  listeners.keydown({isTrusted:true,key:"Enter"});
  assert.deepEqual(calls, ["popup-input","popup-input"]);
});
