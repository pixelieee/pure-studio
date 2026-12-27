// Over the message box while the pane covers the conversation: what goes on behind it, or what was said there since. A
// click brings the conversation out.
import { type ReactNode, useState } from "react";
import { useWords } from "../context.ts";
import { gist } from "../crew/gist.ts";
import { Beat, Icon } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import { uncover } from "../state/view.ts";
import { useDoing } from "./now.tsx";
import type { Thread } from "./thread.ts";

export function Behind({ thread }: { thread: Thread }): ReactNode {
  const { t } = useWords();
  // What the reader had before them when the pane came over it is no news.
  const [seen] = useState(thread.next);
  const { items, running, asks } = thread;
  const news = running ? undefined : items.findLast((i) => i.id >= seen && (i.kind === "text" || (i.kind === "note" && i.tone === "bad")));
  const [label, what] = useDoing(thread);
  return (
    <Motion on={!!news || (running && !asks.length)} kind="grow">
      <button type="button" className="behind" title={t("回到对话")} onClick={uncover}>
        {news ? (
          <span className={news.kind === "note" ? "cut bad" : "cut"}>{news.kind === "text" ? gist(news.text) : t("出错了")}</span>
        ) : (
          <>
            <Beat />
            <span className="shine" data-text={label}>
              {label}
            </span>
            <span className="mono cut">{what}</span>
          </>
        )}
        <Icon name="next" size={14} />
      </button>
    </Motion>
  );
}
