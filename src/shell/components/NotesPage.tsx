import {Glyph as UiMark} from "./Glyph";
import { shellStorageKey } from "../../browser/profiles";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Note } from "../../browser/notes";
import { markdown, nameOf, noteLinks, section, snippet } from "../../browser/noteText";
import { useNotebook } from "../useNotebook";
import { SearchIcon } from "./Icons";
import NoteEditor, { type NoteEditorHandle } from "./NoteEditor";
import { children, matches, statuses } from "../../browser/noteOrganization";
import { Labels, NoteOrganization } from "./NoteOrganization";
import "./NotesPage.css";

type Props = {
  mode?: "side" | "right" | "preview" | "full";
  setMode?: (mode: "side" | "right" | "preview" | "full") => void;
  canDock?: boolean;
  requestNew: boolean;
  consumed: () => void;
  shortcut: string;
  source: { title: string; url: string } | null;
  openLink: (url: string) => void;
  close: () => void;
};

const paths = {
  enter: "m10 6 6 6-6 6",
  addFolder: "M3 18V5h7l2 3h9v11H3ZM12 10v7M8.5 13.5h7",
  pencil: "M13 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M17 3l4 4M9 15l1-5L18 2l4 4-8 8z",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  back: "M4 12h16M11 5l-7 7 7 7",
  close: "M6 6l12 12M6 18 18 6",
  pin: "M14 3l7 7-3 1-4 5v4L4 10h4l5-4zM9 15l-6 6",
  folder: "M3 18V5h7l2 3h9v11H3Z",
  right: "M3 4h18v16H3zM14 4v16",
  side: "M3 4h18v16H3zM10 4v16",
  full: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6",
  preview: "M9 19H3V4h18v6M12 13h10v8H12z",
  down: "m7 10 5 5 5-5",
  check: "m5 12 4 4 10-10",
};

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="17" height="17" fill="none" viewBox="0 0 24 24" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.65"><path d={paths[name]} /></svg>;
}

function highlight(value: string, query: string) {
  const i = value.toLowerCase().indexOf(query.toLowerCase());
  if (!query || i < 0) return value;
  return <>{value.slice(0, i)}<mark>{value.slice(i, i + query.length)}</mark>{value.slice(i + query.length)}</>;
}

