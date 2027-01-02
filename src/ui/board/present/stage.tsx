// What the audience sees: one slide, as large as there is room. Each begins anew when it is turned to, so what moves in it as it comes
// is seen; the one before stays in sight until then.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isStill } from "../../../shared/board.ts";
import { useWords } from "../../context.ts";
import { IconButton } from "../../parts/icons.tsx";
import { withData } from "../data/data.ts";
import { filling } from "./slides.ts";
import type { Turns } from "./turns.ts";

/** How long what can be clicked on stays after the pointer has moved. */
const SEEN_MS = 2000;

interface Shown {
  id: string;
  address: string;
  /** It is there, and no longer only on its way. */
  there: boolean;
}

/** `into`: in this window, or in one of its own (presenter.tsx). `whole`: it takes the whole screen, and leaving that ends it. */
export function Stage({ turns, into, whole = false }: { turns: Turns; into: HTMLElement; whole?: boolean }): ReactNode {
  const { t } = useWords();
  const { slides, at, page, go, over } = turns;
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [shown, setShown] = useState<readonly Shown[]>([]);
  const [moved, setMoved] = useState(0);
  const now = useRef(turns);
  now.current = turns;

  useLayoutEffect(() => {
    const el = stage.current!;
    const { ownerDocument } = el;
    el.focus();
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    let was = false;
    const left = () => {
      if (ownerDocument.fullscreenElement === el) was = true;
      else if (was) now.current.over();
    };
    el.addEventListener("fullscreenchange", left);
    // Without the whole screen it still has the whole window.
    if (whole) el.requestFullscreen().catch(() => {});
    return () => {
      watch.disconnect();
      el.removeEventListener("fullscreenchange", left);
      if (whole && ownerDocument.fullscreenElement === el) void ownerDocument.exitFullscreen();
    };
  }, [whole]);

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
    // What a page says may be anything. It says it to the window that it is in.
    const its = stage.current!.ownerDocument.defaultView!;
    const hear = (e: MessageEvent<unknown>) => {
      if (typeof e.data !== "object" || !e.data) return;
      const frames = [...(stage.current?.querySelectorAll("iframe") ?? [])];
      if (!frames.some((f) => f.contentWindow === e.source)) return;
      const { slides, over, turn, go } = now.current;
      if ("back" in e.data) over();
      else if ("key" in e.data && typeof e.data.key === "string") turn(e.data.key);
      else if ("page" in e.data) {
        const { page } = e.data;
        const to = slides.findIndex((s) => s.id === page);
        if (to >= 0) go(to);
      }
    };
    its.addEventListener("message", hear);
    return () => its.removeEventListener("message", hear);
  }, []);

  useEffect(() => {
    if (!moved) return;
    const gone = setTimeout(() => setMoved(0), SEEN_MS);
    return () => clearTimeout(gone);
  }, [moved]);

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
      onKeyDown={turns.onKey}
      onKeyUp={(e) => e.stopPropagation()}
      // It stands on the board for React: what is done here is nothing for the board.
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onPointerMove={(e) => {
        e.stopPropagation();
        setMoved(Date.now());
      }}
      onClick={(e) => e.target === stage.current && turns.turn("ArrowRight")}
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
      {whole && (
        <div className="stage-acts">
          <IconButton name="back" size={16} label={`${t("上一页")}  ←`} off={at < 1} onClick={() => go(at - 1)} />
          <span>{`${at + 1} / ${slides.length}`}</span>
          <IconButton name="next" size={16} label={`${t("下一页")}  →`} off={at >= slides.length - 1} onClick={() => go(at + 1)} />
          <IconButton name="x" size={16} label={`${t("结束放映")}  Esc`} onClick={over} />
        </div>
      )}
    </div>,
    into,
  );
}
