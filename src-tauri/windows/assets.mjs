// Run from the project root after the signed NSIS build or a draft download.
import assert from "node:assert/strict";
import { createHash, verify } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const json = path => JSON.parse(readFileSync(path, "utf8"));
const { version } = json("src-tauri/tauri.conf.json");
assert.match(version, /^\d+\.\d+\.\d+$/);
assert.equal(json("package.json").version, version);
assert.equal(readFileSync("src-tauri/Cargo.toml", "utf8").match(/^version = "(.+)"$/m)?.[1], version);
const tag = "v" + version;
if (process.env.RELEASE_TAG) assert.equal(process.env.RELEASE_TAG, tag);
const name = "Micro-Windows-x64-setup.exe";
const dir = "src-tauri/target/windows-release";
const asset = file => join(dir, file);
const read = file => readFileSync(asset(file));
const installer = "src-tauri/target/release/bundle/nsis/Micro_" + version + "_x64-setup.exe";
const files = [name, name + ".sig", "latest.json"];
const build = process.argv[2] === "prepare";
if (build) {
  mkdirSync(dir, { recursive: true });
  copyFileSync(installer, asset(name));
  copyFileSync(installer + ".sig", asset(name + ".sig"));
} else {
  assert.equal(process.argv[2], "verify");
}

const signature = read(name + ".sig").toString().trim();
const { pubkey } = json("src-tauri/windows/release.json").plugins.updater;
// Minisign's ED packet signs a BLAKE2b-512 digest. Check the updater key before publishing.
function packet(encoded) {
  return Buffer.from(Buffer.from(encoded, "base64").toString().split("\n")[1], "base64");
}
const key = packet(pubkey);
const sig = packet(signature);
assert.equal(sig.subarray(0, 2).toString(), "ED");
assert.deepEqual(sig.subarray(2, 10), key.subarray(2, 10));
const publicKey = { format: "jwk", key: { kty: "OKP", crv: "Ed25519", x: key.subarray(10).toString("base64url") } };
const exe = read(name);
assert.ok(verify(null, createHash("blake2b512").update(exe).digest(), publicKey, sig.subarray(10)), "Invalid installer signature");
const url = "https://github.com/MicroBrowser/Micro/releases/download/" + tag + "/" + name;
const manifest = { version, platforms: { "windows-x86_64": { url, signature } } };
if (build) writeFileSync(asset("latest.json"), JSON.stringify(manifest, null, 2) + "\n");
assert.deepEqual(json(asset("latest.json")), manifest);
const sums = files.map(file => createHash("sha256").update(read(file)).digest("hex") + "  " + file + "\n").join("");
if (build) writeFileSync(asset("SHA256SUMS"), sums);
assert.equal(read("SHA256SUMS").toString(), sums);
assert.deepEqual(readdirSync(dir).sort(), [...files, "SHA256SUMS"].sort());
console.log(tag, name, exe.length, "bytes", sums);
