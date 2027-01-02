// Where the conversation was summarized: a row that opens, with the summary that the agent goes on with. A summary of an
// earlier version was not kept by itself, so then there is only the line.
import { type ReactNode, useState } from "react";
import { short } from "../../compose/tokens.ts";
import { useWords } from "../../context.ts";
import { Icon } from "../../parts/icons.tsx";
import type { Item } from "../conversation.ts";
import { Prose } from "../prose/prose.tsx";
import { Fold } from "./collapsible.tsx";

export function PackedLine({ item }: { item: Extract<Item, { kind: "packed" }> }): ReactNode {
  const { t, lang } = useWords();
  const [open, setOpen] = useState(false);
  const { before, failed, summary, quoted } = item;
  const was = lang === "zh" ? `原来 ${short(before)} tokens` : `from ${short(before)} tokens`;
  if (!summary)
    return (
      <p className="note">
        {t(failed ? "对话未能压缩" : "对话已压缩")}
        <span>{failed ?? was}</span>
      </p>
    );
  const kept = quoted && (quoted.kept || quoted.left) ? keptWords(quoted, lang === "zh") : "";
  return (
    <div className="packed">
      <button type="button" className="step" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Icon name="layers" size={15} />
        <span>{t("对话已压缩")}</span>
        <span className="cut">{was}</span>
        <Icon name="next" size={14} />
      </button>
      <Fold open={open} has={(words) => summary.toLowerCase().includes(words)}>
        <div className="thought unfolded">
          <Prose text={summary} />
          {kept && <p className="quoted-count">{kept}</p>}
        </div>
      </Fold>
    </div>
  );
}

/** What became of the user's own messages, in words. */
function keptWords({ kept, left }: { kept: number; left: number }, zh: boolean): string {
  if (zh)
    return [kept && `你的 ${kept} 条消息逐字保留`, left && `${kept ? "更早的" : "你的"} ${left} 条只在摘要中`].filter(Boolean).join("，");
  const are = (n: number) => (n === 1 ? "is" : "are");
  return [
    kept && `${kept} of your messages ${are(kept)} kept word for word`,
    left && `${left} ${kept ? "older" : "of your messages"} ${are(left)} only in the summary`,
  ]
    .filter(Boolean)
    .join(", ");
}
