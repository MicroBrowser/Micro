import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const source=readFileSync(new URL("../src-tauri/src/engine/sleep.rs",import.meta.url),"utf8");
const guard=source.split('TRACK_INPUT: &str = r#"')[1].split('"#;')[0];

function fixture(){
  const listeners={};
  const context={
    document:{readyState:"complete",querySelector:()=>null,querySelectorAll:()=>[]},
    navigator:{mediaDevices:{getUserMedia(){},getDisplayMedia(){}}},
    RTCPeerConnection:class {},
    addEventListener(type,handler){listeners[type]=handler},
    listeners,
  };
  context.window=context;
  runInNewContext(guard,context);
  assert.equal(context.__microCanSleep(),true);
  return context;
}

test("trusted edits, media, embedded frames and picture-in-picture veto disposal",()=>{
  for(const change of [
    page=>page.listeners.input({isTrusted:true}),
    page=>page.document.querySelectorAll=()=>[{paused:false,ended:false}],
    page=>page.document.querySelector=()=>({}),
    page=>page.document.pictureInPictureElement={},
  ]){
    const page=fixture();
    change(page);
    assert.equal(page.__microCanSleep(),false);
  }
});

test("capture or starting a call protects even a page without a video element",()=>{
  for(const start of [
    page=>page.navigator.mediaDevices.getUserMedia(),
    page=>page.navigator.mediaDevices.getDisplayMedia(),
    page=>new page.RTCPeerConnection(),
  ]){
    const page=fixture();
    start(page);
    assert.equal(page.__microCanSleep(),false);
  }
});
