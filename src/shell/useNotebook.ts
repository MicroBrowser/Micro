import { useEffect, useRef, useState } from "react";
import { notes as requestNotes, registerDraftWriter, type Note, type NoteAction } from "../browser/notes";
import { markdown, splitNote } from "../browser/noteText";

type Draft = { id: string; previous: string | null; title: string; body: string };
import { shellStorage, shellStorageKey } from "../browser/profiles";

const draftKey = "micro-note-draft-v1";
const blank = (title = "", body = ""): Draft => ({ id: crypto.randomUUID(), previous: null, title, body });

export function useNotebook() {
  const owner = useRef(shellStorage()?.id).current;
  const recovery = shellStorageKey(draftKey, owner);
  const selection = shellStorageKey("micro-note-selection", owner);
  const notes = (action: NoteAction) => requestNotes(action, owner);
  const [items, setItems] = useState<Note[]>([]);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<Draft>();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [conflict, setConflict] = useState<Note>();
  const [saving, setSaving] = useState(false);
  const current = useRef<Draft | undefined>(undefined);
  const timer = useRef<number>(0);
  const running = useRef<Promise<boolean> | undefined>(undefined);
  const mounted = useRef(true);
  const generation = useRef(0);

  function replace(value?: Draft) {
    current.current = value;
    setDraft(value);
    setVersion(v => v + 1);
    setConflict(undefined);
    setError("");
  }

  function keep(value: Draft) {
    current.current = value;
    setDraft(value);
    try { localStorage.setItem(recovery, JSON.stringify(value)); }
    catch { setError("Draft backup unavailable. Save before leaving Notes."); }
  }

  function change(patch: Partial<Pick<Draft, "title" | "body">>) {
    if (!current.current) return;
    keep({ ...current.current, ...patch });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 450);
  }

  function merge(note: Note) {
    setItems(old => [note, ...old.filter(item => item.id !== note.id)]);
  }

  async function write(): Promise<boolean> {
    while (current.current) {
      const source = current.current;
      const { id, previous } = source;
      const text = markdown(source.title, source.body);
      if (text === previous || (previous === null && !source.title.trim() && !source.body.trim())) {
        if (mounted.current) localStorage.removeItem(recovery);
        return true;
      }
      try {
        const [saved] = await notes({ kind: "save", id, previous, text });
        merge(saved);
        setError("");
        if (current.current?.id !== id) return true;
        const next = { ...current.current, previous: text };
        if (current.current === source) {
          current.current = next;
          setDraft(next);
          if (mounted.current) localStorage.removeItem(recovery);
          return true;
        }
        keep(next);
      } catch (reason) {
        if (String(reason) === "conflict") {
          const other = (await notes({ kind: "list" })).find(item => item.id === id);
          if (other && !other.deleted && other.text !== null) {
            setConflict(other);
            return false;
          }
        }
        setError("Could not save. " + String(reason));
        return false;
      }
    }
    return true;
  }

  function flush(): Promise<boolean> {
    clearTimeout(timer.current);
    if (running.current) return running.current;
    const lag = window.setTimeout(() => setSaving(true), 500);
    running.current = write().catch(reason => { setError(String(reason)); return false; }).finally(() => {
      running.current = undefined;
      clearTimeout(lag);
      setSaving(false);
    });
    return running.current;
  }

  async function load() {
    const token = ++generation.current;
    try {
      const rows = await notes({ kind: "list" });
      if (!mounted.current || token !== generation.current) return;
      setItems(rows);
      setError("");
      const raw = localStorage.getItem(recovery);
      if (raw && !current.current) {
        const saved = JSON.parse(raw) as Draft;
        const disk = rows.find(item => item.id === saved.id);
        if (disk?.text === markdown(saved.title, saved.body)) localStorage.removeItem(recovery);
        else {
          if (disk?.deleted || (!disk && saved.previous !== null)) Object.assign(saved, { id: crypto.randomUUID(), previous: null });
          replace(saved);
          void flush();
        }
      }
      const last = rows.find(row => !row.deleted && row.id === sessionStorage.getItem(selection));
      if (last && !current.current) replace({ id: last.id, previous: last.text, ...splitNote(last.text ?? "") });
      setReady(true);
    } catch (reason) { setError(String(reason)); }
  }

  useEffect(() => {
    mounted.current = true;
    void load();
    const commit = () => { if (current.current) void flush(); };
    const unregister = registerDraftWriter(flush);
    window.addEventListener("blur", commit);
    document.addEventListener("visibilitychange", commit);
    return () => {
      unregister();
      mounted.current = false;
      window.removeEventListener("blur", commit);
      document.removeEventListener("visibilitychange", commit);
      commit();
    };
  }, []);

  async function open(note?: Note) {
    if (note && note.id === current.current?.id) return;
    if (!await flush()) return;
    replace(note && { id: note.id, previous: note.text, ...splitNote(note.text ?? "") });
  }

  async function create(title = "", body = "") {
    if (!await flush()) return;
    const next = blank(title, body);
    replace(next);
    if (title || body) { keep(next); await flush(); }
  }

  async function act(action: NoteAction) {
    if (!await flush()) return false;
    try {
      const [note] = await notes(action);
      if (note) merge(note);
      if (action.kind === "delete") setItems(old => old.filter(item => item.id !== action.id));
      if (["delete", "trash", "restore"].includes(action.kind) && "id" in action && action.id === current.current?.id) replace();
      return true;
    } catch (reason) { setError(String(reason)); return false; }
  }

  function resolve(mine: boolean) {
    if (!conflict || !draft) return;
    if (mine) {
      keep({ ...draft, previous: conflict.text });
      setConflict(undefined);
      void flush();
    } else {
      localStorage.removeItem(recovery);
      merge(conflict);
      replace({ id: conflict.id, previous: conflict.text, ...splitNote(conflict.text ?? "") });
    }
  }

  return { items, draft, version, error, ready, saving, conflict, resolve, act, create, open, change, flush, load };
}
