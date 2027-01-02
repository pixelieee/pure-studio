// A model's Markdown as elements. Each block is drawn again only when its own text changed, so a long reply
// that streams in costs one block per frame, not the whole of it.

import { memo, type ReactNode } from "react";
import { Code } from "../../code/code.tsx";
import { CopyButton } from "../../parts/copy-button.tsx";
import { Diagram, drawable, isPage, Page } from "./diagram.tsx";
import { Ink } from "./fade-in-text.tsx";
import { Drawing, LivePicture } from "./live-html.tsx";
import { type Block, blocks, type Inline } from "./markdown.ts";
import { Near } from "./nearby.tsx";
import { useSteady } from "./smooth-stream.ts";
import { Table } from "./table.tsx";

function Span({ part, live }: { part: Inline; live: boolean }): ReactNode {
  switch (part.kind) {
    case "text":
      return live ? <Ink text={part.text} /> : part.text;
    case "strong":
      return <strong>{spans(part.parts)}</strong>;
    case "em":
      return <em>{spans(part.parts)}</em>;
    case "del":
      return <del>{spans(part.parts)}</del>;
    case "br":
      return <br />;
    case "code":
      return <code className="chip">{part.text}</code>;
    case "near":
      return <Near part={part} />;
    case "link":
      return (
        <a href={part.href} target="_blank" rel="noreferrer" title={part.href}>
          {part.text}
        </a>
      );
  }
}
/** Only the last part of what is being written can still grow. */
const spans = (parts: Inline[], live = false): ReactNode =>
  parts.map((p, i) => <Span key={i} part={p} live={live && i === parts.length - 1} />);

function One({ block, live = false }: { block: Block; live?: boolean }): ReactNode {
  switch (block.kind) {
    case "p":
      return <p>{spans(block.parts, live)}</p>;
    case "h":
      return block.level < 3 ? (
        <h3 data-level={block.level}>{spans(block.parts)}</h3>
      ) : (
        <h4 data-level={block.level}>{spans(block.parts)}</h4>
      );
    case "list": {
      const items = block.items.map((item, i) => {
        // A plain line in a list is no paragraph of its own.
        const last = live && i === block.items.length - 1;
        return (
          <li key={i} className={item.done === undefined ? undefined : "ticked"}>
            {item.done !== undefined && <input type="checkbox" checked={item.done} disabled />}
            {item.blocks.map((b, j) =>
              b.kind === "p" && j === 0 ? <span key="0">{spans(b.parts, last)}</span> : <One key={`${j}${b.kind}`} block={b} live={last} />,
            )}
          </li>
        );
      });
      return block.ordered ? <ol start={block.start}>{items}</ol> : <ul>{items}</ul>;
    }
    case "code":
      if (block.lang === "live" && !block.open) return <LivePicture text={block.text} />;
      if (block.lang === "live" && live) return <Drawing />;
      // While it is still being written it is text.
      if (!live && drawable(block.lang, block.text)) return <Diagram lang={block.lang} text={block.text} />;
      if (!live && isPage(block.lang, block.text)) return <Page text={block.text} />;
      return (
        <div className="code slab">
          <Code text={block.text} lang={block.lang === "live" ? "html" : block.lang} />
          <div className="tools">
            <CopyButton text={block.text} />
          </div>
        </div>
      );
    case "quote":
      return <blockquote>{many(block.blocks)}</blockquote>;
    case "table":
      return (
        <Table>
          <thead>
            <tr>
              {block.head.map((c, i) => (
                <th key={i} style={{ textAlign: block.sides[i] ?? undefined }}>
                  {spans(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j} style={{ textAlign: block.sides[j] ?? undefined }}>
                    {spans(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      );
    case "rule":
      return <hr />;
  }
}

/** The block before the last one stays live too: its last words may still be fading. */
const many = (list: Block[], live = false): ReactNode =>
  list.map((b, i) => <Same key={`${i}${b.kind}`} block={b} source={JSON.stringify(b)} live={live && i >= list.length - 2} />);
const Same = memo(
  One as (p: { block: Block; source: string; live: boolean }) => ReactNode,
  (a, b) => a.source === b.source && a.live === b.live,
);

/** `live`: the text is still being written. */
export const Prose = memo(function Prose({ text, live = false }: { text: string; live?: boolean }): ReactNode {
  const shown = useSteady(text, live);
  return <div className="prose">{many(blocks(shown), live || shown !== text)}</div>;
});
