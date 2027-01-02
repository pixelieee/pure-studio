// The edge between the conversation and the pane, and how wide that makes the pane: a share of the page until the user
// drags it, and never so much that the conversation has no room.
import { type ReactNode, useEffect, useState } from "react";
import { useWords } from "../context.ts";
import { Edge } from "../parts/edge.tsx";
import { save } from "../state/settings.ts";

/** In px, but for the share. The conversation keeps `talk` (see css/pane/pane.css, and NARROW in app.tsx). */
const WIDE = { least: 380, share: 0.42, usual: 720, talk: 420 };

const page = () => document.querySelector("main")!;

/** `saved`: the width the user drew, or 0. */
export function PaneEdge({ saved }: { saved: number }): ReactNode {
  const { t } = useWords();
  const [room, setRoom] = useState(() => page().clientWidth);
  // Also when the sidebar comes or goes.
  useEffect(() => {
    const look = new ResizeObserver(() => setRoom(page().clientWidth));
    look.observe(page());
    return () => look.disconnect();
  }, []);
  const usual = Math.round(Math.max(WIDE.least, Math.min(room * WIDE.share, WIDE.usual)));
  const most = () => page().clientWidth - WIDE.talk;
  return (
    <Edge
      parts="main > .slide"
      name={t("右侧栏的宽度")}
      grows="left"
      size={saved ? Math.min(saved, room - WIDE.talk) : usual}
      least={WIDE.least}
      most={most}
      usual={usual}
      done={(width) => save({ pane: width === usual ? 0 : width })}
    />
  );
}
