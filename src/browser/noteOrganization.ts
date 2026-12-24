import type { NoteCatalog, NoteDetails } from "./notes";

export const statuses = ["Active", "On hold", "Completed", "Dropped"];
export const unfiled: NoteDetails = { folder: "", tags: [], status: "" };

export function children({ folders }: NoteCatalog, parent: string) {
  return Object.entries(folders)
    .filter(([, folder]) => folder.parent === parent)
    .sort(([, a], [, b]) => a.name.localeCompare(b.name));
}

export function folderPath({ folders }: NoteCatalog, id: string) {
  const path: string[] = [];
  while (id && folders[id] && path.length < 64) {
    path.unshift(folders[id].name);
    id = folders[id].parent;
  }
  return path.join(" / ");
}

export function addTags(existing: string[], input: string) {
  const tags = new Map(existing.map(tag => [tag.toLowerCase(), tag]));
  for (const value of input.split(",")) {
    const tag = value.trim().replace(/^#/, "").trim();
    if (!tag || tags.has(tag.toLowerCase())) continue;
    if (tag.length > 40) throw new Error("Keep each tag under 41 characters.");
    if (tags.size >= 32) throw new Error("A note can have up to 32 tags.");
    tags.set(tag.toLowerCase(), tag);
  }
  return [...tags.values()];
}

export function matches(entry: NoteDetails = unfiled, folder: string, status: string, tag: string) {
  return entry.folder === folder && (!status || entry.status === status) &&
    (!tag || entry.tags.some(value => value.toLowerCase() === tag));
}
