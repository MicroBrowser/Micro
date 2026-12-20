import { shortcutURL, type SearchSite } from "./search";
import { SEARCH_URLS, type BrowserSettings } from "./types";

export function titleFor(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function resolveInput(input: string, searchEngine: BrowserSettings["searchEngine"], aliases?: BrowserSettings["searchAliases"],sites?:SearchSite[],provider?:BrowserSettings['provider']): string {
  const trimmed = input.trim();
  const match = /^@(\w+)\s+(.+)$/i.exec(trimmed);
  if (match && aliases) {
    const engine = (Object.keys(SEARCH_URLS) as (keyof typeof SEARCH_URLS)[])
      .find(id => aliases[id] === match[1].toLowerCase());
    if (engine) return SEARCH_URLS[engine] + encodeURIComponent(match[2]);
  }
  const shortcut=sites && shortcutURL(trimmed,sites);
  if(shortcut)return shortcut;
  if (/^[a-z][\w+.-]*:\/\//i.test(trimmed)) return trimmed;
  if (
    !/\s/.test(trimmed) &&
    (/^localhost(:\d+)?(\/.*)?$/i.test(trimmed) ||
      /^[^/]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(trimmed) ||
      /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/.test(trimmed))
  ) {
    return `https://${trimmed}`;
  }
  if(provider?.enabled)return provider.url.replace("{query}",encodeURIComponent(trimmed));
  return `${SEARCH_URLS[searchEngine]}${encodeURIComponent(trimmed)}`;
}
