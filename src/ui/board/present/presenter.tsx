// The view for the speaker: the slide that is shown, the one after it, the notes and the time. The audience sees the slide in a window
// of its own, on another screen where there is one (main/board/stage-window.ts).
import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { STAGE } from "../../../shared/board.ts";
import { useWords } from "../../context.ts";
import { IconButton } from "../../parts/icons.tsx";
import { state } from "../../state/state.ts";
import { useFirstLook } from "../first-look.ts";
import type { Page } from "../pick.ts";
import { filling, timeOf } from "./slides.ts";
import { Stage } from "./stage.tsx";
import type { Turns } from "./turns.ts";

/** A page as it looks at rest: what runs, runs for the audience. */
function Look({ page }: { page: Page }): ReactNode {
  const html = useFirstLook(page);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const { scale } = filling(page, size.w, size.h);
  return (
    <div className="slide-look" style={{ "--shape": page.w / page.h } as CSSProperties} inert>
      <div ref={box}>
        <iframe
          // A loaded one that is given other HTML can stay blank.
          key={html}
          title={page.text || page.id}
          sandbox="allow-same-origin"
          srcDoc={html}
          tabIndex={-1}
          style={{ width: page.w, height: page.h, transform: `scale(${scale})` }}
        />
      </div>
    </div>
  );
}

/** The window for the audience, as long as the speaker's view is there. `over`: it was closed. */
function useAudience(over: () => void): HTMLElement | null {
  const [body, setBody] = useState<HTMLElement | null>(null);
  const now = useRef(over);
  now.current = over;
  useEffect(() => {
    const other = window.open("about:blank", STAGE);
    if (!other) return now.current();
    for (const { href } of document.styleSheets) {
      if (!href) continue;
      const link = other.document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      other.document.head.append(link);
    }
    other.document.title = document.title;
    setBody(other.document.body);
    let on = true;
    other.addEventListener("pagehide", () => on && now.current());
    return () => {
      on = false;
      other.close();
    };
  }, []);
  return body;
}

export function Presenter({ turns }: { turns: Turns }): ReactNode {
  const { t } = useWords();
  const { slides, at, page, go, over, onKey } = turns;
  const view = useRef<HTMLDivElement>(null);
  const audience = useAudience(over);
  const [began, setBegan] = useState(Date.now);
  const [time, setTime] = useState(Date.now);
  useEffect(() => {
    const ticks = setInterval(() => setTime(Date.now()), 500);
    return () => clearInterval(ticks);
  }, []);
  useLayoutEffect(() => view.current?.focus(), []);
  const after = slides[at + 1];
  return (
    <>
      {createPortal(
        // biome-ignore lint/a11y/noStaticElementInteractions: it turns by keys
        <div
          ref={view}
          className="presenter"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: it has keys of its own
          tabIndex={0}
          onKeyDown={onKey}
          onKeyUp={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onPointerMove={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <header className={state.boot?.platform === "darwin" ? "presenter-head mac" : "presenter-head"}>
            <button type="button" className="pick" title={t("重新计时")} onClick={() => setBegan(Date.now())}>
              {timeOf(Math.max(0, time - began))}
            </button>
            <span className="fill" />
            <button type="button" className="pick" title="Esc" onClick={over}>
              {t("结束放映")}
            </button>
          </header>
          <div className="presenter-now">
            <h6>{t("当前页面")}</h6>
            {page && <Look key={page.id} page={page} />}
            <div className="presenter-turn">
              <IconButton name="back" size={18} label={`${t("上一页")}  ←`} off={at < 1} onClick={() => go(at - 1)} />
              <span>{`${at + 1} / ${slides.length}`}</span>
              <IconButton name="next" size={18} label={`${t("下一页")}  →`} off={!after} onClick={() => go(at + 1)} />
            </div>
          </div>
          <div className="presenter-beside">
            <h6>{t(after ? "下一页" : "最后一页")}</h6>
            {after ? <Look key={after.id} page={after} /> : <div className="slide-look" />}
            <h6>{t("演讲备注")}</h6>
            <p key={page?.id} className={page?.notes ? undefined : "is-none"}>
              {page?.notes || t("此页没有备注")}
            </p>
          </div>
        </div>,
        document.body,
      )}
      {audience && <Stage turns={turns} into={audience} />}
    </>
  );
}
