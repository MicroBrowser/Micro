import test from "node:test";
import assert from "node:assert/strict";
import { completion, suggest } from "../src/browser/suggestions.ts";

const page = {title:"Rust documentation",url:"https://docs.example.org/"};
const history = [{...page,visits:4}];

test("combine terms from titles and hosts without case sensitivity",()=>{
  assert.equal(suggest("RUST docs",[],[],history)[0].source,"History");
  assert.deepEqual(suggest("rust python",[],[],history),[]);
});

test("offer one action per URL and switch to matching open tabs",()=>{
  const matches=suggest("docs",[{...page,id:7}],[page],history);
  assert.equal(matches.length,1);
  assert.equal(matches[0].id,7);
  assert.equal(suggest("docs",[],[page],history)[0].source,"Bookmark");
});

test("prefer host prefixes, bound the dropdown and skip internal pages",()=>{
  const many=Array.from({length:12},(_,i)=>({...page,url:"https://example.org/docs/"+i}));
  many.push({title:"Docs",url:"micro://settings"});
  const results=suggest("docs",[],many,history);
  assert.equal(results[0].url,page.url);
  assert.equal(results.length,6);
  assert.ok(results.every(result=>result.url.startsWith("https://")));
});

test("Tab completes the first typed match or the highlighted row without trapping focus",()=>{
  const other={title:"Rust examples",url:"https://example.org/rust",visits:1};
  const options=suggest("rust",[],[],[...history,other]);
  assert.equal(completion(options,-1,"rust").url,page.url);
  assert.equal(completion(options,1,"rust").url,other.url);
  assert.equal(completion(options,1,other.url),undefined);
  assert.equal(completion(options,-1,""),undefined);
  assert.equal(completion(options,-1,page.url,page.url),undefined);
  assert.equal(completion([],0,"rust"),undefined);
  assert.equal(completion(options,0,"").url,page.url);
});

test("commands are explicit and never come from site titles",()=>{
  assert.equal(suggest(">capture",[],[],history)[0].command,"capture");
  assert.equal(suggest(">history",[],[],history)[0].command,"history");
  assert.deepEqual(suggest(">not-a-command",[],[],history),[]);
});
