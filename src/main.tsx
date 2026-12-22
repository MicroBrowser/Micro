import React from "react";
import { loadShellProfile, onShellProfileChanged, setShellProfile, type ShellProfile } from "./browser/profiles";
import ReactDOM from "react-dom/client";
import Player from "./shell/components/Player";
import App from "./shell/App";
import "./App.css";

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);

function render(profile?: ShellProfile | null) {
  root.render(<React.StrictMode><App key={profile?.id ?? "default"} initialView={profile?.browser && profile.icons ? {browser:profile.browser,icons:profile.icons} : undefined}/></React.StrictMode>);
}

async function start() {
  if (location.hash === "#player") {
    root.render(<Player/>);
    return;
  }
  if (!("__TAURI_INTERNALS__" in window)) {
    render();
    return;
  }
  await onShellProfileChanged(profile => {
    setShellProfile(profile);
    render(profile);
  });
  const profile = await loadShellProfile();
  if (profile) await setShellProfile(profile);
  render(profile);
}

void start().catch(error => {
  console.error("Could not read profile settings", error);
  root.render(<main role="alert">Micro couldn’t load this profile. Close and reopen the browser to try again.</main>);
});
