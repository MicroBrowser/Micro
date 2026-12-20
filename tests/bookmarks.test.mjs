import test from "node:test";
import assert from "node:assert/strict";
import { bookmarkTarget } from "../src/browser/bookmarks.ts";

const url="https://example.org/";
const state={activeId:2,tabs:[
  {id:1,space:0,url},
  {id:2,space:1,url:"https://example.com/"},
  {id:3,space:1,url},
  {id:4,space:1,url:""},
]};

test("a bookmark activates an existing tab in the current space",()=>{
  assert.deepEqual(bookmarkTarget(state,url),{kind:"focus",id:3});
});

test("a bookmark preserves an occupied page and reuses a blank tab",()=>{
  const next="https://example.net/";
  assert.deepEqual(bookmarkTarget(state,next),{kind:"open",newTab:true});
  assert.deepEqual(bookmarkTarget({...state,activeId:4},next),{kind:"open",newTab:false});
});

test("a matching URL in another space does not change spaces",()=>{
  assert.deepEqual(bookmarkTarget({...state,activeId:1},state.tabs[1].url),{kind:"open",newTab:true});
});
