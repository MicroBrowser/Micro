import test, {after} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "vite";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";

const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true},appType:"custom"});
after(()=>vite.close());
const {default:SiteControls}=await vite.ssrLoadModule("/src/shell/components/SiteControls.tsx");
const {default:SpaceBar,SpaceEditor}=await vite.ssrLoadModule("/src/shell/components/SpaceBar.tsx");
const {default:BookmarkButton}=await vite.ssrLoadModule("/src/shell/components/BookmarkButton.tsx");
const {DEFAULT_SETTINGS}=await vite.ssrLoadModule("/src/browser/types.ts");
const {default:Screen}=await vite.ssrLoadModule("/src/shell/components/Screen.tsx");
const {default:Settings}=await vite.ssrLoadModule("/src/shell/components/Settings.tsx");

const {default:Organizer,availableGroupName}=await vite.ssrLoadModule("/src/shell/components/Organizer.tsx");
const {displayUrl}=await vite.ssrLoadModule("/src/shell/components/AddressInput.tsx");
const {loadSettings}=await vite.ssrLoadModule("/src/shell/settings.ts");
const {default:Tabs,selectIds,unreadCount}=await vite.ssrLoadModule("/src/shell/components/Tabs.tsx");
const {adjust}=await vite.ssrLoadModule("/src/shell/components/Capture.tsx");
test("capture selection normalizes reverse drags and stays inside the image",()=>{
  const start={left:80,right:80,top:70,bottom:70};
  const box=adjust(start,"se",-50,-60,100,100);
  assert.deepEqual(box,{left:30,right:80,top:10,bottom:70});
  assert.deepEqual(adjust(box,"move",90,-80,100,100),{left:50,right:100,top:0,bottom:60});
  assert.deepEqual(adjust(box,"nw",-80,20,100,100),{...box,left:0,top:30});
  assert.deepEqual(adjust(box,"e",-70,0,100,100),{...box,left:10,right:30});
});

test("refresh retries the failed pane URL and preserves regular and hard reloads",async()=>{
  const {refreshTab}=await vite.ssrLoadModule("/src/shell/useBrowser.ts");
  const calls=[];
  const navigate=(url,id)=>calls.push(["navigate",url,id]);
  const reload=async(id,hard)=>calls.push(["reload",id,hard]);
  const tab={id:7,url:"https://example.org/path?q=1"};
  for(const hard of [false,true]){
    await refreshTab(tab,[7],hard,navigate,reload);
    await refreshTab(tab,[8],hard,navigate,reload);
    await refreshTab({...tab,url:""},[],hard,navigate,reload);
  }
  assert.deepEqual(calls,[["navigate",tab.url,7],["reload",7,false],
    ["navigate",tab.url,7],["reload",7,true]]);
});

const idleFocus = { session: null, pending: false, deadline: 0 };
test("startup uses one state listener and replays only the latest update before mount", async t => {
  const events = await vite.ssrLoadModule("/src/browser/events.ts?startup");
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else delete globalThis.window;
  });
  const listeners = new Map();
  const calls = [];
  const initial = {iconScope:1, activeId:4};
  const bridge = {
    transformCallback: callback => callback,
    async invoke(command, args) {
      calls.push(args?.event ?? command);
      if (command === "get_browser_state") return initial;
      if (command === "plugin:event|listen") listeners.set(args.event, args.handler);
      if (command === "plugin:event|unlisten") listeners.delete(args.event);
    },
  };
  Object.defineProperty(globalThis, "window", {configurable:true, value:{
    __TAURI_INTERNALS__:bridge, __TAURI_EVENT_PLUGIN_INTERNALS__:{unregisterListener(){}},
  }});
  assert.deepEqual(await events.prepareBrowserState(), initial);
  const update = activeId => listeners.get("browser-state")({payload:{...initial, activeId}});
  update(5);
  update(6);
  const selected = [];
  const stop = await events.listenBrowserEvents(() => ({onBrowserState:state => selected.push(state.activeId)}));
  update(7);
  assert.deepEqual(selected, [6,7]);
  assert.deepEqual(calls, ["browser-state", "get_browser_state", "shell-action"]);
  stop();
  assert.equal(listeners.size, 0);
});

test("closing menus cannot expose native pages over the close confirmation", async t => {
  const {suggestionBounds}=await vite.ssrLoadModule("/src/browser/api.ts?modal");
  const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,"window",previous);
    else delete globalThis.window;
  });
  const calls=[];
  const bridge={async invoke(command,{rect}){
    assert.equal(command,"suggestion_bounds");
    calls.push(rect);
  }};
  Object.defineProperty(globalThis,"window",{configurable:true,value:{__TAURI_INTERNALS__:bridge}});
  const menu=[10,20,300,340],cover=[0,0,1200,800],resized=[0,0,900,700];
  await suggestionBounds(menu);
  await suggestionBounds(cover,true);
  await suggestionBounds(null);
  await suggestionBounds(resized,true);
  await suggestionBounds(null,true);
  assert.deepEqual(calls,[menu,cover,cover,resized,null]);
});

test("a fresh profile writes defaults once and legacy data is saved before rendering", async t => {
  const profiles = await vite.ssrLoadModule("/src/browser/profiles.ts?firstRun");
  const values = new Map();
  const writes = [];
  const storage = {getItem: key => values.get(key) ?? null};
  const bridge = {invoke: async (cmd, args) => writes.push([cmd, args])};
  for (const [key, value] of Object.entries({localStorage:storage, sessionStorage:storage, window:{__TAURI_INTERNALS__:bridge}})) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {configurable:true, value});
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  assert.equal(profiles.setShellProfile({id:"new", data:null}), undefined);
  const defaults = JSON.stringify(DEFAULT_SETTINGS);
  profiles.writeShell(profiles.shellStorage(), "settings", defaults);
  await profiles.flushShell();
  assert.deepEqual(writes, [["shell_profile", {id:"new", data:{settings:defaults, tasks:'{"tasks":[],"lists":[]}'}}]]);
  const settings = '{"tabLayout":"horizontal"}';
  const tasks = '{"tasks":[{"title":"Draft"}],"lists":[]}';
  values.set("micro-settings", settings);
  values.set("micro-tasks-v1", tasks);
  await profiles.setShellProfile({id:"existing", data:null});
  assert.deepEqual(writes[1], ["shell_profile", {id:"existing", data:{settings, tasks}}]);
});

test("appearance survives an interrupted profile write and stays scoped to its owner",async t=>{
  const isolated=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
    optimizeDeps:{noDiscovery:true},appType:"custom"});
  t.after(()=>isolated.close());
  const profiles=await isolated.ssrLoadModule("/src/browser/profiles.ts");
  const settings=await isolated.ssrLoadModule("/src/shell/settings.ts");
  const values=new Map();
  const storage={getItem:key=>values.get(key)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  let finish;
  const bridge={invoke:()=>new Promise(resolve=>{finish=resolve})};
  for(const [key,value] of Object.entries({localStorage:storage,sessionStorage:storage,window:{__TAURI_INTERNALS__:bridge}})){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key]});
  }
  const open=id=>profiles.setShellProfile({id,data:{settings:JSON.stringify(DEFAULT_SETTINGS),tasks:"{}"}});
  open("work");
  settings.saveSettings({...DEFAULT_SETTINGS,theme:"dark",glass:"liquid"});
  open("home");
  assert.equal(settings.loadSettings().theme,"system");
  open("work");
  assert.equal(settings.loadSettings().theme,"dark");
  assert.equal(settings.loadSettings().glass,"liquid");
  await new Promise(resolve=>setImmediate(resolve));
  finish();
  await profiles.flushShell();
  assert.equal(values.size,0);
});

