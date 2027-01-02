// The fields of the properties of a part: a number that is typed, stepped or dragged, and a colour.
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useWords } from "../../context.ts";
import { Entry, Menu } from "../../parts/menu.tsx";
import { typedColour } from "./colour.ts";

/** `done`: it is chosen, and no longer only tried on. */
export type Sets<V> = (value: V, done: boolean) => void;

export const Row = ({ name, children }: { name: ReactNode; children: ReactNode }): ReactNode => (
  <div className="property">
    {name}
    {children}
  </div>
);

/** So many px to the side are one more. */
const PER = 2;

/** `value`: two where its sides differ; they become one. `step`: what one turn of it is. */
export function NumberField({
  name,
  value,
  unit = "",
  least = 0,
  most = 10_000,
  step = 1,
  set,
}: {
  name: string;
  value: number | readonly [number, number];
  unit?: string;
  least?: number;
  most?: number;
  step?: number;
  set: Sets<number>;
}): ReactNode {
  const exact = step < 1 ? 1000 : 10;
  const round = (n: number): number => Math.round(n * exact) / exact;
  /** What is typed and not taken yet. */
  const [typed, setTyped] = useState<string | null>(null);
  const drags = useRef<{ x: number; from: number; is: number } | null>(null);
  const [first, other] = typeof value === "number" ? [value, value] : value;
  const shown = first === other ? `${round(first)}${unit}` : `${round(first)}, ${round(other)}`;
  const within = (n: number) => round(Math.min(most, Math.max(least, n)));
  const take = () => {
    const n = typed === null ? Number.NaN : Number.parseFloat(typed);
    setTyped(null);
    if (Number.isFinite(n) && (first !== other || within(n) !== round(first))) set(within(n), true);
  };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    const by = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (by) {
      const from = typed === null ? first : Number.parseFloat(typed);
      setTyped(null);
      set(within((Number.isFinite(from) ? from : first) + by * step * (e.shiftKey ? 10 : 1)), true);
    } else if (e.key === "Enter") {
      take();
      e.currentTarget.select();
    } else if (e.key === "Escape" && typed !== null) setTyped(null);
    // What is typed is taken back letter by letter, and what was set by the board.
    else {
      if (typed !== null && (e.ctrlKey || e.metaKey)) e.stopPropagation();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  };
  const end = (done: boolean) => {
    const was = drags.current;
    drags.current = null;
    if (was && was.is !== was.from) set(done ? was.is : was.from, true);
  };
  return (
    <Row
      name={
        <span
          className="drags"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drags.current = { x: e.clientX, from: first, is: first };
          }}
          onPointerMove={(e) => {
            const was = drags.current;
            if (!was) return;
            const is = within(was.from + Math.round((e.clientX - was.x) / PER) * step);
            if (is === was.is) return;
            was.is = is;
            set(is, false);
          }}
          onPointerUp={() => end(true)}
          onPointerCancel={() => end(false)}
        >
          {name}
        </span>
      }
    >
      <input
        type="text"
        inputMode="decimal"
        spellCheck={false}
        aria-label={name}
        value={typed ?? shown}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={take}
        onKeyDown={key}
      />
    </Row>
  );
}

const Swatch = ({ hex }: { hex: string }): ReactNode => (
  <i className={hex ? "swatch" : "swatch is-none"} style={hex ? { background: hex } : undefined} />
);

/** The system's own way to choose: it tells each colour it comes by, and at its end the one that is taken. */
function AnyColour({ hex, set }: { hex: string; set: Sets<string> }): ReactNode {
  const { t } = useWords();
  const field = useRef<HTMLInputElement>(null);
  const now = useRef(set);
  now.current = set;
  useEffect(() => {
    const el = field.current!;
    const [by, taken] = [() => now.current(el.value, false), () => now.current(el.value, true)];
    el.addEventListener("input", by);
    el.addEventListener("change", taken);
    return () => {
      el.removeEventListener("input", by);
      el.removeEventListener("change", taken);
    };
  }, []);
  return (
    <label className="entry">
      {t("其他颜色")}
      <input ref={field} type="color" defaultValue={hex.slice(0, 7) || "#ffffff"} />
    </label>
  );
}

/** `hex`: "" for none, which only some can have (`bare`). `said`: what is there in place of one colour. `near`: those of the page. */
export function ColourField({
  name,
  hex,
  said = "",
  bare = false,
  near,
  set,
}: {
  name: string;
  hex: string;
  said?: string;
  bare?: boolean;
  near: () => readonly string[];
  set: Sets<string>;
}): ReactNode {
  const { t } = useWords();
  const write = (e: KeyboardEvent<HTMLInputElement>, close: () => void) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const is = typedColour(e.currentTarget.value);
    if (!is) return e.currentTarget.select();
    close();
    set(is, true);
  };
  return (
    <Row name={<span>{name}</span>}>
      <Menu
        label={name}
        text={
          <>
            {!said && <Swatch hex={hex} />}
            <span>{said || (hex ? hex.slice(1).toUpperCase() : t("无颜色"))}</span>
          </>
        }
      >
        {(close) => {
          const pick = (is: string) => {
            close();
            set(is, true);
          };
          return (
            <div className="colours">
              <div className="swatches">
                {near().map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="menuitemradio"
                    aria-checked={c === hex}
                    aria-label={c}
                    title={c.slice(1).toUpperCase()}
                    onClick={() => pick(c)}
                  >
                    <Swatch hex={c} />
                  </button>
                ))}
              </div>
              <input
                type="text"
                spellCheck={false}
                aria-label={`${name} ${t("色值")}`}
                defaultValue={hex.slice(1).toUpperCase()}
                onFocus={(e) => e.target.select()}
                onKeyDown={(e) => write(e, close)}
              />
              <AnyColour hex={hex} set={set} />
              {bare && hex && <Entry name={t("无颜色")} pick={() => pick("")} />}
            </div>
          );
        }}
      </Menu>
    </Row>
  );
}
