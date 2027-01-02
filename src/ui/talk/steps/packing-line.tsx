// The line under a conversation that is summarized because the user asked for it: what goes on, and for how long already.
import { type ReactNode, useEffect, useState } from "react";
import { useWords } from "../../context.ts";
import { Beat } from "../../parts/icons.tsx";
import { front, useStore } from "../../state/state.ts";
import { duration } from "../../words.ts";

export function Packing(): ReactNode {
  const since = front(useStore())?.packing;
  return since ? <Since key={since} since={since} /> : null;
}

function Since({ since }: { since: number }): ReactNode {
  const { t, lang } = useWords();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const label = t("正在压缩对话");
  return (
    <p className="now" role="status">
      <Beat />
      <span className="shine ink" data-text={label}>
        {label}
      </span>
      <span className="time">{duration(Math.max(1, now - since), lang)}</span>
    </p>
  );
}