test("long tab strips preserve every accessible row but mount only nearby controls", () => {
  const tabs = Array.from({length:240}, (_, id) => ({
    id, title:"Tab "+id, url:"", pinned:id<5, group:null, space:0,
  }));
  for (const vertical of [true, false]) {
    const html = renderToStaticMarkup(createElement(Tabs, {
      vertical, tabs, groups:[], activeId:239, sleeping:[], failed:[], split:null,
    }));
    assert.equal(html.match(/data-tab-id=/g).length, tabs.length);
    if (vertical) assert.match(html, /pin-grid.*data-tab-id="4".*scrolling-rail.*data-tab-id="5"/s);
    else assert.match(html, /pin-strip.*data-tab-id="4".*scrolling-tabs.*data-tab-id="5"/s);
    assert.match(html,/aria-label="Close Tab 239"/);
    assert.match(html,/aria-label="Close Tab 0"/);
    assert.match(html,/aria-label="Tab 120"/);
    assert.doesNotMatch(html,/aria-label="Close Tab 120"/);
    assert.ok(html.match(/aria-label="Close Tab /g).length < 64);
  }
});

test("shell actions retain structured payloads and dispatch to the current handler", async () => {
  const {dispatchShellAction} = await vite.ssrLoadModule("/src/browser/events.ts");
  const calls = [];
  const handlers = {
    onTabLoading: (...values) => calls.push(values),
    onTabUnresponsive: id => calls.push(id),
    onIcon: icon => calls.push(icon),
    onShortcut: action => calls.push(action),
    onPreview: url => calls.push(url),
  };
  const icon = ["https://example.test", "data:image/png;base64,AA", false, 77];
  dispatchShellAction(handlers, ["tab-load-state", [3, false]]);
  dispatchShellAction(handlers, ["tab-unresponsive", 3]);
  dispatchShellAction(handlers, ["page-icon", icon]);
  dispatchShellAction(handlers, ["browser-shortcut", "newTab"]);
  dispatchShellAction(handlers, ["peek-dismiss", null]);
  assert.deepEqual(calls, [[3,false], 3, icon, "newTab", null]);
});
function home(overrides) {
  return renderToStaticMarkup(createElement(Screen,{
    focus:idleFocus,blocked:42,wallpaperMode:overrides.wallpaperMode,wallpaperImage:overrides.wallpaperImage,wallpaperColor:overrides.wallpaperColor,preferences:{...DEFAULT_SETTINGS,...overrides},sources:{tabs:[],bookmarks:[]},bookmarks:[],
  }));
}

test("new tab can hide all optional text while keeping search",()=>{
  const html=home({showTime:false,wordmark:false,greeting:false,showBlockedCount:false,
    focus:{...DEFAULT_SETTINGS.focus,showOnNewTab:false}});
  assert.doesNotMatch(html,/<time|<h1|Good (morning|afternoon|evening)/);
  assert.doesNotMatch(html,/Focused|Ads &amp; trackers blocked/);
  assert.match(html,/Search from new tab/);
});

test("split picker preference lives with new tab content",()=>{
  const render=page=>renderToStaticMarkup(createElement(Settings,{
    request:{page},profile:{},settings:DEFAULT_SETTINGS,
  }));
  assert.match(render("New tab"),/Show bookmarks on new tabs[\s\S]*Show open tabs in split view/);
  assert.doesNotMatch(render("Tabs"),/Show open tabs in split view/);
});

test("split picker shows compatible pages below search and keeps favorites elsewhere",()=>{
  const blank={id:1,title:"New Tab",url:"",space:0,pinned:false,group:null};
  const page={...blank,id:2,title:"Partner",url:"https://a.test"};
  const choice={...page,id:3,title:"Source",url:"https://b.test"};
  const render=(tabs,showSplitTabs=true)=>renderToStaticMarkup(createElement(Screen,{
    focus:idleFocus,preferences:{...DEFAULT_SETTINGS,showSplitTabs},sources:{tabs:[],bookmarks:[]},
    showFavorites:true,bookmarks:[{title:"Favorite",url:"https://saved.test"}],siteIcons:true,
    splitPane:{blank,tabs,partnerId:2},
  }));
  assert.equal(DEFAULT_SETTINGS.showSplitTabs,false);
  const off=render([blank,page,choice],false);
  assert.doesNotMatch(off,/split-choices|Source/);
  assert.match(off,/Favorite/);
  const html=render([blank,page,choice,...[{url:""},{url:"micro://settings"},{pinned:true},
    {space:1},{group:5},{private:true}].map((props,i)=>({...page,...props,id:i+4,title:"Excluded"}))]);
  assert.match(html,/<\/form>.*Or bring in an open tab.*site-icon.*>Source</s);
  assert.doesNotMatch(html,/Partner|Excluded|Favorite/);
  for(const tabs of [[blank,page],[blank,{...page,url:""},choice]]) {
    assert.doesNotMatch(render(tabs),/split-choices/);
    assert.match(render(tabs),/Favorite/);
  }
});

test("greeting and clock render without the retired wordmark",()=>{
  const html=home({wordmark:true,greeting:true,showTime:true});
  assert.doesNotMatch(html,/>Micro<\/h1>/);
  assert.doesNotMatch(html,/micro-icon\.png/);
  assert.match(html,/Good (morning|afternoon|evening)<\/p>/);
  assert.match(home({greetingName:"Sam"}),/Good (morning|afternoon|evening), <bdi>Sam<\/bdi>/);
  assert.match(html,/<time/);
});

test("space palettes inherit, preserve legacy tints and accept custom colors",async()=>{
  const {spacePalette,activePalette}=await vite.ssrLoadModule("/src/shell/components/Palette.tsx");
  assert.equal(spacePalette({color:"#aaaaaa",theme:null}),null);
  assert.equal(spacePalette({color:"#abcdef",theme:"dark"}),"#abcdef");
  assert.equal(spacePalette({color:"#aaaaaa",theme:"#b89abc"}),"#b89abc");
  assert.equal(spacePalette({theme:"unknown"}),null);
  const space={theme:"#c8567d"};
  assert.equal(activePalette("#3974ba",space),"#c8567d");
  assert.equal(activePalette("#3974ba",space,null),"#3974ba");
  assert.equal(activePalette("#3974ba",space,"#0d9488"),"#0d9488");
  assert.equal(activePalette("#3974ba",{theme:null}),"#3974ba");
  assert.equal(activePalette(null,space),"#c8567d");
});

test("Appearance owns the theme and palette while General keeps startup and data controls",()=>{
  const render = page => renderToStaticMarkup(createElement(Settings,{
    request:{page},profile:{downloadList:{entries:[]}},settings:DEFAULT_SETTINGS,
  }));
  const html = render("Appearance");
  const general = render("General");
  assert.doesNotMatch(general,/browser-theme|Browser palette|name="browserTheme"/);
  assert.match(html,/browser-theme[\s\S]+Browser palette[\s\S]+id="tab-layout"/);
  const theme = html.match(/<div[^>]*aria-labelledby="browser-theme"[^>]*>([\s\S]*?)<\/div>/)?.[1];
  assert.ok(theme);
  const labels = theme.match(/<label\b[^>]*>[\s\S]*?<\/label>/g);
  assert.equal(labels.length,3);
  for(const mode of ["Light","Dark","System"]){
    const value=mode.toLowerCase();
    const label=labels.find(item=>item.includes('value="'+value+'"'));
    assert.match(label,/type="radio"/);
    assert.ok(label.includes('data-mode="'+value+'"'));
    assert.ok(label.includes('>'+mode+'</span>'));
  }
  assert.match(general,/Reset preferences/);
  assert.doesNotMatch(general,/Import or restore/);
  assert.match(render("Backup & transfer"),/Import or restore.*HTML or CSV/s);
  assert.doesNotMatch(theme,/Default page zoom|Tint the browser/);
  assert.match(general,/>Privacy<\/button>/);
});


test("search settings put the default engine before shortcuts and custom setup",()=>{
  const html=renderToStaticMarkup(createElement(Settings,{
    request:{page:"Search"},profile:{},settings:DEFAULT_SETTINGS,
  }));
  assert.match(html,/Tabs<\/button>.*Search<\/button>.*Shortcuts<\/button>.*Privacy<\/button>.*About<\/button>/s);
  assert.doesNotMatch(html,/Separate keywords with spaces/);
  assert.match(html,/Default search engine[\s\S]*Search shortcuts[\s\S]*Custom search engine/);
});

test("new tab settings expose the same Tasks footer preference as Tasks", () => {
  const settings = { ...DEFAULT_SETTINGS, tasksEnabled: true, showDueToday: false };
  const render = (page, overrides = {}) => renderToStaticMarkup(createElement(Settings, {
    request: { page }, profile: {}, settings: { ...settings, ...overrides },
  }));
  assert.match(render("New tab"), /New tab footer[\s\S]*Show ads and trackers blocked[\s\S]*Show focused time[\s\S]*Show tasks due today/);
  assert.match(render("Tasks"), /Show tasks due today/);
  assert.doesNotMatch(render("New tab", { tasksEnabled: false }), /Show tasks due today/);

  const screen = showDueToday => renderToStaticMarkup(createElement(Screen, {
    focus: idleFocus, preferences: { ...settings, showDueToday },
    taskCounts: { today: 1, overdue: 0 }, sources: { tabs: [], bookmarks: [] }, bookmarks: [],
  }));
  assert.match(screen(true), /Due today/);
  assert.doesNotMatch(screen(false), /Due today/);
});

test("resting addresses retain local ports, paths and internal schemes",()=>{
  assert.equal(displayUrl("http://localhost:8000/index"),"localhost:8000/index");
  assert.equal(displayUrl("https://example.org/?next=http://localhost"),"example.org/?next=http://localhost");
  assert.equal(displayUrl("micro://settings"),"micro://settings");
});

test("vertical bookmarks are opt-in and independent of the horizontal bar",()=>{
  const html=renderToStaticMarkup(createElement(Settings,{
    request:{page:"Appearance"},profile:{},settings:{...DEFAULT_SETTINGS,tabLayout:"compact"},
  }));
  assert.equal(DEFAULT_SETTINGS.sidebarBookmarks,false);
  assert.match(html,/Show bookmarks in sidebar/);
  assert.doesNotMatch(html,/Show bookmarks bar/);
});

test("Settings closes from the right side of its own title row",()=>{
  const html=renderToStaticMarkup(createElement(Settings,{
    request:{page:"General"},profile:{downloadList:{entries:[]}},settings:DEFAULT_SETTINGS,
  }));
  assert.match(html,/<h1[^>]*>.*Settings<button[^>]*aria-label="Close settings".*<\/h1>/);
});

test("site controls are a disclosure for web pages only",async()=>{
  const render=url=>renderToStaticMarkup(createElement(SiteControls,{browser:{active:{url}}}));
  assert.equal(render("micro://settings"),"");
  assert.match(render("https://example.org"),/aria-haspopup="dialog"/);
  assert.match(render("http://localhost"),/data-warning="true"/);
  const blocked=renderToStaticMarkup(createElement(SiteControls,{browser:{
    active:{id:1,url:"https://example.org"},popupBlocked:{origin:"https://example.org",embedded:false}
  }}));
  assert.match(blocked,/Site controls, popup blocked/);
  assert.match(blocked,/data-warning="true"/);
});

test("vertical space header includes a New tab action beside the switcher",()=>{
  const space={id:0,name:"Research",color:"#64748b"};
  const browser={vertical:true,space,spaces:[space],allTabs:[],settings:DEFAULT_SETTINGS,
    suggestions:{},panel:{kind:"spaces"}};
  const html=renderToStaticMarkup(createElement(SpaceBar,{browser}));
  assert.match(html,/Switch spaces.*aria-label="New tab"/s);
  assert.match(html,/data-tour="spaces"[^>]*hover:bg-/);
  assert.doesNotMatch(html,/aria-expanded:bg-|data-current-space|border-t /);
  assert.match(html,/aria-checked="true" aria-label="Research, 0 tabs"/);
  assert.match(html,/New space/);
  assert.match(html,/Edit Research/);
});

test("bookmark menu shows commands instead of listing saved pages",()=>{
  const active={url:"https://example.org/",title:"Example"};
  const browser={active,vertical:true,bookmarks:[active],isBookmarked:true,settings:{...DEFAULT_SETTINGS,sidebarWidth:224},
    suggestions:{},panel:{kind:"bookmarks"}};
  const html=renderToStaticMarkup(createElement(BookmarkButton,{browser}));
  assert.match(html,/aria-label="Remove bookmark" aria-pressed="true"/);
  assert.doesNotMatch(html,/>Saved</);
  assert.match(html,/Remove bookmark.*Bookmark all tabs.*Open bookmarks manager/s);
  assert.doesNotMatch(html,/Example/);
});

test("new tab shows the measured daily total without the retired wordmark",()=>{
  const html=home({wordmark:true});
  assert.doesNotMatch(html,/>Micro<\/h1>/);
  assert.match(html,/Ads &amp; trackers blocked.*>42<.*Focused.*role="meter"/);
});

test("Focus and the blocker count can be hidden independently",()=>{
  const focusOnly = home({showBlockedCount:false});
  assert.match(focusOnly,/Focused/);
  assert.doesNotMatch(focusOnly,/Ads &amp; trackers blocked/);
  const countOnly = home({focus:{...DEFAULT_SETTINGS.focus,showOnNewTab:false}});
  assert.doesNotMatch(countOnly,/Focused/);
  assert.match(countOnly,/Ads &amp; trackers blocked/);
});

test("new tab places the task summary after Focus and keeps it out of private browsing", () => {
  const render = (settings, isPrivate = false) => renderToStaticMarkup(createElement(Screen, {
    focus: idleFocus, preferences: settings, isPrivate, taskCounts: {today: 2, overdue: 1},
    sources: {tabs: [], bookmarks: []}, bookmarks: [],
  }));
  assert.match(render(DEFAULT_SETTINGS), /Ads &amp; trackers blocked.*Focused.*Due today.*>2<.*1 overdue/);
  assert.doesNotMatch(render({...DEFAULT_SETTINGS, showDueToday: false}), /Due today/);
  assert.doesNotMatch(render({...DEFAULT_SETTINGS, tasksEnabled: false}), /Due today/);
  assert.doesNotMatch(render(DEFAULT_SETTINGS, true), /Due today/);
});

test("group suggestions reuse gaps and ignore custom names",()=>{
  const names=["Research","Group 2","group 3"].map(name=>({name}));
  assert.equal(availableGroupName(names),"Group 1");
  assert.equal(availableGroupName([...names,{name:"Group 1"}]),"Group 4");
  assert.equal(availableGroupName([]),"Group 1");
});

test("a space named after the current profile retains its tabs under a distinct label",()=>{
  const space={id:8,name:"personal",color:"#64748b"};
  const browser={vertical:true,space,spaces:[space],identity:{name:"Personal"},allTabs:[{id:1,space:8,url:""}],
    settings:DEFAULT_SETTINGS,suggestions:{},panel:{kind:"spaces"}};
  const html=renderToStaticMarkup(createElement(SpaceBar,{browser}));
  assert.doesNotMatch(html,/personal/i);
  assert.match(html,/Space 1, 1 tab/);
});

test("vertical space headers use a plain glyph without a colored tile",()=>{
  const render=icon=>renderToStaticMarkup(createElement(SpaceBar,{browser:{
    vertical:true,space:{id:1,name:"Work",icon,color:"#ea580c"},settings:DEFAULT_SETTINGS,
  }}));
  assert.doesNotMatch(render(null),/#ea580c/);
  assert.equal(render("★"),render(":star"));
  assert.match(render(":star"),/M12 2l3 7/);
  assert.equal(render("XYZ"),render(null));
  assert.doesNotMatch(render("★"),/#ea580c/);
});

test("group creation uses a sidebar panel and the first unused name",()=>{
  const browser={vertical:true,groups:[{id:8,name:"Group 2",color:"#64748b"}],tabs:[{id:3,group:null}],suggestions:{}};
  const html=renderToStaticMarkup(createElement(Organizer,{browser,panel:{kind:"group",ids:[3]}}));
  assert.match(html,/placeholder="Group 1"/);
  assert.match(html,/Add to existing group/);
  assert.doesNotMatch(html,/<dialog|Move tabs/);
});

test("bookmark toggle stays separate from the saved list in both layouts",()=>{
  const active={url:"https://example.org",title:"Example"};
  for(const vertical of [true,false]){
    for(const isBookmarked of [true,false]){
      const browser={active,vertical,isBookmarked,bookmarks:[active],panel:null};
      const html=renderToStaticMarkup(createElement(BookmarkButton,{browser}));
      assert.match(html,isBookmarked?/Remove bookmark/:/Bookmark page/);
      assert.doesNotMatch(html,/role="dialog"|Actions for Example/);
    }
  }
});

test("default wallpaper uses clouds and preserves custom backgrounds",async()=>{
 const {wallpaperStyle}=await vite.ssrLoadModule("/src/shell/components/Wallpaper.tsx");
 const screen=home({wallpaperMode:DEFAULT_SETTINGS.wallpaperMode});
 assert.equal(DEFAULT_SETTINGS.wallpaperMode, "gallery");
 assert.match(screen,/wallpapers\/clouds\.png/);
 assert.doesNotMatch(screen,/horizon.svg|focus-within:ring|shadow-2xl/);
 assert.equal(wallpaperStyle({wallpaperMode:"image"}).backgroundColor,"var(--home-paper)");
 assert.doesNotMatch(screen,/backdrop-blur/);
 assert.equal(wallpaperStyle({wallpaperMode:"color",wallpaperColor:"#fedcba"}).backgroundColor,"#fedcba");
 assert.match(wallpaperStyle({wallpaperMode:"image",wallpaperImage:"custom.png"}).backgroundImage,/custom.png/);
});

test("privacy notices deduplicate and bound bursts",async()=>{
 const {enqueue}=await vite.ssrLoadModule("/src/shell/components/Notices.tsx");
 assert.deepEqual(["a","a","b","c","d","e"].reduce(enqueue,[]),["b","c","d","e"]);
});

test("navigation errors give separate guidance without exposing private URLs",async()=>{
 const {FailureMessage}=await vite.ssrLoadModule("/src/shell/components/FailureMessage.tsx");
 const render=(reason,url="https://mail.example.invalid/path?secret=1")=>
   renderToStaticMarkup(createElement(FailureMessage,{url,reason}));
 assert.match(render("hostNotFound"),/Address not found.*mail.example.invalid.*spelling/);
 assert.doesNotMatch(render("hostNotFound"),/offline|secret|Wi-Fi/);
 assert.match(render("offline"),/offline.*Reconnect/);
 assert.doesNotMatch(render("offline"),/spelling|secret/);
 assert.match(render("timedOut"),/timed out/);
 assert.match(render("unreachable"),/Site unreachable/);
 assert.match(render("redirect"),/Redirect failed/);
 assert.match(render("unreachable","http://localhost:9090/test"),/local server.*localhost:9090/);
 assert.match(render(undefined),/couldn’t load/);
});

test("space swipes clip the moving vertical list outside its scroll lane",()=>{
 const tabs=[{id:1,title:"New Tab",url:"",group:null,pinned:false}];
 const render=vertical=>renderToStaticMarkup(createElement(Tabs,{vertical,tabs,groups:[],activeId:1,sleeping:[],failed:[],split:null}));
 const rail=render(true);
 assert.match(rail,/<div class="[^"]*overflow-clip[^"]*"><div role="tablist"/);
 assert.match(rail,/scrolling-rail[^"]*overflow-y-auto/);
 assert.doesNotMatch(render(false),/overflow-clip[^"]*"><div role="tablist"/);
});

test("new tabs use a globe that inherits the tab color in both layouts",()=>{
 const tabs=[{id:1,title:"New Tab",url:"",group:null,pinned:false}];
 for(const vertical of [true,false]){
  const html=renderToStaticMarkup(createElement(Tabs,{vertical,tabs,groups:[],activeId:1,sleeping:[],failed:[],split:null}));
  const globe=html.match(/<svg[^>]*site-globe[^>]*>/)?.[0];
  assert.ok(globe);
  assert.match(globe,/stroke="currentColor"/);
  assert.match(globe,/aria-hidden="true"/);
  assert.doesNotMatch(html,/micro-icon\.png/);
 }
});

test("pinned, failed and sleeping tabs expose their state in both layouts",()=>{
 const tabs=[1,2,3].map(id=>({id,title:"Page "+id,url:"https://example.org",group:null,pinned:id===1}));
 for(const vertical of [true,false]){
  const html=renderToStaticMarkup(createElement(Tabs,{vertical,tabs,groups:[],activeId:2,sleeping:[1],failed:[3],split:null}));
  assert.match(html,/data-pin="true".*Page 1, pinned, sleeping/s);
  assert.match(html,/Page failed to load/);
  assert.doesNotMatch(html,/italic|class="moon|Select to reload/);
  assert.match(html,/Select to wake/);
 }
});
test("Peek includes tab, split, and dismissal actions",async()=>{
 const {default:Peek}=await vite.ssrLoadModule("/src/shell/components/Peek.tsx");
 const html=renderToStaticMarkup(createElement(Peek,{browser:{preview:"https://example.org"}}));
 assert.match(html,/Peek view.*Open as tab.*Open in split view.*Close Peek/s);
});

test("library uses local dates and missing timestamps stay separate",async()=>{
 const {sectionDate,default:Library}=await vite.ssrLoadModule("/src/shell/components/Library.tsx");
 const yesterday=new Date();
 yesterday.setDate(yesterday.getDate()-1);
 assert.equal(sectionDate(yesterday.getTime()),"Yesterday");
 assert.equal(sectionDate(0),"Earlier");
 const browser={active:{url:"micro://downloads",title:"Downloads"},suggestions:{},downloadList:{entries:[{path:"/test/report.pdf",time:Date.now(),status:"Completed"}]}};
 const html=renderToStaticMarkup(createElement(Library,{browser}));
 assert.match(html,/Search Downloads.*Today.*report.pdf.*Show in folder/s);
});

test("split drops choose the nearest edge and cancel in the middle or outside",async()=>{
 const {splitEdge}=await vite.ssrLoadModule("/src/shell/components/useTabDrag.ts");
 assert.deepEqual([[0,.5],[1,.5],[.5,.1],[.5,.9],[.5,.5],[2,.4]].map(([x,y])=>splitEdge(x,y)),["left","right","top","bottom","center",null]);
});

test("only images get optional edge dithering and no background gets a tint",()=>{
  for(const wallpaperMode of ["image","gallery","color","theme"]){
    const html=renderToStaticMarkup(createElement(Screen,{
      focus:idleFocus,preferences:DEFAULT_SETTINGS,sources:{tabs:[],bookmarks:[]},bookmarks:[],
      wallpaperMode,wallpaperColor:"#aabbcc",wallpaperImage:"test.png",
    }));
    assert.doesNotMatch(html,/wallpaper-shade/);
    if(wallpaperMode==="color"||wallpaperMode==="theme") assert.doesNotMatch(html,/wallpaper-shade|edge-dither/);
    else assert.match(html,/edge-dither pointer-events-none/);
  }
});

test("image previews show only the selected texture examples and leave Off untouched",async()=>{
  const {TexturePicker}=await vite.ssrLoadModule("/src/shell/components/Wallpaper.tsx");
  const settings={...DEFAULT_SETTINGS,wallpaperMode:"gallery",edgeStrength:40};
  const html=renderToStaticMarkup(createElement(TexturePicker,{settings,update:()=>{}}));
  assert.doesNotMatch(html,/wallpaper-shade/);
  assert.deepEqual(html.match(/data-texture="[^"]+"/g),['data-texture="fine"','data-texture="bold"']);
});

test("new tabs start without branding and keep the clock and search",()=>{
  const html=home({});
  assert.doesNotMatch(html,/micro-icon.png|<h1|Bookmark a page/);
  assert.match(html,/Good (morning|afternoon|evening).*<time.*<\/time><span/);
  assert.match(html,/<time/);
  assert.match(html,/Search from new tab/);
  assert.doesNotMatch(html,/wallpaper-shade|edge-dither/);
  assert.doesNotMatch(home({wallpaperMode:"image",wallpaperImage:""}),/wallpaper-shade|edge-dither/);
  assert.doesNotMatch(home({wallpaperMode:"gallery",edgeTexture:"off"}),/edge-dither/);
  assert.match(home({wallpaperMode:"gallery",edgeTexture:"fine",edgeStrength:40}),/data-texture="fine" style="opacity:0.4"/);
});

test("solid colors keep their original paint and use contrasting text without a shade",()=>{
  for(const [wallpaperColor, ink] of [["#000000","light"],["#ffffff","dark"],["#00ff00","dark"]]){
    const html=home({wallpaperMode:"color",wallpaperColor,edgeTexture:"bold"});
    assert.ok(html.includes("background-color:"+wallpaperColor));
    assert.ok(html.includes('data-ink="'+ink+'"'));
    assert.doesNotMatch(html,/wallpaper-shade|edge-dither|background-image/);
  }
});

test("companion search uses selected sites, speech patterns and profile shortcuts", async () => {
  const {companionQuery,companionSites,typedSite}=await vite.ssrLoadModule("/src/browser/companion.ts");
  const settings={...DEFAULT_SETTINGS,searchSites:[...DEFAULT_SETTINGS.searchSites,
    {name:"Research",keys:"rx",url:"https://example.org/search?q={query}",enabled:true}]};
  const search=input=>companionQuery(input,settings).url;
  assert.equal(search("Search GitHub for rust & wasm"),search("gh rust & wasm"));
  assert.equal(search("Find rust on GitHub"),search("rust !gh"));
  assert.equal(search("play foxes on YouTube"),search("yt foxes"));
  assert.equal(search("x micro browser"),"https://x.com/search?q=micro%20browser");
  assert.equal(search("rx cats"),"https://example.org/search?q=cats");
  assert.throws(()=>search("!missing cats"),/Unknown/);
  const sites=companionSites(settings);
  assert.equal(typedSite("  YT",sites)?.name,"YouTube");
  assert.equal(typedSite("!r jazz",sites)?.name,"Reddit");
  assert.equal(typedSite("rx cats",sites)?.name,"Research");
  assert.equal(typedSite("yesterday",sites),undefined);
  assert.equal(new Set(sites.map(site=>site.keys)).size,sites.length);
  for (const site of sites) {
    assert.equal(companionQuery("cats",settings,site.url).url,site.url.replace("{query}","cats"));
  }
  settings.companion={...settings.companion,excluded:sites.map(site=>site.url)};
  assert.throws(()=>search("gh rust"),/disabled/);
  assert.throws(()=>search("Search GitHub for rust"),/disabled/);
  assert.throws(()=>search("abc"),/disabled/);
});

test("history and frequent companion searches can be disabled independently", async () => {
  const {recordSearch,readLog,frequentSites}=await vite.ssrLoadModule("/src/browser/companion.ts");
  const prefs=DEFAULT_SETTINGS.companion;
  let log=readLog(null);
  for(let i=0;i<60;i++) log=recordSearch(log,prefs,"rust","github");
  assert.equal(log.recent.length,50);
  assert.equal(log.frequent[0].count,60);
  assert.deepEqual(frequentSites(log.frequent,[{url:"github"},{url:"youtube"}]),[{url:"github"}]);
  assert.deepEqual(frequentSites(log.frequent,[{url:"youtube"}]),[]);
  log=recordSearch(log,{...prefs,history:false},"cats","youtube");
  assert.equal(log.recent[0].query,"rust");
  assert.equal(log.frequent.length,2);
  log=recordSearch(log,{...prefs,recommend:false},"dogs","youtube");
  assert.equal(log.frequent.length,2);
  assert.equal(log.recent[0].query,"dogs");
  assert.deepEqual(readLog('{"recent":[null,{}]}'),{recent:[],frequent:[]});
});

test("companion shortcuts preserve an existing custom binding",async()=>{
  const {loadShortcuts}=await vite.ssrLoadModule("/src/browser/shortcuts.ts");
  const keys=loadShortcuts({home:"Ctrl+Alt+P"});
  assert.equal(keys.home,"Ctrl+Alt+P");
  assert.notEqual(keys.petSearch,keys.home);
});

test("pets respond to added tabs and new active page failures only once", async () => {
  const {tabReaction} = await vite.ssrLoadModule("/src/shell/usePetEvents.ts");
  const initial = {tabs:[{id:1}],activeId:1,failed:[]};
  const added = {...initial,tabs:[...initial.tabs,{id:2}],activeId:2};
  const failed = {...added,failed:[2]};
  assert.equal(tabReaction(initial, added), "newTab");
  assert.equal(tabReaction(added, failed), "failure");
  assert.equal(tabReaction(failed, {...failed}), undefined);
  assert.equal(tabReaction(added, {...added,activeId:1}), undefined);
  assert.equal(tabReaction(added, initial), undefined);
});

test("each Masko canvas has local clips for every browser reaction", async () => {
  const {readFile} = await import("node:fs/promises");
  const {petNames} = await vite.ssrLoadModule("/src/browser/types.ts");
  const {petCanvas} = await vite.ssrLoadModule("/src/shell/components/petCanvas.ts");
  const {Portrait}=await vite.ssrLoadModule("/src/shell/components/Pets.tsx");
  for (const name of petNames) {
    const svg=renderToStaticMarkup(createElement(Portrait,{name,size:72,full:true}));
    for(const joint of ["pet-head","pet-arm","pet-foot","pet-tail","pet-spine"]) assert.ok(svg.includes(joint));
    const strip=await readFile(new URL(`../public/pets/walk/${name}.svg`,import.meta.url),"utf8");
    assert.match(strip,/viewBox="0 0 1200 100"/);
    const poses=strip.split("\n").filter(line=>line.startsWith('<svg x='));
    assert.equal(poses.length,12);
    for(const part of [2,3,4,5]) {
      const matrices=poses.map(p=>p.match(new RegExp(`href="#part${part}" transform="([^"]+)"`))?.[1]);
      assert.ok(!matrices.includes(undefined) && new Set(matrices).size>=4, name);
    }
    const {chibiNames}=await vite.ssrLoadModule("/src/browser/types.ts");
    if(chibiNames.includes(name)){
      const face=renderToStaticMarkup(createElement(Portrait,{name,size:72}));
      assert.match(face,/pet-eyes/);
      assert.doesNotMatch(face,/href=|<video/);
      continue;
    }
    const {edges} = petCanvas(name).runtimeGraph;
    assert.deepEqual(edges.map(edge => edge.conditions[0]?.input),
      [undefined, "action::click", "action::newTab", "action::download", "action::failure", "behavior::working", "sleeping"]);
    for (const edge of edges) {
      assert.equal(edge.videos.webm, `/pets/${name}-${edge.id}.webm`);
      const clip = await readFile(new URL(`../public${edge.videos.webm}`, import.meta.url));
      assert.equal(clip.readUInt32BE(), 0x1a45dfa3);
      assert.ok(clip.includes("V_VP9"));
      // A short WebM makes Masko report clip_failed and drop the animation.
      const duration = clip.toString("latin1").match(/00:00:(\d{2}\.\d{3})/);
      assert.equal(Number(duration?.[1]), edge.duration, edge.videos.webm);
    }
  }
});

test("flock slots stay separate and inside offset monitor bounds",async()=>{
  const {flock}=await vite.ssrLoadModule("/src/browser/flock.js");
  const bounds={left:-1440,top:40,right:-220,bottom:740};
  for(const count of [1,2,3]) for(const cursor of [{x:-1440,y:40},{x:0,y:920},{x:-720,y:380}]){
    const slots=Array.from({length:count},(_,i)=>flock(cursor,i,count,220,bounds));
    for(const [i,p] of slots.entries()){
      assert.ok(p.x>=bounds.left && p.x<=bounds.right && p.y>=bounds.top && p.y<=bounds.bottom);
      if(i) assert.ok(p.x-slots[i-1].x>=220);
    }
  }
});

test("throws rebound, lean with travel and settle upright on a scaled monitor", async () => {
  const {petFlight} = await vite.ssrLoadModule("/src/browser/petFlight.js");
  const bounds = {left:-1920,right:-120,top:-200,bottom:800};
  for (const direction of [-1,1]) {
    const edge = direction > 0 ? bounds.right : bounds.left;
    const frames = petFlight({x:edge-direction*180,y:100},{x:direction*3,y:-2},bounds,1.5);
    const impact = frames.findIndex(p=>p.x===edge);
    assert.ok(impact>0 && (frames[impact+1].x-edge)*direction<0);
    assert.ok(frames.some(p=>p.angle>0) && frames.some(p=>p.angle<0));
    assert.ok(frames.some(p=>p.squash<1));
    assert.ok(frames.every(p=>p.x>=bounds.left && p.x<=bounds.right && p.y>=bounds.top && p.y<=bounds.bottom));
    const last=frames.at(-1);
    assert.deepEqual([last.y,last.angle,last.squash],[bounds.bottom,0,1]);
  }
});

test("desktop pets take distinct paths within the monitor work area", async () => {
  const {trip,perch,landing} = await vite.ssrLoadModule("/src/shell/petMotion.ts");
  const {petNames} = await vite.ssrLoadModule("/src/browser/types.ts");
  const bounds = {left:-1920,right:-120,top:-200,bottom:800,x:-120,y:800,scale:1.5,width:120,height:120};
  const edge = {left:-1600,right:-200,top:350};
  assert.equal(perch(bounds,edge),bounds);
  const air={...bounds,x:-900,y:0};
  assert.deepEqual(landing(air,edge),{x:-900,y:230});
  assert.deepEqual(landing(air,null),{x:-900,y:800});
  const docked = perch({...bounds,x:-350,y:240},edge);
  assert.equal(docked.y,230);
  assert.equal(docked.right,-320);
  assert.equal(docked.left,-1600);
  const paths = new Set();
  for (const name of petNames) {
    const step = trip(name,bounds,1);
    const points = Array.from({length:101},(_,i)=>step(i/100));
    paths.add(JSON.stringify(points));
    assert.ok(points.at(-1).x < bounds.x);
    assert.equal(Math.round(points.at(-1).y),bounds.bottom);
    for (const {x,y} of points) {
      assert.ok(x>=bounds.left && x<=bounds.right && y>=bounds.top && y<=bounds.bottom);
    }
    assert.equal(trip(name,{...bounds,y:bounds.top},-1)(.25).y,bounds.top);
  }
  assert.equal(paths.size,petNames.length);
});

test("desktop pet updates and chat dismissal are scoped to the receiving window",async t=>{
  const {listenDesktopPet,listenPetChatClose}=await vite.ssrLoadModule("/src/browser/events.ts?petWindows");
  const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
  t.after(()=>{if(previous)Object.defineProperty(globalThis,"window",previous);else delete globalThis.window;});
  const targets=[];
  const bridge={
    metadata:{currentWindow:{label:"desktop-pet-2"}},
    transformCallback:callback=>callback,
    async invoke(cmd,args){if(cmd==="plugin:event|listen")targets.push(args.target)}
  };
  Object.defineProperty(globalThis,"window",{configurable:true,value:{__TAURI_INTERNALS__:bridge}});
  await listenDesktopPet(()=>{});
  await listenPetChatClose(()=>{});
  assert.deepEqual(targets,Array(2).fill({kind:"Window",label:"desktop-pet-2"}));
});

test("a pet group has separate movement tracks and a hard limit",async()=>{
  const {default:RoamingPet}=await vite.ssrLoadModule("/src/shell/components/RoamingPet.tsx");
  const pet={...DEFAULT_SETTINGS.pet,enabled:true,companions:["Volt","Pip","Dot","Mochi"]};
  const html=renderToStaticMarkup(createElement(RoamingPet,{pet,loading:false}));
  assert.equal((html.match(/class="pet-route"/g)??[]).length,3);
  assert.equal((html.match(/aria-label="Pet companion/g)??[]).length,3);
  assert.doesNotMatch(html,/Pet companion · (Dot|Mochi)/);
});

test("pets are opt-in, validate saved preferences and show all free choices",t=>{
  let stored={};
  const previous=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:()=>JSON.stringify(stored)}});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,"localStorage",previous);else delete globalThis.localStorage;});
  assert.equal(loadSettings().pet.enabled,false);
  stored.pet={enabled:"yes",character:"unknown",size:150,nickname:10};
  assert.deepEqual(loadSettings().pet,DEFAULT_SETTINGS.pet);
  const render=()=>renderToStaticMarkup(createElement(Settings,{
    request:{page:"Pets"}, profile:{}, settings:loadSettings(),
  }));
  const catalog=render();
  assert.doesNotMatch(catalog,/pet-buddy/);
  assert.equal((catalog.match(/aria-label="Preview /g)??[]).length,27);
  for(const name of ["Mika","Sora","Yuzu","Trump","Jackie","Jordan","Mulan","IShowSpeed","xQc","Rivet","Sprout","Glider"]) assert.ok(catalog.includes("Preview "+name));
  assert.match(catalog,/Full body/);
  assert.match(catalog,/Follow cursor/);
  assert.match(catalog,/Classic desktop/);
  stored.pet={enabled:true,character:"Volt",nickname:"Flash",size:30,motion:false};
  assert.deepEqual(loadSettings().pet,{...stored.pet,desktop:false,follow:false,fullBody:DEFAULT_SETTINGS.pet.fullBody});
  stored.pet.fullBody={Maple:true,Volt:"no",Rusty:false};
  assert.deepEqual(loadSettings().pet.fullBody,{Maple:true,Rusty:false,Dash:true,Ronaldo:true,Mika:true,Sora:true,Yuzu:true,Trump:true,Jackie:true,Jordan:true,Mulan:true,IShowSpeed:true,xQc:true,Rivet:true,Sprout:true,Glider:true});
  stored.pet.desktop=true;
  assert.equal(loadSettings().pet.desktop,true);
  stored.pet.companions=["Volt","Maple","unknown","Maple","Pip","Sunny"];
  assert.deepEqual(loadSettings().pet.companions,["Maple","Pip"]);
  assert.equal((render().match(/data-chosen="true"/g)??[]).length,3);
  assert.match(render(),/aria-label="Pet companion · Flash"[^>]+data-motion="false"/);
});

test("legacy branding defaults change once and later opt-ins are remembered",t=>{
  let stored={wordmark:true,greeting:true};
  const previous=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:()=>JSON.stringify(stored)}});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,"localStorage",previous);else delete globalThis.localStorage;});
  assert.equal("wordmark" in loadSettings(),false);
  stored={...loadSettings(),wordmark:true,greeting:true,edgeTexture:"fine",edgeStrength:45};
  assert.equal("wordmark" in loadSettings(),false);
  assert.equal(loadSettings().greeting,true);
  assert.equal(loadSettings().edgeStrength,45);
  assert.equal(loadSettings().edgeTexture,"fine");
  stored={};
  assert.equal(loadSettings().greeting,true);
  stored={wallpaperMode:"gallery",wallpaperPreset:"cedars",wallpaperImage:"data:image/png;base64,AA=="};
  assert.equal(loadSettings().wallpaperMode,"gallery");
  assert.equal(loadSettings().wallpaperPreset,"clouds");
  assert.equal(loadSettings().wallpaperImage,stored.wallpaperImage);
  stored.wallpaperPreset="../unknown";
  assert.equal(loadSettings().wallpaperPreset,"clouds");
  stored={greeting:false};
  assert.equal(loadSettings().greeting,false);
  stored={edgeTexture:"bold",edgeStrength:65};
  assert.equal(loadSettings().edgeStrength,20);
  stored.textureVersion=2;
  assert.equal(loadSettings().edgeTexture,"bold");
  assert.equal(loadSettings().edgeStrength,65);
});

test("collapsed groups retain the active tab or split pair in either layout",()=>{
  const tabs=[1,2,3,4].map(id=>({id,title:"Page "+id,url:"",group:id===4?null:10}));
  for(const vertical of [true,false]){
    const render=(activeId,split=null,collapsed=true)=>renderToStaticMarkup(createElement(Tabs,{
      vertical,tabs,groups:[{id:10,name:"Projects",color:"#6366f1",collapsed}],activeId,sleeping:[],split,
    }));
    const single=render(2);
    assert.match(single,/aria-expanded="false".*data-folder="closed"/s);
    assert.match(single,/data-tab-id="2"/);
    assert.doesNotMatch(single,/data-tab-id="[13]"/);
    assert.doesNotMatch(render(4),/data-tab-id="[123]"/);
    const pair=render(3,{firstId:3,secondId:2,orientation:"sideBySide"});
    assert.match(pair,/data-tab-id="3".*data-tab-id="2"/s);
    assert.doesNotMatch(pair,/data-tab-id="1"/);
    const expanded=render(2,null,false);
    assert.match(expanded,/aria-expanded="true".*data-folder="open"/s);
    assert.equal(expanded.match(/class="collection-tabs"/g).length,1);
    assert.equal(expanded.match(/data-tab-id=/g).length,4);
  }
});

test("space and group editors put destructive actions before Done",()=>{
  const item={id:7,name:"Travel",color:"#64748b",theme:"light"};
  const space=renderToStaticMarkup(createElement(SpaceEditor,{item:{...item,icon:":plane"},count:2,canDelete:true}));
  assert.match(space,/aria-label="Follow browser"/);
  assert.doesNotMatch(space,/aria-label="Light"/);
  assert.match(space,/<footer>.*Delete.*Done/);
  const browser={vertical:true,settings:DEFAULT_SETTINGS,tabs:[{id:1,group:7}],groups:[item],suggestions:{}};
  const edit=renderToStaticMarkup(createElement(Organizer,{browser,panel:{kind:"edit",id:7,ids:[]}}));
  assert.match(edit,/Add a tab.*Ungroup tabs.*<footer>.*Close group.*Done/);
  for(const html of [space,edit])assert.match(html,/aria-label="Slate" aria-pressed="true"/);
});

test("drop position follows the midpoint on either axis",async()=>{
  const {dropSide}=await vite.ssrLoadModule("/src/shell/components/useTabDrag.ts");
  for(const [start,size] of [[79,36],[8,240],[-54,112]]){
    assert.equal(dropSide(start+size/2-1,start,size),"before");
    assert.equal(dropSide(start+size/2,start,size),"after");
  }
});

test("search settings show the chosen engine icon and menu label",()=>{
  for(const [searchEngine,label] of [["brave","Brave Search"],["duckduckgo","DuckDuckGo"]]){
    const html=renderToStaticMarkup(createElement(Settings,{
      request:{page:"Search"},profile:{},settings:{...DEFAULT_SETTINGS,searchEngine},
    }));
    assert.ok(html.includes('aria-haspopup="menu"'));
    assert.ok(html.includes('src="/'+searchEngine+'.png"'));
    assert.ok(html.includes('id="engine-name">'+label));
  }
});

test("settings expose native keyboard-operable switches",t=>{
  t.mock.getter(globalThis,"navigator",()=>({userAgent:"Windows"}));
  for(const page of ["General","New tab","Tabs","Performance","Search"]){
    const html=renderToStaticMarkup(createElement(Settings,{request:{page},profile:{downloadList:{entries:[]}},settings:DEFAULT_SETTINGS}));
    assert.match(html,/role="switch"/,page);
    const preferences=html;
    assert.doesNotMatch(html,/backup-choices/);
    assert.doesNotMatch(preferences,/type="checkbox"(?! role="switch")/);
  }
});

test("Performance uses a resource dropdown and leaves engine limits internal",t=>{
  t.mock.getter(globalThis,"navigator",()=>({userAgent:"Windows"}));
  const render=(enabled)=>renderToStaticMarkup(createElement(Settings,{request:{page:"Performance"},profile:{},
    settings:{...DEFAULT_SETTINGS,sleep:{...DEFAULT_SETTINGS.sleep,enabled}}}));
  const html=render(true);
  assert.match(html,/<select aria-label="Resource preference"/);
  assert.match(html,/value="balanced" selected="">Balanced/);
  assert.match(html,/value="memory">Memory saver/);
  assert.match(html,/value="speed">Performance/);
  assert.doesNotMatch(html,/64 pages|webview limit|tabs kept awake|type="radio"/i);
  assert.match(render(false),/<select aria-label="Resource preference"[^>]*disabled/);
});

test("tab selection keeps strip order and supports additive and reversed ranges",()=>{
  const order=[1,2,3,4,5];
  assert.deepEqual(selectIds(order,[5],5,3,true,false),[3,5]);
  assert.deepEqual(selectIds(order,[5],5,2,false,true),[2,3,4,5]);
  assert.deepEqual(selectIds(order,[1,5],5,4,true,true),[1,4,5]);
  assert.deepEqual(selectIds(order,[2,3],2,2,true,false),[3]);
  assert.deepEqual(selectIds(order,[3],3,3,true,false),[3]);
});

test("pin badges only accept leading unread counts",()=>{
  assert.equal(unreadCount("(4) Inbox"),"4");
  assert.equal(unreadCount("[321] Chat"),"99+");
  assert.equal(unreadCount("Article (2026)"),"");
  assert.equal(unreadCount("(0) Chat"),"");
});

test("sleeping tabs retain cached logos and use a globe for missing or disabled icons",async()=>{
  const {SiteIcons}=await vite.ssrLoadModule("/src/shell/components/Tabs.tsx");
  const tabs=["cached","unknown"].map((host,i)=>({id:i+1,title:"Page "+i,url:"https://"+host+".test",group:null,pinned:i===0}));
  for(const vertical of [true,false]){
    for(const siteIcons of [true,false]){
      const row=createElement(Tabs,{vertical,tabs,groups:[],activeId:2,sleeping:[1],failed:[],split:null,siteIcons});
      const html=renderToStaticMarkup(createElement(SiteIcons.Provider,{value:{"https://cached.test":"data:image/png;base64,AAAA"}},row));
      assert.equal(html.match(/site-globe/g)?.length,siteIcons?1:2);
      assert.equal(html.includes('src="data:image/png;base64,AAAA"'),siteIcons);
      assert.doesNotMatch(html,/>[CU]<|src="https?:/);
    }
  }
});

test("audio is scoped to tabs and icons come from the local origin cache",async()=>{
 const {SiteIcons}=await vite.ssrLoadModule("/src/shell/components/Tabs.tsx");
 const tabs=[1,2,3].map(id=>({id,title:"Page "+id,url:"https://example.org/"+id,group:null,pinned:id===1,muted:id===1,audible:id===2}));
 for(const vertical of [true,false]){
   const row=createElement(Tabs,{vertical,tabs,groups:[],activeId:2,sleeping:[],failed:[],split:null,siteIcons:true});
   const html=renderToStaticMarkup(createElement(SiteIcons.Provider,{value:{"https://example.org":"data:image/png;base64,AAAA"}},row));
   assert.equal(html.match(/aria-label="Mute tab"/g)?.length,1);
   assert.equal(html.match(/aria-label="Unmute tab"/g)?.length,1);
   assert.match(html,/src="data:image\/png/);
   assert.doesNotMatch(html,/google\.com\/s2/);
 }
});

test("About explains the upgrade channel and exposes the automatic update preference",()=>{
  const html=renderToStaticMarkup(createElement(Settings,{request:{page:"About"},profile:{},settings:DEFAULT_SETTINGS}));
  assert.match(html,/Browser updates.*microbrowser\.app.*>GitHub<.*Telegram/s);
  assert.match(html,/Browser updates.*Check for updates.*Update automatically.*role="switch"/s);
  assert.match(html.split("Update automatically")[1], /<input[^>]+disabled/);
});

test("Features separates individual tool pages while Pets stays in the main list",()=>{
  const render=(page,enabled=true)=>renderToStaticMarkup(createElement(Settings,{
    request:{page},profile:{},focus:idleFocus,
    settings:{...DEFAULT_SETTINGS,notesEnabled:enabled,tasksEnabled:enabled,timeEnabled:enabled},
  }));
  for (const [page,label] of [["Pets","Enable browser companion"],["Notes","Open Notes in"],["Tasks","Show tasks due today"],["Time","Focus length"]]) {
    const [nav,body]=render(page).split("</nav>");
    assert.match(nav,/>Pets<.*>Features<.*>Notes<.*>Tasks<.*>Time</s);
    assert.doesNotMatch(nav,/Spaces &amp; Pins|Passwords|Extensions|Features<\/button>/);
    assert.ok(nav.split('aria-current="page"')[1].split("</button>")[0].includes(">"+page));
    assert.ok(body.includes(label));
  }
  assert.match(render("Pets"),/Pets were first suggested by SimretHW/);
  assert.match(render("Help"),/GitHub.*Email support.*support@microbrowser\.app/s);
  assert.match(render("Pets"),/Chibi pets were suggested by ArsemaHW/);
  assert.doesNotMatch(render("Notes",false),/Open Notes in/);
  assert.doesNotMatch(render("Tasks",false),/Show tasks due today/);
  assert.match(render("Tabs"),/Unread counts on pinned tabs/);
  assert.match(render("Appearance"),/Spaces use this palette by default/);
});

test("interface language follows the operating system unless explicitly selected",async()=>{
  const {resolveLocale, Locale}=await vite.ssrLoadModule("/src/shell/locale.ts");
  assert.equal(resolveLocale("system","es-MX"),"es");
  assert.equal(resolveLocale("system","de-DE"),"de");
  assert.equal(resolveLocale("system","am-ET"),"am");
  assert.equal(resolveLocale("system","zh-Hant-HK"),"zh-TW");
  assert.equal(resolveLocale("system","pt-PT"),"pt-BR");
  assert.equal(resolveLocale("system","nl-NL"),"nl");
  assert.equal(resolveLocale("system","zz-ZZ"),"en");
  assert.equal(resolveLocale("en","es-ES"),"en");
  const html=renderToStaticMarkup(createElement(Locale.Provider,{value:"es"},createElement(Settings,{
    request:{page:"Notes"},profile:{},settings:{...DEFAULT_SETTINGS,language:"es"},
  })));
  assert.match(html,/Funciones/);
  assert.match(html,/Notas/);
  assert.match(html,/Tareas/);
  const arabic=renderToStaticMarkup(createElement(Locale.Provider,{value:"ar"},createElement(Settings,{
    request:{page:"Notes"},profile:{},settings:{...DEFAULT_SETTINGS,language:"ar"},
  })));
  assert.match(arabic,/dir="rtl"/);
  assert.match(arabic,/الإعدادات/);
});

test("language menu defaults to English and all supported languages translate core controls",async()=>{
  const {languageNames,readLanguage,validHome}=await vite.ssrLoadModule("/src/browser/languages.ts");
  const {translator}=await vite.ssrLoadModule("/src/shell/locale.ts");
  assert.equal(DEFAULT_SETTINGS.language,"en");
  assert.equal(readLanguage(undefined),"en");
  assert.equal(readLanguage("toString"),"en");
  for (const code of ["ar","hi","nl","pl"]) {
    assert.equal(readLanguage(code),code);
    assert.notEqual(translator(code)("Interface language"),"Interface language");
  }
  const languages=await vite.ssrLoadModule("/src/browser/languages.ts");
  assert.equal(languages.resolveLocale("system","ar-EG"),"ar");
  for (const code of Object.keys(languageNames)) {
    assert.equal(readLanguage(code),code);
    if(code!=="en")assert.notEqual(translator(code)("Settings"),"Settings",code);
  }
  assert.equal(validHome(""),"");
  assert.equal(validHome("https://example.org"),"https://example.org/");
  for(const bad of ["javascript:test","http://micro.internal","https://a:b@test.com","file:///test","garbage"])
    assert.equal(validHome(bad),null);
});

test("history CSV handles portable and per-visit files, quoting and unsafe rows",async()=>{
  const {historyCSV,parseHistory}=await vite.ssrLoadModule("/src/browser/migration.ts");
  const url="https://example.org/";
  const title='A, "quote"\nnext';
  const csv=historyCSV([{url,title,time:123456789,visits:8}]);
  assert.deepEqual(parseHistory("\uFEFF"+csv).rows,[[url,title,123456789,8]]);
  const rows=parseHistory("date,title,url\r\n2025-01-02,New,https://example.org/#top\r\n2025-01-01,Old,https://example.org/\r\n2025-01-03,Bad,file:///secret");
  assert.deepEqual(rows.rows,[[url,"New",Date.parse("2025-01-02"),2]]);
  assert.throws(()=>parseHistory("unknown,headers"));
  assert.throws(()=>parseHistory('date,url\n"unclosed'));
});

test("site colors persist only valid origin choices", t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const siteDarkening = {
    "https://example.com": "site", "http://localhost:3000": "force",
    "https://other.org": "auto", "file:///": "force", bad: "force",
    "https://example.com/path": "site"
  };
  Object.defineProperty(globalThis, "localStorage", {configurable:true,
    value:{getItem:()=>JSON.stringify({siteDarkening})}});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,"localStorage",previous);else delete globalThis.localStorage;});
  assert.deepEqual(loadSettings().siteDarkening, {
    "https://example.com": "site", "http://localhost:3000": "force"
  });
});

test("automatic darkening samples native colors once and respects forced colors", async () => {
  const {readFile} = await import("node:fs/promises");
  const {runInNewContext} = await import("node:vm");
  const script = await readFile("src-tauri/src/engine/needs-darkening.js", "utf8");
  function needs(backgroundColor, colorScheme="normal", theme="", forced=false) {
    const documentElement = {colorScheme, backgroundColor, dataset:{theme}, classList:{contains:x=>x===theme}};
    return runInNewContext(script, {document:{documentElement, body:{backgroundColor:"rgba(0, 0, 0, 0)"}},
      getComputedStyle:x=>x, matchMedia:()=>({matches:forced})});
  }
  const white = "rgb(255, 255, 255)";
  assert.equal(needs(white), true);
  assert.equal(needs("rgb(9, 9, 11)"), false);
  assert.equal(needs(white, "light dark"), false);
  assert.equal(needs(white, "normal", "dark"), false);
  assert.equal(needs(white, "light", "light"), false);
  assert.equal(needs(white, "normal", "", true), false);
});

test("shortcut settings include search and an icon for each editable action", async () => {
  const {actionNames}=await vite.ssrLoadModule("/src/browser/shortcuts.ts");
  const html=renderToStaticMarkup(createElement(Settings,{
    request:{page:"Shortcuts"},profile:{},
    settings:{...DEFAULT_SETTINGS,timeEnabled:true,tasksEnabled:true,notesEnabled:true},
  }));
  const list=html.split('aria-label="Search shortcuts"')[1]?.split("Restore default shortcuts")[0];
  assert.ok(list);
  assert.doesNotMatch(list,/aria-expanded|inert=/);
  assert.match(list,/Tabs and windows.*Jump to a tab.*Navigation.*Page tools.*Bookmarks and history/s);
  assert.equal(new Set([...list.matchAll(/aria-label="Edit ([^"]+)"/g)].map(m=>m[1])).size,actionNames.length);
  assert.equal(list.match(/aria-label="Edit /g)?.length,actionNames.length);
  const rows=list.split('class="shortcut-row"').slice(1);
  assert.equal(rows.length,actionNames.length);
  for(const row of rows)assert.match(row.split('aria-label="Edit ')[0],/<svg [^>]*>.*?<path d="/s);
});

test("letter favicons use the hostname even with a cached image", async () => {
  const {Favicon, LetterIcons, SiteIcons}=await vite.ssrLoadModule("/src/shell/components/Tabs.tsx");
  const html=renderToStaticMarkup(createElement(LetterIcons.Provider,{value:true},
    createElement(SiteIcons.Provider,{value:{"https://www.example.org":"data:image/png;base64,AAAA"}},
      createElement(Favicon,{url:"https://www.example.org/path"}),
      createElement(Favicon,{url:"",host:"news.example.org"}))));
  assert.match(html,/>E<\/span>/);
  assert.match(html,/>N<\/span>/);
  assert.doesNotMatch(html,/<img/);
});

test("short flicks switch while slow drags settle and edges resist", async()=>{
  const {swipeDirection,swipeOffset}=await vite.ssrLoadModule("/src/shell/useSpaceSwipe.ts");
  assert.equal(swipeDirection(18,2,.6),1);
  assert.equal(swipeDirection(18,2,.1),0);
  assert.equal(swipeDirection(-18,2,.6),0);
  assert.equal(swipeDirection(18,40,.8),0);
  assert.ok(swipeOffset(12,false)<swipeOffset(12,true));
  assert.ok(swipeOffset(-1000,true)<=10);
});

test("space swipes ignore small movements and vertical scrolling", async () => {
  const {swipeDirection}=await vite.ssrLoadModule("/src/shell/useSpaceSwipe.ts");
  assert.equal(swipeDirection(16,0),0);
  assert.equal(swipeDirection(55,80),0);
  assert.equal(swipeDirection(80,4),1);
  assert.equal(swipeDirection(-70,8),-1);
});

test("rapid swipes distinguish reversals and new gestures from inertia", async () => {
  const {wheelGesture}=await vite.ssrLoadModule("/src/shell/useSpaceSwipe.ts");
  const wheel=wheelGesture();
  assert.deepEqual([60,40,10,4,60,-65,-22,-5].map((x,i)=>wheel(x,0,i*12)),[1,0,0,0,1,-1,0,0]);
  assert.equal(wheel(0,100,240),0);
  assert.equal(wheel(62,0,272),1);
  const tail=wheelGesture();
  assert.deepEqual([28,19,0,14,7,3,24].map((x,i)=>tail(x,1,i*10)),[1,0,0,0,0,0,1]);
});

test("appearance keeps sidebar choices vertical and offers progress and number hints",()=>{
  const render=(tabLayout,glassStatus="off")=>renderToStaticMarkup(createElement(Settings,{
    request:{page:"Appearance"},profile:{glassStatus},settings:{...DEFAULT_SETTINGS,tabLayout,glass:glassStatus==="off"?"off":"liquid"},
  }));
  for(const layout of ["expanded","compact"]) {
    assert.match(render(layout),/When the sidebar collapses[\s\S]*Hide completely[\s\S]*Show icons only[\s\S]*Glass[\s\S]*Frosted[\s\S]*Liquid[\s\S]*playing in other tabs/);
  }
  assert.doesNotMatch(render("horizontal"),/When the sidebar collapses|playing in other tabs/);
  for(const layout of ["horizontal","expanded","compact"]) {
    const html=render(layout);
    assert.match(html,/Show the Add button for split view/);
    assert.match(html,/role="radiogroup"[\s\S]*value="left"[\s\S]*value="top"[\s\S]*value="right"/);
  }
  assert.match(render("horizontal","reduced"),/Transparency effects and Contrast themes/);
  assert.match(render("expanded","unavailable"),/Glass is unavailable/);
  assert.match(render("compact","ready"),/Frosted adds more tint than Liquid/);
  assert.match(render("horizontal"),/Show how far[\s\S]*holding Ctrl/);
});

test("standard shortcuts follow the strip through pins, groups and reversed splits", async () => {
  const {numberedTabs,tabIndex}=await vite.ssrLoadModule("/src/browser/tabNumbers.ts");
  const tabs=Array.from({length:147},(_,i)=>({id:i+1,group:i===4?1:null,pinned:i===2}));
  assert.deepEqual(numberedTabs(tabs,true,null).slice(0,4).map(t=>t.id),[3,5,1,2]);
  assert.deepEqual(numberedTabs(tabs,false,{firstId:6,secondId:2}).slice(0,4).map(t=>t.id),[3,1,6,2]);
  for(const count of [1,8,9,40,147]) {
    assert.equal(tabIndex(9,count),count-1);
    assert.equal(tabIndex(8,count),count<8?-1:7);
    assert.equal(tabIndex(0,count),-1);
    assert.equal(tabIndex(10,count),-1);
  }
});

test("legacy profiles default to solid left tabs and keep existing number bindings",t=>{
  let stored={shortcuts:{newTab:"Ctrl+1"}};
  const previous=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:()=>JSON.stringify(stored)}});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,"localStorage",previous);else delete globalThis.localStorage;});
  const settings=loadSettings();
  assert.equal(settings.sidebarRight,false);
  assert.equal(settings.sidebarCollapse,"hidden");
  assert.equal(settings.glass,"off");
  assert.deepEqual(settings.toolbar,["downloads","settings"]);
  stored.toolbar=["history","find","bookmarks"];
  assert.deepEqual(loadSettings().toolbar,stored.toolbar);
  assert.equal(settings.readingProgress,true);
  stored.readingProgress=false;
  assert.equal(loadSettings().readingProgress,false);
  assert.equal(settings.showSplitTabs,false);
  assert.equal(DEFAULT_SETTINGS.showAddButton,true);
  assert.equal(settings.showAddButton,true);
  assert.equal(settings.shortcuts.newTab,"Ctrl+1");
  assert.notEqual(settings.shortcuts.tab1,"Ctrl+1");
  stored={showAddButton:false,showSplitTabs:true,sidebarRight:true,sidebarCollapse:"icons",glass:"liquid",readingProgress:true,sidebarMedia:false,tabNumbers:false};
  for(const [key,value] of Object.entries(stored))assert.equal(loadSettings()[key],value);
});

