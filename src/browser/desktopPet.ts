import { PhysicalPosition } from "@tauri-apps/api/dpi";
import { currentMonitor, getCurrentWindow, Window } from "@tauri-apps/api/window";

export async function desktopBounds() {
  const win = getCurrentWindow();
  const [monitor, position, size] = await Promise.all([currentMonitor(), win.outerPosition(), win.outerSize()]);
  if (!monitor) throw new Error("No monitor for desktop pet");
  const area = monitor.workArea;
  return {
    x: position.x, y: position.y, scale: monitor.scaleFactor,
    width: size.width, height: size.height,
    left: area.position.x, top: area.position.y,
    right: area.position.x + Math.max(0, area.size.width - size.width),
    bottom: area.position.y + Math.max(0, area.size.height - size.height),
  };
}

// Check only Micro's own edge, once per trip. No desktop polling.
export async function browserEdge() {
  const main = await Window.getByLabel("main");
  if (!main || await main.isMinimized()) return null;
  const [position, size] = await Promise.all([main.outerPosition(), main.outerSize()]);
  return {left: position.x, right: position.x + size.width, top: position.y};
}

export const movePet = (x: number, y: number) =>
  getCurrentWindow().setPosition(new PhysicalPosition(Math.round(x), Math.round(y)));
export const showPet = () => getCurrentWindow().show();
export {cursorPosition as petCursor} from "@tauri-apps/api/window";
export const dismissPet = () => getCurrentWindow().close();
