import {icons} from "./Glyph";
export const paths = {
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 7 0 0 1 16 0",
  notes: icons.notes,
  tasks: icons.tasks,
  time: icons.clock,
  history: "M3 5v6h6M3 11a9 9 0 1 1 2 7M12 7v5l3 2",
  downloads: icons.download,
  bookmarks: icons.bookmark,
  settings: "M4 9l2-4 4 1 2-3 4 1 1 4 4 2v4l-4 2-1 4-4 1-2-3-4 1-2-4 2-3z M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0",
  privateWindow: "M2 12h20M5 12l3-8 4 1 4-1 3 8M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-12 0h6",
};

export function ToolIcon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
