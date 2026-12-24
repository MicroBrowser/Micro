import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source=readFileSync(new URL("../src-tauri/src/engine/player.js",import.meta.url),"utf8");
function fixture(changes={},automatic=true){
  const player=Object.assign(new EventTarget(),{
    paused:false,controls:true,muted:false,videoWidth:640,videoHeight:360,readyState:4,
    currentTime:13,duration:20,seekable:{length:1,start:()=>5,end:()=>20},
    setAttribute(){},removeAttribute(){},
    pause(){this.paused=true},async play(){this.paused=false}
  },changes);
  const doc={querySelectorAll:()=>[player],adoptedStyleSheets:[]};
  const win=new EventTarget(),reports=[];
  win.addEventListener("micro-playback",e=>reports.push(JSON.parse(e.detail)));
  const ready=vm.runInNewContext(source,{window:win,document:doc,AbortController,CustomEvent,
    CSSStyleSheet:class {replaceSync(){}},AUTO_MODE:automatic});
  return {ready,player,doc,win,reports,run:win.__microFloat};
}
test("floating controls seek inside the playable range and restore native controls",()=>{
  const {player,run,doc,win,reports}=fixture();
  run("show");
  assert.equal(player.controls,false);
  assert.deepEqual(reports,[[false,false,13,20,true]]);
  run("skip");assert.equal(player.currentTime,20);
  run("back");assert.equal(player.currentTime,10);
  run("seek",0);assert.equal(player.currentTime,5);
  run("mute");run("pause");
  player.dispatchEvent(new Event("timeupdate"));
  player.dispatchEvent(new Event("timeupdate"));
  assert.deepEqual(reports,[[false,false,13,20,true],[true,true,5,20,true]]);
  run("restore");
  assert.equal(player.controls,true);
  assert.equal(doc.adoptedStyleSheets.length,0);
  assert.equal(win.__microFloat,undefined);
  player.currentTime++;
  player.dispatchEvent(new Event("timeupdate"));
  assert.equal(reports.length,2);
});
test("skip live seeks, paused autoplay, opted-out video and muted background loops",()=>{
  assert.equal(fixture({paused:true}).ready,false);
  assert.equal(fixture({paused:true},false).ready,false);
  assert.equal(fixture({disablePictureInPicture:true},false).ready,false);
  assert.equal(fixture({muted:true,controls:false}).ready,false);
  const {player,run,reports}=fixture({seekable:{length:0},duration:Infinity});
  run("show");run("skip");
  assert.equal(player.currentTime,13);
  assert.deepEqual(reports,[[false,false,13,0,false]]);
});
