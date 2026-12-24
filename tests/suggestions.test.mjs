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

test("punctuation in searches only matches local results",()=>{
  assert.deepEqual(suggest(">history",[],[],[]),[]);
});

test("inline completion previews only matching prefixes and omits query parameters",async()=>{
  const {inlineSuffix}=await import("../src/browser/suggestions.ts");
  const page={url:"https://www.example.com/book?token=12#part"};
  assert.equal(inlineSuffix("Exa",page),"mple.com/book");
  assert.equal(inlineSuffix("www.ex",page),"ample.com/book");
  assert.equal(inlineSuffix("book",page),"");
  assert.equal(inlineSuffix("example com",page),"");
});

test("complete query text only from matching search pages",async()=>{
  const {withSearchTerms,inlineSuffix}=await import("../src/browser/suggestions.ts");
  const visits=["example.org/search?q=red+fox","example.org.evil/search?q=red+fox","example.org/mail?q=red+fox"]
    .map(host=>({url:"https://"+host,title:"Results",visits:1}));
  const log=withSearchTerms(visits,"https://example.org/search?q={query}");
  assert.deepEqual(log.map(x=>x.search),["red fox",undefined,undefined]);
  const results=suggest("red f",[],[],log);
  assert.equal(inlineSuffix("red f",results[0]),"ox");
});
