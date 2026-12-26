// Going through what happened once more, when nobody works any longer.
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { useWords } from "../context.ts";
import { IconButton } from "../parts/icons.tsx";
import { duration } from "../words.ts";
import type { Swarm } from "./swarm.ts";

/** A message takes 0.7 s on its way; then there is time to see whose it was. A step without one says less. */
const [SENT, QUIET] = [1100, 350];

/** `go(null)` ends it. */
export function Replay({ swarm, frame, go }: { swarm: Swarm; frame: number; go: (i: number | null) => void }): ReactNode {
  const { t, lang } = useWords();
  const [playing, setPlaying] = useState(true);
  const last = swarm.frames.length - 1;
  useEffect(() => {
    if (!playing) return;
    const sent = swarm.frames[frame]!.messages > (swarm.frames[frame - 1]?.messages ?? 0);
    const timer = setTimeout(() => go(frame < last ? frame + 1 : null), sent ? SENT : QUIET);
    return () => clearTimeout(timer);
  }, [playing, frame, last, go, swarm.frames]);
  const began = swarm.frames[0]!.time;
  return (
    <div className="replay">
      <IconButton
        name={playing ? "pause" : "play"}
        size={14}
        label={t(playing ? "暂停" : "回放")}
        onClick={() => {
          setPlaying(!playing);
        }}
      />
      <input
        type="range"
        aria-label={t("回放")}
        min={0}
        max={last}
        value={frame}
        style={{ "--at": `${(frame / last) * 100}%` } as CSSProperties}
        onChange={(e) => {
          setPlaying(false);
          go(Number(e.target.value));
        }}
      />
      <time>{duration(swarm.frames[frame]!.time - began, lang)}</time>
      <IconButton name="x" size={14} label={t("关闭")} onClick={() => go(null)} />
    </div>
  );
}
