// The editor of a document: what it shows is the document itself, and what it gives back is the text of the file. It is loaded with
// the first document that is edited.
import { baseKeymap } from "prosemirror-commands";
import { history, redo, undo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { type Node, Slice } from "prosemirror-model";
import { liftListItem, sinkListItem } from "prosemirror-schema-list";
import { type Command, EditorState, Selection } from "prosemirror-state";
import { goToNextCell, tableEditing } from "prosemirror-tables";
import { EditorView } from "prosemirror-view";
import { type Head, listed } from "../heads.ts";
import { enter, type Here, hereIn, line, look, signs } from "./does.ts";
import { read, type Written } from "./read.ts";
import { schema } from "./schema.ts";
import { write } from "./write.ts";

export interface Editor {
  /** The file as it is now. */
  text: () => string;
  /** Show what somebody else wrote. It is one step that can be taken back. */
  take: (text: string) => void;
  does: (what: Command) => void;
  undo: () => void;
  redo: () => void;
  end: () => void;
}

/** What the window hears of it. */
export interface Hears {
  changed: () => void;
  /** After every step, also when only the cursor moved. */
  moved: (here: Here, steps: { back: boolean; again: boolean }, doc: Node) => void;
  /** A picture of the project by the address in the file; null where there is none to show. */
  picture: (src: string) => Promise<string | null>;
  label: string;
}

/** What is pasted as plain text is read as Markdown. */
function sliceOf(text: string): Slice {
  const { doc } = read(text.replaceAll("\r\n", "\n"));
  const open = (n: Node | null) => (n?.type === schema.nodes.paragraph ? 1 : 0);
  return new Slice(doc.content, open(doc.firstChild), open(doc.lastChild));
}

/** A few words go out as they look, and blocks as they are written. */
function wordsOf({ content }: Slice): string {
  if (content.childCount === 1 && content.firstChild!.isTextblock) return content.firstChild!.textContent;
  if (!content.firstChild?.isBlock) return content.textBetween(0, content.size);
  const doc = schema.nodes.doc!.createAndFill(null, content);
  return doc ? write(doc).trimEnd() : content.textBetween(0, content.size, "\n");
}

/** The headings of a document, as their list shows them. */
export function headsIn(doc: Node): Head[] {
  const all: Head[] = [];
  doc.forEach((n) => void (n.type === schema.nodes.heading && all.push({ level: n.attrs.level, words: n.textContent })));
  return listed(all);
}

export function edit(place: HTMLElement, text: string, hears: Hears): Editor {
  const first = read(text);
  const { of } = first.written;
  let written: Written = first.written;
  const view: EditorView = new EditorView(place, {
    state: EditorState.create({
      doc: first.doc,
      plugins: [
        signs,
        keymap({
          "Mod-z": undo,
          "Mod-y": redo,
          "Shift-Mod-z": redo,
          "Mod-b": look("strong"),
          "Mod-i": look("em"),
          "Mod-e": look("code"),
          "Mod-Shift-x": look("del"),
          Enter: enter,
          "Shift-Enter": line,
          Tab: (s, d, v) => goToNextCell(1)(s, d, v) || sinkListItem(schema.nodes.list_item!)(s, d, v),
          "Shift-Tab": (s, d, v) => goToNextCell(-1)(s, d, v) || liftListItem(schema.nodes.list_item!)(s, d, v),
        }),
        keymap(baseKeymap),
        history(),
        tableEditing(),
      ],
    }),
    attributes: { class: "prose", role: "textbox", "aria-multiline": "true", "aria-label": hears.label, spellcheck: "false" },
    clipboardTextParser: sliceOf,
    clipboardTextSerializer: wordsOf,
    handleDOMEvents: {
      click: (v, e) => {
        const on = e.target as Element;
        // A link is text here; one that is read leads somewhere.
        if (on.closest("a")) e.preventDefault();
        if (!on.matches("input[type=checkbox]")) return false;
        const pos = v.posAtDOM(on.parentElement!, 0) - 1;
        const item = v.state.doc.nodeAt(pos);
        if (item?.type === schema.nodes.list_item)
          v.dispatch(v.state.tr.setNodeMarkup(pos, null, { ...item.attrs, done: !item.attrs.done }));
        return true;
      },
    },
    nodeViews: {
      kept(node) {
        const { src, text: name, raw } = node.attrs as { src: string; text: string; raw: string };
        const dom = document.createElement("span");
        dom.className = "chip";
        dom.textContent = name || raw;
        dom.title = raw;
        if (src)
          void hears.picture(src).then((url) => {
            if (!url) return;
            const img = new Image();
            img.src = url;
            img.alt = name;
            dom.className = "inlaid";
            dom.replaceChildren(img);
          });
        return { dom };
      },
    },
    dispatchTransaction(tr) {
      const state = view.state.apply(tr);
      view.updateState(state);
      tell();
      if (tr.docChanged) hears.changed();
    },
  });
  const tell = () => hears.moved(hereIn(view.state), { back: undo(view.state), again: redo(view.state) }, view.state.doc);
  tell();
  return {
    text: () => write(view.state.doc, written),
    take(next) {
      const { doc, written: as } = read(next, of);
      const { tr } = view.state;
      const at = view.state.selection.from;
      const same = view.state.doc.content.findDiffStart(doc.content);
      if (same !== null) {
        // What stands after the change keeps its distance from the end.
        const moved = at > same ? Math.max(same, at + doc.content.size - view.state.doc.content.size) : at;
        tr.replaceWith(0, view.state.doc.content.size, doc.content);
        tr.setSelection(Selection.near(tr.doc.resolve(Math.min(moved, tr.doc.content.size))));
      }
      written = as;
      if (same !== null) view.dispatch(tr);
    },
    does(what) {
      view.focus();
      what(view.state, view.dispatch, view);
    },
    undo: () => undo(view.state, view.dispatch),
    redo: () => redo(view.state, view.dispatch),
    end: () => view.destroy(),
  };
}
