// A document as a Word file: headings, lists, tables and links are those of Word, so that it can be edited there. Loaded only when
// somebody asks for it, as the library is large.
import {
  AlignmentType,
  Bookmark,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  InternalHyperlink,
  type IParagraphOptions,
  type IRunOptions,
  LevelFormat,
  Packer,
  Paragraph,
  type ParagraphChild,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { slugOf, wordsOf } from "../../pane/paper/heads.ts";
import type { Block, Inline } from "../../talk/prose/markdown.ts";
import { nameOf, type Picture, type Pictures } from "./pictures.ts";

/** A4 with its margins, in twips (1/20 pt). */
const PAGE = { width: 11906, height: 16838 };
const EDGE = 1304;
const ROOM = PAGE.width - 2 * EDGE;
/** How far each list stands in from what holds it, in twips. */
const STEP = 400;
const DEEPEST = 8;
/** The largest picture, in px at 96 to the inch. */
const MOST = { w: Math.floor(ROOM / 15), h: 860 };

const FONT = { ascii: "Calibri", hAnsi: "Calibri", cs: "Calibri", eastAsia: "Microsoft YaHei" };
const MONO = { ascii: "Consolas", hAnsi: "Consolas", cs: "Consolas", eastAsia: "Microsoft YaHei" };
const LINE = { style: BorderStyle.SINGLE, size: 4, color: "D5D5DA" };
const HEADS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
];
/** Half-points. */
const SIZES = [40, 30, 25, 22, 22, 22];
const SIDES = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT };

/** What XML takes: no control characters but the tab. */
const plain = (text: string): string => text.replace(/\p{Cc}/gu, (c) => (c === "\t" ? c : " "));

/** How wide a text is, a Chinese sign as two. */
const widthOf = (text: string): number => [...text].reduce((n, c) => n + (/[\u2e80-\uffef]/.test(c) ? 2 : 1), 0);

/** The columns share the room by what stands in them; none is so narrow that its words break at every sign. */
export function columnsOf(rows: readonly (readonly string[])[], count: number, room: number): number[] {
  const wants = Array.from({ length: count }, (_, i) => Math.min(60, Math.max(6, ...rows.map((r) => widthOf(r[i] ?? "")))) + 2);
  const all = wants.reduce((a, b) => a + b, 0);
  return wants.map((w) => Math.floor((w / all) * room));
}

