import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { setImmediate } from "node:timers/promises";

const transport = readFileSync(new URL("../src-tauri/src/engine/webview2_transport.js", import.meta.url), "utf8");

function sender(channel) {
  const window = { chrome: { webview: { hostObjects: { micro_fixture: channel } } } };
  return vm.runInNewContext(transport + "\nsend", { window, token: "fixture", performance });
}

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
