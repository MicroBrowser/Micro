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
export function notes(action: NoteAction) {
  const result = pending.then(() => invoke<Note[]>("notes", { action }));
  pending = result.then(() => {}, () => {});
  return result;
}
