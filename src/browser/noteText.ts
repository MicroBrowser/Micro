export function splitNote(text: string) {
  const heading = /^# ([^\r\n]*)(?:\r?\n(?:\r?\n)?|$)/.exec(text);
  return { title: heading?.[1] ?? "", body: text.slice(heading?.[0].length ?? 0) };
}

export function markdown(title: string, body: string) {
  return title ? "# " + title.replace(/[\r\n]+/g, " ") + "\n\n" + body : body;
}

export function nameOf(text: string | null) {
  if (text === null) return "Unreadable note";
  const { title, body } = splitNote(text);
  return title.trim() || body.trim().split("\n", 1)[0].slice(0, 80) || "Untitled";
}

export function section(date: number, now = new Date()) {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  const age = day(now) - day(new Date(date));
  return age <= 0 ? "Today" : age === 1 ? "Yesterday" : age < 7 ? "Previous 7 days"
    : age < 30 ? "Previous 30 days" : new Date(date).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function noteLinks(body: string) {
  return [...body.replace(/\\([\[\]])/g, "$1").matchAll(/\[\[([^\]\n]+)\]\]/g)].map(match => match[1].trim()).filter(Boolean);
}

export function snippet(text: string, query: string) {
  const body = splitNote(text).body.trim().replace(/\s+/g, " ");
  const match = body.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
  const start = Math.max(0, match - 30);
  return (start ? "…" : "") + body.slice(start, start + 145);
}
