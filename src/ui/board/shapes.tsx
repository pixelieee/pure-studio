// How the shapes of a board look. All of it is SVG, so that the same drawing can be sent as a picture (picture.ts).
import { memo, type ReactNode, type SyntheticEvent, useCallback, useEffect, useRef, useState } from "react";
import { type Board, INSET, LINE, linesOf, type Measure, NOTE, type Point, roomOf, type Shape, wayOf } from "../../shared/board.ts";
import { isRead, othersIn, placesOf, sameBut, type Tweak, withValue } from "../../shared/tweaks.ts";
import { withData } from "./data/data.ts";
import { redrawn } from "./drawn.ts";
import { isShown, MOST, useFirstLook } from "./first-look.ts";
import type { Trail } from "./runs.ts";

let pen: CanvasRenderingContext2D | null | undefined;
/** As wide as the window draws it. */
export const measure: Measure = (text) => {
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) return text.length * 8;
  pen.font = `14px ${getComputedStyle(document.documentElement).getPropertyValue("--text")}`;
  return pen.measureText(text).width;
};

function Words({ lines, x, y, middle = false }: { lines: readonly string[]; x: number; y: number; middle?: boolean }): ReactNode {
  return (
    <text textAnchor={middle ? "middle" : "start"}>
      {lines.map((l, i) => (
        <tspan key={i} x={x} y={y + i * LINE + 15}>
          {l}
        </tspan>
      ))}
    </text>
  );
}

/** A line by hand, its corners rounded off. */
function smooth(points: readonly Point[]): string {
  const [first, ...rest] = points;
  let d = `M${first!.x} ${first!.y}`;
  rest.forEach((p, i) => {
    const next = rest[i + 1];
    d += next ? `Q${p.x} ${p.y} ${(p.x + next.x) / 2} ${(p.y + next.y) / 2}` : `L${p.x} ${p.y}`;
  });
  return d;
}

const HEAD = 9;
function head([from, to]: readonly [Point, Point]): string {
  const at = Math.atan2(to.y - from.y, to.x - from.x);
  const wing = (by: number) => `${to.x - HEAD * Math.cos(at + by)} ${to.y - HEAD * Math.sin(at + by)}`;
  return `M${wing(0.45)}L${to.x} ${to.y}L${wing(-0.45)}`;
}

/** What the frame of a page is called, before the name of the shape. */
export const PAGE = "page of ";

/** All that a page of the board is drawn in now. */
export const framesOf = (id: string): HTMLIFrameElement[] => [...(document.getElementById(PAGE + id)?.querySelectorAll("iframe") ?? [])];

/** What a page on the board shows, once it is there; null while it is used, as it is out of reach then. */
export const drawnIn = (id: string): Document | null => {
  const page = document.getElementById(PAGE + id)?.querySelector<HTMLIFrameElement>("iframe:not(.works)")?.contentDocument;
  return page?.body?.childNodes.length ? page : null;
};

/** Where its parts were scrolled to. */
function scrolled({ currentTarget }: SyntheticEvent<HTMLIFrameElement>): void {
  for (const e of currentTarget.contentDocument?.querySelectorAll("[data-held-at]") ?? [])
    [e.scrollTop, e.scrollLeft] = e.getAttribute("data-held-at")!.split(" ").map(Number) as [number, number];
  redrawn();
}

const NONE: readonly Tweak[] = [];

const boardOf = (frame: HTMLElement | null) => frame?.closest<HTMLElement>(".board");

/**
 * A page that runs right on the board: at an address of its own, from which it reaches nothing. `holds`: another tool is taken
 * than the one to use it with. Then it is seen as it is at this moment, without scripts, so that its parts can be picked like those
 * of a page at rest; it waits below that, and goes on from there afterwards. Another value of one of its `tweaks` is told to it, and it goes on
 * too, unless a script of it looks at that: then it begins anew, as for any other HTML.
 */
