export const paths = {
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 7 0 0 1 16 0",
  notes: "M5 4h14v17H5z M8 2v4m4-4v4m4-4v4M9 11h6M9 15h4",
  tasks: "M3 6l2 2 3-4M11 6h10M3 13l2 2 3-4M11 13h10M11 20h10",
  time: "M5 3h14M5 21h14M7 3c0 6 10 11 10 18M17 3c0 6-10 11-10 18",
  history: "M3 5v6h6M3 11a9 9 0 1 1 2 7M12 7v5l3 2",
  downloads: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  bookmarks: "M6 21V4h12v17l-6-4z",
  settings: "M4 9l2-4 4 1 2-3 4 1 1 4 4 2v4l-4 2-1 4-4 1-2-3-4 1-2-4 2-3z M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0",
  privateWindow: "M2 12h20M5 12l3-8 4 1 4-1 3 8M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-12 0h6",
};

export function ToolIcon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
