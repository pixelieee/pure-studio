// A picture over all of the window, with those around it one key away: larger and smaller at the wheel, and moved by hand.
import { type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { IconButton } from "../../parts/icons.tsx";

/** A step of the buttons and keys. */
const STEP = 1.25;
const MOST = 8;
/** A click may move so far, in px. */
const STILL = 4;

/** One of the pictures. `onWhite`: it is made for a white ground. */
export interface Seen {
  src: string;
  onWhite: boolean;
}

/** How it is seen: px of the window for one of the picture, and how far its middle is from the middle. Null: all of it. */
type Look = { scale: number; x: number; y: number } | null;

export function Gallery({ all, first, close }: { all: readonly Seen[]; first: number; close: () => void }): ReactNode {
  const { t } = useWords();
  const [at, setAt] = useState(first);
  const [look, setLook] = useState<Look>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; from: NonNullable<Look>; moved: boolean; ground: boolean } | null>(null);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => setRoom({ w: box.current!.clientWidth, h: box.current!.clientHeight }));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const shown = all[at]!;
  // A drawing is as sharp when it is large.
  const most = shown.src.startsWith("data:image/svg") ? MOST / 2 : 1;
  const fit = size.w ? Math.min(most, room.w / size.w, room.h / size.h) : 1;
  const seen = look ?? { scale: fit, x: 0, y: 0 };
  /** Never so far that it is out of sight; what fits stands in the middle. */
  const kept = ({ scale, x, y }: NonNullable<Look>): Look => {
    if (scale <= fit) return null;
    const far = (long: number, has: number) => Math.max(0, (long * scale - has) / 2);
    const [w, h] = [far(size.w, room.w), far(size.h, room.h)];
    return { scale, x: Math.min(w, Math.max(-w, x)), y: Math.min(h, Math.max(-h, y)) };
  };
  /** What is at `p`, from the middle of the window, stays there. */
  const zoom = (by: number, p = { x: 0, y: 0 }) => {
    const scale = Math.min(MOST, seen.scale * by);
    const k = scale / seen.scale;
    setLook(kept({ scale, x: p.x - (p.x - seen.x) * k, y: p.y - (p.y - seen.y) * k }));
  };
  const turn = (by: number) => {
    const to = at + by;
    if (to < 0 || to >= all.length) return;
    setAt(to);
    setLook(null);
    // Until it is there: it has a shape of its own.
    setSize({ w: 0, h: 0 });
  };
  const middle = (e: { clientX: number; clientY: number }) => {
    const { left, top, width, height } = box.current!.getBoundingClientRect();
    return { x: e.clientX - left - width / 2, y: e.clientY - top - height / 2 };
  };
  /** All of it, or as large as it is; one that is no larger than that, twice as large. */
  const other = (p?: { x: number; y: number }) => (look ? setLook(null) : zoom(fit < 1 ? 1 / fit : 2, p));
  const does = useRef({ zoom, turn, other, middle });
  does.current = { zoom, turn, other, middle };
  useEffect(() => {
    const el = box.current!;
    // React hears the wheel without the right to stop the page from it.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      does.current.zoom(Math.exp(-e.deltaY / 400), does.current.middle(e));
    };
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const { turn, zoom, other } = does.current;
      if (e.key === "ArrowLeft") turn(-1);
      else if (e.key === "ArrowRight") turn(1);
      else if (e.key === "+" || e.key === "=") zoom(STEP);
      else if (e.key === "-") zoom(1 / STEP);
      else if (e.key === "0") other();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", key, true);
    return () => {
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key, true);
    };
  }, []);
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, from: seen, moved: false, ground: e.target === box.current };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [x, y] = [e.clientX - d.x, e.clientY - d.y];
    d.moved ||= Math.hypot(x, y) > STILL;
    if (d.moved && look) setLook(kept({ ...d.from, x: d.from.x + x, y: d.from.y + y }));
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.ground && !d.moved) close();
  };
  const many = all.length > 1;
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a ground to move the picture on; the keys do the same */}
      <div
        ref={box}
        className={look ? "beheld" : "beheld is-all"}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onDoubleClick={(e) => e.target !== box.current && other(middle(e))}
      >
        <img
          key={at}
          src={shown.src}
          className={shown.onWhite ? "on-white" : undefined}
          alt={t("图")}
          draggable={false}
          onLoad={({ currentTarget: i }) => setSize({ w: i.naturalWidth, h: i.naturalHeight })}
          style={{
            width: size.w * seen.scale,
            height: size.h * seen.scale,
            transform: `translate(calc(-50% + ${seen.x}px), calc(-50% + ${seen.y}px))`,
          }}
        />
      </div>
      <div className="beheld-tools" role="toolbar" aria-label={t("图")}>
        {many && <span className="beheld-count">{`${at + 1} / ${all.length}`}</span>}
        <IconButton name="minus" label={`${t("缩小")}  -`} onClick={() => zoom(1 / STEP)} />
        <button type="button" title={`${look ? t("适应窗口") : t("原大")}  0`} onClick={() => other()}>
          {Math.round(seen.scale * 100)}%
        </button>
        <IconButton name="plus" label={`${t("放大")}  +`} onClick={() => zoom(STEP)} />
        <IconButton name="x" label={`${t("关闭")}  Esc`} onClick={close} />
      </div>
      {many && (
        <>
          <span className="beheld-turn is-left">
            {at > 0 && <IconButton name="next" size={20} label={`${t("上一张")}  ←`} onClick={() => turn(-1)} />}
          </span>
          <span className="beheld-turn is-right">
            {at < all.length - 1 && <IconButton name="next" size={20} label={`${t("下一张")}  →`} onClick={() => turn(1)} />}
          </span>
        </>
      )}
    </>
  );
}