function Running({
  title,
  html,
  tweaks = NONE,
  holds,
  away,
  keys,
}: {
  title: string;
  html: string;
  tweaks?: readonly Tweak[] | undefined;
  holds: boolean;
  away: boolean;
  /** It came in the place of another one, and has the keyboard as that had. */
  keys: boolean;
}): ReactNode {
  const [address, setAddress] = useState("");
  const [now, setNow] = useState("");
  /** What it was begun with. */
  const [begun, setBegun] = useState(html);
  if (begun !== html && (!sameBut(tweaks, begun, html) || othersIn(html, begun, tweaks).some(({ tweak }) => isRead(html, tweak))))
    setBegun(html);
  /** What it has been told. */
  const told = useRef(begun);
  const tell = (since: string) => {
    for (const { tweak, at } of othersIn(html, since, tweaks))
      frame.current?.contentWindow?.postMessage({ set: [tweak.sets, at.value, at.where] }, "*");
    told.current = html;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: as soon as its HTML is another one
  useEffect(() => tell(told.current), [html]);
  /** A style that was told to it stands in no text of it. */
  const styled = useRef((is: string) => is);
  styled.current = (is) =>
    tweaks
      .filter((k) => k.sets.startsWith("--"))
      .reduce((all, k) => placesOf(html, k).reduce((now, { value, where }) => withValue(now, k, value, where), all), is);
  const frame = useRef<HTMLIFrameElement>(null);
  const ask = useCallback(() => holds && frame.current?.contentWindow?.postMessage({ hold: true }, "*"), [holds]);
  useEffect(() => {
    setNow("");
    if (!holds) return;
    // What the page says may be anything: it is shown as any page at rest is.
    const hear = (e: MessageEvent<unknown>) => {
      if (!frame.current || e.source !== frame.current.contentWindow || typeof e.data !== "object" || !e.data) return;
      if (!("now" in e.data) || typeof e.data.now !== "string" || e.data.now.length > MOST) return;
      removeEventListener("message", hear);
      setNow(styled.current(e.data.now));
    };
    addEventListener("message", hear);
    ask();
    return () => removeEventListener("message", hear);
  }, [holds, ask]);
  useEffect(() => {
    let on = true;
    // What is in its files may be another by now.
    void withData(begun, true)
      .then((html) => window.studio.runPage(html))
      .then((a) => on && setAddress(a));
    return () => {
      on = false;
    };
  }, [begun]);
  // A key that comes while the page still loads would be lost in it: until then the board has the keyboard, and knows Escape too.
  const loaded = useRef({ address: "", times: 0 });
  useEffect(() => {
    if (!keys || !address) return;
    (loaded.current.address === address && loaded.current.times > 1 ? frame.current : boardOf(frame.current))?.focus({
      preventScroll: true,
    });
  }, [keys, address]);
  const load = () => {
    // The first one only waits for its size (run-page.ts).
    loaded.current = { address, times: loaded.current.address === address ? loaded.current.times + 1 : 1 };
    tell(begun);
    ask();
    if (keys && loaded.current.times > 1 && document.activeElement === boardOf(frame.current))
      frame.current?.focus({ preventScroll: true });
  };
  return (
    address && (
      <div className={away ? "runs is-away" : "runs"} inert={away}>
        <iframe
          key={address}
          ref={frame}
          className="works"
          title={title}
          sandbox="allow-scripts allow-forms"
          src={address}
          onLoad={load}
          inert={holds}
        />
        {now && <iframe title={title} sandbox="allow-same-origin" srcDoc={now} tabIndex={-1} onLoad={scrolled} />}
      </div>
    )
  );
}

/** A page at rest: no scripts, no network, and the pointer stays with the board. It is of the window's own origin, so that the
 *  window can tell which part of it lies where: never let it have scripts there. Other HTML gets a frame of its own: a loaded
 *  one that is given other HTML can stay blank here, beside another page. Until that is loaded the one before is seen. */
function AtRest({ page }: { page: Extract<Shape, { kind: "page" }> }): ReactNode {
  const look = useFirstLook(page);
  const [frames, setFrames] = useState([{ n: 0, html: look, look }]);
  const last = frames.at(-1)!;
  if (last.look !== look) {
    const seen = frames[0]!;
    setFrames(isShown(drawnIn(page.id), look) ? [{ ...seen, look }] : [seen, { n: last.n + 1, html: look, look }]);
  }
  const { n } = frames[0]!;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once another frame is the one that is seen
  useEffect(redrawn, [n]);
  return frames.map((f, i) => (
    <iframe
      key={f.n}
      className={i ? "comes" : undefined}
      title={page.text || page.id}
      sandbox="allow-same-origin"
      srcDoc={f.html}
      tabIndex={-1}
      onLoad={(e) => {
        scrolled(e);
        if (i) setFrames((all) => all.filter((o) => o.n >= f.n));
      }}
    />
  ));
}

/** `writes`: its text is being written, in a field above it. `runs`: which start of the page this is, 0 while it is at rest.
 *  `trail`: where it has led to since. `holds`: as it runs, it can't be used now. `away`: it is not to be seen, and goes on. */
export const ShapeView = memo(function ShapeView({
  board,
  shape: s,
  writes,
  runs = 0,
  trail,
  holds = false,
  away = false,
}: {
  board: Board;
  shape: Shape;
  writes: boolean;
  runs?: number;
  trail?: Trail;
  holds?: boolean;
  away?: boolean;
}): ReactNode {
  const room = roomOf(board, s, measure);
  if (!room) return null;
  switch (s.kind) {
    case "box": {
      const lines = writes ? [] : linesOf(s.text, s.w - 2 * INSET, measure);
      return (
        <g className="a-box">
          <rect x={room.x} y={room.y} width={room.w} height={room.h} rx={10} />
          <Words lines={lines} x={room.x + room.w / 2} y={room.y + (room.h - lines.length * LINE) / 2} middle />
        </g>
      );
    }
    case "page":
      return (
        <g className="a-page" display={away ? "none" : undefined}>
          <rect x={s.x} y={s.y} width={s.w} height={s.h} />
          <foreignObject id={PAGE + s.id} x={s.x} y={s.y} width={s.w} height={s.h}>
            {runs ? (
              // Where a page has led to is shown in its place. With another tool it is itself again: what is picked is of this page.
              [s.id, ...(trail?.been ?? [])].map((id) => {
                const it = board.find((o) => o.id === id);
                const here = holds || !board.some((o) => o.id === trail?.way.at(-1)) ? s.id : trail?.way.at(-1);
                return (
                  it?.kind === "page" && (
                    <Running
                      key={`${runs} ${id}`}
                      title={it.text || id}
                      html={it.html}
                      tweaks={it.tweaks}
                      holds={holds && id === s.id}
                      away={id !== here}
                      keys={!!trail && !holds && id === here}
                    />
                  )
                );
              })
            ) : (
              <AtRest page={s} />
            )}
          </foreignObject>
        </g>
      );
    case "text":
      return <g className="a-text">{!writes && <Words lines={s.text.split("\n")} x={s.x} y={s.y} />}</g>;
    case "note":
      return (
        <g className="a-note">
          <rect x={s.x} y={s.y} width={NOTE} height={room.h} rx={6} />
          {!writes && <Words lines={linesOf(s.text, NOTE - 2 * INSET, measure)} x={s.x + INSET} y={s.y + INSET} />}
        </g>
      );
    case "pen":
      return (
        <g className="a-pen">
          <path d={smooth(s.points)} />
        </g>
      );
    case "arrow": {
      const way = wayOf(board, s, measure)!;
      const [x, y] = [(way[0].x + way[1].x) / 2, (way[0].y + way[1].y) / 2];
      const wide = s.text ? measure(s.text) + 12 : 0;
      return (
        <g className="an-arrow">
          <path d={`M${way[0].x} ${way[0].y}L${way[1].x} ${way[1].y}`} />
          <path d={head(way)} />
          {s.text && !writes && (
            <>
              <rect x={x - wide / 2} y={y - LINE / 2} width={wide} height={LINE} />
              <Words lines={[s.text]} x={x} y={y - LINE / 2} middle />
            </>
          )}
        </g>
      );
    }
  }
});
