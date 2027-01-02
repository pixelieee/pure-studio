// The line under a conversation that is summarized because the user asked for it: what goes on, and for how long already.
import { type ReactNode, useEffect, useState } from "react";
import { useWords } from "../../context.ts";
import { Beat } from "../../parts/icons.tsx";
import { front, useStore } from "../../state/state.ts";
import { duration } from "../../words.ts";

export function Packing(): ReactNode {
  const { packing, packEnds = false } = front(useStore()) ?? {};
  return packing ? <Since key={packing} since={packing} ends={packEnds} /> : null;
}

function Since({ since, ends }: { since: number; ends: boolean }): ReactNode {
  const { t, lang } = useWords();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const label = t(ends ? "正在停止" : "正在压缩对话");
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
