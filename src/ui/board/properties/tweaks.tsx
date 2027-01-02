// What the agent left the user to set in a page: a card beside it with a field for each. A value shows at once wherever the program of
// the page is seen, and goes into its HTML as one step.
import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import { type Board, guess } from "../../../shared/board.ts";
import { begunAt, holderOf } from "../../../shared/program.ts";
import { isRead, isSwitch, numberIn, placeOf, placesOf, type Tweak, withValue } from "../../../shared/tweaks.ts";
import { useWords } from "../../context.ts";
import { PaneIcon } from "../../pane/pane-icons.tsx";
import { IconButton } from "../../parts/icons.tsx";
import { Entry, Menu } from "../../parts/menu.tsx";
import { Seg } from "../../parts/seg.tsx";
import { draw } from "../../state/board.ts";
import { looksLike } from "../first-look.ts";
import type { Page } from "../pick.ts";
import { drawnIn } from "../shapes.tsx";
import { coloursOf, hexOf } from "./colour.ts";
import { ColourField, NumberField, Row, type Sets } from "./fields.tsx";
import { tryValue } from "./try-value.ts";

/** Two changes of the same thing within this time, in ms, are one step back. */
const ONE = 1000;
/** Names side by side take so much, in px: what is wider becomes a menu. */
const SIDE = { each: 16, all: 206 };
/** So many steps from one end to the other, where the agent named none. */
const STEPS = 100;

/** Tells each number it comes by, and at its end the one that is taken. */
function Slider({
  name,
  from,
  to,
  step,
  value,
  set,
}: {
  name: string;
  from: number;
  to: number;
  step: number;
  value: number;
  set: Sets<number>;
}): ReactNode {
  const field = useRef<HTMLInputElement>(null);
  const now = useRef(set);
  now.current = set;
  const at = (n: number) => `${((Math.min(to, Math.max(from, n)) - from) / (to - from)) * 100}%`;
  useEffect(() => {
    const el = field.current!;
    const by = () => {
      el.style.setProperty("--at", at(Number(el.value)));
      now.current(Number(el.value), false);
    };
    const taken = () => now.current(Number(el.value), true);
    el.addEventListener("input", by);
    el.addEventListener("change", taken);
    return () => {
      el.removeEventListener("input", by);
      el.removeEventListener("change", taken);
    };
  });
  return (
    <input
      // It moves by itself under the pointer, and is where the value is otherwise.
      key={value}
      ref={field}
      type="range"
      className="slider"
      aria-label={name}
      min={from}
      max={to}
      step={step}
      defaultValue={value}
      style={{ "--at": at(value) } as CSSProperties}
    />
  );
}

