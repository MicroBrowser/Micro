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
  context.top=context;
  context.scrollX=context.scrollY=0;
  runInNewContext(guard,context);
  assert.equal(context.__microSleepState(),2);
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
    assert.equal(page.__microSleepState(),0);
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
    assert.equal(page.__microSleepState(),0);
  }
});

function fields(page,controls){
  page.document.querySelectorAll=selector=>selector.startsWith("input")?controls:[];
}

test("reverted form edits may pause but cannot be reloaded or cleaned up",()=>{
  const page=fixture();
  const field={tagName:"TEXTAREA",value:"draft",defaultValue:""};
  fields(page,[field]);
  page.listeners.input({isTrusted:true,target:field});
  assert.equal(page.__microSleepState(),0);
  field.value="";
  assert.equal(page.__microSleepState(),1);
});

test("untouched checkboxes and selects are safe, changed fields and uploads stay live",()=>{
  const page=fixture();
  const box={type:"checkbox",checked:false,defaultChecked:false,value:"on",defaultValue:""};
  const select={tagName:"SELECT",options:[{index:0,selected:true},{index:1,selected:false}]};
  fields(page,[box,select]);
  assert.equal(page.__microSleepState(),2);
  box.checked=true;
  assert.equal(page.__microSleepState(),0);
  box.checked=false;
  select.options[1].selected=true;
  assert.equal(page.__microSleepState(),0);
  fields(page,[{type:"file",files:[{}]}]);
  assert.equal(page.__microSleepState(),0);
});

test("empty editors and reading positions allow only in-place suspension",()=>{
  const page=fixture();
  page.scrollY=100;
  assert.equal(page.__microSleepState(),1);
  page.scrollY=0;
  const editor={isContentEditable:true,hasChildNodes:()=>false};
  fields(page,[editor]);
  assert.equal(page.__microSleepState(),1);
  page.document.activeElement=editor;
  assert.equal(page.__microSleepState(),0);
  page.document.activeElement=null;
  editor.hasChildNodes=()=>true;
  assert.equal(page.__microSleepState(),0);
});

test("nested frames require readable guards and no activity",()=>{
  const page=fixture(),child=fixture(),nested=fixture();
  function embed(parent,frame){
    parent.document.querySelectorAll=selector=>selector==="iframe,frame"?[frame]:[];
  }
  embed(page,{contentDocument:child.document,contentWindow:child});
  embed(child,{contentDocument:nested.document,contentWindow:nested});
  assert.equal(page.__microSleepState(),1);
  nested.document.pictureInPictureElement={};
  assert.equal(page.__microSleepState(),0);
  embed(child,{contentDocument:null});
  assert.equal(page.__microSleepState(),0);
  embed(child,{contentDocument:{},contentWindow:{}});
  assert.equal(page.__microSleepState(),0);
  embed(child,{get contentDocument(){throw Error("Blocked")}});
  assert.equal(page.__microSleepState(),0);
});
