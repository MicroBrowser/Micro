// Runs inside the destination page only while a tab crosses split zones.
(edge) => {
  const key = Symbol.for("micro.split.guide");
  let guide = window[key];
  if (!edge) {
    guide?.remove();
    delete window[key];
    return;
  }
  if (!guide?.isConnected) {
    guide = document.createElement("div");
    guide.setAttribute("aria-hidden", "true");
    guide.style.cssText = "all:initial;pointer-events:none!important;position:fixed!important;inset:0!important;z-index:2147483647!important;display:grid!important;place-items:center!important;border-radius:18px;box-sizing:border-box";
    const label = document.createElement("span");
    label.style.cssText = "pointer-events:none;padding:7px 14px;border-radius:20px;background:#22283bea;color:white;font:500 13px system-ui;box-shadow:0 3px 12px #0002";
    guide.attachShadow({mode:"open"}).append(label);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) guide.style.transition = "inset 140ms ease-out,background-color 140ms";
    document.documentElement.append(guide);
    window[key] = guide;
  }
  const sides = ["top","right","bottom","left"];
  const inset = sides.map((_,i) => sides[(i+2)%4] === edge ? "50%" : "10px");
  guide.style.setProperty("inset",inset.join(" "),"important");
  guide.style.backgroundColor = edge === "center" ? "transparent" : "rgba(115,133,250,.14)";
  guide.style.boxShadow = edge === "center" ? "none" : "inset 0 0 0 2px #8897ff";
  guide.shadowRoot.firstChild.textContent = edge === "center" ? "Move to an edge to split" : "Split "+edge;
}
