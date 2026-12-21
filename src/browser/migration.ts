import type { Bookmark } from "./types";
import type { Visit } from "./suggestions";

export function mergeBookmarks(existing: Bookmark[], incoming: Bookmark[]) {
  const result = [...existing];
  const seen = new Set(existing.map(item => URL.canParse(item.url) ? new URL(item.url).href : item.url));
  for (const item of incoming) {
    if (!URL.canParse(item.url)) continue;
    const url = new URL(item.url);
    if (!["http:", "https:"].includes(url.protocol) || url.hostname === "micro.internal" ||
        url.username || url.password || url.href.length > 2048 || seen.has(url.href)) continue;
    seen.add(url.href);
    result.push({ url: url.href, title: item.title.trim().slice(0, 256) || url.hostname });
  }
  return result;
}

export async function readBookmarks(file: File): Promise<Bookmark[]> {
  if (file.size > 16 * 1024 * 1024) throw Error("Choose a bookmarks file under 16 MB.");
  // Template contents stay inert. Only plain text and literal URLs leave the fragment.
  const template = document.createElement("template");
  template.innerHTML = await file.text();
  const links = Array.from(template.content.querySelectorAll("a[href]"));
  if (!links.length) throw Error("No bookmarks found. Choose a browser bookmarks HTML file.");
  return links.map(link => ({url: link.getAttribute("href")!, title: link.textContent ?? ""}));
}

const escapeHTML = (s:string) => s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");

export function bookmarkHTML(items: Bookmark[]) {
  return ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>', '<H1>Bookmarks</H1>', '<DL><p>',
    ...items.map(item => '<DT><A HREF="' + escapeHTML(item.url) + '">' + escapeHTML(item.title) + '</A>'),
    '</DL><p>'].join("\r\n");
}

export function historyCSV(items: Visit[]) {
  const quote = (s:string) => '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : "") + s.replace(/"/g,'""') + '"';
  return ["Last visited,Title,URL,Visits", ...items.map(item =>
    [item.time ? new Date(item.time).toISOString() : "", quote(item.title), quote(item.url), item.visits].join(",")
  )].join("\r\n");
}
