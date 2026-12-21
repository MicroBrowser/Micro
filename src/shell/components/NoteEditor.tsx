import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Markdown } from "@tiptap/markdown";
import { useEffect, useRef, useState } from "react";
import { taskLink } from "../../browser/tasks";

import { blocks, stylesByName, blockShortcut } from "./noteBlocks";

function BlockOption({ name }: { name: string }) {
  const [icon, shortcut] = stylesByName[name];
  return <>
    <span className="note-style-icon" aria-hidden="true">{icon.startsWith("M")
      ? <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
      : icon}</span>
    <span>{name}</span>{shortcut && <kbd>{shortcut}</kbd>}
  </>;
}
const marks = [["Bold", "B"], ["Italic", "I"], ["Strikethrough", "S"], ["Code", "<>"], ["Link", "↗"]];
function format(editor: Editor, style: string) {
  const cmd = editor.chain().focus();
  switch (style) {
    case "Bold": return cmd.toggleBold().run();
    case "Italic": return cmd.toggleItalic().run();
    case "Strikethrough": return cmd.toggleStrike().run();
    case "Code": return cmd.toggleCode().run();
    case "Title": return cmd.toggleHeading({ level: 1 }).run();
    case "Heading": return cmd.toggleHeading({ level: 2 }).run();
    case "Subheading": return cmd.toggleHeading({ level: 3 }).run();
    case "Checklist": return cmd.toggleTaskList().run();
    case "Bulleted List": return cmd.toggleBulletList().run();
    case "Numbered List": return cmd.toggleOrderedList().run();
    case "Quote": return cmd.toggleBlockquote().run();
    case "Code Block": return cmd.toggleCodeBlock().run();
    case "Divider": return cmd.setHorizontalRule().run();
    default: return cmd.clearNodes().run();
  }
}

type Props = {
  body: string; readOnly: boolean; names: string[]; onChange: (body: string) => void;
  openLink: (url: string) => void;
};

