// The board of a task: boxes, words, arrows, lines by hand and remarks, on a ground without end. What is on it goes into the
// next message as words and as a picture.
import {
  type KeyboardEvent as ReactKey,
  type ReactNode,
  type PointerEvent as ReactPointer,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  changed,
  type End,
  isStill,
  LEAST,
  moved,
  nextId,
  type Point,
  roomOf,
  roomOfAll,
  type Shape,
  type Board as Shapes,
  shapeAt,
  USUAL,
  without,
} from "../../shared/board.ts";
import { own } from "../../shared/program.ts";
import { useWords } from "../context.ts";
import { useKept } from "../pane/kept.ts";
import { again, back, draw, drawnOf, keep, loadBoard } from "../state/board.ts";
import type { Task } from "../state/state.ts";
import { say } from "../state/tasks/messages.ts";
import { toMessage } from "../state/view.ts";
import { toWork } from "../words.ts";
import { useAlone } from "./alone.ts";
import { useAsked } from "./asked.ts";
import { PageBar, RunMenu } from "./page-bar.tsx";
import { PageHead } from "./page-head.tsx";
import { placeOf, ThePart } from "./part.tsx";
import { changedPart, elementOf, type Page, type Part, partAt } from "./pick.ts";
import { nameOf, useRuns } from "./runs.ts";
import { drawnIn, measure, ShapeView } from "./shapes.tsx";
import { useShown } from "./shown.ts";
import { useSketched } from "./sketched.ts";
import { TOOLS, type Tool, Tools } from "./tools.tsx";
import { byWheel, FIRST, fitted, inRows, inWindow, onBoard, type View, zoomed } from "./view.ts";
import { Writes } from "./writes.tsx";

/** So far beside a line a click still means it, in px of the window. */
const REACH = 6;
const CORNERS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;

/** What the pointer does while it is down. `was`: the board, or the view, as it was before. */
type Deed =
  | { does: "pan"; at: Point; was: View }
  | { does: "move"; at: Point; was: Shapes; ids: ReadonlySet<string>; goes: boolean }
  | { does: "size"; was: Shapes; id: string; fixed: Point; goes: boolean }
  | { does: "frame"; at: Point; to: Point }
  | { does: "make"; at: Point; id: string; was: Shapes; goes: boolean };

/** What has a use of the pointer of its own. */
const OURS = ".board-tools, .page-name :is(button, .menu), .page-head, .part-acts, .remark, textarea";

const isLine = (s: Shape): boolean => s.kind === "arrow" || s.kind === "pen";

const framed = (a: Point, b: Point) => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
});

