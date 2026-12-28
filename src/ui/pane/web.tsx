// A page of the web in a tab: its address and what is done with it. The page is not drawn here. The main process lays it
// over the place that is kept free for it (main/pages.ts), and it hides whatever the window draws there: while a menu or
// a dialog reaches over that place, a picture of the page stands in for it.
import {
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { type AddressFault, faultOf, hostOf, shortOf } from "../../shared/address.ts";
import type { PageFailure, PageNow } from "../../shared/bridge.ts";
import { shownOf } from "../../shared/picked.ts";
import { useWords } from "../context.ts";
import { hintOf } from "../keys.ts";
import { Icon } from "../parts/icons.tsx";
import { ALL_OVER, PART_OVER, useOver } from "../parts/over.ts";
import { type State, usePart } from "../state/state.ts";
import { tabInFront } from "../state/view.ts";
import { begin, isNew, pick, remarked, sendPicture, unsay, visit } from "../state/web.ts";
import { REMARK, Remark } from "../talk/remark.tsx";
import type { Word } from "../words.ts";
import { PaneIcon } from "./pane-icons.tsx";
import { meantBy } from "./web-offers.ts";
import { useOffers, WebStart } from "./web-start.tsx";

const WHY: Record<PageFailure, Word> = {
  refused: "没有服务在这个地址运行",
  unknown: "找不到这个地址",
  offline: "没有网络连接",
  slow: "网页没有响应",
  unsafe: "证书无效，连接不安全",
  crashed: "网页已崩溃",
  other: "无法打开这个网页",
};

const WRONG: Record<AddressFault, Word> = {
  space: "网址不能包含空格",
  scheme: "只能打开 http 或 https 网址",
  port: "端口不能大于 65535",
  short: "网址不完整，例如 example.com",
};

export function Web({ id, now }: { id: string; now: PageNow }): ReactNode {
  const { t } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const { url, failed } = now;
  const front = usePart((s) => {
    const tab = tabInFront(s);
    return tab?.kind === "web" && tab.id === id;
  });
  // Before its place is told: a page has to be known for that.
  useLayoutEffect(() => {
    if (front && url) begin(id, url);
  }, [front, id, url]);
  // What was said about a page goes with it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: when another page is seen
  useEffect(() => unsay, [front, url]);
  /** Null until something is written: until then the address goes with the page. */
  const [typed, setTyped] = useState<string | null>(null);
  const [wrong, setWrong] = useState<AddressFault | null>(null);
  const offers = useOffers(front && !url && isNew(id), typed ?? "");
  const rows = offers.flatMap((o) => o.rows);
  const [at, setAt] = useState(-1);
  const write = (text: string | null) => {
    setTyped(text);
    setWrong(null);
    setAt(-1);
  };
  const enter = (text: string) => {
    const address = rows[at]?.url ?? meantBy(text, rows);
    if (address) visit(id, address, true);
    else if (text.trim()) setWrong(faultOf(text));
    return !!address;
  };
  const step = (by: number) => rows.length > 0 && setAt((at + by + (at < 0 && by < 0 ? 1 : 0) + rows.length) % rows.length);
  const pointed = usePart((s) => (s.pointed?.page === id ? s.pointed : null));
  useOver(!!pointed);
  const { still, drawn } = usePlace(box, id, front && !!url && !failed);
  return (
    <>
      <Steers id={id} now={now}>
        <Address id={id} url={url} typed={typed} write={write} enter={enter} step={step} wrong={!!wrong} offers={rows.length} at={at} />
      </Steers>
      {wrong && (
        <p id="wrong-address" className="wrong-address" role="alert">
          {t(WRONG[wrong])}
        </p>
      )}
      {rows.length > 0 && <WebStart offers={offers} at={at} point={setAt} open={(address) => visit(id, address, true)} />}
      <div ref={box} className={`webpage${url ? " framed" : ""}`}>
        {still && <img src={still} alt="" onLoad={drawn} />}
        {pointed && <PointedAt what={pointed} />}
        {failed && (
          <div className="lost" role="status">
            {t(WHY[failed])}
            <span className="cut">{hostOf(url)}</span>
            <button type="button" className="plain" onClick={() => window.studio.actPage(id, "reload")}>
              {t("重新加载")}
            </button>
          </div>
        )}
      </div>
    </>
  );
}

/** The thing they pointed at, in the picture of its page, and the card for what they say about it. */
function PointedAt({ what }: { what: NonNullable<State["pointed"]> }): ReactNode {
  const card = useRef<HTMLDivElement>(null);
  const words = useRef("");
  useEffect(() => {
    // Whoever goes on elsewhere wants what they pointed at, with or without words.
    const away = (e: PointerEvent) => !card.current?.contains(e.target as Node) && remarked(words.current.trim());
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, []);
  const { x, y, width, height } = what.at;
  const share = (part: number) => `${part * 100}%`;
  const below = `${share(y + height)} + 8px`;
  return (
    <div className="pointed" ref={card}>
      <span style={{ left: share(x), top: share(y), width: share(width), height: share(height) }} />
      <Remark
        // Where the page is from shows above it already.
        about={shownOf(what.text).replace(/ · [^·]*$/, "")}
        picture={what.picture}
        style={{
          width: `min(${REMARK.width}px, 100% - 16px)`,
          left: `clamp(8px, ${share(x)}, 100% - ${REMARK.width + 8}px)`,
          // Below it, or as low as there is room.
          top: `max(8px, min(${below}, 100% - ${REMARK.height + 12}px))`,
        }}
        writes={(said) => {
          words.current = said;
        }}
        done={remarked}
        leave={() => remarked(null)}
      />
    </div>
  );
}

/** `children`: the address, between the buttons. */
function Steers({ id, now, children }: { id: string; now: PageNow; children: ReactNode }): ReactNode {
  const { t, lang } = useWords();
  const { url, loading, back, forward, failed } = now;
  const act = (what: "back" | "forward" | "reload" | "stop") => () => window.studio.actPage(id, what);
  const shown = !!url && !failed;
  const picking = usePart((s) => s.picking === id);
  // The keyboard may be the window's while one points at something.
  useEffect(() => {
    if (!picking) return;
    const stop = (e: globalThis.KeyboardEvent) => e.key === "Escape" && window.studio.actPage(id, "unpick");
    window.addEventListener("keydown", stop);
    return () => window.removeEventListener("keydown", stop);
  }, [picking, id]);
  const button = (label: string, icon: ReactNode, does: () => void, on = true, hint = label, pressed?: boolean) => (
    <button type="button" className="round" aria-label={label} aria-pressed={pressed} title={hint} disabled={!on} onClick={does}>
      {icon}
    </button>
  );
  return (
    <div className="sub steers">
      {button(t("后退"), <Icon name="left" />, act("back"), back)}
      {button(t("前进"), <Icon name="forth" />, act("forward"), forward)}
      {loading
        ? button(t("停止加载"), <Icon name="x" />, act("stop"))
        : button(t("重新加载"), <PaneIcon name="reload" />, act("reload"), !!url, hintOf(t("重新加载"), "重新加载网页", lang))}
      {children}
      {button(
        t("选取元素"),
        <PaneIcon name="point" />,
        () => void pick(id),
        shown,
        picking ? t("退出选取（Esc）") : hintOf(t("选取元素"), "选取网页元素", lang),
        picking,
      )}
      {button(t("截图到消息"), <PaneIcon name="camera" />, () => void sendPicture(id), shown && !loading)}
      {button(t("在浏览器中打开"), <PaneIcon name="outside" />, () => void window.studio.openOutside(url).catch(() => {}), !!url)}
    </div>
  );
}

/** Shows the address in short; in full, and all of it chosen, once one goes there to write another. */
function Address({
  id,
  url,
  typed,
  write,
  enter,
  step,
  wrong,
  offers,
  at,
}: {
  id: string;
  url: string;
  /** Null while nothing is written. */
  typed: string | null;
  write: (text: string | null) => void;
  /** Go there, if it is an address. */
  enter: (text: string) => boolean;
  /** To the next offer, or the one before. */
  step: (by: number) => void;
  wrong: boolean;
  /** How many there are below it, and which one is chosen. */
  offers: number;
  at: number;
}): ReactNode {
  const { t } = useWords();
  const field = useRef<HTMLInputElement>(null);
  const [here, setHere] = useState(false);
  const waits = useRef(false);
  // A tab without an address waits for one, unless its page gets there by itself.
  useEffect(() => {
    if (!url) field.current?.focus();
    else if (waits.current) field.current?.blur();
    waits.current = !url;
  }, [url]);
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    const text = typed ?? url;
    if (e.key === "Enter") {
      if (enter(text)) e.currentTarget.blur();
    } else if (offers && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      step(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (text !== url) return write(null);
      if (url) window.studio.actPage(id, "focus");
      else document.getElementById("message")?.focus();
    }
  };
  return (
    <input
      ref={field}
      className="address"
      aria-label={t("网址")}
      placeholder={t("输入网址")}
      spellCheck={false}
      aria-invalid={wrong || undefined}
      aria-describedby={wrong ? "wrong-address" : undefined}
      {...(offers > 0 && {
        role: "combobox",
        "aria-expanded": true,
        "aria-controls": "offered",
        "aria-activedescendant": at < 0 ? undefined : `offered${at}`,
      })}
      value={typed ?? (here ? url : shortOf(url))}
      onFocus={(e: FocusEvent<HTMLInputElement>) => {
        const { target } = e;
        setHere(true);
        // After the click that led here has set its caret; and select() would bring the keyboard back once it has left.
        requestAnimationFrame(() => document.activeElement === target && target.value === url && target.select());
      }}
      onBlur={() => {
        setHere(false);
        write(null);
      }}
      onChange={(e) => write(e.target.value)}
      onKeyDown={key}
    />
  );
}

const meets = (a: DOMRect, b: DOMRect): boolean => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Keeps the page over `box` while `shown`. `still` is to be drawn there while something else has to be seen; `drawn` says that it is. */
function usePlace(box: RefObject<HTMLDivElement | null>, id: string, shown: boolean): { still: string; drawn: () => void } {
  const [still, setStill] = useState("");
  const covered = useRef(false);
  const hide = useCallback(() => void window.studio.placePage(id, null), [id]);
  useLayoutEffect(() => {
    const here = box.current!;
    if (!shown) return;
    let left = false;
    const put = async () => {
      if (left || covered.current) return;
      const { x, y, width, height } = here.getBoundingClientRect();
      await window.studio.placePage(id, { x, y, width, height });
    };
    // It stands at the right end of the window: what moves it changes its size, or that of the window.
    const again = () => void put();
    const sizes = new ResizeObserver(again);
    // While the pane still comes in, its place is not where it will be.
    const moves = here.closest(".slide")?.getAnimations() ?? [];
    void Promise.allSettled(moves.map((m) => m.finished)).then(() => {
      if (left) return;
      void look();
      sizes.observe(here);
      window.addEventListener("resize", again);
    });
    const look = async () => {
      const at = here.getBoundingClientRect();
      const over =
        !!document.querySelector(ALL_OVER) || [...document.querySelectorAll(PART_OVER)].some((o) => meets(o.getBoundingClientRect(), at));
      if (over === covered.current) return;
      covered.current = over;
      gone.disconnect();
      if (over) {
        gone.observe(document.body, { childList: true, subtree: true });
        const picture = await window.studio.stillPage(id).catch(() => null);
        if (left || !covered.current) return;
        if (picture) setStill(picture);
        else hide();
      } else {
        await put();
        if (!covered.current) setStill("");
      }
    };
    // What is taken out of the window while it is open, as the search is, tells nobody that it closed.
    const gone = new MutationObserver(() => void look());
    document.addEventListener("toggle", look, true);
    return () => {
      left = true;
      gone.disconnect();
      covered.current = false;
      sizes.disconnect();
      window.removeEventListener("resize", again);
      document.removeEventListener("toggle", look, true);
      setStill("");
      hide();
    };
  }, [box, id, shown, hide]);
  return { still, drawn: () => covered.current && hide() };
}
