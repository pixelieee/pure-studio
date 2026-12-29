// One page of the board by itself, over all of the board: it runs, so what it shows can be tried.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { isStill, type Shape } from "../../shared/board.ts";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";

/**
 * As wide as it was made for, and smaller where there is less room. `go`: a link in it leads to another page, by its id.
 * `enliven`: has the agent make this page work, or all that are only a look; `more`: there are others.
 */
export function OnePage({
  page,
  back,
  go,
  more,
  enliven,
}: {
  page: Extract<Shape, { kind: "page" }>;
  back: () => void;
  go: (id: string) => void;
  more: boolean;
  enliven?: (all: boolean) => void;
}): ReactNode {
  const { t } = useWords();
  const room = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [address, setAddress] = useState("");
  useLayoutEffect(() => {
    const look = () => setSize({ w: room.current!.clientWidth, h: room.current!.clientHeight });
    look();
    const watch = new ResizeObserver(look);
    watch.observe(room.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => button.current?.focus(), []);
  useEffect(() => {
    let on = true;
    void window.studio.runPage(page.html).then((a) => on && setAddress(a));
    return () => {
      on = false;
    };
  }, [page.html]);
  const leads = useRef({ back, go });
  leads.current = { back, go };
  useEffect(() => {
    // What the page says may be anything.
    const hear = (e: MessageEvent<unknown>) => {
      if (!frame.current || e.source !== frame.current.contentWindow || typeof e.data !== "object" || !e.data) return;
      if ("page" in e.data && typeof e.data.page === "string") leads.current.go(e.data.page);
      else if ("back" in e.data) leads.current.back();
    };
    window.addEventListener("message", hear);
    return () => window.removeEventListener("message", hear);
  }, []);
  const scale = size ? Math.min(1, size.w / page.w) : 1;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape leaves it from wherever the keys are
    <div
      className="one-page"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        back();
      }}
    >
      <header>
        <button ref={button} type="button" className="leads-back" title={`${t("回到白板")}  Esc`} onClick={back}>
          <Icon name="back" size={15} />
          <span className="cut">{page.text || t("网页")}</span>
        </button>
        {isStill(page.html) && (
          <p>
            <span className="cut">{t("这一页只有样子，点了没反应")}</span>
            {enliven && (
              <button type="button" onClick={() => enliven(false)}>
                {t("让这一页能用")}
              </button>
            )}
            {enliven && more && (
              <button type="button" onClick={() => enliven(true)}>
                {t("全部都做")}
              </button>
            )}
          </p>
        )}
      </header>
      <div ref={room}>
        {size && address && (
          <iframe
            ref={frame}
            title={page.text || page.id}
            sandbox="allow-scripts allow-forms"
            src={address}
            style={{ width: page.w, height: size.h / scale, transform: `scale(${scale})`, left: (size.w - page.w * scale) / 2 }}
          />
        )}
      </div>
    </div>
  );
}