export default function NotesPage({ source, close, openLink, mode, setMode, canDock, requestNew, consumed, shortcut }: Props) {
  const book = useNotebook();
  const { draft, items, ready, saving, error, conflict, version } = book;
  const [deleted, setDeleted] = useState(false);
  const [search, setSearch] = useState("");
  const [undo, setUndo] = useState<Note>();
  const [message, setMessage] = useState("");
  const [purge, setPurge] = useState<Note>();
  const confirm = useRef<HTMLDialogElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const editor = useRef<NoteEditorHandle>(null);
  useEffect(() => {
    if (ready && draft && !deleted) sessionStorage.setItem(shellStorageKey("micro-note-selection"), draft.id);
    if (ready && !draft) sessionStorage.removeItem(shellStorageKey("micro-note-selection"));
  }, [ready, draft?.id, deleted]);
  const selected = items.find(item => item.id === draft?.id);
  const trash = useMemo(() => items.filter(item => !!item.deleted), [items]);
  const active = useMemo(() => items.filter(item => !item.deleted), [items]);
  const { catalog } = book;
  const [folder, setFolder] = useState("");
  const [status, setStatus] = useState("");
  const [tag, setTag] = useState("");
  const [form, setForm] = useState<"create" | "rename">();
  const [name, setName] = useState("");
  const here = catalog.folders[folder];
  const nested = useMemo(() => children(catalog, folder), [catalog, folder]);
  const tags = useMemo(() => {
    const found = new Map<string, string>();
    for (const note of active) {
      const entry = catalog.entries[note.id];
      if (entry?.folder === folder) for (const value of entry.tags) found.set(value.toLowerCase(), value);
    }
    return [...found].sort(([, a], [, b]) => a.localeCompare(b));
  }, [active, catalog, folder]);
  const selectedFolder = draft && catalog.entries[draft.id]?.folder || "";
  useEffect(() => {
    if (draft && !deleted && folder !== selectedFolder) navigate(selectedFolder);
  }, [draft?.id, selectedFolder, deleted]);

  function navigate(id: string) {
    setFolder(id);
    setSearch("");
    setTag("");
    setStatus("");
    setForm(undefined);
  }
  async function enter(id: string) {
    if (!await book.flush()) return;
    await book.open();
    navigate(id);
  }
  async function saveFolder() {
    const label = name.trim();
    if (!label) return;
    const parent = form === "rename" ? here.parent : folder;
    const id = form === "rename" ? folder : crypto.randomUUID();
    if (children(catalog, parent).some(([key, f]) => key !== id && f.name.toLowerCase() === label.toLowerCase())) {
      setMessage("A folder with this name already exists here.");
      return;
    }
    if (await book.organize(data => ({ ...data, folders: { ...data.folders, [id]: { name: label, parent } } }))) {
      navigate(folder);
    }
  }
  const empty = here && !nested.length && !draft && !items.some(n => catalog.entries[n.id]?.folder === folder);
  async function removeFolder() {
    if (!empty) return;
    if (await book.organize(data => {
      const folders = { ...data.folders };
      delete folders[folder];
      const entries = Object.fromEntries(Object.entries(data.entries).filter(([, entry]) => entry.folder !== folder));
      return { ...data, folders, entries };
    })) navigate(here.parent);
  }
  const query = search.trim();
  const filtered = !deleted && (tag || status);
  const { groups, visible } = useMemo(() => {
    const groups = new Map<string, Note[]>();
    const visible = (deleted ? trash : active)
      .filter(item => deleted || matches(catalog.entries[item.id], folder, status, tag))
      .filter(item => !query || item.text?.toLowerCase().includes(query.toLowerCase()))
      .sort((a,b) => Number(!deleted && b.pinned) - Number(!deleted && a.pinned) ||
        (b.deleted ?? b.modified) - (a.deleted ?? a.modified));
    for (const item of visible) {
      const key = query ? "Results" : item.pinned && !deleted ? "Pinned" : section(item.deleted ?? item.modified);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(item);
    }

    return { groups, visible };
  }, [deleted, trash, active, query, catalog, folder, tag, status]);
  const editable = !deleted && selected?.text !== null;
  const content = draft ? markdown(draft.title, draft.body) : "";
  const names = useMemo(() => active.filter(note => note.id !== draft?.id && note.text !== null), [active, draft?.id]);
  const backlinks = useMemo(() => draft?.title ? names.filter(note => noteLinks(note.text!).some(name => name.toLowerCase() === draft.title.trim().toLowerCase())) : [], [names, draft?.title]);
  const links = [...new Set(noteLinks(draft?.body ?? ""))];
  useEffect(() => {
    if (!selected) title.current?.focus();
  }, [version]);
  useEffect(() => {
    if (!message && !undo) return;
    const timer = window.setTimeout(() => { setMessage(""); setUndo(undefined); }, 6000);
    return () => clearTimeout(timer);
  }, [message, undo]);

  async function create(name = "", body = "") {
    if (!ready || !await book.flush()) return;
    setDeleted(false);
    navigate(folder);
    await book.create(name, body, folder);
  }
  useEffect(() => {
    if (ready && requestNew) {
      consumed();
      void create();
    }
  }, [ready, requestNew]);

  async function switchList() {
    if (!await book.flush()) return;
    await book.open();
    setSearch("");
    navigate(folder);
    setDeleted(!deleted);
  }
  async function move(note: Note) {
    if (await book.act({ kind: note.deleted ? "restore" : "trash", id: note.id })) {
      setUndo(note.deleted ? undefined : note);
      setMessage(note.deleted ? "Note restored" : "Moved to Recently Deleted");
    }
  }
  function actions(note: Note) {
    return <details className="note-actions" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
    }} onKeyDown={event => { if (event.key === "Escape") event.currentTarget.open = false; }}>
      <summary aria-label={`Actions for ${nameOf(note.text)}`} title="Note actions">•••</summary>
      <div className="note-popup" onClick={event => { event.currentTarget.closest("details")!.open = false; }}>
        {!note.deleted && <button onClick={() => book.act({ kind: "pin", id: note.id, pinned: !note.pinned })}>{note.pinned ? "Unpin" : "Pin"}</button>}
        {note.text !== null && <button onClick={async () => {
          try {
            await navigator.clipboard.writeText(note.id === draft?.id ? content : note.text!);
            setMessage("Markdown copied");
          } catch { setMessage("Could not copy Markdown"); }
        }}>Copy as Markdown</button>}
        <button onClick={() => book.act({ kind: "reveal", id: note.id })}>Show in File Explorer</button>
        <button className={note.deleted ? "" : "danger"} onClick={() => move(note)}>{note.deleted ? "Restore" : "Delete"}</button>
        {note.deleted && <button className="danger" onClick={() => { setPurge(note); confirm.current?.showModal(); }}>Delete permanently</button>}
      </div>
    </details>;
  }
  const viewOptions = [
    ["side", "Left panel"],
    ["right", "Right panel"],
    ["full", "Full view"],
    ["preview", "Floating preview"],
  ] as const;
  const currentView = viewOptions.find(([key]) => key === mode);
  const views = setMode && currentView && (
    <details className="note-views" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
    }} onKeyDown={event => {
      if (event.key !== "Escape" || !event.currentTarget.open) return;
      event.stopPropagation();
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }}>
      <summary aria-label={`Notes view: ${currentView[1]}`} title="Change Notes view">
        <Icon name={currentView[0]} /><Icon name="down" />
      </summary>
      <div className="note-popup" role="group" aria-label="Notes view">
        {viewOptions.map(([key, label]) => (
          <button key={key} type="button" disabled={(key === "side" || key === "right") && !canDock} aria-pressed={key === mode}
            onClick={event => {
              const menu = event.currentTarget.closest("details")!;
              menu.open = false;
              menu.querySelector("summary")?.focus();
              setMode(key);
            }}>
            <Icon name={key} /><span>{label}</span>{key === mode && <Icon name="check" />}
          </button>
        ))}
      </div>
    </details>
  );
  const newButton = <button aria-label="New note" title={`New note (${shortcut})`} disabled={!ready} onClick={() => create()}><Icon name="pencil" /></button>;
  return <div className="notes-page" tabIndex={-1} data-selected={!!draft || undefined} onKeyDown={event => {
    if (event.nativeEvent.isComposing || event.defaultPrevented) return;
    const key = event.key.toLowerCase();
    const editing = (event.target as HTMLElement).closest("input,textarea,select,[contenteditable]");
    if (event.ctrlKey && key === "s") { event.preventDefault(); void book.flush(); }
    if (key === "n" && (!editing && !event.ctrlKey && !event.altKey)) {
      event.preventDefault(); void create();
    }
    if (key === "/" && !editing) { event.preventDefault(); searchBox.current?.focus(); }
    if (key === "backspace" && event.ctrlKey && !editing && selected && !deleted) { event.preventDefault(); void move(selected); }
  }}>
    <div className="notes-layout">
      <aside className="notes-list">
        <header>
          {deleted && <button aria-label="Back to Notes" onClick={switchList}><Icon name="back" /></button>}
          {!deleted && here && <button aria-label={"Back to " + (catalog.folders[here.parent]?.name ?? "Notes")} onClick={() => enter(here.parent)}><Icon name="back" /></button>}
          <div className="grow min-w-0"><h1 className="truncate" title={here?.name}>{deleted ? "Recently Deleted" : here?.name ?? "Notes"}</h1><small>{visible.length} {visible.length === 1 ? "note" : "notes"}</small></div>
          {views}
          {!deleted && active.length > 0 && newButton}
          <button aria-label="Close Notes" onClick={async () => { if (await book.flush()) close(); }}><Icon name="close" /></button>
        </header>
        <label className="note-search"><SearchIcon className="size-4 opacity-60" />
          <input ref={searchBox} type="search" placeholder="Search notes" aria-label="Search notes" value={search} onChange={e => setSearch(e.target.value)} />
        </label>
        {!deleted && ready && <div className="note-filters">
          <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {statuses.map(value => <option key={value}>{value}</option>)}
          </select>
          {(tags.length > 0 || tag) && <select aria-label="Filter by tag" value={tag} onChange={e => setTag(e.target.value)}>
            <option value="">All tags</option>
            {tag && !tags.some(([key]) => key === tag) && <option value={tag}>{tag}</option>}
            {tags.map(([key, value]) => <option key={key} value={key}>{value}</option>)}
          </select>}
          <button aria-label="New folder" title="New folder" onClick={() => { setName(""); setForm("create"); }}><Icon name="addFolder" /></button>
        </div>}
        {deleted && <p className="note-hint">Notes here are permanently deleted after 30 days.</p>}
        {!deleted && form && <form className="note-folder-form" onSubmit={event => { event.preventDefault(); void saveFolder(); }}>
            <input autoFocus placeholder="Folder name" aria-label="Folder name" value={name} maxLength={80}
              onChange={e => setName(e.target.value)} onKeyDown={e => {
                if (e.key === "Escape") { e.stopPropagation(); setForm(undefined); }
              }} />
            <button aria-label="Save folder" disabled={!name.trim()}><Icon name="check" /></button>
            <button type="button" aria-label="Cancel" onClick={() => setForm(undefined)}><Icon name="close" /></button>
          </form>}
        <div className="note-rows">
          {!deleted && !query && !filtered && nested.map(([key, child]) =>
            <button key={key} className="note-folder" onClick={() => enter(key)}>
              <Icon name="folder" /><span>{child.name}</span><Icon name="enter" />
            </button>)}
          {ready && !visible.length && <div className="note-blank">
            <strong>{query || filtered ? "No notes match" : deleted ? "Nothing recently deleted" : "No notes yet"}</strong>
            <p>{query || filtered ? "Try another search or clear the filters." : deleted ? "Deleted notes can be restored here." : "Keep a thought, a plan, or a link from the page."}</p>
            {(query || filtered) && <button onClick={() => navigate(folder)}>Clear filters</button>}
            {!query && !filtered && !deleted && <button className="note-primary" onClick={() => create()}><Icon name="pencil" />New note</button>}
          </div>}
          {[...groups].map(([group, rows]) => <section key={group}><h2>{group}</h2>
            {rows.map(note => <div className="note-row" key={note.id} data-current={note.id === draft?.id || undefined}>
              <button className="note-select" onClick={() => book.open(note)}>
                <strong>{highlight(nameOf(note.text), query)}</strong>
                <span><time>{new Date(note.deleted ?? note.modified).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time>
                  {highlight(snippet(note.text ?? "", query), query)}</span>
                <Labels entry={catalog.entries[note.id]} />
              </button>
              {actions(note)}
            </div>)}
          </section>)}
        </div>
        <footer>
          {!deleted && here && <div className="note-manage">
            <button onClick={() => { setName(here.name); setForm("rename"); }}>Rename folder</button>
            {empty && <button className="danger" onClick={removeFolder}>Delete folder</button>}
          </div>}
          {!deleted && source && <button onClick={() => create(source.title, "<" + source.url + ">")}><Icon name="pencil" />New note from page</button>}
          <button onClick={() => book.act({ kind: "reveal", id: null })}><Icon name="folder" />Show local files</button>
          {!deleted && <button onClick={switchList}><Icon name="trash" />Recently Deleted<small className="ml-auto">{trash.length || ""}</small></button>}
        </footer>
      </aside>
      <section className="notes-stage">
        {!draft ? <div className="note-blank">
          <Icon name={deleted ? "trash" : "pencil"} />
          <h2>{deleted ? "Choose a note to restore" : "Choose a note, or start a new one"}</h2>
          <p>Micro saves Markdown files on this device and never uploads your notes.</p>
          {!deleted && active.length > 0 && <button disabled={!ready} className="note-primary" onClick={() => create()}>New note <kbd>{shortcut}</kbd></button>}
        </div> : <>
          <header>
            <button aria-label="Back to list" onClick={() => book.open()}><Icon name="back" /></button>
            <small className="note-edited" role="status">{saving ? "Saving…" : selected ? "Edited " + new Date(selected.modified).toLocaleString() : "New note"}</small>
            <div className="flex gap-1">
              <div className="notes-compact-actions">{views}</div>
              {selected && !deleted && <button aria-label={selected.pinned ? "Unpin" : "Pin"} aria-pressed={selected.pinned}
                onClick={() => book.act({ kind: "pin", id: selected.id, pinned: !selected.pinned })}><Icon name="pin" /></button>}
              {selected && actions(selected)}
              <button className="note-compact-close" aria-label="Close Notes editor" onClick={async () => { if (await book.flush()) close(); }}><Icon name="close" /></button>
            </div>
          </header>
          <div className="note-scroll" key={version}>
            {selected?.text === null ? <div className="note-blank"><h2>This note cannot be edited here</h2><p>Open it from the Notes folder to check its size or encoding.</p></div> :
            <article>
              {deleted && selected && <button className="note-primary" onClick={() => move(selected)}>Restore note</button>}
              <input ref={title} aria-label="Note title" className="note-title" placeholder="Title" readOnly={!editable}
                value={draft.title} onChange={e => book.change({ title: e.target.value })}
                onKeyDown={event => {
                  if (!editable || event.key !== "Enter" || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  editor.current?.focusStart();
                }} />
              {editable && <NoteOrganization catalog={catalog} id={draft.id} update={change => book.describe(draft.id, change)} />}
              <NoteEditor ref={editor} body={draft.body} readOnly={!editable} names={names.map(n => nameOf(n.text))}
                openLink={openLink} onChange={body => book.change({ body })} />
              {!deleted && (links.length > 0 || backlinks.length > 0) && <div className="note-connections">
                {links.length > 0 && <h3>Links</h3>}
                {links.map(key => {
                  const target = names.find(n => nameOf(n.text).toLowerCase() === key.toLowerCase());
                  return <button key={key} onClick={() => target ? book.open(target) : create(key)}>{target ? nameOf(target.text) : "Create “" + key + "”"}</button>;
                })}
                {backlinks.length > 0 && <h3>Linked from</h3>}
                {backlinks.map(n => <button key={n.id} onClick={() => book.open(n)}>{nameOf(n.text)}</button>)}
              </div>}
            </article>}
          </div>
        </>}
      </section>
    </div>
    <dialog ref={confirm} className="note-dialog">
      <h2>Delete “{nameOf(purge?.text ?? "")}” permanently?</h2><p>This cannot be undone.</p>
      <button onClick={() => confirm.current?.close()}>Cancel</button>
      <button className="danger" onClick={async () => {
        if (purge && await book.act({ kind: "delete", id: purge.id })) confirm.current?.close();
      }}>Delete permanently</button>
    </dialog>
    {(message || error || conflict) && <div className="note-notice" role="status">
      {conflict ? <>This note changed in another app.
        <button onClick={() => book.resolve(true)}>Keep mine</button><button onClick={() => book.resolve(false)}>Use other version</button></>
        : error ? <>{error}<button onClick={() => ready ? book.flush() : book.load()}>Try again</button></>
        : <>{message}{undo && <button onClick={() => move({ ...undo, deleted: Date.now() })}>Undo</button>}
          <button aria-label="Dismiss" onClick={() => { setMessage(""); setUndo(undefined); }}><UiMark name="clear"/></button></>}
    </div>}
  </div>;
}
