window.addEventListener("keydown", function(event) {
  if (!event.isTrusted || event.isComposing || event.getModifierState("AltGraph")) return;
  const key = event.key === "=" ? "+" : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  const chord = [event.ctrlKey || event.metaKey ? "Ctrl" : "", event.altKey ? "Alt" : "",
    event.shiftKey && key!=="+" ? "Shift" : "", key].filter(Boolean).join("+");
  const bindings = window.__microBindings || {};
  let action = bindings[chord];
  if (chord === "/" && !event.target.isContentEditable && !event.target.closest?.("input,textarea,select")) action = "address";
  if (!action) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.repeat && !["next","previous","zoomIn","zoomOut"].includes(action)) return;
  send(action);
}, true);
