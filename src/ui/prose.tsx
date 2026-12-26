// A model's Markdown as elements. Each block is drawn again only when its own text changed, so a long reply
// that streams in costs one block per frame, not the whole of it.
import { memo, type ReactNode, useState } from "react";
import { useWords } from "./context.ts";
import { IconButton } from "./icons.tsx";
import { type Block, blocks, type Inline } from "./markdown.ts";

function Span({ part }: { part: Inline }): ReactNode {
  switch (part.kind) {
    case "text":
      return part.text;
    case "strong":
      return <strong>{spans(part.parts)}</strong>;
    case "em":
      return <em>{spans(part.parts)}</em>;
    case "code":
      return <code className="chip">{part.text}</code>;
    case "link":
      return (
        <a href={part.href} target="_blank" rel="noreferrer" title={part.href}>
          {part.text}
        </a>
      );
  }
}
const spans = (parts: Inline[]): ReactNode => parts.map((p, i) => <Span key={i} part={p} />);

export function CopyButton({ text }: { text: string }): ReactNode {
  const { t } = useWords();
  const [done, setDone] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return (
    <IconButton name={done ? "ok" : "copy"} label={t(done ? "已复制" : "复制")} onClick={() => void copy()} size={15} className="quiet" />
  );
}

function One({ block }: { block: Block }): ReactNode {
  switch (block.kind) {
    case "p":
      return <p>{spans(block.parts)}</p>;
    case "h":
      return block.level < 3 ? <h3>{spans(block.parts)}</h3> : <h4>{spans(block.parts)}</h4>;
    case "list": {
      const items = block.items.map((item, i) => {
        // A plain line in a list is no paragraph of its own.
        return (
          <li key={i}>
            {item.map((b, j) =>
              b.kind === "p" && j === 0 ? <span key="0">{spans(b.parts)}</span> : <One key={`${j}${b.kind}`} block={b} />,
            )}
          </li>
        );
      });
      return block.ordered ? <ol start={block.start}>{items}</ol> : <ul>{items}</ul>;
    }
    case "code":
      return (
        <div className="code">
          <pre>{block.text}</pre>
          <CopyButton text={block.text} />
        </div>
      );
    case "quote":
      return <blockquote>{many(block.blocks)}</blockquote>;
    case "table":
      return (
        <div className="table">
          <table>
            <thead>
              <tr>
                {block.head.map((c, i) => (
                  <th key={i}>{spans(c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j}>{spans(c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "rule":
      return <hr />;
  }
}

const many = (list: Block[]): ReactNode => list.map((b, i) => <Same key={`${i}${b.kind}`} block={b} source={JSON.stringify(b)} />);
const Same = memo(One as (p: { block: Block; source: string }) => ReactNode, (a, b) => a.source === b.source);

export const Prose = memo(function Prose({ text }: { text: string }): ReactNode {
  return <div className="prose">{many(blocks(text))}</div>;
});
