// How a part of a page looks, and another look for it: the card beside the page. What is set shows at once, and goes into the HTML
// of the page as one step, for this part alone or for all of its kind.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { begunAt } from "../../../shared/program.ts";
import { useWords } from "../../context.ts";
import { IconButton } from "../../parts/icons.tsx";
import { Entry, Menu } from "../../parts/menu.tsx";
import { Seg } from "../../parts/seg.tsx";
import { redrawn } from "../drawn.ts";
import { looksLike } from "../first-look.ts";
import { type Page, type Part, placeOf, type Room, spoken } from "../pick.ts";
import type { View } from "../view.ts";
import { coloursOf, hexOf, speaks } from "./colour.ts";
import { ColourField, NumberField, Row } from "./fields.tsx";
import { kindOf, restyled, tryOn } from "./restyle.ts";
import type { Styles } from "./rule.ts";

/** Two changes of the same thing within this time, in ms, are one step back. */
const ONE = 1000;
/** More of a kind than these are not framed. */
const FRAMED = 200;
/** The width of the card, and what is left free around it, in px. */
const CARD = { width: 236, edge: 8 };

const WEIGHTS = [
  [300, "细体"],
  [400, "常规"],
  [500, "中等"],
  [600, "半粗"],
  [700, "粗体"],
  [800, "特粗"],
] as const;
const SIDES = [
  ["left", "居左"],
  ["center", "居中"],
  ["right", "居右"],
] as const;

/** Whether a change is for this part, or for all of its kind. */
type Reach = "one" | "kind";

