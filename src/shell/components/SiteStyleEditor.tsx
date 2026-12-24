import {Glyph as UiMark} from "./Glyph";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { siteStyle, StyleTarget } from "../../browser/api";
import { useTranslate } from "../locale";
import ShortcutIcon from "./ShortcutIcon";
import "./SiteStyleEditor.css";

export default function SiteStyleEditor({ target, edit, loading, close }: {
  target: StyleTarget; edit: typeof siteStyle; loading: boolean; close: () => void;
}) {
  const t = useTranslate();
  const [saved, setSaved] = useState<string>();
  const [draft, setDraft] = useState("");
  const [preview, setPreview] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reset, setReset] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const pending = useRef(Promise.resolve());
  const timer = useRef<number | undefined>(undefined);
  const dirty = draft !== saved;
  const disabled = saving || saved === undefined;

  useEffect(() => {
    let active = true;
    edit(target, { action:"read" }).then(css => {
      if (!active) return;
      setSaved(css);
      setDraft(css);
    }).catch(reason => { if (active) setError(String(reason)); });
    return () => {
      active = false;
      window.clearTimeout(timer.current);
      // Wait for the last preview before discarding it, including on tab switches.
      void pending.current.then(() => edit(target, {action:"cancel"})).catch(() => {});
    };
  }, [target, edit]);

  useLayoutEffect(() => {
    if (saved !== undefined) input.current?.focus({preventScroll:true});
  }, [saved]);

  useEffect(() => {
    if (disabled || loading) return;
    let active = true;
    timer.current = window.setTimeout(() => {
      pending.current = pending.current.then(async () => {
        if (!active) return;
        try {
          await edit(target, preview && !dirty ? {action:"cancel"} : {action:"preview", css:preview ? draft : ""});
        } catch (reason) {
          if (active) setError(String(reason));
        }
      });
    }, 80);
    return () => { active = false; window.clearTimeout(timer.current); };
  }, [draft, dirty, preview, disabled, loading, target, edit]);

  async function save(css: string) {
    if (disabled) return;
    window.clearTimeout(timer.current);
    setSaving(true);
    try {
      await pending.current;
      await edit(target, {action:"save", css:css.trim() ? css : ""});
      close();
    } catch (reason) {
      setError(String(reason));
      setSaving(false);
    }
  }

  return <section className="site-style" onKeyDown={event => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (!saving) close();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (dirty) void save(draft);
    }
  }}>
    <header>
      <ShortcutIcon id="siteStyle" />
      <strong>{t("Edit site style")}</strong>
      <button type="button" aria-label={t("Close")} onClick={close} disabled={saving}><UiMark name="clear"/></button>
    </header>
    <div className="style-origin" title={target.site}>{target.site}</div>
    <div className="style-options">
      <label htmlFor="site-css">CSS</label>
      <label><input type="checkbox" checked={preview} disabled={disabled}
        onChange={e => { setPreview(e.target.checked); setError(""); }} />{t("Live preview")}</label>
    </div>
    <textarea id="site-css" ref={input} value={draft} spellCheck={false} autoCapitalize="off"
      autoComplete="off" disabled={disabled} wrap="off" aria-describedby="style-help"
      placeholder={"/* " + t("Example") + " */\nbody {\n  line-height: 1.65;\n}"}
      onChange={e => { setDraft(e.target.value); setReset(false); setError(""); }} />
    <p id="style-help">{target.private ? t("Only for this private session.") : t("Applies to every page on this site.")}
      {" "}{t("Use CSS you trust. Styles can load external resources.")}</p>
    {error && <p role="alert">{error}</p>}
    <footer>
      <button type="button" disabled={!saved || saving} onClick={() => reset ? void save("") : setReset(true)}
        className={reset ? "confirm-reset" : ""}>{t(reset ? "Confirm reset" : "Reset")}</button>
      <button type="button" disabled={saving} onClick={close}>{t("Cancel")}</button>
      <button type="button" className="save-style" disabled={disabled || !dirty} title="Ctrl+S"
        onClick={() => void save(draft)}>{t("Save")}</button>
    </footer>
  </section>;
}
