import { useLayoutEffect, useState } from "react";
import { useToolRect } from "./useToolRect";

type Props = { site: string; close: () => void; clear: (site: string) => Promise<void> };

export default function ClearSiteDialog({ site, close, clear }: Props) {
  const ref = useToolRect<HTMLDialogElement>(true, true, site);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, [ref]);
  async function confirm() {
    setBusy(true);
    try {
      await clear(site);
      close();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  return <dialog ref={ref} aria-labelledby="clear-site-title" aria-describedby="clear-site-detail"
    onCancel={event => {event.preventDefault(); if (!busy) close();}}
    className="m-auto w-96 max-w-[92vw] rounded-2xl bg-white p-5 text-sm text-zinc-900 shadow-xl dark:bg-zinc-800 dark:text-zinc-100">
    <h2 id="clear-site-title" className="break-all text-base font-semibold">Clear data for {site}?</h2>
    <p id="clear-site-detail" className="mt-2 opacity-75">Removing cookies and local data may sign you out of this site. Your browsing history will stay.</p>
    {failed && <p role="alert" className="mt-2">Could not clear all site data. Try again.</p>}
    <div className="mt-5 flex justify-end gap-2">
      <button disabled={busy} onClick={close} className="rounded-lg px-3 py-1.5 hover:bg-zinc-500/15">Cancel</button>
      <button disabled={busy} onClick={confirm} className="rounded-lg bg-red-700 px-3 py-1.5 text-white hover:bg-red-800 disabled:opacity-60">{busy ? "Clearing..." : "Clear data"}</button>
    </div>
  </dialog>;
}
