export const languageNames = {
  de:"Deutsch", en:"English", es:"Español", fr:"Français", it:"Italiano",
  "pt-BR":"Português (Brasil)", tr:"Türkçe", ru:"Русский", uk:"Українська",
  ko:"한국어", "zh-CN":"中文（中国）", "zh-TW":"中文（台灣）", ja:"日本語", am:"አማርኛ",
  ar:"العربية", hi:"हिन्दी", nl:"Nederlands", pl:"Polski",
} as const;
export type Language = keyof typeof languageNames;
export type InterfaceLanguage = Language | "system";

export function readLanguage(value: unknown): InterfaceLanguage {
  if (value==="system") return value;
  return typeof value==="string" && Object.prototype.hasOwnProperty.call(languageNames,value)
    ? value as Language : "en";
}

export function resolveLocale(language: InterfaceLanguage, system=navigator.language || "en"): Language {
  if (language !== "system") return language;
  const tag = system.toLowerCase().replace(/_/g,"-");
  const primary = tag.split("-")[0];
  if (primary==="zh") return /-(hant|tw|hk|mo)(-|$)/.test(tag) ? "zh-TW" : "zh-CN";
  if (primary==="pt") return "pt-BR";
  const locale = readLanguage(primary);
  return locale==="system" ? "en" : locale;
}

export function validHome(raw:string) {
  if (!raw.trim()) return "";
  try {
    const url=new URL(raw.trim());
    if (["http:","https:"].includes(url.protocol) && !url.username && !url.password &&
        url.hostname!=="micro.internal" && url.href.length<=2048) return url.href;
  } catch { /* Invalid addresses stay in the editor. */ }
  return null;
}
