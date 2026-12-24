// Sample the page once after it has had a chance to use its own dark palette.
(() => {
  const root = document.documentElement;
  if (!root || !document.body || matchMedia("(forced-colors: active)").matches) return false;
  const style = getComputedStyle(root);
  if (style.colorScheme.includes("dark") || root.classList.contains("dark") ||
      root.dataset.theme === "dark" || root.dataset.colorMode === "dark") return false;

  // A site-managed light choice should also survive a reload.
  if (style.colorScheme === "only light" || style.colorScheme === "light only" ||
      (style.colorScheme === "light" && (root.classList.contains("light") ||
        root.dataset.theme === "light" || root.dataset.colorMode === "light"))) return false;

  for (const layer of [getComputedStyle(document.body), style]) {
    const color = layer.backgroundColor;
    if (!color.startsWith("rgb")) return false;
    const [r, g, b, a = 1] = color.match(/[\d.]+/g).map(Number);
    if (a < 0.5) continue;
    return 0.213 * r + 0.715 * g + 0.072 * b > 150;
  }
  // A transparent document normally paints onto the browser's white canvas.
  return true;
})()
