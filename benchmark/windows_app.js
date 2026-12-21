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
    localStorage.setItem("micro-settings", JSON.stringify({ tabLayout: "horizontal" }));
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
    throw Error("Timed out: " + label);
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

  async function menu(target, label, include, exclude) {
    assert(target, "Missing menu target for " + label);
    const rect = target.getBoundingClientRect();
    target.dispatchEvent(new MouseEvent("contextmenu", {
      bubbles: true, cancelable: true, button: 2,
      clientX: Math.max(8, Math.min(innerWidth - 8, rect.left + 20)), clientY: rect.top + rect.height / 2,
    }));
    await request("menu", { label, include, exclude });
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
    assert(options.join("/") === "Left panel/Full view/Floating preview", "Notes view order changed: " + options);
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
    const close = [...panel.querySelectorAll('[aria-label^="Close Notes"]')].find(el => el.getClientRects().length);
    close.click();
    await until("Notes closed", () => !document.querySelector(".note-surface"));
  }

  async function first(count) {
    await until("long tab strip", () => document.querySelectorAll("[data-tab-id]").length === count);
    await frame();
    await frame();
    const metrics = await measure(count);
    const original = active(await state());
    await menu(tab(original.id), "Duplicate tab", ["Duplicate tab"], ["Reopen closed tab"]);
    const duplicate = await until("duplicate blank tab", async () => {
      const current = await state();
      return current.tabs.length === count + 1 && active(current);
    });
    assert(duplicate.id !== original.id && !duplicate.url, "Duplicate reused the same tab");
    await invoke("close_tab", { id: duplicate.id });
    await until("duplicate removed", () => !tab(duplicate.id));
    await menu(document.querySelector(".horizontal-toolbar"), "Reopen closed tab", ["New tab", "Settings"], ["Duplicate tab"]);
    await until("reopened blank tab", async () => (await state()).tabs.length === count + 1);

    const left = active(await site("left"));
    const right = active(await site("right", true));
    await until("first site loaded", async () => (await state()).tabs.some(tab => tab.id === left.id && tab.title === "left-fresh"));
    await invoke("split_tabs", { firstId: left.id, secondId: right.id });
    await until("both split panes shown", () => document.querySelectorAll(".split-pair [role=tab]").length === 2);
    tab(left.id).click();
    await until("left pane focused", async () => (await state()).activeId === left.id);
    await invoke("reverse_split");
    await until("split swap reflected in strip", () => tab(left.id)?.dataset.pane === "Right");
    await invoke("unsplit_tabs");

    await request("metrics", { values: { ...metrics, favicon_cache_reads: iconReads } });
    await notes();
    const work = (await roster({ kind: "create", name: "Work", color: 1 })).profiles.find(item => item.name === "Work");
    await request("advance");
    await roster({ kind: "switch", id: work.id, preferences: {} });
  }

  async function second() {
    const current = await roster({ kind: "list" });
    assert(current.profiles.find(profile => profile.id === current.active).name === "Work", "Wrong active profile");
    assert((await state()).tabs.every(tab => !tab.url), "Personal tabs appeared in Work");
    assert(!(await invoke("notes", { action: { kind: "list" } })).length, "Personal notes appeared in Work");
    await site("left");
    await until("Work site starts without Personal cookies", async () => active(await state()).title === "left-fresh");
    await request("advance");
    await roster({ kind: "switch", id: "personal", preferences: {} });
  }

  async function third() {
    const current = await roster({ kind: "list" });
    assert(current.active === "personal", "Personal did not return");
    await until("Personal tabs restored", async () => active(await state()).url === "http://localhost:17843/site/left");
    await site("verify", true);
    await until("Personal cookie restored", async () => active(await state()).title === "verify-returning");
    await request("pass");
  }

  (async () => {
    try {
      const { step, tabs } = await request("step");
      if (step === 0) await first(tabs);
      else if (step === 1) await second();
      else if (step === 2) await third();
      else throw Error("Unexpected profile step " + step);
    } catch (error) {
      await request("fail", { message: String(error.stack ?? error) });
    }
  })();
})();