test("short trackpad strokes switch once and accumulate small reversals",async()=>{
  const {wheelGesture}=await vite.ssrLoadModule("/src/shell/useSpaceSwipe.ts");
  const wheel=wheelGesture();
  const input=[3,5,8,14,10,7,5,2,-3,-5,-8,-9,-4,-2,7,9];
  assert.deepEqual(input.map((dx,i)=>wheel(dx,0,i*9)),
    [0,0,1,0,0,0,0,0,0,0,-1,0,0,0,0,1]);
  assert.equal(wheel(8,0,300),0);
  assert.equal(wheel(8,0,500),0);
  assert.equal(wheel(10,15,508),0);
  assert.equal(wheel(10,-15,516),0);
});

test("late switch replies cannot rewind the active space or its tabs", async()=>{
  const {latestSnapshot}=await vite.ssrLoadModule("/src/browser/events.ts");
  const tabs=[{id:1,space:0},{id:3,space:2},{id:5,space:4}];
  const first={tabs,sequence:10,activeId:1};
  const second={tabs,sequence:11,activeId:3};
  const third={tabs,sequence:12,activeId:5};
  const back={tabs,sequence:13,activeId:3};
  let current=first;
  const visible=[second,third,{...second},{...third},first,back,third].map(snapshot=>{
    current=latestSnapshot(current,snapshot);
    return current.tabs.find(tab=>tab.id===current.activeId).space;
  });
  assert.deepEqual(visible,[2,4,4,4,4,2,2]);
  assert.equal(latestSnapshot(back,{...back}),back);
});

