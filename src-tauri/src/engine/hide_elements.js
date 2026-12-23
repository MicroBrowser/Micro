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
  const items = rules.selectors.map(rule => {
    const move = typeof rule === "string" ? null : rule;
    const selector = move ? move.selector : rule;
    return {...describe(document.querySelector(selector), selector), move};
  });
  function sync(preview = false) {
    rules.apply(items.filter(item => !preview || item.move).map(item => item.move || item.selector));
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
      .shield { position:fixed; inset:0; cursor:crosshair; touch-action:none; }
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
    panel.setAttribute("aria-label", reviewing ? "Restore hidden or moved elements" : "Hide or move page elements");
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
        items.length = 0;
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
    const undoStack = [];
    let frame = 0, point;
    function close() {
      if (signal.aborted) return;
      endDrag(false);
      events.abort();
      cancelAnimationFrame(frame);
      if (reviewing) sync();
      host.remove();
      delete window[key];
      save("done");
      if (!items.length) rules.dispose();
      if (priorFocus?.isConnected) priorFocus.focus({preventScroll:true});
    }
    window[key] = close;
    function restore(item, previous) {
      const index = items.indexOf(item);
      if (index < 0) return;
      items.splice(index, 1);
      if (previous) {
        items.push(previous);
        save("@" + JSON.stringify(previous.move));
      } else save((item.move ? "~" : "-") + item.selector);
      sync(reviewing);
      update();
    }
    function undo() {
      if (press) return endDrag(false);
      const last = undoStack.pop();
      if (last) restore(last.item, last.previous);
      else if (items.length) restore(items[items.length - 1]);
    }
    function update() {
      box.hidden = true;
      const count = items.length;
      action.disabled = !count;
      status.textContent = reviewing ? (count ? "Click to restore · Esc to exit" : "No hidden or moved elements")
        : "Click to hide · Hold to move" + (count ? " · Ctrl+Z to undo" : " · Esc to exit");
      if (!reviewing) return;
      list.replaceChildren();
      for (const item of items) {
        const row = button(list, "", () => restore(item));
        make("span", row, "", (item.move ? "Moved · " : "Hidden · ") + item.label);
        make("b", row, "", "Restore");
        row.onpointerenter = row.onfocus = () => highlight(document.querySelector(item.selector));
      }
    }
    function pick(x, y) {
      const node = document.elementsFromPoint(x, y).find(el =>
        el !== host && el !== document.body && el !== document.documentElement && el.style);
      if (!node) return;
      if (reviewing) {
        const selected = items.find(item => !item.move && node.closest(item.selector)) || items.find(item => node.closest(item.selector));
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
    // A short tap still hides. After a hold, capture keeps the drag alive
    // across frames and over the toolbar. Only the final drop goes to Micro.
    let press, suppressClick = false;
    function startDrag() {
      const {node} = press;
      suppressClick = true;
      if (!node.isConnected) return;
      const previous = items.find(item => item.move && node.matches(item.selector));
      const selector = previous?.selector || selectorFor(node);
      if (!selector || (!previous && items.length >= 256)) {
        status.textContent = selector ? "Page limit reached. Restore an item first." : "Choose a smaller element";
        return;
      }
      const style = getComputedStyle(node);
      const inline = previous?.move.inline ?? (style.display === "inline" && style.position === "static");
      const origin = previous?.move || {selector, x:0, y:0, inline};
      const preview = new CSSStyleSheet();
      preview.replaceSync(selector + "{}");
      document.adoptedStyleSheets.push(preview);
      Object.assign(press, {previous, origin, preview, fixed:style.position === "fixed", sx:scrollX, sy:scrollY});
      shield.style.cursor = "grabbing";
      status.textContent = "Release to place · Esc to cancel";
      highlight(node);
      schedule();
    }
    function position() {
      const {origin, x, y, fixed, sx, sy} = press;
      const limit = n => Math.max(-100000, Math.min(100000, Math.round(n)));
      return {...origin,
        x:limit(origin.x + point.x - x + (fixed ? 0 : scrollX - sx)),
        y:limit(origin.y + point.y - y + (fixed ? 0 : scrollY - sy))};
    }
    function endDrag(commit) {
      if (!press) return;
      clearTimeout(press.timer);
      const {id, node, previous, preview, origin} = press;
      const drop = preview && commit && node.isConnected ? position() : null;
      press = null;
      if (shield.hasPointerCapture(id)) shield.releasePointerCapture(id);
      if (!preview) return;
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== preview);
      shield.style.cursor = "";
      box.style.translate = "";
      if (drop && (drop.x !== origin.x || drop.y !== origin.y)) {
        const item = {...describe(node, drop.selector), move:drop};
        if (previous) items.splice(items.indexOf(previous), 1);
        items.push(item);
        undoStack.push({item, previous});
        sync();
        save("@" + JSON.stringify(drop));
      }
      update();
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        if (press?.preview) {
          const move = position();
          press.preview.cssRules[0].style.cssText = rules.moveStyle(move) + ";transition:none!important";
          box.style.translate = (point.x - press.x) + "px " + (point.y - press.y) + "px";
        } else highlight(point && pick(point.x, point.y));
      });
    }
    const coords = event => ({x:event.clientX, y:event.clientY});
    shield.onpointerdown = event => {
      if (reviewing || press || !event.isPrimary || event.button !== 0) return;
      suppressClick = false;
      point = coords(event);
      const node = pick(point.x, point.y);
      if (!node) return;
      shield.setPointerCapture(event.pointerId);
      press = {node, id:event.pointerId, ...point, timer:setTimeout(startDrag, 220)};
    };
    shield.onpointermove = event => {
      if (press && event.pointerId !== press.id) return;
      point = coords(event);
      if (press && !press.preview && Math.hypot(point.x - press.x, point.y - press.y) > 5) {
        suppressClick = true;
      }
      schedule();
    };
    shield.onpointerup = event => {
      if (event.pointerId !== press?.id) return;
      point = coords(event);
      endDrag(true);
    };
    shield.onpointercancel = shield.onlostpointercapture = event => {
      if (event.pointerId === press?.id) endDrag(false);
    };
    shield.onpointerleave = () => { if (!press) { point = null; highlight(); } };
    // Keep controls in a separate top layer, including over links and embedded frames.
    shield.onclick = event => {
      event.preventDefault();
      event.stopPropagation();
      if (suppressClick) { suppressClick = false; return; }
      const node = pick(event.clientX, event.clientY);
      if (!node) return;
      if (reviewing) {
        restore(items.find(item => !item.move && node.matches(item.selector)) || items.find(item => node.matches(item.selector)));
      } else {
        const selector = selectorFor(node);
        if (!selector || items.length >= 256) {
          status.textContent = selector ? "Page limit reached. Restore an item first." : "Choose a smaller element";
          return;
        }
        if (items.some(item => !item.move && item.selector === selector)) return;
        const item = describe(node, selector);
        items.push(item);
        undoStack.push({item});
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
    if (reviewing) sync(true);
    update();
    document.documentElement.append(host);
    host.showPopover();
    done.focus({preventScroll:true});
  }
  open(review);
}
