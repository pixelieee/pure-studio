// One page of the board by itself, over all of the board: it runs, so what it shows can be tried.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Shape } from "../../shared/board.ts";

/** Around it, in px of the window, and what the tools take that stand below a page without interaction: as in `across` (view.ts),
 *  so that it stays in its place when one is turned to the other. */
const [EDGE, FOOT] = [16, 72];

/** As wide as it was made for, and smaller where there is less room. `go`: a link in it leads to another page, by its id. */
export function OnePage({
  page,
  back,
  go,
  head,
}: {
  page: Extract<Shape, { kind: "page" }>;
  back: () => void;
  go: (id: string) => void;
  head: ReactNode;
}): ReactNode {
  const room = useRef<HTMLDivElement>(null);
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
  const scale = size ? Math.min(1, (size.w - 2 * EDGE) / page.w) : 1;
  // Not taller than it was made: a page of its own colour that goes on below what it shows looks as if something were missing.
  const height = size ? Math.min(page.h, (size.h - 2 * EDGE) / scale) : 0;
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
      {head}
      <div ref={room}>
        {size && address && (
          <iframe
            ref={frame}
            title={page.text || page.id}
            sandbox="allow-scripts allow-forms"
            src={address}
            style={{
              width: page.w,
              height,
              transform: `scale(${scale})`,
              left: (size.w - page.w * scale) / 2,
              top: Math.max(EDGE, (size.h - FOOT - height * scale) / 2),
            }}
          />
        )}
      </div>
    </div>
  );
}