test("sidebar and native content reserve matching gutters in every layout",async()=>{
  const {sidebarLayout}=await vite.ssrLoadModule("/src/shell/settings.ts");
  for(const sidebarRight of [false,true]){
    const s={...DEFAULT_SETTINGS,sidebarRight,sidebarWidth:360};
    assert.equal(sidebarLayout(s,false,false).sidebarWidth,376);
    s.tabLayout="compact";
    assert.equal(sidebarLayout(s,false,false).sidebarWidth,8);
    assert.equal(sidebarLayout(s,true,false).sidebarWidth,8);
    s.sidebarCollapse="icons";
    assert.equal(sidebarLayout(s,false,false).sidebarWidth,64);
    assert.equal(sidebarLayout(s,true,true).sidebarWidth,192);
    s.tabLayout="horizontal";
    assert.equal(sidebarLayout(s,false,false).sidebarWidth,0);
  }
});

test("vertical folders follow bookmarks and precede the loose tab section",()=>{
  const tabs=[null,null,2].map((group,id)=>({id,group,pinned:id===0,title:"Example "+id,url:"",space:0}));
  const html=renderToStaticMarkup(createElement(Tabs,{
    vertical:true,tabs,groups:[{id:2,name:"Folder",color:"#888",collapsed:false}],
    activeId:1,sleeping:[],failed:[],split:null,bookmarks:"Saved bookmarks",clearLoose:()=>{}
  }));
  assert.match(html,/pin-grid.*Saved bookmarks.*data-collection="2".*loose-tabs.*Clear.*data-tab-id="1"/s);
  assert.equal(html.match(/data-tab-id=/g).length,3);
});
test("download filters match file extensions and local calendar dates",async()=>{
  const {accepts}=await vite.ssrLoadModule("/src/shell/components/DownloadFilters.tsx");
  const now=new Date(2026,11,24,15);
  const match=(file,day,when)=>accepts(file,new Date(2026,11,day).getTime(),{types:["Documents","Images"],when},now);
  assert.equal(match("a.PDF",24,"Today"),true);
  assert.equal(match("a.jpg",21,"This week"),true);
  assert.equal(match("a.png",20,"This week"),false);
  assert.equal(match("a.pdf",1,"This month"),true);
  assert.equal(match("a.exe",24,"Today"),false);
});

