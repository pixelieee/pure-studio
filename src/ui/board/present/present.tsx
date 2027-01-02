// Pages of the board shown one after the other on the whole screen. Each begins anew when it is turned to, so what moves in it as it
// comes is seen; the one before stays in sight until then.
import { type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isStill } from "../../../shared/board.ts";
import { useWords } from "../../context.ts";
import { IconButton } from "../../parts/icons.tsx";
import { withData } from "../data/data.ts";
import type { Page } from "../pick.ts";
import { filling, slidesWith, turnedTo } from "./slides.ts";

/** How long what can be clicked on stays after the pointer has moved. */
const SEEN_MS = 2000;

interface Shown {
  id: string;
  address: string;
  /** It is there, and no longer only on its way. */
  there: boolean;
}

/** `present` begins with a page, and `stage` is what is seen then. `then`: it is over, with the page that was shown last. */
export function usePresent(pages: readonly Page[], then: (last: string) => void): { present: (id: string) => void; stage: ReactNode } {
  const [first, present] = useState("");
  const end = (last: string) => {
    present("");
    then(last);
  };
  return { present, stage: first && <Present slides={slidesWith(pages, first)} first={first} end={end} /> };
}

/** `slides`: in their order. `first`: the one to begin with. `end`: with the one that was shown last. */
function Present({ slides, first, end }: { slides: readonly Page[]; first: string; end: (last: string) => void }): ReactNode {
  const { t } = useWords();
  const stage = useRef<HTMLDivElement>(null);
  const [id, setId] = useState(first);
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight });
  const [shown, setShown] = useState<readonly Shown[]>([]);
  const [moved, setMoved] = useState(0);
  // One that the agent takes away meanwhile is followed by the first.
  const at = Math.max(
    0,
    slides.findIndex((s) => s.id === id),
  );
  const page = slides[at];
  const over = () => end(page?.id ?? first);
  const go = (to: number | undefined) => to !== undefined && setId(slides[to]!.id);
  const turn = (key: string) => go(turnedTo(key, at, slides.length));
  const does = useRef({ over, turn, go, slides });
  does.current = { over, turn, go, slides };

  useLayoutEffect(() => {
    const el = stage.current!;
    el.focus();
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    let whole = false;
    const left = () => {
      if (document.fullscreenElement === el) whole = true;
      else if (whole) does.current.over();
    };
    el.addEventListener("fullscreenchange", left);
    // Without the whole screen it still has the whole window.
    el.requestFullscreen().catch(() => {});
    return () => {
      watch.disconnect();
      el.removeEventListener("fullscreenchange", left);
      if (document.fullscreenElement === el) void document.exitFullscreen();
    };
  }, []);

  const [one, html] = [page?.id, page?.html];
  useEffect(() => {
    if (!one || html === undefined) return;
    let on = true;
    void withData(html)
      .then((html) => window.studio.runPage(html))
      .then((address) => on && setShown((all) => [...all.filter((s) => s.there).slice(-1), { id: one, address, there: false }]));
    return () => {
      on = false;
    };
  }, [one, html]);

  useEffect(() => {
    // What a page says may be anything.
    const hear = (e: MessageEvent<unknown>) => {
      if (typeof e.data !== "object" || !e.data) return;
      const frames = [...(stage.current?.querySelectorAll("iframe") ?? [])];
      if (!frames.some((f) => f.contentWindow === e.source)) return;
      if ("back" in e.data) does.current.over();
      else if ("key" in e.data && typeof e.data.key === "string") does.current.turn(e.data.key);
      else if ("page" in e.data) {
        const { page } = e.data;
        const to = does.current.slides.findIndex((s) => s.id === page);
        if (to >= 0) does.current.go(to);
      }
    };
    addEventListener("message", hear);
    return () => removeEventListener("message", hear);
  }, []);

  useEffect(() => {
    if (!moved) return;
    const gone = setTimeout(() => setMoved(0), SEEN_MS);
    return () => clearTimeout(gone);
  }, [moved]);

  const key = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // A button that has the keyboard keeps the keys that press it.
    if ((e.key === " " || e.key === "Enter") && e.target !== stage.current) return;
    e.preventDefault();
    if (e.key === "Escape") over();
    else turn(e.key);
  };
  const loads = useRef<Record<string, number>>({});
  const load = (address: string) => {
    // The first one only waits for its size (main/board/run-page.ts).
    loads.current[address] = (loads.current[address] ?? 0) + 1;
    if (loads.current[address] > 1) setShown((all) => all.filter((s) => s.address === address).map((s) => ({ ...s, there: true })));
  };
  return createPortal(
    // biome-ignore lint/a11y/noStaticElementInteractions: a click anywhere on it goes on, as its keys do
    <div
      ref={stage}
      className={moved ? "stage is-moved" : "stage"}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: it has keys of its own
      tabIndex={0}
      onKeyDown={key}
      onKeyUp={(e) => e.stopPropagation()}
      // It stands on the board for React: what is done here is nothing for the board.
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onPointerMove={(e) => {
        e.stopPropagation();
        setMoved(Date.now());
      }}
      onClick={(e) => e.target === stage.current && turn("ArrowRight")}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {shown.map((s) => {
        const of = slides.find((p) => p.id === s.id);
        if (!of) return null;
        const { scale, x, y } = filling(of, size.w, size.h);
        return (
          <iframe
            key={s.address}
            className={s.there ? undefined : "comes"}
            title={of.text || of.id}
            sandbox="allow-scripts allow-forms"
            src={s.address}
            onLoad={() => load(s.address)}
            // On one without anything to use a click goes on to the next.
            inert={isStill(of.html)}
            style={{ width: of.w, height: of.h, transform: `translate(${x}px, ${y}px) scale(${scale})` }}
          />
        );
      })}
      <div className="stage-acts">
        <IconButton name="back" size={16} label={`${t("上一页")}  ←`} off={at < 1} onClick={() => go(at - 1)} />
        <span>{`${at + 1} / ${slides.length}`}</span>
        <IconButton name="next" size={16} label={`${t("下一页")}  →`} off={at >= slides.length - 1} onClick={() => go(at + 1)} />
        <IconButton name="x" size={16} label={`${t("结束放映")}  Esc`} onClick={over} />
      </div>
    </div>,
    document.body,
  );
}
