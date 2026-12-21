import { invoke } from "@tauri-apps/api/core";

export type Note = {
  id: string;
  text: string | null;
  modified: number;
  pinned: boolean;
  deleted: number | null;
};

export type NoteAction =
  | { kind: "list" }
  | { kind: "save"; id: string; previous: string | null; text: string }
  | { kind: "reveal"; id: string | null }
  | { kind: "pin"; id: string; pinned: boolean }
  | { kind: "trash" | "restore" | "delete"; id: string };

// Serialize writes with the next page mount so rapid tab changes never read ahead of a save.
let pending = Promise.resolve();
const draftWriters = new Set<() => Promise<boolean>>();

export function registerDraftWriter(write: () => Promise<boolean>) {
  draftWriters.add(write);
  return () => { draftWriters.delete(write); };
}

export async function flushNotes() {
  const saved = await Promise.all([...draftWriters].map(write => write()));
  if (saved.includes(false)) throw new Error("Save or resolve the open note before switching profiles.");
  await pending;
}

export function notes(action: NoteAction, expectedProfile?: string) {
  const result = pending.then(() => invoke<Note[]>("notes", { action, expectedProfile }));
  pending = result.then(() => {}, () => {});
  return result;
}