test("close prompts show the action first and keep private changes out of settings", async () => {
  const {default:CloseDialog}=await vite.ssrLoadModule("/src/shell/components/CloseDialog.tsx");
  const prompt={title:"Close all tabs?", detail:"You have 47 tabs open in this browser window.", action:"Close all"};
  for (const canRemember of [true,false]) {
    const html=renderToStaticMarkup(createElement(CloseDialog,{prompt,canRemember}));
    assert.match(html,/role="alertdialog".*47 tabs.*Close all<.*Cancel</);
    assert.equal(html.includes("checkbox"),canRemember);
  }
});

test("missing confirmation preferences protect tabs and preserve explicit choices",()=>{
  const previous=globalThis.localStorage;
  try{
    for(const stored of [{},{askMany:false,askLast:false,askQuit:true,askGroup:false}]){
      globalThis.localStorage={getItem:()=>JSON.stringify(stored)};
      const {askMany,askLast,askQuit,askGroup}=loadSettings();
      assert.deepEqual({askMany,askLast,askQuit,askGroup},{askMany:true,askLast:true,askQuit:false,askGroup:true,...stored});
    }
  }finally{globalThis.localStorage=previous}
});

test("shortcut groups expose their actions without expanding a section",()=>{
  const html=renderToStaticMarkup(createElement(Settings,{
    request:{page:"Shortcuts"},profile:{},settings:DEFAULT_SETTINGS,
  }));
  const groups=html.split('class="shortcut-group settings-card"').slice(1);
  assert.ok(groups.length>1);
  for(const group of groups){
    const section=group.split("</section>")[0];
    assert.match(section,/<h3[^>]*>.*aria-label="Edit /s);
    assert.doesNotMatch(section,/aria-expanded=|aria-hidden="true"[^>]*class="shortcut-row"|<details|inert=/);
  }
});

test("smart tabs fold only sleeping background tabs across the top",()=>{
  const tabs=[1,2,3,4].map(id=>({id,title:"Page "+id,url:"https://example.org",space:0,pinned:id===1,group:null}));
  const render=(vertical,smartTabs)=>renderToStaticMarkup(createElement(Tabs,{
    tabs,vertical,smartTabs,groups:[],activeId:3,sleeping:[1,2,3],failed:[],split:null,
  }));
  assert.equal(DEFAULT_SETTINGS.smartTabs,false);
  assert.doesNotMatch(render(false,false),/data-folded|tab-count/);
  assert.doesNotMatch(render(true,true),/data-folded|tab-count/);
  const smart=render(false,true);
  assert.equal(smart.match(/data-folded=/g)?.length,1);
  assert.match(smart,/data-tab-id="2"[^>]*data-folded/);
  assert.match(smart,/Show all 4 tabs/);
});

test("automatic closure and cross-profile playback require opt-in",()=>{
  const previous=globalThis.localStorage;
  try{
    for(const [raw,hours] of [[{},0],[{cleanupHours:-1},0],[{cleanupHours:1.5},0],[{cleanupHours:168},168]]){
      globalThis.localStorage={getItem:()=>JSON.stringify(raw)};
      const saved=loadSettings();
      assert.equal(saved.cleanupHours,hours);
      assert.equal(saved.sharePlaying,false);
      assert.equal(saved.suggestCleanup,false);
      assert.equal(saved.autoFloat,true);
    }
  }finally{globalThis.localStorage=previous}
});

test("focus shows configured breaks and combines short sessions against a daily goal",async()=>{
  const {DailyGoal,TimerOverlay,FocusTimer}=await vite.ssrLoadModule("/src/shell/components/Focus.tsx");
  const focus={...idleFocus,deadline:performance.now()+60000,session:{phase:"focus",round:1,durationMs:60000}};
  const floating=renderToStaticMarkup(createElement(TimerOverlay,{focus}));
  assert.match(floating,/Move timer.*role="timer".*Hide floating timer/s);
  const hidden=renderToStaticMarkup(createElement(FocusTimer,{focus:{...focus,timerHidden:true},settings:DEFAULT_SETTINGS.focus}));
  assert.match(hidden,/Show floating timer/);
  const html=renderToStaticMarkup(createElement(Settings,{
    request:{page:"Time"},profile:{},focus:idleFocus,
    settings:{...DEFAULT_SETTINGS,timeEnabled:true,focus:{...DEFAULT_SETTINGS.focus,repeat:true,shortBreak:7,longBreak:20}},
  }));
  assert.match(html,/Short break.*7 min.*Long break.*20 min.*Daily target/s);
  const progress=minutes=>renderToStaticMarkup(createElement(DailyGoal,{ms:minutes*60000,goalMinutes:120}));
  assert.match(progress(50),/50 min of 2 h.*1 h 10 min remaining/s);
  assert.match(progress(125),/2 h 5 min of 2 h.*Daily goal reached/s);
});

test("Help, toolbar recovery and focus duration controls",()=>{
  const render=page=>renderToStaticMarkup(createElement(Settings,{
    request:{page},profile:{},focus:idleFocus,settings:{...DEFAULT_SETTINGS,toolbar:[],timeEnabled:true},
  })).split("</nav>").pop();
  assert.match(render("Help"),/Take the Micro tour/);
  assert.doesNotMatch(render("Help"),/Import from another browser/);
  assert.match(render("Appearance"),/<strong class="toolbar-hint">Click to show or hide\.<\/strong>/);
  assert.doesNotMatch(render("New tab"),/Show wordmark|Micro wallpapers|preview\.jpg/);
  assert.match(render("Appearance"),/Toolbar buttons.*Restore defaults.*Show Settings/s);
  assert.match(render("Time"),/role="slider" aria-label="Focus length" aria-valuemin="5" aria-valuemax="90"/);
});

test("companion suggestions match typing, deduplicate and respect providers",async()=>{
  const {matchingSearches}=await vite.ssrLoadModule("/src/browser/companion.ts");
  const entry=(query,provider="one")=>({query,provider,count:1,time:5});
  const log={recent:[entry("Cats"),entry("cat food"),entry("cat toys","two")],
    frequent:[entry("wild cats"),entry("cats"),entry("cat","off")]};
  const sites=[{url:"one"},{url:"two"}];
  const results=(text,provider="",history=true)=>matchingSearches(log,text,sites,provider,history).map(e=>e.query);
  assert.deepEqual(results(" "),[]);
  assert.deepEqual(results("CAT"),["cats","cat food","cat toys"]);
  assert.deepEqual(results("cat","one"),["cats","cat food","wild cats"]);
  assert.deepEqual(results("cat","one",false),["cats","wild cats"]);
  assert.deepEqual(results("cat","off"),[]);
});

test("pet providers filter on prefixes without routing partial shortcuts",async()=>{
  const {providerMatches,typedSite}=await vite.ssrLoadModule("/src/browser/companion.ts");
  const sites=[{name:"YouTube",keys:"yt youtube",enabled:true},{name:"Yahoo",keys:"yh",enabled:false},{name:"GitHub",keys:"gh",enabled:true}];
  assert.deepEqual(providerMatches("y",sites),[sites[0]]);
  assert.deepEqual(providerMatches("!YT",sites),[sites[0]]);
  assert.deepEqual(providerMatches("yt dogs",sites),[]);
  assert.equal(typedSite("y",sites),undefined);
  assert.equal(typedSite("yt dogs",sites),sites[0]);
});

test("page zoom shows the current percentage and reset in either layout",async()=>{
  const {default:PageZoom}=await vite.ssrLoadModule("/src/shell/components/PageZoom.tsx");
  for(const vertical of [true,false]){
    const browser={vertical,active:{url:"https://example.org"},pageZoom:75,panel:{kind:"zoom"},settings:DEFAULT_SETTINGS,suggestions:{}};
    const render=()=>renderToStaticMarkup(createElement(PageZoom,{browser}));
    browser.panel.id=1;
    const automatic=render();
    assert.equal((automatic.match(/zoom-actions/g)??[]).length,1);
    assert.equal(automatic.includes("zoom-trigger"),!vertical);
    delete browser.panel.id;
    assert.match(render(),/Page zoom, 75%.*<output.*75%.*Zoom out.*Zoom in.*Reset/s);
    browser.pageZoom=DEFAULT_SETTINGS.zoom;
    assert.equal(render(),"");
    browser.settings={...DEFAULT_SETTINGS,zoom:125};
    browser.pageZoom=125;
    assert.equal(render(),"");
    browser.pageZoom=100;
    assert.match(render(),/Page zoom, 100%/);
    browser.pageZoom=200;
    assert.match(render(),/aria-label="Zoom in"[^>]*disabled/);
    browser.active.url="";
    assert.equal(render(),"");
  }
});

test("space shows the folders and ungrouped tabs with their own controls",()=>{
  const tabs=[null,null,2,2].map((group,id)=>({id,group,pinned:id===0,title:"Example "+id,url:"",space:0}));
  const html=renderToStaticMarkup(createElement(Tabs,{
    vertical:true,tabs,groups:[{id:2,name:"Folder",color:"#888",collapsed:false}],
    activeId:2,sleeping:[],failed:[],split:null,clearLoose:()=>{}
  }));
  for(const tab of tabs) assert.ok(html.includes('data-tab-id="'+tab.id+'"'));
  assert.match(html,/Folder.*clear-loose/s);
});

test("space symbols have names and fit the native icon field",()=>{
  const editor=renderToStaticMarkup(createElement(SpaceEditor,{item:null,count:0,error:"",canDelete:false}));
  assert.ok((editor.match(/aria-pressed=/g)??[]).length>=75);
  assert.match(editor,/aria-label="Compass"/);
  assert.match(editor,/aria-label="No icon"[^>]*>\s*<svg/);
  assert.doesNotMatch(editor,/Custom symbol|placeholder="Custom"|>No icon</);
  const plain=renderToStaticMarkup(createElement(SpaceBar,{browser:{vertical:true,space:{name:"Work",id:1,icon:null}}}));
  assert.doesNotMatch(plain,/M8 6V4a1/);
  assert.match(editor,/type="file"[^>]*\.webp/);
  assert.match(editor,/aria-label="Upload image"[^>]*>\s*<svg/);
  const icon="data:image/png;base64,abcd";
  const custom=renderToStaticMarkup(createElement(SpaceEditor,{item:{name:"Work",icon},count:0,error:"",canDelete:false}));
  assert.match(custom,/aria-label="Uploaded image"/);
  for(const html of [editor,custom]){
    assert.doesNotMatch(html,/aria-label="Icon color"/);
    assert.match(html,/aria-label="Space theme"/);
  }
  const builtin=renderToStaticMarkup(createElement(SpaceEditor,{item:{name:"Work",icon:":work",color:"#ea580c"},count:0,error:"",canDelete:false}));
  assert.match(builtin,/aria-label="Icon color"/);
  assert.match(builtin,/aria-label="Orange" aria-pressed="true"/);
  assert.equal(custom.split('src="'+icon+'"').length,3);
  for(const layout of [{vertical:true},{vertical:false},{vertical:true,iconRail:true}]){
    const bar=renderToStaticMarkup(createElement(SpaceBar,{browser:{...layout,space:{name:"Travel",id:1,icon}}}));
    assert.match(bar,/<img\b[^>]*src="data:image\/png;base64,abcd"[^>]*alt=""/);
    assert.doesNotMatch(bar.replace(/<img\b[^>]*>/g,""),/data:image|base64/);
    assert.match(bar,/aria-label="Spaces, Travel"/);
  }
  assert.ok(!custom.includes('value="'+icon+'"'));
  const header=renderToStaticMarkup(createElement(SpaceBar,{browser:{vertical:true,space:{name:"Travel",id:1,icon:":compass"}}}));
  assert.doesNotMatch(header,/:compass|Collapse space|Expand space/);
});

test("download progress handles known and unknown lengths", async()=>{
  const {default:Indicator}=await vite.ssrLoadModule("/src/shell/components/DownloadIndicator.tsx");
  const entries=[{path:"one.zip",time:1,status:"Downloading"},{path:"old.zip",time:2,status:"Complete"}];
  const render=samples=>renderToStaticMarkup(createElement(Indicator,{browser:{samples,downloadList:{entries}}}));
  const progress=render({"1:one.zip":[25,100]});
  assert.match(progress,/1 active download.*25%/);
  assert.match(progress,/<progress[^>]*value="0.25"/);
  assert.doesNotMatch(render({"1:one.zip":[25,-1]}),/<progress[^>]*value=/);
});

test("profile import releases the setup screen on timeout and allows a retry", async () => {
  const {withSetupDeadline}=await vite.ssrLoadModule("/src/browser/importDeadline.ts");
  let finish;
  const stalled=new Promise(resolve=>{finish=resolve});
  const applied=[];
  await assert.rejects(withSetupDeadline(stalled,5).then(value=>applied.push(value)),/Import took too long/);
  finish("late bookmarks");
  await assert.rejects(withSetupDeadline(Promise.reject(Error("Close browser"))),/Close browser/);
  applied.push(await withSetupDeadline(Promise.resolve("retry")));
  assert.deepEqual(applied,["retry"]);
});
