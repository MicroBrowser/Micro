import { useEffect, useState } from "react";
import { readBrowsingTime, type TimeOverview } from "../browser/focus";
import { afterPaint } from "./afterPaint";

export function formatTime(ms: number) {
  const minutes = Math.floor(ms / 60_000);
  if (ms > 0 && minutes === 0) return "<1 min";
  const hours = Math.floor(minutes / 60);
  if (hours && minutes % 60 === 0) return hours+" h";
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

export function useTimeOverview(end: number | null, days: number, enabled: boolean, revision: unknown) {
  const [overview, setOverview] = useState<TimeOverview>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    let request = 0;
    const refresh = () => {
      const id = ++request;
      void readBrowsingTime(end, days).then(value => {
        if (current && id === request) {
          setOverview(value);
          setError(false);
        }
      }).catch(() => {
        if (current && id === request) setError(true);
      });
    };
    const cancel = afterPaint(() => { if (!request) refresh(); });
    const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      cancel();
      current = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [end, days, enabled, revision]);
  return { overview, error };
}
