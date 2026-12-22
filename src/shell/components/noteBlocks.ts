export const stylesByName: Record<string, [string, string]> = {
  Title: ["H₁", "Ctrl+Alt+1"], Heading: ["H₂", "Ctrl+Alt+2"], Subheading: ["H₃", "Ctrl+Alt+3"],
  Text: ["T", "Ctrl+Alt+0"],
  Checklist: ["M3 5l2 2 3-4M3 12l2 2 3-4M3 19l2 2 3-4M11 5h10M11 12h10M11 19h10", "Ctrl+Shift+L"],
  "Bulleted List": ["M4 5h1M4 12h1M4 19h1M9 5h12M9 12h12M9 19h12", "Ctrl+Shift+8"],
  "Numbered List": ["M3 4l2-1v5M3 12a2 2 0 1 1 4 0l-4 4h4M10 5h11M10 12h11M10 19h11", "Ctrl+Shift+7"],
  Quote: ["M4 6h6v7l-5 5 1-5H4zM14 6h6v7l-5 5 1-5h-2z", "Ctrl+Shift+B"],
  "Code Block": ["M8 6l-6 6 6 6m8-12 6 6-6 6", "Ctrl+Alt+C"],
  Divider: ["M3 12h18", ""],
};
export const blocks = Object.keys(stylesByName);

export function blockShortcut(event: Pick<KeyboardEvent, "ctrlKey" | "altKey" | "shiftKey" | "key" | "code">) {
  if (!event.ctrlKey || event.shiftKey === event.altKey) return;
  const key = event.code.startsWith("Digit") ? event.code.slice(5) : event.key.toUpperCase();
  const chord = "Ctrl+" + (event.altKey ? "Alt+" : "Shift+") + key;
  return blocks.find(item => stylesByName[item][1] === chord);
}
