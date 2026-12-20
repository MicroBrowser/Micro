import test from "node:test";
import assert from "node:assert/strict";
import {defaultSites,readSites,shortcutURL,validSite} from "../src/browser/search.ts";

test("keywords and embedded bangs route to the same search",()=>{
  const search=q=>shortcutURL(q,defaultSites);
  assert.equal(search("YT cats & dogs"),"https://www.youtube.com/results?search_query=cats%20%26%20dogs");
  assert.equal(search("cats !yt & dogs"),search("yt cats & dogs"));
  assert.equal(search("!gh"),"https://github.com/");
  for(const text of ["so many tabs","g cats","google docs","hello !unknown"])assert.equal(search(text),undefined);
  assert.deepEqual(readSites(defaultSites),defaultSites);
  assert.equal(shortcutURL("!yt test",defaultSites.map(s=>({...s,enabled:false}))),undefined);
});

test("custom search rejects collisions and unsafe templates",()=>{
  const site={name:"Example",keys:"ex example",url:"https://example.org/q/{query}",enabled:true};
  assert.ok(validSite(site,defaultSites));
  assert.equal(shortcutURL("ex a/b",[site]),"https://example.org/q/a%2Fb");
  for(const keys of ["GH","ex EX","bad!"])assert.ok(!validSite({...site,keys},defaultSites));
  for(const url of ["http://a/{query}","https://{query}.org/","https://u:p@a/{query}","https://tauri.localhost/{query}","https://a/{query}/{query}"])assert.ok(!validSite({...site,url},defaultSites));
});

import {readProvider} from "../src/browser/search.ts";
test("custom providers retain only their name, template and status",()=>{
  const provider={name:"Test",url:"https://example.org/?q={query}",enabled:true};
  assert.deepEqual(readProvider({...provider,suggestions:"https://example.org/s?q={query}"}),provider);
  assert.equal(readProvider({...provider,url:"javascript:{query}"}),undefined);
  assert.equal(readProvider({...provider,url:"https://{query}.test/"}),undefined);
});
