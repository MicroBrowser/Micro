(() => {
  const bridge = window.__TAURI_INTERNALS__;
  const invoke = bridge.invoke.bind(bridge);
  let iconReads = 0;
  const faviconEndpoint = bridge.convertFileSrc("page_icons", "ipc");
  const fetchResource = window.fetch.bind(window);
  window.fetch = (url, options) => {
    if (url === faviconEndpoint) iconReads++;
    return fetchResource(url, options);
  };
  if (!localStorage.getItem("micro-settings")) {
    localStorage.setItem("micro-settings", JSON.stringify({ tabLayout: "horizontal", showSplitTabs: true }));
  }

  const request = async (kind, data = {}) => {
    const response = await fetch("/smoke", { method: "POST", body: JSON.stringify({ kind, ...data }) });
    if (!response.ok) throw Error(await response.text());
    return response.json();
  };
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  async function until(label, predicate) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const value = await predicate();
      if (value) return value;
      await wait(40);
    }
    throw Error("Timed out: " + label + " " + (document.querySelector(".chrome-panel")?.textContent || "no open panel"));
  }
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const state = () => invoke("get_browser_state");
  const active = state => state.tabs.find(tab => tab.id === state.activeId);
  const roster = action => invoke("profiles", { action });
  const find = (selector, text) => [...document.querySelectorAll(selector)].find(el => el.textContent.trim() === text);
  const tab = id => document.querySelector('[data-tab-id="' + id + '"]');
  const site = (path, newTab = false) => invoke("open_url", {
    url: "http://localhost:17843/site/" + path, dark: false, newTab,
  });

  function rightClick(target) {
    assert(target, "Missing context-menu target");
    const rect = target.getBoundingClientRect();
    target.dispatchEvent(new MouseEvent("contextmenu", {
      bubbles: true, cancelable: true, button: 2,
      clientX: Math.max(8, Math.min(innerWidth - 8, rect.left + 20)), clientY: rect.top + rect.height / 2,
    }));
  }

  async function tabMenu(target, vertical = false) {
    rightClick(target);
    await request("menu", {
      label: "Duplicate Tab", include: ["Reopen closed tab", "Duplicate Tab",
        "Pin Tab", "Open in Split View", "Move to Space", "Mute Tab",
        "Close Tab", "Close Other Tabs", vertical ? "Close Tabs Below" : "Close Tabs to the Right"],
      exclude: ["Reload Tab", "Copy Link", "Bookmark Tab", "Clear Data for This Site...", "Arrange Split View", "Use vertical tabs", vertical ? "Close Tabs to the Right" : "Close Tabs Below"],
    });
  }

  async function chromeMenu(target, vertical) {
    rightClick(target);
    const menu = await until("browser context menu", () => document.querySelector(".chrome-context-menu:popover-open"));
    const trigger=find(".chrome-context-menu button span","Browser layout").closest("button");
    trigger.dispatchEvent(new PointerEvent("pointerover",{bubbles:true,pointerType:"mouse"}));
    const layout=await until("layout choices",()=>find('.chrome-context-menu [role="menuitemradio"]',vertical?"Top tab bar":"Sidebar on left"));
    const popup=layout.closest(":popover-open");
    assert(popup && popup!==menu,"Layout should open on hover in its own popover");
    assert(layout.getAttribute("aria-checked")==="false","Wrong layout option in the background menu");
    assert(!menu.textContent.includes("Duplicate Tab") && menu.textContent.includes("Toggle sidebar") === vertical && menu.textContent.includes("Show bookmarks"),
      "Incorrect background menu actions");
    const edge = menu.getBoundingClientRect();
    const style = getComputedStyle(menu);
    assert(edge.left >= 5 && edge.top >= 5 && edge.right <= innerWidth - 5 && edge.bottom <= innerHeight - 5,
      "Context menu extended outside the window");
    assert(parseFloat(style.paddingTop) > parseFloat(style.paddingLeft), "Context menu padding is too wide on the sides");
    return { layout, menu };
  }

  async function measure(count) {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
    let reads = 0;
    const iconReadsBefore = iconReads;
    assert(iconReadsBefore > 0, "The fixture did not observe the startup favicon cache request");
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
      ...descriptor, get() {
        if (this.matches("[data-pin], .collection-heading, .split-pair")) reads++;
        return descriptor.get.call(this);
      },
    });
    let switches = 0;
    const started = performance.now();
    try {
      for (let i = count - 1; i >= count - 20; i--) {
        await invoke("activate_tab", { id: i });
        await until("active tab rendered", () => tab(i)?.dataset.active === "true");
        switches++;
      }
    } finally {
      Object.defineProperty(HTMLElement.prototype, "offsetWidth", descriptor);
    }
    const switchMs = performance.now() - started;
    assert(reads === 0, "Active-tab changes remeasured fixed items: " + reads);
    const switchIconReads = iconReads - iconReadsBefore;
    assert(switchIconReads === 0, "Tab switching fetched the entire favicon cache");
    const before = (await request("session")).write;
    for (let i = 0; i < 20; i++) await invoke("activate_tab", { id: count - 20 });
    const after = (await request("session")).write;
    assert(before === after, "Unchanged state rewrote the session file");
    return { tab_count: count, switches, switch_ms: Number(switchMs.toFixed(1)), fixed_item_layout_reads: reads,
      unchanged_activations: 20, unchanged_session_rewrites: 0, tab_switch_favicon_cache_reads: switchIconReads };
  }

  async function notes() {
    document.querySelector('[aria-label="Browser menu"]').click();
    (await until("Notes menu item", () => find('[role="menuitem"]', "Notes") ??
      [...document.querySelectorAll('[role="menuitem"]')].find(el => el.textContent.trim().startsWith("Notes")))).click();
    const panel = await until("Notes panel", () => document.querySelector('.note-surface[data-mode="side"]'));
    const initial = panel.getBoundingClientRect();
    const viewMenu = await until("Notes view dropdown", () => panel.querySelector(".note-views summary"));
    const options = [...viewMenu.parentElement.querySelectorAll("button")].map(el => el.textContent.trim());
    assert(options.join("/") === "Left panel/Right panel/Full view/Floating preview", "Notes view order changed: " + options);
    viewMenu.click();
    find(".note-views[open] button", "Right panel").click();
    await until("right Notes dock",()=>panel.getBoundingClientRect().left>initial.right);
    viewMenu.click();
    find(".note-views[open] button", "Full view").click();
    await until("full Notes view", () => panel.dataset.mode === "full");
    const full = panel.getBoundingClientRect();
    assert(Math.abs(initial.top - full.top) < 1 && Math.abs(initial.bottom - full.bottom) < 1,
      "Docked and full Notes frames do not line up");
    (await until("empty Notes create", () => find(".note-rows .note-blank button", "New note"))).click();
    const title = await until("note title", () => panel.querySelector('[aria-label="Note title"]'));
    await until("note body", () => panel.querySelector('[aria-label="Note body"]'));
    title.focus();
    title.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    const body = await until("caret moved to note body", () => {
      const editor = panel.querySelector('[aria-label="Note body"]');
      return document.activeElement === editor && editor;
    });
    assert(!body.textContent && body.querySelectorAll("p").length === 1, "Enter inserted a blank line");
    assert(document.execCommand("insertText", false, "Personal note fixture"), "Could not type in note");
    await until("Personal note saved", async () => (await invoke("notes", { action: { kind: "list" } }))
      .some(note => note.text?.includes("Personal note fixture")));
    const close = [...panel.querySelectorAll('[aria-label^="Close Notes"]')].find(el => el.getClientRects().length);
    close.click();
    await until("Notes closed", () => !document.querySelector(".note-surface"));
  }

  async function checkSleepingIcon(stage) {
    const sleeping = (await state()).tabs.find(t => t.url === "https://sleeping.invalid/");
    assert(sleeping, "Missing background tab " + stage);
    await until("saved sleeping favicon " + stage, () => {
      const row = tab(sleeping.id);
      const image = row?.querySelector("img.site-icon");
      return row?.hasAttribute("data-asleep") && image?.naturalWidth && image.getBoundingClientRect().width > 0;
    });
  }

  async function checkSplitPicker(left, right) {
    await invoke("unsplit_tabs");
    const blank = active(await invoke("create_tab"));
    await until("ordinary new tab", () => document.querySelector(".micro-home form"));
    assert(!document.querySelector(".split-choices"), "Picker on an ordinary new tab");
    await invoke("split_tabs", {firstId: right.id, secondId: blank.id});
    const choice = await until("open tab below search", () =>
      [...document.querySelectorAll(".micro-home form + .split-choices button")]
        .find(button => button.textContent.includes("left-fresh")));
    const icon = choice.querySelector(".site-icon").getBoundingClientRect();
    const title = choice.querySelector("[dir=auto]").getBoundingClientRect();
    assert(icon.width <= 18 && icon.right < title.left && icon.top < title.bottom &&
      icon.bottom > title.top, "Expected a small icon to the left of the tab title");
    assert(!document.querySelector(".split-choices").textContent.includes("right-returning"), "Partner offered twice");
    await invoke("reverse_split");
    await invoke("set_split_orientation", {orientation: "stacked"});
    await until("stacked picker", () => tab(blank.id)?.dataset.pane === "Top");
    await invoke("activate_tab", {id:right.id});
    await until("focus other pane", () => tab(right.id)?.dataset.active === "true");
    const button = document.querySelector(".split-choices button");
    button.focus();
    assert(document.activeElement === button, "Split choice cannot receive focus");
    button.click();
    await until("existing page replaces only the blank pane", async () => {
      const current = await state();
      return current.activeId === left.id && current.split?.firstId === left.id &&
        current.split.secondId === right.id && current.split.orientation === "stacked" &&
        !current.tabs.some(t => t.id === blank.id) && !document.querySelector(".split-choices");
    });
    const resize = async (orientation, key, percent) => {
      const grip = await until("split divider", () => document.querySelector('.split-grip[aria-orientation="'+orientation+'"]'));
      grip.focus();
      grip.dispatchEvent(new KeyboardEvent("keydown", {key, bubbles:true, cancelable:true}));
      await until("pane ratio " + percent, async () =>
        grip.getAttribute("aria-valuenow") === String(percent) && Math.round((await state()).split.ratio * 100) === percent);
    };
    await resize("horizontal", "ArrowDown", 55);
    await invoke("set_split_orientation", {orientation:"sideBySide"});
    await resize("vertical", "ArrowLeft", 50);
    await until("selected page on the left", () => tab(left.id)?.dataset.pane === "Left");
  }

  async function first(count) {
    await until("long tab strip", () => document.querySelectorAll("[data-tab-id]").length === count);
    await frame();
    await frame();
    await checkSleepingIcon("at startup");
    async function checkWindowing(strip) {
      const middle = tab(Math.floor(count / 2));
      const selected = strip.querySelector('[data-active="true"]');
      await until("offscreen controls released", () => !middle.querySelector(".tab-name"));
      middle.scrollIntoView({block:"center", inline:"center"});
      await until("scrolled tab controls", () => middle.querySelector('button[aria-label^="Close "]'));
      assert(selected.querySelector(".tab-name"), "The selected tab lost its contents");
      assert(strip.querySelectorAll('[data-tab-id] .tab-name').length < count / 2, "Too many mounted tabs");
      selected.scrollIntoView({block:"nearest", inline:"nearest"});
      await until("offscreen controls released again", () => !middle.querySelector(".tab-name"));
    }
    await checkWindowing(document.querySelector('[role=tablist]'));
    const metrics = await measure(count);
    await checkSleepingIcon("after ordinary tab switches");
    const initial = await state();
    const original = active(initial);
    const requestIcons = known => invoke("page_icons", {request: {
      scope:initial.iconScope, space:original.space, private:false, sidebar:true,
      origins:[], hosts:[], known
    }});
    const icons = await requestIcons([]);
    assert(icons["https://sleeping.invalid"] && !icons["https://unrelated.invalid"], "Wrong sidebar icon batch");
    assert(!Object.keys(await requestIcons(Object.keys(icons))).length, "Re-sent known icons");
    await tabMenu(tab(original.id));
    const duplicate = await until("duplicate blank tab", async () => {
      const current = await state();
      return current.tabs.length === count + 1 && active(current);
    });
    assert(duplicate.id !== original.id && !duplicate.url, "Duplicate reused the same tab");
    await invoke("close_tab", { id: duplicate.id });
    await until("duplicate removed", () => !tab(duplicate.id));
    const toolbar = document.querySelector(".horizontal-toolbar");
    await chromeMenu(toolbar, false);
    const reopen = find(".chrome-context-menu button span", "Reopen closed tab").closest("button");
    assert(!reopen.disabled, "Closed tab was unavailable in the browser menu");
    reopen.click();
    await until("reopened blank tab", async () => (await state()).tabs.length === count + 1);
    await until("reopened tab rendered", () => document.querySelectorAll("[data-tab-id]").length === count + 1);
    const { layout: enableVertical } = await chromeMenu(document.querySelector(".horizontal-toolbar"), false);
    enableVertical.click();
    const sidebar = await until("vertical sidebar", () => document.querySelector('aside[aria-label="Tabs"]'));
    const rows = sidebar.querySelectorAll('[role=tab]:not([data-pin])');
    await checkWindowing(sidebar.querySelector('[role=tablist]'));
    assert(rows[0].offsetHeight === 36 && rows[1].offsetTop - rows[0].offsetTop === 38,
      "Vertical tabs should have 36px rows with 2px gaps");
    // A drop near the upper right of a pin goes after it, even in a vertical sidebar.
    const pin = tab(2), target = tab(3);
    const start = pin.getBoundingClientRect(), end = target.getBoundingClientRect();
    const pointer = (type, x, y) => pin.dispatchEvent(new PointerEvent(type, {
      bubbles:true, pointerType:"mouse", pointerId:1, isPrimary:true, clientX:x, clientY:y, buttons:type==="pointerup"?0:1,
    }));
    pointer("pointerdown", start.x+10, start.y+8);
    pointer("pointermove", end.right-6, end.top+8);
    await until("pin drop marker", () => target.dataset.drop === "after");
    pointer("pointerup", end.right-6, end.top+8);
    await until("pin order", async () => {
      const ids = (await state()).tabs.map(t=>t.id);
      return ids.indexOf(2) === ids.indexOf(3)+1;
    });
    const verticalActive = active(await state());
    await tabMenu(tab(verticalActive.id), true);
    const verticalCopy = await until("vertical duplicate", async () => {
      const current = await state();
      return current.tabs.length === count + 2 && active(current);
    });
    await invoke("close_tab", { id: verticalCopy.id });
    const { layout: disableVertical } = await chromeMenu(sidebar.querySelector("footer"), true);
    disableVertical.click();
    const strip = await until("horizontal strip restored", () => document.querySelector('[role=tablist][aria-orientation=horizontal]'));
    await until("crowded strip compacts", () => strip.hasAttribute("data-compact-tabs"));
    const compactTab = strip.querySelector('[role=tab][data-active=false]:not([data-pin])');
    assert(compactTab.offsetWidth === 24, "Inactive compact tab should be 24px");
    assert(strip.querySelector('[data-active=true]').offsetWidth === 52, "Active compact tab should be 52px");
    const { tabs: crowded, activeId } = await state();
    const unpinnedToKeep = crowded.filter(t => !t.pinned && t.id !== activeId).slice(-2);
    const keep = new Set([crowded[0].id, activeId, ...unpinnedToKeep.map(t => t.id)]);
    await invoke("organize_tabs", { action: { kind: "closeTabs", ids: crowded.filter(t => !keep.has(t.id)).map(t => t.id) } });
    await until("tabs grow after closing the extra tabs", () => {
      const regular = [...strip.querySelectorAll('[role=tab]:not([data-pin])')];
      return regular.length === 3 && !strip.hasAttribute("data-compact-tabs") &&
        regular.every(t => t.offsetWidth >= 180 && t.querySelector(".tab-name").getClientRects().length);
    });

    const left = active(await site("left"));
    await until("first site loaded", async () => (await state()).tabs.some(tab => tab.id === left.id && tab.title === "left-fresh"));
    await until("WebView2 storage event reached Micro", async () => (await invoke("site_data")).localhost?.storage);
    const right = active(await site("right", true));
    await until("right page ready", () => tab(right.id)?.dataset.active === "true" && tab(right.id).textContent.includes("right-returning"));
    rightClick(tab(left.id));
    await request("menu", { label: "Clear Data for This Site...", include: ["Reload Tab", "Copy Link", "Bookmark Tab"] });
    const dialog = await until("site confirmation", () => document.querySelector("dialog[open]"));
    assert(dialog.textContent.includes("localhost"), "Confirmation omitted the tab host");
    find("dialog button", "Cancel").click();
    await until("dismiss site confirmation", () => !document.querySelector("dialog[open]"));
    document.querySelector(".split-add").click();
    (await until("Add Tasks", () => find(".split-add-menu button", "Tasks"))).click();
    await until("task pane beside website", () => document.querySelector(".tasks-page input[aria-label='New task']"));
    const paired = await state();
    assert(paired.split?.firstId === right.id && !document.querySelector(".split-add"), "Add replaced the page or stayed visible");
    await invoke("close_tab", {id: paired.activeId});
    await until("return to website", () => document.querySelector(".split-add") && tab(right.id)?.dataset.active === "true");
    rightClick(tab(left.id));
    await request("menu", { label: "Open in Split View" });
    await until("both split panes shown", () => document.querySelectorAll(".split-pair [role=tab]").length === 2);
    await until("target opens beside current tab", () => tab(left.id)?.dataset.pane === "Right" && tab(right.id)?.dataset.pane === "Left");
    tab(right.id).click();
    await until("original pane focused", async () => (await state()).activeId === right.id);
    tab(left.id).click();
    await until("left pane focused", async () => (await state()).activeId === left.id);
    const source = tab(left.id);
    const partner = tab(right.id);
    // Synthetic pointer events have no OS pointer for setPointerCapture.
    source.setPointerCapture = () => {};
    function dragPane(type, node) {
      const r = node.getBoundingClientRect();
      source.dispatchEvent(new PointerEvent(type, {
        pointerId: 33, isPrimary: true, button: 0, buttons: 1, bubbles: true,
        clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
      }));
    }
    try {
      dragPane("pointerdown", source);
      dragPane("pointermove", partner);
      await until("swap target highlighted", () => partner.dataset.drop === "swap");
      dragPane("pointerup", partner);
    } finally {
      delete source.setPointerCapture;
    }
    await until("split swap reflected in strip and panes", async () =>
      tab(left.id)?.dataset.pane === "Left" && (await state()).split?.firstId === left.id);
    await checkSplitPicker(left, right);
    rightClick(tab(left.id));
    await request("menu", { label: "Close Other Tabs", include: ["Arrange Split View"], exclude: ["Open in Split View"] });
    await until("bulk close protects pins and split panes", async () => {
      const current = await state();
      return current.tabs.length === 3 && current.tabs.some(t => t.pinned) && current.split;
    });
    await invoke("unsplit_tabs");

    await notes();
    await request("metrics", { values: { ...metrics, favicon_cache_reads: iconReads } });
    const root = document.querySelector(".browser-chrome");
    const initialMode = document.documentElement.style.colorScheme;
    const originalFrame = getComputedStyle(root).backgroundColor;
    await invoke("organize_tabs", {action:{kind:"space",name:"Design",icon:"✈",color:"#0d9488",theme:"#8361cd"}});
    const testSpace = active(await state()).space;
    await until("space palette applied", () => document.querySelector(".micro-home") && root.dataset.palette==="#8361cd");
    assert(document.documentElement.style.colorScheme===initialMode,"Palette changed browser brightness");
    await until("tinted frame",()=>getComputedStyle(root).backgroundColor !== originalFrame);
    await frame();
    await frame();
    document.querySelector('[title="Switch spaces"]').click();
    (await until("edit space",()=>document.querySelector('[aria-label="Edit Design"]'))).click();
    (await until("palette swatches",()=>document.querySelector('[aria-label="Space theme"] [aria-label="Moss"]'))).click();
    await until("preview across window",()=>root.dataset.palette==="#578452");
    window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}));
    await until("restore space palette",()=>root.dataset.palette==="#8361cd");
    document.querySelector('button[aria-label="Settings"]').click();
    const panel = await until("Settings panel", () => document.querySelector(".settings-body"));
    find(".settings-category", "Site customizations").click();
    const manager = await until("customization index", () => panel.querySelector(".site-list"));
    const origin = "https://changes.test";
    assert(manager.querySelectorAll(".site-item").length === 2, "Sites on different ports must stay separate");
    find(".site-filters button","Moved").click();
    await until("moved filter", () => manager.querySelectorAll(".site-item").length === 1);
    manager.querySelector(".site-item").click();
    const css = await until("saved CSS", () => panel.querySelector(".site-css textarea"));
    assert(css.value.includes("teal") && panel.querySelectorAll(".site-entry").length === 3, "Missing page changes");
    const restore = action => panel.querySelector('[aria-label="Restore '+action+' header"]');
    restore("visibility").click();
    await until("visibility restored", () => !restore("visibility") && !!restore("position"));
    const details = () => invoke("site_customizations",{owner:"personal", action:{kind:"inspect",site:origin}});
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(css,"h1 { color: red }");
    css.dispatchEvent(new Event("input", {bubbles:true}));
    (await until("save style",()=>panel.querySelector(".site-css .save:enabled"))).click();
    await until("style saved", async () => (await details()).detail.css.includes("red"));
    (await until("remove CSS",()=>find(".site-css button","Remove CSS"))).click();
    (await until("confirm remove",()=>panel.querySelector(".site-confirm .danger"))).click();
    await until("removed stylesheet",()=>!panel.querySelector(".site-css"));
    assert(restore("position"), "CSS removal cleared a move");
    panel.querySelector(".site-title button").click();
    (await until("cancel reset",()=>find(".site-confirm button","Cancel"))).click();
    await until("unchanged site",()=>!panel.querySelector(".site-confirm"));
    assert(restore("position"), "Cancel changed an element");
    panel.querySelector(".site-title button").click();
    (await until("confirm reset",()=>panel.querySelector(".site-confirm .danger"))).click();
    await until("return to sites",()=>panel.querySelector(".site-filters"));
    const afterReset=await details();
    assert(!afterReset.detail && afterReset.sites[origin+":8443"]?.css,"Wrong site reset");
    find(".settings-category", "Appearance").click();
    await until("appearance controls", () => panel.querySelector(".theme-previews"));
    const bounds = panel.getBoundingClientRect();
    const style = getComputedStyle(panel);
    assert(parseFloat(style.borderTopLeftRadius) > 0 && style.borderTopLeftRadius === style.borderBottomLeftRadius &&
      style.borderTopRightRadius === style.borderBottomRightRadius, "Settings corners differ");
    panel.scrollTop = panel.scrollHeight;
    await frame();
    const after = panel.getBoundingClientRect();
    assert(panel.scrollTop > 0 && after.top === bounds.top && after.bottom === bounds.bottom, "Settings edges moved while scrolling");
    assert(getComputedStyle(panel).boxShadow === "none" && getComputedStyle(document.querySelector(".settings-nav")).boxShadow === "none",
      "Unexpected outline between settings and sidebar");
    for (const mode of ["light","system","dark"]) {
      const choice = panel.querySelector('input[name=browserTheme][value="'+mode+'"]');
      choice.click();
      const dark = mode === "system" ? matchMedia("(prefers-color-scheme: dark)").matches : mode === "dark";
      await until(mode + " applied", () => document.documentElement.classList.contains("dark") === dark && choice.checked);
      assert(root.dataset.palette==="#8361cd","Changing brightness removed the space palette");
    }
    panel.querySelector('[aria-label="Browser palette"] [aria-label="Lagoon"]').click();
    await until("default palette selected",()=>panel.querySelector('[aria-label="Lagoon"][aria-pressed=true]'));
    assert(root.dataset.palette==="#8361cd","Default palette replaced the space override");
    const updated = (await state()).spaces.find(s => s.id === testSpace);
    assert(updated.theme==="#8361cd" && updated.color === "#0d9488" && updated.icon === "✈", "Space preferences changed unexpectedly");
    for (const id of ["fjord","cedars","prism","dunes"]) {
      find(".settings-category", "New tab").click();
      const preview = await until(id + " preview", () => document.querySelector('img[src="/wallpapers/' + id + '-preview.jpg"]'));
      await preview.decode();
      preview.closest("button").click();
      await until("selected wallpaper", () => preview.closest("button").getAttribute("aria-pressed") === "true");
      document.querySelector('[aria-label="Close settings"]').click();
      await until(id + " wallpaper on new tab", () => {
        const home = document.querySelector(".micro-home");
        return home && getComputedStyle(home).backgroundImage.includes("/wallpapers/" + id + ".jpg");
      });
      const full = new Image();
      full.src = preview.src.replace("-preview.jpg", ".jpg");
      await full.decode();
      assert(full.naturalWidth > 1500, "Wallpaper resolution too low");
      if (id !== "dunes") {
        document.querySelector('button[aria-label="Settings"]').click();
        await until("Settings reopened", () => document.querySelector(".settings-body"));
      }
    }
    await invoke("organize_tabs", {action:{kind:"remove",id:testSpace}});
    await until("original space restored", async () => active(await state()).space !== testSpace);
    await until("default palette restored",()=>root.dataset.palette==="#0d9488");
    assert((await invoke("notes", { action: { kind: "list" } })).some(note => note.text?.includes("Personal note fixture")),
      "Personal note did not return");
    const personal = await invoke("shell_profile");
    assert(personal.id === "personal" && personal.data, "Legacy shell settings did not import");
    const settings = JSON.parse(personal.data.settings);
    assert(settings.tabLayout === "horizontal", "Existing layout did not migrate");
    await invoke("shell_profile", { id: personal.id, data: {
      settings: JSON.stringify({ ...settings, theme: "dark" }),
      tasks: JSON.stringify({ tasks: [{ id: "personal-task", title: "Only in Personal" }], lists: [] }),
    } });
    const work = (await roster({ kind: "create", name: "Work", color: 1 })).profiles.find(item => item.name === "Work");
    await request("advance");
    await roster({ kind: "switch", id: work.id, preferences: {} });
  }

  async function second() {
    const current = await roster({ kind: "list" });
    assert(current.profiles.find(profile => profile.id === current.active).name === "Work", "Wrong active profile");
    await until("Work shell mounted", () => document.querySelector("[data-tab-id]"));
    assert((await state()).tabs.every(tab => !tab.url), "Personal tabs appeared in Work");
    const workState = await state();
    const workIcons = await invoke("page_icons", {request: {
      scope:workState.iconScope, space:active(workState).space, private:false, sidebar:true,
      origins:["https://sleeping.invalid"], hosts:[], known:[]
    }});
    assert(!workIcons["https://sleeping.invalid"], "Sleeping icon crossed profiles");
    const work = await invoke("shell_profile");
    assert(JSON.parse(work.data.tasks).tasks.length === 0, "Personal tasks appeared in Work");
    const staleWrite = await invoke("shell_profile", { id: "personal", data: work.data }).then(() => false, () => true);
    assert(staleWrite, "A stale Personal settings write reached Work");
    assert(!(await invoke("notes", { action: { kind: "list" } })).length, "Personal notes appeared in Work");
    await site("left");
    await until("Work site starts without Personal cookies", async () => active(await state()).title === "left-fresh");
    await invoke("clear_profile", { options: {site:"localhost", cookies:true, storage:true, cache:false, history:false} });
    await site("verify", true);
    await until("Work site data cleared", async () => active(await state()).title === "verify-fresh");
    await request("advance");
    // Inspect the first commit, before the general favicon cache can fill in.
    const originalList = document.querySelector('[role=tablist]');
    const firstRender = new Promise(resolve => {
      const observer = new MutationObserver(() => {
        const list = document.querySelector('[role=tablist]');
        if (!list || list === originalList) return;
        observer.disconnect();
        resolve(!!list.querySelector("[data-asleep] img.site-icon"));
      });
      observer.observe(document.getElementById("root"), {childList:true, subtree:true});
    });
    await roster({ kind: "switch", id: "personal", preferences: {} });
    assert(await Promise.race([firstRender, wait(4000).then(()=>false)]), "Missing sleeping icon on first profile render");
  }

  async function third() {
    const current = await roster({ kind: "list" });
    assert(current.active === "personal", "Personal did not return");
    assert((await invoke("notes", { action: { kind: "list" } })).some(note => note.text?.includes("Personal note fixture")),
      "Personal note did not return");
    const personal = await invoke("shell_profile");
    assert(JSON.parse(personal.data.tasks).tasks[0]?.id === "personal-task", "Personal tasks did not return");
    assert(JSON.parse(personal.data.settings).theme === "dark", "Personal settings did not return");
    await checkSleepingIcon("after switching profiles");
    await until("Personal theme applied", () => document.documentElement.classList.contains("dark"));
    await until("Personal tabs restored", async () => active(await state()).url === "http://localhost:17843/site/left");
    await site("verify", true);
    await until("Personal cookie restored", async () => active(await state()).title === "verify-returning");
    const verify = active(await state());
    rightClick(tab(verify.id));
    await request("menu", { label: "Clear Data for This Site..." });
    const clear = await until("confirm cookie removal", () => find("dialog[open] button", "Clear data"));
    clear.click();
    await until("site data cleared", () => !document.querySelector("dialog[open]"));
    const fresh = active(await site("verify", true));
    await until("cookie gone on next visit", async () => active(await state()).title === "verify-fresh");
    rightClick(tab(verify.id));
    await request("menu", { label: "Close Tabs to the Right" });
    await until("directional close keeps target", async () => {
      const {tabs} = await state();
      return tabs.some(t => t.id === verify.id) && !tabs.some(t => t.id === fresh.id);
    });
    await site("left",true);
    await until("seed source cookies before backup",async()=>active(await state()).title==="left-fresh");
    await site("verify",true);
    await until("verify seeded cookies",async()=>active(await state()).title==="verify-returning");
    document.querySelector('button[aria-label="Settings"]').click();
    const panel=await until("transfer settings",()=>document.querySelector(".settings-body"));
    find(".settings-category","Appearance").click();
    const size=await until("font size control",()=>panel.querySelector('[aria-label="Font size"]'));
    size.value="16";
    size.dispatchEvent(new Event("change",{bubbles:true}));
    await until("larger UI",()=>getComputedStyle(panel.querySelector("label")).fontSize==="16px");
    for (const card of [panel.querySelector(".theme-previews"),panel.querySelector(".browser-palette")]) {
      const style=getComputedStyle(card);
      assert(parseFloat(style.paddingTop)>=16 && parseFloat(style.paddingBottom)>=16,"Missing theme or palette padding");
    }
    const preview=panel.querySelector(".theme-previews label > span");
    assert(preview.offsetWidth>=preview.parentElement.clientWidth-1 && preview.offsetHeight>=96 && preview.offsetHeight<=150,"Theme preview did not fill its column");
    find(".settings-category","Backup & transfer").click();
    const area=await until("browser data",()=>panel.querySelector('[aria-label="Browser data"]'));
    find(".transfer-switch button","Export").click();
    await until("backup form",()=>area.querySelector('[aria-label="Profiles to back up"]'));
    await until("profile roster ready",()=>area.querySelector('[aria-label="Profiles to back up"]').options.length===3);
    const pass="fixture password";
    const typePassword=(input,value)=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,value);
      input.dispatchEvent(new Event("input",{bubbles:true}));
    };
    const [password, confirmation]=area.querySelectorAll('input[autocomplete="new-password"]');
    const save=confirmation.closest("div").querySelector("button");
    assert(save.disabled,"Blank password allowed");
    typePassword(password,pass);
    typePassword(confirmation,"another value");
    await frame();
    assert(save.disabled,"Mismatched passwords allowed");
    typePassword(confirmation,pass);
    await until("matching passwords",()=>!save.disabled);
    const choices=area.querySelector(".backup-choices");
    const checked=()=>Array.from(choices.querySelectorAll("input:checked"),input=>input.value);
    assert(checked().length===7 && !checked().includes("customizations"),"Site edits must start off");
    choices.querySelector("button").click();
    await until("select all includes site edits",()=>checked().length===8 && checked().includes("customizations"));
    choices.querySelector("button").click();
    await until("empty export disabled",()=>!checked().length && save.disabled);
    choices.querySelector('input[value="notes"]').click();
    await until("only notes selected",()=>checked().join()==="notes" && !save.disabled);
    choices.querySelector("button").click();
    await until("all categories restored",()=>checked().length===8);
    area.querySelector('input[name="transfer-format"]:not(:checked)').click();
    await until("plain export choices",()=>find(".general-card button","Export CSV…") && find(".general-card button","Export HTML…"));
    assert(!area.querySelector('input[type="password"]'),"Password retained in plain export");
    find(".transfer-switch button","Import").click();
    await until("import sources",()=>area.querySelector(".browser-choices"));
    async function importFile(label,name,contents,expected){
      find(".browser-choices button",label).click();
      await frame();
      const input=await until("choose file",()=>area.querySelector(name.endsWith(".micro")?
        'input[aria-label="Micro backup"]':'input[aria-label="Bookmarks HTML or history CSV"]'));
      const files=new DataTransfer();
      files.items.add(new File([contents],name));
      input.files=files.files;
      input.dispatchEvent(new Event("change",{bubbles:true}));
      await frame();
      const go=area.querySelector("button.primary");
      if(name.endsWith(".micro")){
        const field=await until("locked backup",()=>area.querySelector('input[autocomplete="off"]'));
        assert(go.disabled && !area.querySelector("label select"),"Profile names exposed before unlock");
        typePassword(field,pass);
        await frame();
        find(".backup-fields button","Unlock").click();
      }
      await until(name+" ready",()=>{
        const error=area.querySelector('[role=status]');
        if(error && !error.textContent.includes("Working"))throw Error(error.textContent);
        return !go.disabled;
      });
      if(name.endsWith(".micro")){
        const picker=area.querySelector("label select");
        assert(picker.options.length===3,"Expected two profiles in backup");
        picker.value="1";
        picker.dispatchEvent(new Event("change",{bubbles:true}));
        await frame();
      }
      go.click();
      await until(expected,()=>area.textContent.includes(expected));
    }
    await importFile("HTML or CSV","visits.csv","date,title,url\n2024-01-01,Imported,https://csv.invalid/","History addresses added: 1");
    await importFile("HTML or CSV","bookmarks.html",'<a href="https://book.invalid/">Saved</a>',"Bookmarks added: 1");
    const transfer=action=>invoke("transfer_data",{owner:"personal",action:action.kind==="export"?{sections:checked(),...action}:action});
    const text=await transfer({kind:"export",id:null});
    assert(text.includes("csv.invalid") && text.includes("book.invalid"),"Imported data missing from backup");
    // Independently produce a protected fixture without invoking a desktop save dialog.
    const encode=s=>new TextEncoder().encode(s);
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const source=await crypto.subtle.importKey("raw",encode(pass),"PBKDF2",false,["deriveKey"]);
    const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},source,
      {name:"AES-GCM",length:256},false,["encrypt"]);
    const header="MICRO-2:";
    const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encode(header)},key,encode(text));
    const encoded=header+btoa([...salt,...iv,...new Uint8Array(encrypted)].map(n=>String.fromCharCode(n)).join(""));
    await importFile("Micro","profiles.micro",encoded,"Restored as new profiles: Work (2)");
    const after=await roster({kind:"list"});
    assert(after.active==="personal" && after.profiles.length===3,"Single restore changed other profiles");
    const names=await transfer({kind:"restore",text,selection:null});
    assert(names.length===2 && (await roster({kind:"list"})).profiles.length===5,"Failed to restore all");
    const restored=JSON.parse(await transfer({kind:"export",id:after.profiles[2].id}));
    assert(restored.profiles.length===1 && !JSON.stringify(restored).includes("book.invalid"),"Profile backup was not isolated");
    const copy=(await roster({kind:"list"})).profiles.find(p=>p.name==="Personal (2)");
    await roster({kind:"switch",id:copy.id,preferences:{}});
    await until("switched to restored profile",async()=>(await invoke("shell_profile")).id===copy.id);
    const data=(await invoke("shell_profile")).data;
    assert(JSON.parse(data.settings).fontSize===16 && data.settings.includes("book.invalid"),"Restored settings or bookmarks missing");
    assert((await invoke("notes", {action:{kind:"list"}})).some(note=>note.text?.includes("Personal note fixture")),
      "Personal note missing in restored profile");
    assert(data.tasks.includes("personal-task"),"Restored tasks missing");
    assert((await state()).tabs.some(t=>t.url==="https://sleeping.invalid/" && t.pinned),"Restored pinned tab missing");
    assert((await invoke("recent_visits")).some(v=>v.url==="https://csv.invalid/"),"Restored history missing");
    await site("verify",true);
    await until("restored profile has fresh cookies",async()=>active(await state()).title==="verify-fresh");
    await request("pass");
  }

  (async () => {
    try {
      const { step, tabs } = await request("step");
      assert(step === 0, "Profile switching reloaded the browser interface");
      await first(tabs);
      assert((await request("step")).step === 1, "Work did not open in the same window");
      await second();
      assert((await request("step")).step === 2, "Personal did not reopen in the same window");
      await third();
    } catch (error) {
      await request("fail", { message: String(error.stack ?? error) });
    }
  })();
})();
