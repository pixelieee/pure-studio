// What the user wrote to a worker that ended without reading it. The main agent is not told of it, so it is the user's to
// say again, to whom they like.
import type { ReactNode } from "react";
import { useWords } from "../context.ts";
import { CopyButton } from "../parts/copy-button.tsx";

export function Unread({ worker, texts }: { worker: string; texts: readonly string[] }): ReactNode {
  const { lang } = useWords();
  return (
    <div className="unread">
      <p className="note">{lang === "zh" ? `${worker} 已结束，未读到你的消息` : `${worker} ended without reading your message`}</p>
      {texts.map((text, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they never change
        <blockquote key={i}>
          <span>{text}</span>
          <CopyButton text={text} />
        </blockquote>
      ))}
    </div>
  );
}
