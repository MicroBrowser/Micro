import { useLayoutEffect, useRef, useState } from "react";
import { suggestionBounds } from "../../browser/api";
import "./CloseDialog.css";

export type ClosePrompt = {
  key: "askMany" | "askLast" | "askQuit" | "askGroup";
  title: string;
  detail: string;
  action: string;
  confirm: () => Promise<void>;
};

export default function CloseDialog({ prompt, canRemember, cancel, confirm }: {
  prompt: ClosePrompt;
  canRemember: boolean;
  cancel: () => void;
  confirm: (prompt: ClosePrompt, remember: boolean) => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Cover both native page panes while the shell owns modal input.
    const cover = () => void suggestionBounds([0, 0, innerWidth, innerHeight],true).catch(console.error);
    cover();
    window.addEventListener("resize", cover);
    dialog.querySelector("button")?.focus();
    return () => {
      window.removeEventListener("resize", cover);
      dialog.close();
      void suggestionBounds(null,true).catch(console.error);
    };
  }, []);

  return <dialog ref={ref} role="alertdialog" className="close-prompt" aria-labelledby="close-title"
    aria-describedby="close-detail" onCancel={event => { event.preventDefault(); if (!busy) cancel(); }}
    onKeyDown={event => event.stopPropagation()}>
    <h2 id="close-title">{prompt.title}</h2>
    <p id="close-detail">{prompt.detail}</p>
    {canRemember && <label><input type="checkbox" disabled={busy} />Don’t ask me again</label>}
    {error && <p role="alert">{error}</p>}
    <footer>
      <button disabled={busy} onClick={async () => {
        setBusy(true);
        try { await confirm(prompt, !!ref.current?.querySelector("input")?.checked); }
        catch (reason) { setError(String(reason)); setBusy(false); }
      }}>{prompt.action}</button>
      <button disabled={busy} onClick={cancel}>Cancel</button>
    </footer>
  </dialog>;
}