export function Board({ task, on }: { task: Task; on: boolean }): ReactNode {
  const { t, lang } = useWords();
  const { id } = task;
  const { now: board, past, next, drew, asked } = drawnOf(task);
  const box = useRef<HTMLDivElement>(null);
  const drawing = useRef<SVGGElement>(null);
  const [view, setView] = useKept<View | null>(`board ${id}`, null);
  const [tool, setTool] = useKept<Tool>(`board tool ${id}`, "select");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [writes, setWrites] = useState("");
  /** The page that is looked at by itself. */
  const [alone, setAlone] = useState("");
  /** The part of a page that was clicked on, and the one under the pointer. */
  const [part, setPart] = useState<Part | null>(null);
  const [near, setNear] = useState<Part | null>(null);
  const { runs, trails, run, leadBack, stop } = useRuns(board, box, alone, () => leave());
  const pages = inRows(board.filter((s) => s.kind === "page"));
  const page = pages.find((s) => s.id === alone);
  /** Where it has led to. */
  const led = tool === "use" ? pages.find((s) => s.id === trails[alone]?.way.at(-1)) : undefined;
  /** What is there to be seen. */
  const there = page ? board.filter((s) => s.kind !== "page" || s === page) : board;
  /** The tool from before a page that can be used was looked at by itself. */
  const had = useRef<Tool | null>(null);
  // The pointer can be faster than the drawing: what it does is known at once, and drawn as soon as may be.
  const doing = useRef<Deed | null>(null);
  const [frame, setFrame] = useState<{ at: Point; to: Point } | null>(null);
  const [pans, setPans] = useState(false);
  const setDeed = (d: Deed | null) => {
    doing.current = d;
    setFrame(d?.does === "frame" ? d : null);
    setPans(d?.does === "pan");
  };
  const [space, setSpace] = useState(false);
  const v = view ?? FIRST;
  useEffect(() => void loadBoard(task), [task]);
  const begun = task.thread.items.length > 0;
  useEffect(() => {
    if (begun) keep(id);
  }, [begun, id]);
  const fit = () => {
    const room = roomOfAll(drawnOf(task).now, measure);
    const { clientWidth: w, clientHeight: h } = box.current!;
    setView(room ? fitted(room, w, h) : FIRST);
  };
  // One that was drawn before is seen whole when it comes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as soon as there is something
  useLayoutEffect(() => {
    if (on && !view && board.length) fit();
  }, [on, !!board.length]);
  const busy = () => !!doing.current || !!writes || !!page;
  useShown({ on, drew, board, box, view, setView, busy, alone: !!page });
  useAlone(page, box, view, setView, board);
  const look = (one: string) => {
    setPart(null);
    setNear(null);
    setChosen(new Set());
    leadBack(one, true);
    if (tool !== "use" && pages.some((s) => s.id === one && !isStill(s.html))) {
      had.current ??= tool;
      setTool("use");
    }
    setAlone(one);
  };
  const lit = useAsked({ on, asked, alone: !!page, look: (one) => (one ? look(one) : leave()), board, box, view, setView, busy });
  const leave = () => {
    if (had.current && tool === "use") setTool(had.current);
    had.current = null;
    setPart(null);
    setAlone("");
    box.current?.focus();
  };
  useEffect(() => {
    if (on) box.current?.focus();
  }, [on]);
  // React hears the wheel without the right to stop the page from it.
  const seen = useRef(v);
  seen.current = v;
  // biome-ignore lint/correctness/useExhaustiveDependencies: it reads the view as it is then
  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest(".board-tools, .page-head")) return;
      e.preventDefault();
      const was = seen.current;
      const { left, top } = el.getBoundingClientRect();
      if (e.ctrlKey) return setView(zoomed(was, byWheel(e.deltaY), { x: e.clientX - left, y: e.clientY - top }));
      const [dx, dy] = e.shiftKey ? [e.deltaY, e.deltaX] : [e.deltaX, e.deltaY];
      setView({ ...was, x: was.x + dx / was.scale, y: was.y + dy / was.scale });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const pointOf = (e: { clientX: number; clientY: number }): Point => {
    const { left, top } = box.current!.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top };
  };
  const at = (e: { clientX: number; clientY: number }) => onBoard(v, pointOf(e));
  const under = (p: Point) => shapeAt(there, p, REACH / v.scale, measure);
  const endAt = (p: Point, not = ""): End => {
    const s = shapeAt(
      board.filter((o) => o.kind !== "arrow" && o.kind !== "pen" && o.id !== not),
      p,
      REACH / v.scale,
      measure,
    );
    return s ? { on: s.id } : p;
  };
  const partUnder = (p: Point): Part | null => {
    const s = under(p);
    const drawn = s?.kind === "page" && drawnIn(s.id);
    return drawn ? partAt(s, drawn, p) : null;
  };
  const write = (one: string) => {
    setChosen(new Set([one]));
    setWrites(one);
  };
  const take = (what: Tool) => {
    setTool(what);
    setPart(null);
    setNear(null);
    if (what === "use") setChosen(new Set());
  };
  const down = (e: ReactPointer) => {
    if ((e.target as Element).closest(OURS)) return;
    setPart(null);
    setNear(null);
    // From here on it is the user who decides what is in sight.
    if (!view) setView(FIRST);
    const p = at(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.button === 1 || (e.button === 0 && (space || tool === "use"))) return setDeed({ does: "pan", at: pointOf(e), was: v });
    if (e.button !== 0) return;
    if (tool === "select") {
      const corner = (e.target as Element).getAttribute("data-corner");
      const one = [...chosen][0] ?? "";
      const room = corner && roomOf(board, board.find((s) => s.id === one)!, measure);
      if (room) {
        const [cx, cy] = CORNERS[Number(corner)]!;
        return setDeed({
          does: "size",
          was: board,
          id: one,
          fixed: { x: room.x + (1 - cx) * room.w, y: room.y + (1 - cy) * room.h },
          goes: false,
        });
      }
      const name = (e.target as Element).closest<HTMLElement>(".page-name")?.dataset.of;
      const s = board.find((o) => o.id === name) ?? under(p);
      if (!s) {
        if (!e.shiftKey) setChosen(new Set());
        return setDeed({ does: "frame", at: p, to: p });
      }
      // It stays where it is while it is looked at by itself, and a click picks a part of it.
      if (s === page) {
        setChosen(new Set());
        return setDeed({ does: "move", at: p, was: board, ids: new Set([s.id]), goes: false });
      }
      const ids = e.shiftKey
        ? new Set(chosen.has(s.id) ? [...chosen].filter((c) => c !== s.id) : [...chosen, s.id])
        : chosen.has(s.id)
          ? chosen
          : new Set([s.id]);
      setChosen(ids);
      return setDeed({ does: "move", at: p, was: board, ids, goes: false });
    }
    if (tool === "use") return;
    const name = nextId(board, tool);
    setChosen(new Set());
    setDeed({ does: "make", at: p, id: name, was: board, goes: false });
  };
  const move = (e: ReactPointer) => {
    const deed = doing.current;
    if (!deed) {
      const over = tool === "select" && !space && !(e.target as Element).closest(OURS) ? partUnder(at(e)) : null;
      if (over?.page !== near?.page || over?.path.join() !== near?.path.join()) setNear(over);
      return;
    }
    if (deed.does === "pan") {
      const p = pointOf(e);
      return setView({ ...v, x: deed.was.x - (p.x - deed.at.x) / v.scale, y: deed.was.y - (p.y - deed.at.y) / v.scale });
    }
    const p = at(e);
    if (deed.does === "frame") return setDeed({ ...deed, to: p });
    const put = (f: (was: Shapes) => Shapes) => {
      // What the agent draws meanwhile stays, and what the user moves is where the user puts it.
      const news = f(deed.was).filter((s, i) => s !== deed.was[i]);
      draw(id, (is) => changed(is, { put: news, remove: [] }), deed.goes);
      if (!deed.goes) setDeed({ ...deed, goes: true });
    };
    if (deed.does === "size") {
      const { fixed } = deed;
      const [w, h] = [Math.max(LEAST.w, Math.abs(p.x - fixed.x)), Math.max(LEAST.h, Math.abs(p.y - fixed.y))];
      return put((was) =>
        was.map((s) =>
          s.id === deed.id && (s.kind === "box" || s.kind === "page")
            ? { ...s, x: p.x < fixed.x ? fixed.x - w : fixed.x, y: p.y < fixed.y ? fixed.y - h : fixed.y, w, h }
            : s,
        ),
      );
    }
    const far = Math.hypot(p.x - deed.at.x, p.y - deed.at.y) * v.scale;
    if (!deed.goes && far < 4) return;
    if (deed.does === "move")
      return page && deed.ids.has(page.id) ? undefined : put((was) => moved(was, deed.ids, p.x - deed.at.x, p.y - deed.at.y));
    const { at: from } = deed;
    if (tool === "box")
      put((was) => [
        ...was,
        {
          id: deed.id,
          kind: "box",
          x: Math.min(from.x, p.x),
          y: Math.min(from.y, p.y),
          w: Math.max(LEAST.w, Math.abs(p.x - from.x)),
          h: Math.max(LEAST.h, Math.abs(p.y - from.y)),
          text: "",
        },
      ]);
    if (tool === "arrow") {
      const start = endAt(from);
      put((was) => [...was, { id: deed.id, kind: "arrow", from: start, to: endAt(p, "on" in start ? start.on : ""), text: "" }]);
    }
    if (tool === "pen") {
      // All the places it came by, also those between two drawings of the window.
      const by = e.nativeEvent.getCoalescedEvents().map(at);
      const points = by.length ? by : [p];
      const more = (is: Shapes): Shapes => {
        const line = is.find((s) => s.id === deed.id);
        if (line?.kind !== "pen") return [...is, { id: deed.id, kind: "pen", points: [from, ...points] }];
        return is.map((s) => (s === line ? { ...line, points: [...line.points, ...points] } : s));
      };
      draw(id, more, deed.goes);
      setDeed({ ...deed, goes: true });
    }
  };
  const up = () => {
    const deed = doing.current;
    if (!deed) return;
    setDeed(null);
    if (deed.does === "pan") {
      const s = under(onBoard(v, deed.at));
      const goes = Math.hypot(v.x - deed.was.x, v.y - deed.was.y) * v.scale >= 4;
      if (tool === "use" && !goes && s?.kind === "page" && !isStill(s.html) && !runs[s.id]) run(s.id);
      return;
    }
    if (deed.does === "frame") {
      const [l, r] = [Math.min(deed.at.x, deed.to.x), Math.max(deed.at.x, deed.to.x)];
      const [a, b] = [Math.min(deed.at.y, deed.to.y), Math.max(deed.at.y, deed.to.y)];
      if (r - l < 3 && b - a < 3) return;
      const inside = board.filter((s) => {
        const room = roomOf(board, s, measure);
        return room && room.x >= l && room.y >= a && room.x + room.w <= r && room.y + room.h <= b;
      });
      return setChosen(new Set([...chosen, ...inside.map((s) => s.id)]));
    }
    // A click, and no way that the page was moved.
    if (deed.does === "move" && !deed.goes && deed.ids.size === 1) return setPart(partUnder(deed.at));
    if (deed.does !== "make") return;
    const { x, y } = deed.at;
    if (!deed.goes) {
      if (tool === "box")
        draw(id, (is) => [...is, { id: deed.id, kind: "box", x: x - USUAL.w / 2, y: y - USUAL.h / 2, ...USUAL, text: "" }]);
      else if (tool === "text" || tool === "note") draw(id, (is) => [...is, { id: deed.id, kind: tool, x, y: y - 10, text: "" }]);
      else return;
    }
    if (tool === "pen") return;
    setTool("select");
    if (tool === "arrow") setChosen(new Set([deed.id]));
    else write(deed.id);
  };
  const twice = (e: { clientX: number; clientY: number; target: EventTarget }) => {
    if ((tool !== "select" && tool !== "use") || (e.target as Element).closest(OURS)) return;
    const p = at(e);
    const s = under(p);
    if (s?.kind === "page") {
      return s === page || (tool === "use" && runs[s.id]) ? undefined : look(s.id);
    }
    if (tool === "use") return;
    if (s && s.kind !== "pen") return write(s.id);
    if (s) return;
    const name = nextId(board, "text");
    draw(id, (is) => [...is, { id: name, kind: "text", x: p.x, y: p.y - 10, text: "" }]);
    write(name);
  };
  const written = (text: string) => {
    const one = writes;
    setWrites("");
    box.current?.focus();
    const s = board.find((o) => o.id === one);
    if (!s || s.kind === "pen") return;
    // Words that are none leave nothing behind.
    if (!text.trim() && (s.kind === "text" || s.kind === "note")) return draw(id, (is) => without(is, new Set([one])), true);
    if (text !== s.text) draw(id, (is) => is.map((o) => (o.id === one ? ({ ...o, text } as Shape) : o)), !s.text);
  };
  const key = (e: ReactKey) => {
    if ((e.target as Element).closest("textarea, .page-head .menu")) return;
    const does = (f: () => void) => {
      e.preventDefault();
      e.stopPropagation();
      f();
    };
    const mod = e.ctrlKey || e.metaKey;
    const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (page && turn && !part && !mod && !e.altKey && !e.shiftKey) {
      const to = pages[pages.indexOf(led ?? page) + turn];
      return does(() => to && look(to.id));
    }
    if (mod && e.key.toLowerCase() === "z") return does(() => (e.shiftKey ? again(id) : back(id)));
    if (mod && e.key.toLowerCase() === "y") return does(() => again(id));
    if (mod && e.key.toLowerCase() === "a") return does(() => (take("select"), setChosen(new Set(board.map((s) => s.id)))));
    if (mod || e.altKey) return;
    if (e.key === " " && e.target === box.current) return does(() => setSpace(true));
    if (part && e.key === "Escape") return does(() => setPart(null));
    if ((e.key === "Delete" || e.key === "Backspace") && (chosen.size || part))
      return does(() => {
        if (part)
          return rewrite(
            part.page,
            changedPart(part, (it) => it.remove()),
            null,
          );
        draw(id, (is) => without(is, chosen));
        setChosen(new Set());
      });
    if (e.key === "Escape" && ((tool !== "select" && tool !== "use") || chosen.size))
      return does(() => {
        setTool("select");
        setChosen(new Set());
      });
    if (page && e.key === "Escape") return does(led ? () => leadBack(page.id) : leave);
    const one = chosen.size === 1 && board.find((s) => chosen.has(s.id));
    if (e.key === "Enter" && one && one.kind !== "pen") return does(() => write(one.id));
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step && chosen.size)
      return does(() => draw(id, (is) => moved(is, chosen, step[0]! * (e.shiftKey ? 10 : 1), step[1]! * (e.shiftKey ? 10 : 1))));
    const other = TOOLS.find(([, , k]) => k === e.key.toUpperCase());
    if (other) does(() => take(other[0]));
  };
  const rewrite = (one: string, html: string, next: Part | null) => {
    draw(id, (is) => is.map((s) => (s.id === one && s.kind === "page" ? own(s, html) : s)));
    setPart(next);
    box.current?.focus();
  };
  useSketched(task, board, drawing);
  const only = chosen.size === 1 ? board.find((s) => chosen.has(s.id)) : undefined;
  const text = board.find((s) => s.id === writes);
  const still = pages.filter((s) => isStill(s.html));
  const works = pages.filter((s) => !isStill(s.html));
  const enliven = (which: readonly Page[]) => {
    void say(
      task,
      toWork(
        which.map((s) => s.text || s.id),
        lang,
      ),
      [],
    );
    setAlone("");
    toMessage();
  };
  const head = (page: Page) => (
    <PageHead
      page={led ?? page}
      all={pages}
      look={look}
      back={led ? () => leadBack(page.id) : leave}
      backTo={led ? nameOf(board, trails[page.id]?.way.at(-2) ?? page.id) : ""}
      more={still.length > 1}
      holds={tool !== "use"}
      again={() => run(page.id)}
      {...(begun && { enliven: (all) => enliven(all ? still : [led ?? page]) })}
    />
  );
  /** Where a part is, as long as the page is the one it was found in and is drawn. */
  const found = (one: Part | null) => {
    const of = one && board.find((s) => s.id === one.page);
    if (!one || !of || of.kind !== "page" || of.html !== one.html) return null;
    const drawn = drawnIn(of.id);
    return drawn && elementOf(drawn, one.path) ? { page: of, part: one, drawn } : null;
  };
  const [clicked, over] = [found(part), found(near)];
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a ground to draw on
    <div
      ref={box}
      className={`board is-${space || pans ? "hand" : tool}`}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: it has keys of its own
      tabIndex={0}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setDeed(null)}
      onPointerLeave={() => setNear(null)}
      onDoubleClick={twice}
      onKeyDown={key}
      onKeyUp={(e) => e.key === " " && setSpace(false)}
      onBlur={() => setSpace(false)}
    >
      <svg aria-label={t("白板")} role="img">
        <g transform={`scale(${v.scale}) translate(${-v.x} ${-v.y})`}>
          <g ref={drawing}>
            {[...board.filter((s) => s.kind === "arrow"), ...board.filter((s) => s.kind !== "arrow")].map((s) => {
              const away = !there.includes(s);
              // One that runs goes on out of sight.
              if (away && !runs[s.id]) return null;
              const how = { runs: runs[s.id] ?? 0, trail: trails[s.id], holds: tool !== "use", away };
              return <ShapeView key={s.id} board={board} shape={s} writes={s.id === writes} {...how} />;
            })}
          </g>
          {board.map(
            (s) =>
              isLine(s) &&
              chosen.has(s.id) && (
                <g key={s.id} className="chosen">
                  <ShapeView board={board} shape={s} writes={s.id === writes} />
                </g>
              ),
          )}
        </g>
        {board.map((s) => {
          const room = !clicked && !isLine(s) && chosen.has(s.id) && s.id !== writes && roomOf(board, s, measure);
          if (!room) return null;
          const { x, y } = inWindow(v, room);
          return (
            <rect key={s.id} className="chosen" x={x - 3} y={y - 3} width={room.w * v.scale + 6} height={room.h * v.scale + 6} rx={6} />
          );
        })}
        {(only?.kind === "box" || only?.kind === "page") &&
          !writes &&
          !clicked &&
          CORNERS.map(([cx, cy], i) => {
            const room = roomOf(board, only, measure)!;
            const p = inWindow(v, { x: room.x + cx * room.w, y: room.y + cy * room.h });
            return (
              <rect
                key={`${cx} ${cy}`}
                className={cx === cy ? "corner-of" : "corner-of is-other"}
                data-corner={i}
                x={p.x - 4 + (cx ? 3 : -3)}
                y={p.y - 4 + (cy ? 3 : -3)}
                width={8}
                height={8}
                rx={2}
              />
            );
          })}
        {there.map((s) => {
          const room = lit.ids.includes(s.id) && roomOf(board, s, measure);
          if (!room) return null;
          const { x, y } = inWindow(v, room);
          const [width, height] = [room.w * v.scale + 8, room.h * v.scale + 8];
          return <rect key={`${s.id} ${lit.time}`} className="asked-for" x={x - 4} y={y - 4} width={width} height={height} rx={6} />;
        })}
        {frame && <rect className="frame" {...framed(inWindow(v, frame.at), inWindow(v, frame.to))} />}
      </svg>
      {pages.map(
        (s) =>
          !page &&
          s.id !== writes && (
            <PageBar
              key={s.id}
              page={s}
              view={v}
              runs={!!runs[s.id]}
              leads={tool === "use" ? nameOf(board, trails[s.id]?.way.at(-1)) : ""}
              run={() => {
                take("use");
                run(s.id);
              }}
              back={() => leadBack(s.id)}
              stop={() => stop(s.id)}
              whole={() => look(s.id)}
            />
          ),
      )}
      {over && near?.path.join() !== part?.path.join() && (
        <i className="near-part" style={placeOf(over.page, elementOf(over.drawn, over.part.path)!, v)} />
      )}
      {clicked && (
        <ThePart
          key={clicked.part.path.join()}
          {...clicked}
          held={!!runs[clicked.page.id]}
          view={v}
          pick={setPart}
          change={(html, next) => rewrite(clicked.page.id, html, next)}
          leave={() => setPart(null)}
        />
      )}
      {text && text.kind !== "pen" && <Writes key={writes} board={board} shape={text} view={v} done={written} />}
      <Tools
        tool={tool}
        take={take}
        back={past.length ? () => back(id) : undefined}
        again={next.length ? () => again(id) : undefined}
        scale={v.scale}
        fit={fit}
      >
        {works.length > 1 && <span className="split" />}
        {works.length > 1 && <RunMenu pages={works} pick={look} />}
      </Tools>
      {page && head(page)}
    </div>
  );
}