export function Tweaks({ task, board, page, close }: { task: string; board: Board; page: Page; close: () => void }): ReactNode {
  const { t } = useWords();
  const last = useRef({ what: "", time: 0 });
  const holder = holderOf(board, page);
  const { html, tweaks = [] } = holder ?? page;
  const shows = board.filter((s): s is Page => s.kind === "page" && (s.id === holder?.id || s.of === holder?.id));
  const ids = shows.map((s) => s.id);
  /** Several at once are one step. */
  const write = (to: readonly { tweak: Tweak; value: string; where: string }[], goes: boolean) => {
    const next = to.reduce((is, { tweak, value, where }) => withValue(is, tweak, value, where), html);
    if (next === html) return;
    for (const { tweak, value, where } of to) tryValue(ids, tweak, value, where);
    // A script that looks at it has to run anew; for a style the page is right as it is drawn now.
    if (!to.some(({ tweak }) => isRead(html, tweak)))
      for (const s of shows) {
        const drawn = drawnIn(s.id);
        if (drawn) looksLike({ ...s, html: s.of === undefined ? next : begunAt(next, s.start ?? "") }, s.html, drawn);
      }
    const kept = tweaks.map((k) => {
      const first = placesOf(html, k).filter((p) => to.some((s) => s.tweak.sets === k.sets && s.where === p.where));
      return first.length ? { ...k, was: { ...Object.fromEntries(first.map((p) => [p.where, p.value])), ...k.was } } : k;
    });
    draw(task, (is) => is.map((s) => (s.id === holder!.id && s.kind === "page" ? { ...s, html: next, tweaks: kept } : s)), goes);
  };
  const setOf =
    (tweak: Tweak, where: string): Sets<string> =>
    (value, done) => {
      if (!done) return tryValue(ids, tweak, value, where);
      const now = performance.now();
      const goes = last.current.what === tweak.sets && now - last.current.time < ONE;
      last.current = { what: tweak.sets, time: now };
      write([{ tweak, value, where }], goes);
    };
  const field = (tweak: Tweak): ReactNode => {
    const { name } = tweak;
    const at = placeOf(html, tweak);
    if (!at) return null;
    const { value } = at;
    const set = setOf(tweak, at.where);
    if ("options" in tweak) {
      const { options } = tweak;
      const pick = (v: string) => set(v, true);
      const wide = options.reduce((sum, o) => sum + guess(o.name) + SIDE.each, 0);
      if (isSwitch(options))
        return (
          <Row name={<span>{name}</span>}>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-label={name}
              aria-checked={value === "on"}
              onClick={() => pick(value === "on" ? "off" : "on")}
            />
          </Row>
        );
      if (wide <= SIDE.all)
        return (
          <div className="tweak">
            <span>{name}</span>
            <Seg label={name} value={value} options={options.map((o) => [o.value, o.name])} pick={pick} />
          </div>
        );
      return (
        <Row name={<span>{name}</span>}>
          <Menu label={name} text={<span className="cut">{options.find((o) => o.value === value)?.name ?? value}</span>}>
            {(close) =>
              options.map((o) => (
                <Entry
                  key={o.value}
                  name={o.name}
                  on={o.value === value}
                  pick={() => {
                    close();
                    pick(o.value);
                  }}
                />
              ))
            }
          </Menu>
        </Row>
      );
    }
    const number = numberIn(value);
    if ("from" in tweak && number) {
      const { from, to } = tweak;
      const step = tweak.step ?? (to - from >= STEPS / 10 && Number.isInteger(from) && Number.isInteger(to) ? 1 : (to - from) / STEPS);
      const sets: Sets<number> = (n, done) => set(`${n}${number.unit}`, done);
      return (
        <div className="tweak">
          <NumberField name={name} value={number.n} unit={number.unit} least={from} most={to} step={step} set={sets} />
          <Slider {...{ name, from, to, step }} value={number.n} set={sets} />
        </div>
      );
    }
    const near = () => {
      const drawn = drawnIn(page.id);
      return [...new Set([...(drawn ? coloursOf(drawn) : []), hexOf(value)])];
    };
    return <ColourField name={name} hex={hexOf(value)} near={near} set={set} />;
  };
  const others = tweaks.flatMap((tweak) =>
    placesOf(html, tweak).flatMap(({ where, value: is }) => {
      const value = tweak.was?.[where];
      return value === undefined || value === is ? [] : [{ tweak, value, where }];
    }),
  );
  return (
    <section className="properties" aria-label={t("可调项")}>
      <div className="about-part">
        <span className="cut">{t("可调项")}</span>
        {!!others.length && (
          <button
            type="button"
            className="round"
            aria-label={t("恢复默认值")}
            title={t("恢复默认值")}
            onClick={(e) => {
              // It goes with the click, and the next keys are for the board.
              e.currentTarget.closest<HTMLElement>(".board")?.focus();
              write(others, false);
            }}
          >
            <PaneIcon name="reload" size={14} />
          </button>
        )}
        <IconButton name="x" size={14} label={t("关闭")} onClick={close} />
      </div>
      <div className="tweaks">
        {tweaks.map((k) => (
          <div key={k.sets}>{field(k)}</div>
        ))}
      </div>
    </section>
  );
}
