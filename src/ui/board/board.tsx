// The board of a task: boxes, words, arrows, lines by hand and remarks, on a ground without end. What is on it goes into the
// next message as words and as a picture.
import {
  type MouseEvent,
  type KeyboardEvent as ReactKey,
  type ReactNode,
  type PointerEvent as ReactPointer,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  around,
  changed,
  type End,
  isStill,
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
import { holderOf, own } from "../../shared/program.ts";
import { useWords } from "../context.ts";
import { useKept } from "../pane/kept.ts";
import { openMenu } from "../parts/context-menu.tsx";
import { chordIn } from "../parts/press.ts";
import { again, back, draw, drawnOf, keep, loadBoard } from "../state/board.ts";
import type { Task } from "../state/state.ts";
import { useAlone } from "./alone/alone.ts";
import { enliven } from "./alone/enliven.ts";
import { PageHead } from "./alone/page-head.tsx";
import { grown, loose, resized, within, withLock } from "./arrange.ts";
import { useAsked } from "./asked.ts";
import { useRoomBeside } from "./beside.ts";
import { useComments } from "./comments/comments.tsx";
import { useFresh } from "./data/data.ts";
import type { Deed } from "./deed.ts";
import { useDeeds } from "./deeds.ts";
import { useDrawn } from "./drawn.ts";
import { CORNERS, Marks } from "./marks.tsx";
import { PageBar, RunMenu } from "./page-bar.tsx";
import { ThePart } from "./part.tsx";
import { covers, elementOf, type Page, type Part, partAt, partStill, placeOf } from "./pick.ts";
import { Notes } from "./present/notes.tsx";
import { usePresent } from "./present/present.tsx";
import { Tweaks } from "./properties/tweaks.tsx";
import { nameOf, useRuns } from "./runs.ts";
import { SaveAll } from "./saving/save-menu.tsx";
import { drawnIn, measure, ShapeView } from "./shapes.tsx";
import { useShown } from "./shown.ts";
import { useSketched } from "./sketched.ts";
import { TOOLS, type Tool, Tools } from "./tools.tsx";
import { FIRST, fitted, inRows, onBoard, type View } from "./view.ts";
import { useWheel } from "./wheel.ts";
import { Writes } from "./writes.tsx";

/** So far beside a line a click still means it, in px of the window. */
const REACH = 6;

/** What has a use of the pointer of its own. */
const OURS =
  ".board-tools, .page-name :is(button, .menu), .page-head, .part-acts, .properties, .remark, .pin, .to-comments, .comment-list, .save-all, .save-all + .menu, textarea";

const isLine = (s: Shape): boolean => s.kind === "arrow" || s.kind === "pen";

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
  /** Whether what can be set in it is set now, and the page on the board for which. */
  const [tunes, setTunes] = useState("");
  /** Whether what a speaker says to it is written beside it. */
  const [notes, setNotes] = useState(false);
  /** The part of a page that was clicked on, and the one under the pointer. */
  const [part, setPart] = useState<Part | null>(null);
  const [near, setNear] = useState<Part | null>(null);
  const { runs, trails, run, leadBack, stop } = useRuns(board, box, alone, () => leave());
  useFresh(board, task.thread.running);
  const pages = inRows(board.filter((s) => s.kind === "page"));
  const page = pages.find((s) => s.id === alone);
  /** Where it has led to. */
  const led = tool === "use" ? pages.find((s) => s.id === trails[alone]?.way.at(-1)) : undefined;
  const tunable = page ? (tunes ? (led ?? page) : undefined) : pages.find((s) => s.id === tunes);
  const tuned = tunable?.tweaks?.length && !tunable.locked ? tunable : undefined;
  const noted = notes && !tuned ? (led ?? page) : undefined;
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
  useRoomBeside({ page: tuned ?? noted, alone: !!page, box, view, setView });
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
  const { present, stage } = usePresent(pages, (last) => (page ? look(last) : box.current?.focus()));
  useEffect(() => {
    if (on) box.current?.focus();
  }, [on]);
  useWheel(box, v, setView);
  const talk = useComments({
    ...{ task, board, page, box, view: v, setView, busy: () => false, uses: tool === "use" },
    look: (one) => (one ? look(one) : leave()),
    ran: (one) => !!runs[one],
    taken: !!part || !!tuned,
  });
  const pointOf = (e: { clientX: number; clientY: number }): Point => {
    const { left, top } = box.current!.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top };
  };
  const at = (e: { clientX: number; clientY: number }) => onBoard(v, pointOf(e));
  /** A locked page is still there to be looked into. */
  const held = (s: Shape) => !!s.locked && s.kind !== "page";
  const under = (p: Point, all = false) => shapeAt(all ? there : there.filter((s) => !held(s)), p, REACH / v.scale, measure);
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
    if (e.button === 2 || (e.target as Element).closest(OURS)) return;
    setPart(null);
    setNear(null);
    talk.leave(true);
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
        return setDeed({ does: "move", at: p, was: board, ids: new Set([s.id]), one: s.id, had: false, goes: false });
      }
      const its = grown(board, [s.id]);
      const had = chosen.has(s.id);
      const ids = e.shiftKey ? new Set(had ? [...chosen].filter((c) => !its.has(c)) : [...chosen, ...its]) : had ? chosen : its;
      setChosen(ids);
      return setDeed({ does: "move", at: p, was: board, ids, one: s.id, had: had && !e.shiftKey, goes: false });
    }
    if (tool === "use") return;
    const name = tool === "comment" ? "" : nextId(board, tool);
    setChosen(new Set());
    setDeed({ does: "make", at: p, id: name, was: board, goes: false });
  };
  const move = (e: ReactPointer) => {
    const deed = doing.current;
    if (!deed) {
      const over = (tool === "select" || tool === "comment") && !space && !(e.target as Element).closest(OURS) ? partUnder(at(e)) : null;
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
      return put((was) => was.map((s) => (s.id === deed.id && (s.kind === "box" || s.kind === "page") ? resized(s, deed.fixed, p) : s)));
    }
    const far = Math.hypot(p.x - deed.at.x, p.y - deed.at.y) * v.scale;
    if (!deed.goes && far < 4) return;
    if (deed.does === "move") {
      const free = loose(board, deed.ids);
      return !free.size || (page && free.has(page.id)) ? undefined : put((was) => moved(was, free, p.x - deed.at.x, p.y - deed.at.y));
    }
    const { at: from } = deed;
    if (tool === "box") put((was) => [...was, resized({ id: deed.id, kind: "box" as const, ...from, w: 0, h: 0, text: "" }, from, p)]);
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
      const { at: from, to } = deed;
      if (Math.abs(from.x - to.x) < 3 && Math.abs(from.y - to.y) < 3) return;
      return setChosen(new Set([...chosen, ...within(board, around([from, to]))]));
    }
    // A click, and no way that the page was moved.
    if (deed.does === "move" && !deed.goes) {
      if (deed.ids.size === 1) return setPart(partUnder(deed.at));
      // Of several it goes one step further in: to its group, and then to the shape.
      const its = grown(board, [deed.one]);
      if (deed.had) setChosen(its.size < deed.ids.size ? its : new Set([deed.one]));
      return;
    }
    if (deed.does !== "make") return;
    if (tool === "comment") return talk.write({ part: partUnder(deed.at), shape: under(deed.at, true), at: deed.at });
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
  const { deeds, onPaste } = useDeeds({
    task,
    board,
    box,
    view: v,
    part,
    chosen,
    setChosen,
    pick: setPart,
    present,
    rewrite: (...page) => rewrite(...page),
  });
  const menu = (e: MouseEvent<HTMLElement>) => {
    const on = e.target as Element;
    if (tool === "use" || on.closest("textarea, .board-tools, .page-head, .properties, .remark, .pin, .comment-list")) return;
    const p = at(e);
    const name = on.closest<HTMLElement>(".page-name")?.dataset.of;
    const s = board.find((o) => o.id === name) ?? under(p, true);
    const one = s && !name && s.kind === "page" ? (part && covers(part, s, drawnIn(s.id), p) ? part : partUnder(p)) : null;
    if (page && !one) return e.preventDefault();
    const ids = !s ? new Set<string>() : chosen.has(s.id) ? chosen : grown(board, [s.id]);
    setNear(null);
    setPart(one);
    setChosen(ids);
    // The menu takes the keyboard, and the next keys are for the board again.
    const then = (pick: () => void) => () => {
      pick();
      box.current?.focus();
    };
    openMenu(e, [
      ...deeds(one, ids, p).map((d) => d && { ...d, pick: then(d.pick) }),
      null,
      { name: t("添加评论"), pick: () => talk.write({ part: one, shape: s, ...(!s && { at: p }) }) },
    ]);
  };
  const key = (e: ReactKey) => {
    if ((e.target as Element).closest("textarea, .page-head .menu, .comment-card, .comment-list")) return;
    const does = (f: () => void) => {
      e.preventDefault();
      e.stopPropagation();
      f();
    };
    const mod = e.ctrlKey || e.metaKey;
    // In a field of the properties only what goes back and forth, and Escape, is for the board.
    if ((e.target as Element).closest(".properties") && !(mod && "zyZY".includes(e.key)) && e.key !== "Escape") return;
    const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (page && turn && !part && !mod && !e.altKey && !e.shiftKey) {
      const to = pages[pages.indexOf(led ?? page) + turn];
      return does(() => to && look(to.id));
    }
    if (mod && e.key.toLowerCase() === "z") return does(() => (e.shiftKey ? again(id) : back(id)));
    if (mod && e.key.toLowerCase() === "y") return does(() => again(id));
    const chord = chordIn(e.nativeEvent);
    if (page && (chord === "F5" || chord === "Alt+F5")) return does(() => present((led ?? page).id, chord !== "F5"));
    const deed = !page || part ? deeds().find((d) => d?.keys === chord) : undefined;
    if (deed)
      return does(() => {
        if (tool === "use" && chord === "Ctrl+A") take("select");
        if (!deed.off) deed.pick();
      });
    if (mod || e.altKey) return;
    if (e.key === " " && e.target === box.current) return does(() => setSpace(true));
    if (e.key === "Escape" && talk.leave()) return does(() => {});
    if (part && e.key === "Escape") return does(() => setPart(null));
    if (tuned && e.key === "Escape") return does(() => setTunes(""));
    if (e.key === "Escape" && ((tool !== "select" && tool !== "use") || chosen.size))
      return does(() => {
        setTool("select");
        setChosen(new Set());
      });
    if (page && e.key === "Escape") return does(led ? () => leadBack(page.id) : leave);
    const one = chosen.size === 1 && board.find((s) => chosen.has(s.id));
    if (e.key === "Enter" && one && one.kind !== "pen" && !one.locked) return does(() => write(one.id));
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const free = loose(board, chosen);
    if (step && free.size)
      return does(() => draw(id, (is) => moved(is, free, step[0]! * (e.shiftKey ? 10 : 1), step[1]! * (e.shiftKey ? 10 : 1))));
    const other = TOOLS.find(([, , k]) => k === e.key.toUpperCase());
    if (other) does(() => take(other[0]));
  };
  const rewrite = (one: string, html: string, next: Part | null) => {
    draw(id, (is) => is.map((s) => (s.id === one && s.kind === "page" ? own(s, html) : s)));
    setPart(next);
    box.current?.focus();
  };
  const restyle = (of: Page, html: string, goes: boolean) => {
    const one = (holderOf(board, of) ?? of).id;
    draw(id, (is) => is.map((s) => (s.id === one && s.kind === "page" ? { ...s, html } : s)), goes);
  };
  // What is chosen stays so when its page changes, by the user or by the agent, as long as it is there.
  const its = part && board.find((s) => s.id === part.page);
  const now = part && (its?.kind === "page" ? partStill(part, its.html) : null);
  if (part !== now) setPart(now);
  useDrawn();
  useSketched(task, board, drawing);
  const only = chosen.size === 1 ? board.find((s) => chosen.has(s.id)) : undefined;
  const text = board.find((s) => s.id === writes);
  const still = pages.filter((s) => isStill(s.html));
  const works = pages.filter((s) => !isStill(s.html));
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
      present={(speaks) => present((led ?? page).id, speaks)}
      note={() => {
        setTunes("");
        setNotes(!noted);
      }}
      noted={!!noted}
      tune={tuned ? () => setTunes("") : () => setTunes(page.id)}
      tunes={!!tuned}
      {...(begun && {
        enliven: (all) => {
          enliven(task, all ? still : [led ?? page], lang);
          setAlone("");
        },
      })}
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
      onContextMenu={menu}
      onPaste={onPaste}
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
        <Marks
          board={board}
          view={v}
          chosen={clicked ? [] : board.filter((s) => !isLine(s) && chosen.has(s.id) && s.id !== writes)}
          sized={!writes && !clicked && !only?.locked && (only?.kind === "box" || only?.kind === "page") ? only : undefined}
          asked={there.filter((s) => lit.ids.includes(s.id))}
          time={lit.time}
          frame={frame}
        />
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
              tune={() => setTunes(tunes === s.id ? "" : s.id)}
              tunes={tunes === s.id}
              unlock={s.locked && (() => draw(id, (is) => withLock(is, new Set([s.id]), false)))}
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
          restyle={(html, goes) => restyle(clicked.page, html, goes)}
          remark={() => {
            setPart(null);
            talk.write({ part: clicked.part });
          }}
        />
      )}
      {tuned && !clicked && <Tweaks key={tuned.id} task={id} board={board} page={tuned} close={() => setTunes("")} />}
      {noted && !clicked && <Notes task={id} page={noted} close={() => setNotes(false)} speak={() => present(noted.id, true)} />}
      {pages.length > 1 && !page && !part && !tuned && <SaveAll pages={pages} title={task.title} />}
      {talk.layer}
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
      {stage}
    </div>
  );
}
