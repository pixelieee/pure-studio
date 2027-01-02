// What a Markdown document is made of while it is edited. It is drawn as the same elements as when it is read, so it looks the same.
import { type DOMOutputSpec, Schema } from "prosemirror-model";
import { tableNodes } from "prosemirror-tables";

const tables = tableNodes({ tableGroup: "block", cellContent: "inline*", cellAttributes: {} });

export const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { content: "inline*", group: "block", whitespace: "pre", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] },
    heading: {
      attrs: { level: { default: 1 } },
      content: "inline*",
      group: "block",
      defining: true,
      parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({
        tag: `h${level}`,
        // Ours say it themselves: a page has its own names for them.
        getAttrs: (dom) => ({ level: Number(dom.dataset.level) || level }),
      })),
      toDOM: (n) => [n.attrs.level < 3 ? "h3" : "h4", { "data-level": n.attrs.level }, 0],
    },
    blockquote: { content: "block+", group: "block", defining: true, parseDOM: [{ tag: "blockquote" }], toDOM: () => ["blockquote", 0] },
    /** `loose`: an empty line stands between its items; `near`: none stands before the list. */
    bullet_list: {
      attrs: { loose: { default: false }, near: { default: false } },
      content: "list_item+",
      group: "block",
      parseDOM: [{ tag: "ul" }],
      toDOM: () => ["ul", 0],
    },
    ordered_list: {
      attrs: { loose: { default: false }, near: { default: false }, start: { default: 1 } },
      content: "list_item+",
      group: "block",
      parseDOM: [{ tag: "ol", getAttrs: (dom) => ({ start: Number(dom.getAttribute("start") ?? 1) }) }],
      toDOM: (n) => ["ol", { start: n.attrs.start }, 0],
    },
    /** `done`: whether it is ticked; null for one that can't be. `sign`: what stands before it in the file, and `room`: after it; "" for a new one. */
    list_item: {
      attrs: { done: { default: null }, sign: { default: "" }, room: { default: "" } },
      content: "paragraph block*",
      defining: true,
      parseDOM: [{ tag: "li" }],
      toDOM: (n) =>
        n.attrs.done === null
          ? ["li", 0]
          : [
              "li",
              { class: "ticked" },
              ["input", { type: "checkbox", contenteditable: "false", ...(n.attrs.done && { checked: "" }) }],
              ["div", 0],
            ],
    },
    /** `fence`: the line that begins it, "" for a new one. */
    code_block: {
      attrs: { lang: { default: "" }, fence: { default: "" } },
      content: "text*",
      marks: "",
      group: "block",
      code: true,
      defining: true,
      parseDOM: [{ tag: "pre", preserveWhitespace: "full" }],
      toDOM: () => ["div", { class: "code slab" }, ["pre", ["code", 0]]],
    },
    /** The line that says where links by this name lead. It is only there to be deleted. */
    def: { attrs: { raw: {} }, group: "block", atom: true, toDOM: (n) => ["p", { class: "def" }, n.attrs.raw] },
    rule: { group: "block", parseDOM: [{ tag: "hr" }], toDOM: () => ["hr"] },
    ...Object.fromEntries(
      Object.entries(tables).map(([name, spec]) => [
        name,
        // `line`: the one below the names of its columns, as it is written.
        name === "table"
          ? { ...spec, attrs: { line: { default: "" } }, toDOM: (): DOMOutputSpec => ["div", { class: "table" }, ["table", ["tbody", 0]]] }
          : spec,
      ]),
    ),
    text: { group: "inline" },
    /** `raw`: how the end of the line is written. */
    br: {
      attrs: { raw: { default: "  \n" } },
      inline: true,
      group: "inline",
      selectable: false,
      leafText: () => "\n",
      parseDOM: [{ tag: "br" }],
      toDOM: () => ["br"],
    },
    /** Where the file has a new line and the text goes on: a space to who reads it. */
    soft: {
      inline: true,
      group: "inline",
      selectable: false,
      leafText: () => " ",
      toDOM: () => ["span", " "],
    },
    /** What has no form here stays as it was written: a picture, a note at the foot. */
    kept: {
      attrs: { raw: {}, src: { default: "" }, text: { default: "" } },
      inline: true,
      group: "inline",
      atom: true,
      toDOM: (n) => ["span", { class: "chip", "data-kept": "" }, n.attrs.text || n.attrs.raw],
    },
  },
  marks: {
    /** `bare`: the address itself stands in the text. */
    link: {
      attrs: { href: {}, title: { default: "" }, bare: { default: false } },
      inclusive: false,
      parseDOM: [{ tag: "a[href]", getAttrs: (dom) => ({ href: dom.getAttribute("href") }) }],
      toDOM: (m) => ["a", { href: m.attrs.href, title: m.attrs.href }, 0],
    },
    strong: {
      parseDOM: [{ tag: "strong" }, { tag: "b" }],
      toDOM: () => ["strong", 0],
    },
    em: { parseDOM: [{ tag: "em" }, { tag: "i" }], toDOM: () => ["em", 0] },
    del: { parseDOM: [{ tag: "del" }, { tag: "s" }], toDOM: () => ["del", 0] },
    code: { inclusive: false, parseDOM: [{ tag: "code" }], toDOM: () => ["code", { class: "chip" }, 0] },
  },
});
