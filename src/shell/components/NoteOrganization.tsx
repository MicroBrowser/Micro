import { useMemo, useState } from "react";
import type { NoteCatalog, NoteDetails } from "../../browser/notes";
import { addTags, folderPath, statuses, unfiled } from "../../browser/noteOrganization";

function color(tag: string) {
  let hash = 0;
  for (const ch of tag.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return "hsl(" + Math.abs(hash) % 360 + " 65% 50%)";
}

export function Labels({ entry }: { entry?: NoteDetails }) {
  if (!entry || (!entry.status && !entry.tags.length)) return null;
  return <span className="note-labels">
    {entry.status && <span className="note-state" data-status={entry.status}>{entry.status}</span>}
    {entry.tags.slice(0, 2).map(tag => <span key={tag} className="note-tag" style={{ borderColor: color(tag) }}>{tag}</span>)}
    {entry.tags.length > 2 && <small>+{entry.tags.length - 2}</small>}
  </span>;
}

export function NoteOrganization({ catalog, id, update }: {
  catalog: NoteCatalog;
  id: string;
  update: (change: (entry: NoteDetails) => NoteDetails) => Promise<boolean>;
}) {
  const [input, setInput] = useState("");
  const entry = catalog.entries[id] ?? unfiled;
  const paths = useMemo(() => Object.keys(catalog.folders)
    .map(key => ({ key, path: folderPath(catalog, key) }))
    .sort((a, b) => a.path.localeCompare(b.path)), [catalog.folders]);

  async function commit() {
    if (!input.trim()) return;
    const value = input;
    if (await update(old => ({ ...old, tags: addTags(old.tags, value) }))) {
      setInput(current => current === value ? "" : current);
    }
  }

  return <div className="note-properties">
    <select aria-label="Move note to folder" value={entry.folder}
      onChange={({ target: { value } }) => update(old => ({ ...old, folder: value }))}>
      <option value="">Notes</option>
      {paths.map(({ key, path }) => <option key={key} value={key}>{path}</option>)}
    </select>
    <label className="note-state" data-status={entry.status}>
      <select aria-label="Note status" value={entry.status}
        onChange={({ target: { value } }) => update(old => ({ ...old, status: value }))}>
        <option value="">No status</option>
        {statuses.map(status => <option key={status}>{status}</option>)}
      </select>
    </label>
    {entry.tags.map(tag => <button key={tag} className="note-tag" style={{ borderColor: color(tag) }}
      aria-label={"Remove tag " + tag} onClick={() => update(old => ({ ...old, tags: old.tags.filter(t => t !== tag) }))}>
      {tag} <span aria-hidden>×</span>
    </button>)}
    <input placeholder="Add tag" aria-label="Add tag" value={input} onChange={e => setInput(e.target.value)}
      onBlur={commit} onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter" || event.key === ",") {
          event.preventDefault();
          void commit();
        } else if (event.key === "Escape") {
          event.stopPropagation();
          setInput("");
        }
      }} />
  </div>;
}