/** A picture as Word takes it: anything but a PNG, a JPEG or a GIF becomes a PNG of twice its size. */
async function wordPicture({ url, w, h }: Picture): Promise<{ type: "png" | "jpg" | "gif"; data: Uint8Array<ArrayBuffer> }> {
  const kind = /^data:image\/(png|jpeg|gif);base64,/.exec(url)?.[1];
  let from = url;
  if (!kind) {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: w * 2, height: h * 2 });
    canvas.getContext("2d")!.drawImage(image, 0, 0, w * 2, h * 2);
    from = canvas.toDataURL("image/png");
  }
  const data = Uint8Array.from(atob(from.slice(from.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  return { type: kind === "jpeg" ? "jpg" : kind === "gif" ? "gif" : "png", data };
}

/** Where a block stands: `deep` lists, and in a quote. */
interface Within {
  deep: number;
  quoted: boolean;
}

export async function wordOf(list: readonly Block[], pictures: Pictures, title: string): Promise<Uint8Array<ArrayBuffer>> {
  const ready = new Map<string, { type: "png" | "jpg" | "gif"; data: Uint8Array<ArrayBuffer>; w: number; h: number }>();
  for (const [name, p] of pictures) {
    const scale = Math.min(1, MOST.w / p.w, MOST.h / p.h);
    ready.set(name, { ...(await wordPicture(p)), w: Math.round(p.w * scale), h: Math.round(p.h * scale) });
  }
  const slugs = new Map<string, string>();
  /** The numbered lists, each with its own count. */
  const counts: { level: number; start: number }[] = [];

  const image = (name: string, words: string, most = MOST.w): ImageRun | null => {
    const p = ready.get(name);
    if (!p) return null;
    const scale = Math.min(1, most / p.w);
    const size = { width: Math.round(p.w * scale), height: Math.round(p.h * scale) };
    return new ImageRun({
      type: p.type,
      data: p.data,
      transformation: size,
      altText: { name: words || "picture", description: words, title: "" },
    });
  };
  const line = (parts: readonly Inline[], look: IRunOptions = {}, most?: number): ParagraphChild[] =>
    parts.flatMap((p) => one(p, look, most));
  const one = (part: Inline, look: IRunOptions, most?: number): ParagraphChild[] => {
    const run = (text: string, more: IRunOptions = {}) => new TextRun({ ...look, ...more, text: plain(text) });
    switch (part.kind) {
      case "text":
        return [run(part.text)];
      case "br":
        return [new TextRun({ break: 1 })];
      case "code":
        return [run(part.text, { font: MONO, shading: { type: ShadingType.CLEAR, fill: "F1F1F4" } })];
      case "link":
        return [new ExternalHyperlink({ link: part.href, children: [run(part.text, { style: "Hyperlink" })] })];
      case "near": {
        if (part.picture) return [image(nameOf(part), part.text, most) ?? run(part.text || part.raw)];
        const to = part.href.startsWith("#") && anchorOf(part.href.slice(1));
        return [
          to ? new InternalHyperlink({ anchor: to, children: [run(part.text, { style: "Hyperlink" })] }) : run(part.text || part.raw),
        ];
      }
      case "strong":
        return line(part.parts, { ...look, bold: true }, most);
      case "em":
        return line(part.parts, { ...look, italics: true }, most);
      case "del":
        return line(part.parts, { ...look, strike: true }, most);
    }
  };
  const anchorOf = (slug: string): string | undefined => {
    try {
      return slugs.get(decodeURIComponent(slug).toLowerCase());
    } catch {
      return undefined; // a sign of percent that is one
    }
  };

  /** A line in the place where it stands. */
  const at = ({ deep, quoted }: Within, more: IParagraphOptions): Paragraph =>
    new Paragraph({
      ...(deep || quoted ? { indent: { left: deep * STEP + (quoted ? 240 : 0) } } : {}),
      ...(quoted ? { border: { left: { style: BorderStyle.SINGLE, size: 18, color: "D5D5DA", space: 10 } } } : {}),
      ...more,
    });
  const many = (all: readonly Block[], within: Within): (Paragraph | Table)[] => all.flatMap((b) => block(b, within));
  const block = (b: Block, within: Within): (Paragraph | Table)[] => {
    const look: IRunOptions = within.quoted ? { color: "5C5C63" } : {};
    switch (b.kind) {
      case "p":
        return [at(within, { children: line(b.parts, look) })];
      case "h": {
        const slug = slugOf(wordsOf(b.parts));
        const id = slugs.get(slug);
        const words = line(b.parts);
        slugs.set(slug, "");
        return [at(within, { heading: HEADS[b.level - 1]!, children: id ? [new Bookmark({ id, children: words })] : words })];
      }
      case "list":
        return listOf(b, within);
      case "code": {
        const drawn = image(nameOf(b), "");
        if (drawn) return [at(within, { alignment: AlignmentType.CENTER, children: [drawn] })];
        const lines = b.text
          .split("\n")
          .map((text, i) => new TextRun({ text: plain(text), font: MONO, size: 19, ...(i ? { break: 1 } : {}) }));
        return [
          at(within, {
            children: lines,
            shading: { type: ShadingType.CLEAR, fill: "F6F6F8" },
            spacing: { before: 80, after: 200, line: 276 },
          }),
        ];
      }
      case "quote":
        return many(b.blocks, { ...within, quoted: true });
      case "table":
        // A line behind it, as two tables without one become a single one.
        return [tableOf(b, within), new Paragraph({ children: [], spacing: { after: 60, line: 200 } })];
      case "rule":
        return [at(within, { children: [], border: { bottom: { ...LINE, space: 1 } }, spacing: { before: 120, after: 240 } })];
    }
  };
  const listOf = (b: Block & { kind: "list" }, { deep, quoted }: Within): (Paragraph | Table)[] => {
    const level = Math.min(deep, DEEPEST);
    const reference = b.ordered ? `count ${counts.push({ level, start: b.start })}` : "points";
    return b.items.flatMap(({ blocks: [first, ...rest], done }, i) => {
      const words = first?.kind === "p" ? line(first.parts) : [];
      const last = i === b.items.length - 1 && !rest.length && !deep;
      const spacing = { after: last ? 160 : 60 };
      const inner = { deep: deep + 1, quoted };
      const head =
        done === undefined
          ? new Paragraph({ numbering: { reference, level }, children: words, spacing })
          : at(inner, {
              indent: { left: (deep + 1) * STEP, hanging: STEP },
              tabStops: [{ type: "left", position: (deep + 1) * STEP }],
              children: [new TextRun({ text: `${done ? "☑" : "☐"}\t`, font: "Segoe UI Symbol" }), ...words],
              spacing,
            });
      return [head, ...many(first && first.kind !== "p" ? [first, ...rest] : rest, inner)];
    });
  };
  const tableOf = (b: Block & { kind: "table" }, { deep }: Within): Table => {
    const room = ROOM - deep * STEP;
    const columnWidths = columnsOf(
      [b.head, ...b.rows].map((r) => r.map(wordsOf)),
      b.head.length,
      room,
    );
    const row = (cells: Inline[][], head: boolean) =>
      new TableRow({
        tableHeader: head,
        cantSplit: true,
        children: columnWidths.map(
          (size, i) =>
            new TableCell({
              width: { size, type: WidthType.DXA },
              ...(head ? { shading: { type: ShadingType.CLEAR, fill: "F6F6F8" } } : {}),
              children: [
                new Paragraph({
                  alignment: SIDES[b.sides[i] ?? "left"],
                  spacing: { before: 40, after: 40, line: 252 },
                  children: line(cells[i] ?? [], head ? { bold: true } : {}, Math.floor((size - 220) / 15)),
                }),
              ],
            }),
        ),
      });
    return new Table({
      columnWidths,
      width: { size: columnWidths.reduce((a, c) => a + c, 0), type: WidthType.DXA },
      ...(deep ? { indent: { size: deep * STEP, type: WidthType.DXA } } : {}),
      layout: TableLayoutType.FIXED,
      margins: { left: 110, right: 110, top: 20, bottom: 20 },
      borders: { top: LINE, bottom: LINE, left: LINE, right: LINE, insideHorizontal: LINE, insideVertical: LINE },
      rows: [row(b.head, true), ...b.rows.map((r) => row(r, false))],
    });
  };

  // A link may lead to a heading that comes only later.
  const name = (all: readonly Block[]): void => {
    for (const b of all) {
      if (b.kind === "quote") name(b.blocks);
      if (b.kind !== "h") continue;
      const slug = slugOf(wordsOf(b.parts));
      if (slug && !slugs.has(slug)) slugs.set(slug, `head${slugs.size + 1}`);
    }
  };
  name(list);
  const children = many(list, { deep: 0, quoted: false });

  const places = Array.from({ length: DEEPEST + 1 }, (_, level) => level);
  const standing = (level: number) => ({ paragraph: { indent: { left: (level + 1) * STEP, hanging: STEP } } });
  const points = places.map((level) => ({ level, format: LevelFormat.BULLET, text: ["•", "◦", "▪"][level % 3]!, style: standing(level) }));
  const count = (start: number) =>
    places.map((level) => ({ level, format: LevelFormat.DECIMAL, text: `%${level + 1}.`, start, style: standing(level) }));
  const headStyle = (i: number) => ({
    run: { font: FONT, size: SIZES[i]!, bold: true, color: "1A1A1C" },
    paragraph: { spacing: { before: i ? 300 : 120, after: 120 }, keepNext: true },
  });
  const file = new Document({
    title,
    creator: "",
    styles: {
      default: {
        document: { run: { font: FONT, size: 22, color: "1A1A1C" }, paragraph: { spacing: { after: 140, line: 276 } } },
        heading1: headStyle(0),
        heading2: headStyle(1),
        heading3: headStyle(2),
        heading4: headStyle(3),
        heading5: headStyle(4),
        heading6: headStyle(5),
      },
    },
    numbering: {
      config: [
        { reference: "points", levels: points },
        ...counts.map(({ start }, i) => ({ reference: `count ${i + 1}`, levels: count(start) })),
      ],
    },
    sections: [{ properties: { page: { size: PAGE, margin: { top: EDGE, right: EDGE, bottom: EDGE, left: EDGE } } }, children }],
  });
  return new Uint8Array(await Packer.toArrayBuffer(file));
}