export function Properties({
  page,
  part,
  drawn,
  held,
  written,
  view,
  e,
  room,
  restyle,
  close,
}: {
  page: Page;
  part: Part;
  drawn: Document;
  /** It has run, and is seen as it is now. */
  held: boolean;
  /** It stands in the HTML of the page; else a script makes it, and only a rule reaches it. */
  written: boolean;
  view: View;
  e: HTMLElement;
  /** Where it is in the window of the board. */
  room: Room;
  restyle: (html: string, goes: boolean) => void;
  close: () => void;
}): ReactNode {
  const { t, lang } = useWords();
  const [asked, setReach] = useState<Reach>("one");
  const kind = kindOf(e);
  const reach: Reach = written ? (kind ? asked : "one") : "kind";
  const fixed = !written && !kind;
  const card = useRef<HTMLElement>(null);
  /** At the right, or at the left where it would lie over the part: as it was when the part was chosen. */
  const [left, setLeft] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: it does not change sides under the pointer
  useEffect(() => {
    const wide = card.current!.parentElement!.parentElement!.clientWidth;
    const needs = CARD.width + 2 * CARD.edge;
    setLeft(room.left + room.width > wide - needs && room.left > needs);
  }, []);
  /** Takes away what is only tried on. */
  const back = useRef<(() => void) | null>(null);
  const undo = () => {
    back.current?.();
    back.current = null;
  };
  useEffect(() => () => back.current?.(), []);
  const last = useRef({ what: "", time: 0 });
  const set = (what: string, styles: Styles, done: boolean) => {
    undo();
    if (!done) {
      back.current = tryOn(reach === "kind" ? kind!.all : [e], styles);
      return redrawn();
    }
    const now = performance.now();
    const goes = last.current.what === what + reach && now - last.current.time < ONE;
    last.current = { what: what + reach, time: now };
    const html = restyled(part, drawn, reach === "kind" ? kind!.selector : null, styles);
    // What another page holds is changed there, and looks the same here.
    if (!held) looksLike({ ...page, html: page.of === undefined ? html : begunAt(html, page.start ?? "") }, page.html, drawn);
    restyle(html, goes);
  };
  const is = drawn.defaultView!.getComputedStyle(e);
  const px = (name: string) => Number.parseFloat(is.getPropertyValue(name)) || 0;
  const pair = (a: string, b: string): number | readonly [number, number] => (px(a) === px(b) ? px(a) : [px(a), px(b)]);
  const near = () => coloursOf(drawn);
  const text = speaks(e);
  const drawing = e.localName === "svg";
  const row = is.display === "inline";
  const spaces = /flex|grid/.test(is.display);
  const { width, height } = e.getBoundingClientRect();
  const sized = (side: "width" | "height", n: number): Styles => {
    const ends = side === "width" ? ["left", "right"] : ["top", "bottom"];
    const edge = is.boxSizing === "border-box" ? 0 : ends.reduce((sum, end) => sum + px(`padding-${end}`) + px(`border-${end}-width`), 0);
    const up = e.parentElement && drawn.defaultView!.getComputedStyle(e.parentElement);
    const along = up && /flex/.test(up.display) && (up.flexDirection.startsWith("column") ? "height" : "width") === side;
    return { [side]: `${Math.max(0, n - edge)}px`, ...(along && { flex: "0 0 auto" }) };
  };
  const line = is.borderTopStyle === "none" ? 0 : px("border-top-width");
  const weight = Number(is.fontWeight);
  const named = WEIGHTS.find(([n]) => n === weight);
  const side = { start: "left", end: "right" }[is.textAlign as string] ?? is.textAlign;
  const number = (name: string, what: string, value: number | readonly [number, number], styles: (n: number) => Styles, more = {}) => (
    <NumberField name={name} value={value} set={(n, done) => set(what, styles(n), done)} {...more} />
  );
  const colour = (name: string, what: string, hex: string, styles: (hex: string) => Styles, more = {}) => (
    <ColourField name={name} hex={hex} near={near} set={(c, done) => set(what, styles(c), done)} {...more} />
  );
  return (
    <>
      {reach === "kind" &&
        kind?.all.slice(0, FRAMED).map((o, i) => o !== e && <i key={i} className="near-part" style={placeOf(page, o, view)} />)}
      <section ref={card} className={left ? "properties at-left" : "properties"} aria-label={t("属性")}>
        <div className="about-part">
          <span className="cut">{spoken(e).slice(0, 40) || `<${e.localName}>`}</span>
          <IconButton name="x" size={14} label={t("关闭")} onClick={close} />
        </div>
        {written && kind && kind.all.length > 1 && (
          <Seg
            label={t("修改范围")}
            value={reach}
            options={[
              ["one", t("仅此处")],
              ["kind", lang === "zh" ? `同类 ${kind.all.length} 处` : `All ${kind.all.length} alike`],
            ]}
            pick={setReach}
          />
        )}
        {!written && (
          <p>
            {fixed
              ? t("此处由页面脚本生成，无法直接修改。可以选中外层，或添加评论。")
              : lang === "zh"
                ? `此处由页面脚本生成，修改会应用到同类的 ${kind!.all.length} 处。`
                : `A script makes this part: a change goes to all ${kind!.all.length} alike.`}
          </p>
        )}
        {!fixed && (
          <>
            {(text || drawing) && (
              <div>
                {text && number(t("字号"), "size", px("font-size"), (n) => ({ "font-size": `${n}px` }), { least: 1 })}
                {text && (
                  <Row name={<span>{t("字重")}</span>}>
                    <Menu label={t("字重")} text={named ? t(named[1]) : weight}>
                      {(close) =>
                        WEIGHTS.map(([n, name]) => (
                          <Entry
                            key={n}
                            name={<span style={{ fontWeight: n }}>{t(name)}</span>}
                            on={n === weight}
                            pick={() => {
                              close();
                              set("weight", { "font-weight": String(n) }, true);
                            }}
                          />
                        ))
                      }
                    </Menu>
                  </Row>
                )}
                {colour(t("颜色"), "colour", hexOf(is.color), (c) => ({ color: c }))}
                {text && !row && (
                  <Row name={<span>{t("对齐")}</span>}>
                    <Seg
                      label={t("对齐")}
                      value={side}
                      options={SIDES.map(([v, name]) => [v, t(name)])}
                      pick={(v) => set("align", { "text-align": v }, true)}
                    />
                  </Row>
                )}
              </div>
            )}
            {!drawing && (
              <div>
                {colour(t("背景"), "ground", hexOf(is.backgroundColor), (c) => ({ background: c || "none" }), {
                  bare: true,
                  said: is.backgroundImage === "none" ? "" : t(is.backgroundImage.includes("gradient(") ? "渐变" : "图片"),
                })}
                {number(t("圆角"), "corners", px("border-top-left-radius"), (n) => ({ "border-radius": `${n}px` }))}
                {number(t("边框"), "line", line, (n) => ({ "border-width": `${n}px`, ...(!line && { "border-style": "solid" }) }), {
                  most: 100,
                })}
                {!!line && colour(t("边框颜色"), "line colour", hexOf(is.borderTopColor), (c) => ({ "border-color": c }))}
                {number(t("不透明度"), "opacity", Number(is.opacity) * 100, (n) => ({ opacity: String(n / 100) }), {
                  most: 100,
                  unit: "%",
                })}
              </div>
            )}
            <div>
              {!row && number(t("宽度"), "width", width, (n) => sized("width", n), { least: 1 })}
              {!row && number(t("高度"), "height", height, (n) => sized("height", n), { least: 1 })}
              {!drawing &&
                number(t("左右内边距"), "sides", pair("padding-left", "padding-right"), (n) => ({
                  "padding-left": `${n}px`,
                  "padding-right": `${n}px`,
                }))}
              {!drawing &&
                number(t("上下内边距"), "ends", pair("padding-top", "padding-bottom"), (n) => ({
                  "padding-top": `${n}px`,
                  "padding-bottom": `${n}px`,
                }))}
              {spaces && number(t("间隔"), "gap", pair("row-gap", "column-gap"), (n) => ({ gap: `${n}px` }))}
            </div>
          </>
        )}
      </section>
    </>
  );
}
