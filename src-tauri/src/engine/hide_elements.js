function elementPicker(review, rules, save) {
  if (window !== top || !/^https?:$/.test(location.protocol) || !document.body) return;
  const key = Symbol.for("micro.hiddenElements");
  // Prefer a unique ID, then a class anchored to a parent. Use sibling
  // positions only when there is no more specific identifier.
  function selectorFor(node) {
    const identifier = /^[a-zA-Z_][a-zA-Z0-9_-]*$/;
    const parts = [];
    for (let el = node; el && el !== document.documentElement; el = el.parentElement) {
      let part = el.localName;
      if (!identifier.test(part)) return;
      if (identifier.test(el.id) && document.querySelectorAll("#" + el.id).length === 1) {
        parts.unshift(part + "#" + el.id);
        break;
      }
      if (el === document.body) {
        parts.unshift("body");
        break;
      }
      const siblings = el.parentElement?.children;
      if (!siblings) return;
      const cls = [...el.classList].find(c => identifier.test(c) && !/^(active|selected|hover|focus|open)$/i.test(c));
      if (cls) part += "." + cls;
      let index = 0, position = 0, matches = 0;
      for (const other of siblings) {
        if (other.localName !== el.localName) continue;
        index++;
        if (other === el) position = index;
        if (!cls || other.classList.contains(cls)) matches++;
      }
      if (matches > 1 || !cls) part += ":nth-of-type(" + position + ")";
      parts.unshift(part);
    }
    const selector = parts.join(">");
    if (selector && selector.length <= 1024 && document.querySelector(selector) === node) return selector;
  }
  function describe(node, selector) {
    const label = node && (node.getAttribute("aria-label") || node.getAttribute("alt") || node.getAttribute("title") ||
      node.firstChild?.nodeValue?.trim() || node.getAttribute("role"));
    return {selector, label:(label || selector.split(">").pop()).slice(0,90)};
  }
  const hidden = rules.selectors.map(selector => describe(document.querySelector(selector), selector));
  function sync() {
    rules.apply(hidden.map(item => item.selector));
  }
  function open(reviewing) {
    const priorFocus = document.activeElement;
    const events = new AbortController();
    const { signal } = events;
    const host = document.createElement("div");
    host.popover = "manual";
    host.style.cssText = "all:initial!important;position:fixed!important;inset:0!important;display:block!important;pointer-events:auto!important;color-scheme:normal!important";
    const root = host.attachShadow({mode:"closed"});
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
      * { box-sizing:border-box; font:500 13px/1.4 system-ui,sans-serif; }
      .shield { position:fixed; inset:0; cursor:crosshair; }
      .target { position:fixed; pointer-events:none; outline:2px solid #578afa; outline-offset:-2px;
        background:#578afa20; border-radius:5px; }
      .restore { outline-color:#23b275; background:#23b27520; }
      .restore::before { content:"Restore"; position:absolute; top:0; left:0; padding:3px 8px;
        background:#126a47; color:white; border-radius:4px; font-size:12px; }
      .panel { position:fixed; bottom:16px; left:50%; transform:translateX(-50%);
        width:max-content; max-width:calc(100% - 16px); max-height:calc(100% - 32px); overflow:auto;
        color:#fafafa; background:#191919fa; border:1px solid #ffffff24; border-radius:16px;
        box-shadow:0 6px 28px #0003; padding:6px; }
      .top { bottom:auto; top:16px; }
      .bar { display:flex; align-items:center; flex-wrap:wrap; justify-content:center; gap:4px; }
      .status { padding:0 9px; }
      button { color:inherit; border:0; background:#ffffff12; padding:7px 10px; border-radius:10px; cursor:pointer; }
      button:hover { background:#ffffff23; }
      button:focus-visible { outline:2px solid #8bb1ff; outline-offset:-2px; }
      button:disabled { opacity:.45; cursor:default; }
      .done { background:white; color:#171717; }
      .done:hover { background:#ddd; }
      .list { max-height:35vh; overflow:auto; }
      .list button { display:flex; align-items:center; width:100%; gap:16px; margin-top:4px; text-align:left; }
      .list span { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:260px; }
      .list b { color:#7be7bc; }
      @media (prefers-reduced-motion:no-preference) {
        .panel { animation:enter 120ms ease-out; }
        button { transition:background-color 100ms; }
        @keyframes enter { from { opacity:0; translate:0 4px; } }
      }
    `);
    root.adoptedStyleSheets = [sheet];
    function make(tag, parent, cls, text) {
      const node = document.createElement(tag);
      node.className = cls;
      if (text) node.textContent = text;
      parent.append(node);
      return node;
    }
    const shield = make("div", root, "shield");
    const box = make("div", root, reviewing ? "target restore" : "target");
    box.hidden = true;
    const panel = make("div", root, "panel");
    panel.setAttribute("role","dialog");
    panel.setAttribute("aria-label", reviewing ? "Hidden elements" : "Hide page elements");
    const bar = make("div", panel, "bar");
    const status = make("span", bar, "status");
    status.setAttribute("role","status");
    function button(parent, label, run, cls = "") {
      const node = make("button", parent, cls, label);
      node.type = "button";
      node.addEventListener("click", run);
      return node;
    }
    const action = button(bar, reviewing ? "Restore all" : "Undo", () => {
      if (reviewing) {
        hidden.length = 0;
        save("clear");
        close();
      } else undo();
    });
    if (!reviewing) action.title = "Undo (Ctrl+Z)";
    const move = button(bar, "↑", () => {
      move.textContent = panel.classList.toggle("top") ? "↓" : "↑";
    });
    move.setAttribute("aria-label", "Move toolbar");
    const done = button(bar, "Done", close, "done");
    done.title = "Exit (Esc)";
    const list = make("div", panel, "list");
    let frame = 0, point;
    function close() {
      if (signal.aborted) return;
      events.abort();
      cancelAnimationFrame(frame);
      if (reviewing) sync();
      host.remove();
      delete window[key];
      save("done");
      if (!hidden.length) rules.dispose();
      if (priorFocus?.isConnected) priorFocus.focus({preventScroll:true});
    }
    window[key] = close;
    function restore(item) {
      const index = hidden.indexOf(item);
      if (index < 0) return;
      hidden.splice(index, 1);
      save("-" + item.selector);
      if (!reviewing) sync();
      update();
    }
    function undo() {
      if (hidden.length) restore(hidden[hidden.length - 1]);
    }
    function update() {
      box.hidden = true;
      const count = hidden.length;
      action.disabled = !count;
      status.textContent = reviewing ? (count ? "Click to restore · Esc to exit" : "No hidden elements")
        : (count ? count + " hidden · Ctrl+Z to undo" : "Click to hide · Esc to exit");
      if (!reviewing) return;
      list.replaceChildren();
      for (const item of hidden) {
        const row = button(list, "", () => restore(item));
        make("span", row, "", item.label);
        make("b", row, "", "Restore");
        row.onpointerenter = row.onfocus = () => highlight(document.querySelector(item.selector));
      }
    }
    function pick(x, y) {
      const node = document.elementsFromPoint(x, y).find(el =>
        el !== host && el !== document.body && el !== document.documentElement && el.style);
      if (!node) return;
      if (reviewing) {
        const selected = hidden.find(item => node.closest(item.selector));
        return selected && node.closest(selected.selector);
      }
      return node.closest("svg") || node;
    }
    function highlight(node) {
      box.hidden = !node;
      if (!node) return;
      const r = node.getBoundingClientRect();
      Object.assign(box.style, {left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        highlight(point && pick(point.x, point.y));
      });
    }
    shield.onpointermove = event => { point = {x:event.clientX,y:event.clientY}; schedule(); };
    shield.onpointerleave = () => { point = null; highlight(); };
    // Keep controls in a separate top layer, including over links and embedded frames.
    shield.onclick = event => {
      event.preventDefault();
      event.stopPropagation();
      const node = pick(event.clientX, event.clientY);
      if (!node) return;
      if (reviewing) {
        restore(hidden.find(item => node.matches(item.selector)));
      } else {
        const selector = selectorFor(node);
        if (!selector || hidden.length >= 256) {
          status.textContent = selector ? "Page limit reached. Restore an item first." : "Choose a smaller element";
          return;
        }
        if (hidden.some(item => item.selector === selector)) return;
        hidden.push(describe(node, selector));
        sync();
        save("+" + selector);
        update();
      }
    };
    window.addEventListener("keydown", event => {
      const escape = event.key === "Escape";
      const undoKey = !reviewing && event.ctrlKey && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "z";
      if (!escape && !undoKey && event.key !== "Tab") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (escape) close();
      else if (undoKey) undo();
      else {
        const buttons = [...panel.querySelectorAll("button:enabled")];
        const next = buttons.indexOf(root.activeElement) + (event.shiftKey ? -1 : 1);
        buttons[(next + buttons.length) % buttons.length].focus();
      }
    }, {capture:true, signal});
    window.addEventListener("resize", schedule, {signal});
    window.addEventListener("scroll", schedule, {capture:true, passive:true, signal});
    window.addEventListener("pagehide", close, {signal});
    document.addEventListener("visibilitychange", () => { if (document.hidden) close(); }, {signal});
    if (reviewing) rules.apply([]);
    update();
    document.documentElement.append(host);
    host.showPopover();
    done.focus({preventScroll:true});
  }
  open(review);
}
