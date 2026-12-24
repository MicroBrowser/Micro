import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const config = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url)));
const { csp } = config.app.security;

test("the packaged shell restricts scripts, network access and embedding", () => {
  for (const name of ["default-src", "object-src", "base-uri", "form-action", "frame-ancestors"]) {
    assert.equal(csp[name], "'none'");
  }
  assert.equal(csp["script-src"], "'self' 'wasm-unsafe-eval'");
  assert.equal(csp["connect-src"], "'self' ipc: http://ipc.localhost");
  assert.equal(csp["img-src"], "'self' data: blob:");
  assert.equal(csp["media-src"], "'self' blob:");
  assert.equal(config.app.security.dangerousDisableAssetCspModification, undefined);
});

test("the bundled player can inject only its reviewed stylesheet", () => {
  // Check the exact CSS text assigned to the style element by the installed player.
  // Review any change to this block when upgrading the player.
  const dist = new URL(".", import.meta.resolve("@masko/player"));
  const styles = readdirSync(dist).filter(name => /^chunk-.+\.js$/.test(name))
    .map(name => readFileSync(new URL(name, dist), "utf8").replaceAll("\r\n", "\n"))
    .find(source => source.includes('var STYLE_ID = "masko-player-style"'));
  const css = styles?.match(/var CSS = `([\s\S]*?)`;/)?.[1];
  assert.ok(css, "Review the installed player's style injection");
  const hash = createHash("sha256").update(css).digest("base64");
  assert.equal(csp["style-src"], `'self' 'sha256-${hash}'`);
});
