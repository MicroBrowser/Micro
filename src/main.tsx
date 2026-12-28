import React from "react";
import { prepareBrowserState } from "./browser/events";
import { loadShellProfile, onShellProfileChanged, setShellProfile, type ShellProfile } from "./browser/profiles";
import ReactDOM from "react-dom/client";
import "./App.css";

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);

async function start() {
  if (location.hash === "#desktop-pet") {
    const {default: DesktopPet} = await import("./shell/components/DesktopPet");
    root.render(<DesktopPet/>);
    return;
  }
  if (location.hash === "#player") {
    const {default: Player} = await import("./shell/components/Player");
    root.render(<Player/>);
    return;
  }
  // Desktop pets and the player do not need the browser shell.
  const {default: App} = await import("./shell/App");
  function render(profile?: ShellProfile | null, browser = profile?.browser) {
    root.render(<React.StrictMode><App key={profile?.id ?? "default"} initialView={browser ? {browser, icons:profile?.icons ?? {}} : undefined}/></React.StrictMode>);
  }
  if (!("__TAURI_INTERNALS__" in window)) {
    render();
    return;
  }
  let switched = false;
  const [, profile, browser] = await Promise.all([
    onShellProfileChanged(next => {
      switched = true;
      setShellProfile(next);
      render(next);
    }),
    loadShellProfile(),
    prepareBrowserState().catch(error => {
      // The mounted shell can retry with its normal event subscription.
      console.error("Could not read initial tabs", error);
    }),
  ]);
  if (switched) return;
  if (profile) await setShellProfile(profile);
  if (!switched) render(profile, browser || undefined);
}

void start().catch(error => {
  console.error("Could not read profile settings", error);
  root.render(<main role="alert">Micro couldnâ€™t load this profile. Close and reopen the browser to try again.</main>);
});
