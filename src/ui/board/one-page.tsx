// One page of the board by itself, over all of the board: it scrolls, and answers the pointer as far as its styles do.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Shape } from "../../shared/board.ts";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";

/** A link that leads away would leave an empty frame: nothing is loaded in it. */
const STAYS = '<style>a[href]:not([href^="#"]){pointer-events:none}</style>';

/** As wide as it was made for, and smaller where there is less room. */
export function OnePage({ page, back }: { page: Extract<Shape, { kind: "page" }>; back: () => void }): ReactNode {
  const { t } = useWords();
  const room = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const look = () => setSize({ w: room.current!.clientWidth, h: room.current!.clientHeight });
    look();
    const watch = new ResizeObserver(look);
    watch.observe(room.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => button.current?.focus(), []);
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
      <button ref={button} type="button" className="leads-back" title={`${t("回到白板")}  Esc`} onClick={back}>
        <Icon name="back" size={15} />
        <span className="cut">{page.text || t("网页")}</span>
      </button>
      <div ref={room}>
        {size && (
          <iframe
            title={page.text || page.id}
            sandbox=""
            srcDoc={page.html + STAYS}
            style={{ width: page.w, height: size.h / scale, transform: `scale(${scale})`, left: (size.w - page.w * scale) / 2 }}
          />
        )}
      </div>
    </div>
  );
}
