import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { setDesktopPet } from "../browser/api";
import { listenPetWindow, sendDesktopPet } from "../browser/events";
import type { BrowserSettings } from "../browser/types";
import type { usePetEvents } from "./usePetEvents";

export function useDesktopPet(
  pet: BrowserSettings["pet"], loading: boolean, search:boolean, listening:boolean,
  {sleeping, event}: ReturnType<typeof usePetEvents>,
  setSettings: Dispatch<SetStateAction<BrowserSettings>>, notify: (text: string) => void,
) {
  const active = pet.enabled && pet.desktop;
  const latest = useRef({pet, loading, sleeping,search,listening});
  const connected = useRef(false);
  const previous = useRef(event);

  useEffect(() => {
    latest.current = {pet, loading, sleeping,search,listening};
    const action = previous.current !== event ? event?.action : undefined;
    previous.current = event;
    if (active && connected.current) {
      void sendDesktopPet({...latest.current, action}).catch(console.error);
    }
  }, [active, pet, loading, sleeping, event,search,listening]);

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let stop: (() => void) | undefined;
    let timeout: number | undefined;
    const dismiss = () => {
      if (!disposed) setSettings(s => ({...s, pet: {...s.pet, desktop: false}}));
    };
    const failed = (error: unknown) => {
      if (disposed) return;
      console.error(error);
      notify("Could not start desktop mode. Your pet is back in the browser.");
      dismiss();
    };
    void listenPetWindow(() => {
      if (disposed) return;
      window.clearTimeout(timeout);
      connected.current = true;
      void sendDesktopPet(latest.current).catch(failed);
    }, dismiss).then(unlisten => {
      if (disposed) return unlisten();
      stop = unlisten;
      timeout = window.setTimeout(() => failed("Desktop pet did not start"), 15000);
      return setDesktopPet(true);
    }).catch(failed);
    return () => {
      disposed = true;
      connected.current = false;
      window.clearTimeout(timeout);
      stop?.();
      if (stop) void setDesktopPet(false).catch(console.error);
    };
  }, [active, setSettings, notify]);
}
