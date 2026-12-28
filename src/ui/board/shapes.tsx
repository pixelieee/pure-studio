// How the shapes of a board look. All of it is SVG, so that the same drawing can be sent as a picture (picture.ts).
import { memo, type ReactNode, useEffect, useState } from "react";
import { type Board, INSET, LINE, linesOf, type Measure, NOTE, type Point, roomOf, type Shape, wayOf } from "../../shared/board.ts";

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

/** What a page on the board shows, once it is there; null while it runs, as it is out of reach then. */
export const drawnIn = (id: string): Document | null => {
  const page = document.getElementById(PAGE + id)?.querySelector("iframe")?.contentDocument;
  return page?.body?.childNodes.length ? page : null;
};

/** A page that runs right on the board: at an address of its own, from which it reaches nothing. */
function Running({ title, html }: { title: string; html: string }): ReactNode {
  const [address, setAddress] = useState("");
  useEffect(() => {
    let on = true;
    void window.studio.runPage(html).then((a) => on && setAddress(a));
    return () => {
      on = false;
    };
  }, [html]);
  return address && <iframe key={address} className="works" title={title} sandbox="allow-scripts allow-forms" src={address} />;
}

/** `writes`: its text is being written, in a field above it. `runs`: which start of the page this is, 0 while it is at rest. */
export const ShapeView = memo(function ShapeView({
  board,
  shape: s,
  writes,
  runs = 0,
}: {
  board: Board;
  shape: Shape;
  writes: boolean;
  runs?: number;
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
        <g className="a-page">
          <rect x={s.x} y={s.y} width={s.w} height={s.h} />
          {/* At rest it has no scripts and no network, and the pointer stays with the board. It is of the window's own origin, so
              that the window can tell which part of it lies where: never let it have scripts there. Other HTML gets a frame of its
              own: a loaded one that is given other HTML can stay blank here, beside another page. */}
          <foreignObject id={PAGE + s.id} x={s.x} y={s.y} width={s.w} height={s.h}>
            {runs ? (
              <Running key={runs} title={s.text || s.id} html={s.html} />
            ) : (
              <iframe key={s.html} title={s.text || s.id} sandbox="allow-same-origin" srcDoc={s.html} tabIndex={-1} />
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
