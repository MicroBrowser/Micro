import type { Action } from "../../browser/shortcuts";
import { paths } from "./ToolIcon";

const icons: Record<Action, string> = {
  ...paths,
  quit:"M12 2v10M6 5a9 9 0 1 0 12 0",
  searchTabs: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6",
  lastTab: "M4 5l9 7-9 7M19 5v14",
  tab1: "M3 5h18v14H3zM3 10h18M9 5v5",
  tab2: "M3 5h18v14H3zM3 10h18M9 5v5",
  tab3: "M3 5h18v14H3zM3 10h18M9 5v5",
  tab4: "M3 5h18v14H3zM3 10h18M9 5v5",
  tab5: "M3 5h18v14H3zM3 10h18M9 5v5",
  tab6: "M3 5h18v14H3zM3 10h18M9 5v5",
  tab7: "M3 5h18v14H3zM3 10h18M9 5v5",
  tab8: "M3 5h18v14H3zM3 10h18M9 5v5",
  tab9: "M3 5h18v14H3zM3 10h18M9 5v5",

  petSearch: "M15 9a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-2 4 8 8M18 4h4m-2-2v4",
  petVoice: "M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10a7 7 0 0 0 14 0M12 17v5",
  petHistory: "M16 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 7 7M9 6v4l3 2",
  petListening: "M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4",
  capture: "M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  hideElements: "M3 3l18 18M9 5a10 10 0 0 1 13 7l-3 4M5 7l-3 5q7 11 15 6M9 9a4 4 0 0 0 6 6",
  siteStyle: "M8 3H5v6l-3 3 3 3v6h3M16 3h3v6l3 3-3 3v6h-3M14 7l-4 10",
  showHidden: "M2 12q10-15 20 0Q12 27 2 12Zm13 0a3 3 0 1 0-6 0 3 3 0 1 0 6 0",
  inspect: "M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18",
  keepAwake: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2",
  floatVideo: "M2 4h20v16H2zM12 11h7v6h-7z",
  newNote: "M18 11V3H4v18h8m-4-13h6m-6 4h3m6 2v8m-4-4h8",
  newTab: "M3 4h18v16H3zM8 12h8m-4-4v8",
  close: "M5 5l14 14M5 19 19 5",
  reopenTab: "M8 3 3 8l5 5M3 8h11a6 6 0 0 1 0 12H8",
  next: "M7 5l7 7-7 7M19 5v14",
  previous: "M17 5l-7 7 7 7M5 5v14",
  address: "M2 6h20v12H2zM6 9v6m4-3h8",
  find: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  zoomIn: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6M7 10h6m-3-3v6",
  zoomOut: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6M7 10h6",
  zoomReset: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M9 12h6",
  reload: "M21 4v6h-6M21 10a9 9 0 1 0-2 8",
  hardReload: "M21 4v6h-6M21 10a9 9 0 1 0-2 8M13 7l-4 6h6l-4 5",
  home: "M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9",
  back: "M21 12H3m7-7-7 7 7 7",
  forward: "M3 12h18m-7-7 7 7-7 7",
  bookmark: "M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z",
  copyLink: "M10 13a5 5 0 0 1 1-6l3-3a5 5 0 0 1 7 7l-3 3m-8-4-3 3a5 5 0 0 0 7 7l3-3a5 5 0 0 0 1-6",
  bookmarkBar:"M3 5h18v14H3zM3 11h18M6 8h2m3 0h2m3 0h2",
  bookmarkAll: "M3 20V6h11v14l-5.5-4zM7 3h11v10m-1 5h6m-3-3v6",
  downloadPanel: "M3 4h18v16H3zM12 7v9m-4-4 4 4 4-4",
  sidebar: "M3 4h18v16H3zM9 4v16",
  split: "M2 4h8v16H2zM14 4h8v16h-8z",
  swap: "M3 7h18l-4-4M21 17H3l4 4",
};

export default function ShortcutIcon({id}: {id: Action}) {
  return <svg aria-hidden="true" className="size-[18px] shrink-0 opacity-75" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[id]} />
  </svg>;
}
