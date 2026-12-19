import test, {after} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "vite";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";

const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true},appType:"custom"});
after(()=>vite.close());
const {DEFAULT_SETTINGS}=await vite.ssrLoadModule("/src/browser/types.ts");
const {default:Screen}=await vite.ssrLoadModule("/src/shell/components/Screen.tsx");
const {default:Settings}=await vite.ssrLoadModule("/src/shell/components/Settings.tsx");

function home(overrides) {
  return renderToStaticMarkup(createElement(Screen,{
    preferences:{...DEFAULT_SETTINGS,...overrides},sources:{tabs:[],bookmarks:[]},bookmarks:[],
  }));
}

test("new tab can hide all optional text while keeping search",()=>{
  const html=home({showTime:false,wordmark:false,greeting:false});
  assert.doesNotMatch(html,/<time|<h1|Good (morning|afternoon|evening)/);
  assert.match(html,/Search from new tab/);
});

test("wordmark, greeting and clock render together",()=>{
  const html=home({wordmark:true,greeting:true,showTime:true});
  assert.match(html,/>Micro<\/h1>/);
  assert.match(html,/Good (morning|afternoon|evening)/);
  assert.match(html,/<time/);
});

test("appearance offers preview buttons for all theme modes",()=>{
  const html=renderToStaticMarkup(createElement(Settings,{
    request:{page:"Appearance"},profile:{},settings:DEFAULT_SETTINGS,
  }));
  for(const mode of ["light","dark","system"])assert.ok(html.includes(mode+"</button>"));
  assert.match(html,/Ads &amp; trackers/);
});

const {displayUrl}=await vite.ssrLoadModule("/src/shell/components/AddressInput.tsx");

test("resting addresses retain local ports, paths and internal schemes",()=>{
  assert.equal(displayUrl("http://localhost:8000/index"),"localhost:8000/index");
  assert.equal(displayUrl("https://example.org/?next=http://localhost"),"example.org/?next=http://localhost");
  assert.equal(displayUrl("micro://settings"),"micro://settings");
});

test("vertical layout offers no sidebar bookmark preference",()=>{
  const html=renderToStaticMarkup(createElement(Settings,{
    request:{page:"Tabs"},profile:{},settings:{...DEFAULT_SETTINGS,tabLayout:"compact"},
  }));
  assert.doesNotMatch(html,/sidebar bookmarks|bookmarks in vertical/i);
  assert.match(html,/Show bookmarks bar/);
});
