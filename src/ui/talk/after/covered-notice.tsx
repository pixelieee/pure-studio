// Over the message box while the pane covers the conversation: what goes on behind it, what was said there since, or that
// one's own message went out. A click brings the conversation out.
import { type ReactNode, useState } from "react";
import { useWords } from "../../context.ts";
import { gist } from "../../crew/gist.ts";
import { Beat, Icon, Scribe } from "../../parts/icons.tsx";
import { Motion } from "../../parts/motion.tsx";
import { uncover } from "../../state/view.ts";
import { useDoing } from "../steps/running-line.tsx";
import type { Thread } from "../thread.ts";

/** The user's own words while they are the latest thing: the answer they got at once, or else that they went out. */
function own({ items, asides, queued }: Thread, seen: number): { text: string; reply: string } | null {
  const last = items.at(-1);
  const said = asides.at(-1) ?? queued.at(-1) ?? (last?.kind === "user" && last.id >= seen ? last : undefined);
  return said ? { text: said.text, reply: ("reply" in said && said.reply) || "" } : null;
}

export function Behind({ thread, workers, commands }: { thread: Thread; workers: number; commands: number }): ReactNode {
  const { t, lang } = useWords();
  // What the reader had before them when the pane came over it is no news.
  const [seen] = useState(thread.next);
  const { items, running, asks } = thread;
  const news = running ? undefined : items.findLast((i) => i.id >= seen && (i.kind === "text" || (i.kind === "note" && i.tone === "bad")));
  const [label, what, pen] = useDoing(thread, workers, commands);
  const mine = own(thread, seen);
  return (
    <Motion on={!!news || (running && (!!mine || !asks.length))} kind="grow">
      <button type="button" className="behind" title={t("回到对话")} onClick={uncover}>
        {news ? (
          <span className={news.kind === "note" ? "cut bad" : "cut"}>{news.kind === "text" ? gist(news.text) : t("出错了")}</span>
        ) : mine ? (
          <>
            <Beat />
            <span className="cut">
              {mine.reply ? gist(mine.reply) : [t("已发送"), mine.text].filter(Boolean).join(lang === "zh" ? "：" : ": ")}
            </span>
          </>
        ) : (
          <>
            {pen ? <Scribe /> : <Beat />}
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