export default function NoteEditor(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  live.current = props;
  const [editor, setEditor] = useState<Editor>();
  const [link, setLink] = useState<string>();
  const [styles, setStyles] = useState(false);
  const [hint, setHint] = useState<{ from: number; type: string; query: string; top: number; left: number; width: number; maxHeight: number }>();
  const [index, setIndex] = useState(0);
  const [source, setSource] = useState(false);
  const [, redraw] = useState(0);
  const commands = useRef<(event: KeyboardEvent) => boolean>(() => false);
  useEffect(() => {
    if (source) return;
    function refresh(ed: Editor) {
      redraw(n => n + 1);
      const { $from, empty, from } = ed.state.selection;
      const prefix = $from.parent.textBetween(0, $from.parentOffset);
      const match = /(?:^|\s)(\/|\[\[)([^\]\n/]*)$/.exec(prefix);
      if (!match || !empty || ed.isActive("codeBlock") || !ed.view.hasFocus() || !ed.isEditable) {
        setHint(undefined);
        return;
      }
      const { left, bottom, top } = ed.view.coordsAtPos(from);
      const area = host.current!.closest(".notes-stage")!.getBoundingClientRect();
      const width = Math.min(300, area.width - 16);
      const below = area.bottom - bottom - 14;
      const above = top - area.top - 14;
      const up = below < 320 && above > below;
      const maxHeight = Math.min(354, Math.max(64, up ? above : below));
      setHint({ from: from - match[1].length - match[2].length, type: match[1], query: match[2],
        width, maxHeight, left: Math.max(area.left + 8, Math.min(left, area.right - width - 8)),
        top: up ? top - maxHeight - 5 : bottom + 5 });
      setIndex(0);
    }
    const ed = new Editor({
      element: host.current!, content: live.current.body, contentType: "markdown", editable: !live.current.readOnly,
      extensions: [StarterKit.configure({ link: { openOnClick: false, protocols: ["http", "https"] }, underline: false }),
        TaskList, TaskItem.configure({ nested: true }), Markdown],
      editorProps: {
        attributes: { "aria-label": "Note body", role: "textbox", "aria-multiline": "true" },
        handleKeyDown: (_, event) => commands.current(event),
        handleClick: (_, __, event) => {
          const a = (event.target as HTMLElement).closest("a");
          if (!a) return false;
          event.preventDefault();
          const url = taskLink(a.getAttribute("href") ?? "");
          if (url) live.current.openLink(url);
          return true;
        },
      },
      onUpdate: ({ editor }) => { live.current.onChange(editor.getMarkdown().replace(/\\\[\\\[([^\]\n]+?)\\\]\\\]/g, "[[$1]]")); refresh(editor); },
      onSelectionUpdate: ({ editor }) => refresh(editor),
      onBlur: () => setHint(undefined),
    });
    setEditor(ed);
    const scroll = host.current!.closest(".note-scroll")!;
    const refreshPosition = () => {
      if (ed.view.hasFocus()) refresh(ed);
    };
    scroll.addEventListener("scroll", refreshPosition);
    window.addEventListener("resize", refreshPosition);
    return () => {
      scroll.removeEventListener("scroll", refreshPosition);
      window.removeEventListener("resize", refreshPosition);
      ed.destroy();
    };
  }, [source]);

  const slash = hint?.type === "/";
  const query = hint?.query.trim() ?? "";
  const options = (slash ? blocks : props.names).filter(x => x.toLowerCase().includes(query.toLowerCase())).slice(0, 10);
  if (!slash && query && !options.includes(query)) options.push(query);
  function choose(item: string) {
    if (!hint || !editor) return;
    const chain = editor.chain().focus().deleteRange({ from: hint.from, to: editor.state.selection.from });
    if (slash) { chain.run(); format(editor, item); }
    else chain.insertContent({ type: "text", text: "[[" + item + "]] " }).run();
    setHint(undefined);
  }
  function editLink() {
    setLink(editor?.getAttributes("link").href ?? "");
  }
  commands.current = event => {
    if (event.isComposing) return false;
    if (editor && event.ctrlKey && (event.shiftKey || event.altKey)) {
      const block = blockShortcut(event);
      if (block) {
        event.preventDefault();
        if (slash) choose(block);
        else format(editor, block);
        return true;
      }
    }
    if (event.ctrlKey && event.key.toLowerCase() === "k") { editLink(); return true; }
    if (!hint || !options.length) return false;
    if (event.key === "Escape") setHint(undefined);
    else if (event.key === "Enter" || event.key === "Tab") choose(options[index] ?? options[0]);
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const next = (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
      setIndex(next);
      document.getElementById("suggest-note-" + next)?.scrollIntoView({ block: "nearest" });
    } else return false;
    return true;
  };
  return <>
    {!props.readOnly && <div role="toolbar" aria-label="Formatting" className="note-tools">
      {!source && editor && <>
        <button aria-expanded={styles} onClick={() => setStyles(!styles)}>Aa ⌄</button>
        {styles && <div className="note-popup" onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setStyles(false);
        }}>
          {blocks.map(value => <button key={value} onClick={() => { format(editor, value); setStyles(false); }}><BlockOption name={value} /></button>)}
        </div>}
        {marks.map(([name, symbol]) => <button key={name} aria-label={name} title={name}
          aria-pressed={editor.isActive(name === "Strikethrough" ? "strike" : name.toLowerCase())}
          onMouseDown={event => event.preventDefault()} onClick={() => name === "Link" ? editLink() : format(editor, name)}>{symbol}</button>)}
        <button aria-label="Checklist" title="Checklist" onClick={() => format(editor, "Checklist")}>☑</button>
      </>}
      <button className="ml-auto" aria-pressed={source} onClick={() => { setStyles(false); setSource(!source); setLink(undefined); }}>
        {source ? "Rich text" : "Markdown"}
      </button>
    </div>}
    {link !== undefined && editor && <form className="note-link" onSubmit={event => {
      event.preventDefault();
      const url = taskLink(link);
      if (!url) return;
      const chain = editor.chain().focus();
      if (editor.state.selection.empty && !editor.isActive("link")) chain.insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] }).run();
      else chain.extendMarkRange("link").setLink({ href: url }).run();
      setLink(undefined);
    }}>
      <input autoFocus aria-label="Link address" placeholder="Paste or type a link" value={link} onChange={event => setLink(event.target.value)}
        onKeyDown={event => { if (event.key === "Escape") { setLink(undefined); editor.commands.focus(); } }} />
      <button disabled={!taskLink(link)}>Apply</button>
      <button type="button" onClick={() => { editor.chain().focus().unsetLink().run(); setLink(undefined); }}>Remove link</button>
    </form>}
    {source ? <textarea className="note-source" aria-label="Markdown source" value={props.body} onChange={event => props.onChange(event.target.value)} />
      : <div ref={host} className="note-editor" data-empty={!props.body && !props.readOnly || undefined} />}
    {hint && options.length > 0 && <div className="note-popup note-suggest" aria-label={slash ? "Block styles" : "Note links"} style={{ top: hint.top, left: hint.left, width: hint.width, maxHeight: hint.maxHeight }}>
      {options.map((item, i) => <button id={"suggest-note-" + i} key={item} aria-label={item} aria-pressed={index === i} onMouseMove={() => setIndex(i)}
        onMouseDown={event => event.preventDefault()} onClick={() => choose(item)}>
        {slash ? <BlockOption name={item} /> : !props.names.includes(item) ? "Link to “" + item + "”" : item}
      </button>)}
    </div>}
  </>;
}
