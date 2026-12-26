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
import { addressOf, hostOf, shortOf } from "../../shared/address.ts";
import type { PageFailure, PageNow } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { hintOf } from "../keys.ts";
import { Icon } from "../parts/icons.tsx";
import { usePart } from "../state/state.ts";
import { tabInFront } from "../state/view.ts";
import { begin, sendPicture, visit } from "../state/web.ts";
import type { Word } from "../words.ts";
import { PaneIcon } from "./pane-icons.tsx";

const WHY: Record<PageFailure, Word> = {
  refused: "没有服务在这个地址运行",
  unknown: "找不到这个地址",
  offline: "没有网络连接",
  slow: "网页没有响应",
  unsafe: "证书无效，连接不安全",
  crashed: "网页已崩溃",
  other: "无法打开这个网页",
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
  const { still, drawn } = usePlace(box, id, front && !!url && !failed);
  return (
    <>
      <Steers id={id} now={now} />
      <div ref={box} className={`webpage${url ? " framed" : ""}`}>
        {still && <img src={still} alt="" onLoad={drawn} />}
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

function Steers({ id, now }: { id: string; now: PageNow }): ReactNode {
  const { t, lang } = useWords();
  const { url, loading, back, forward, failed } = now;
  const act = (what: "back" | "forward" | "reload" | "stop") => () => window.studio.actPage(id, what);
  const shown = !!url && !failed;
  const button = (label: string, icon: ReactNode, does: () => void, on = true, hint = label) => (
    <button type="button" className="round" aria-label={label} title={hint} disabled={!on} onClick={does}>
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
      <Address id={id} url={url} />
      {button(t("截图到消息"), <PaneIcon name="camera" />, () => void sendPicture(id), shown && !loading)}
      {button(t("在浏览器中打开"), <PaneIcon name="outside" />, () => void window.studio.openOutside(url).catch(() => {}), !!url)}
    </div>
  );
}

/** Shows the address in short; in full, and all of it chosen, once one goes there to write another. */
function Address({ id, url }: { id: string; url: string }): ReactNode {
  const { t } = useWords();
  const field = useRef<HTMLInputElement>(null);
  const [here, setHere] = useState(false);
  /** Null until something is written: until then the field goes with the page. */
  const [typed, setTyped] = useState<string | null>(null);
  const waits = useRef(false);
  const [wrong, setWrong] = useState(false);
  // A tab without an address waits for one, unless its page gets there by itself.
  useEffect(() => {
    if (!url) field.current?.focus();
    else if (waits.current) field.current?.blur();
    waits.current = !url;
  }, [url]);
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    const text = typed ?? url;
    if (e.key === "Enter" && text) {
      const address = addressOf(text);
      if (!address) return setWrong(true);
      e.currentTarget.blur();
      visit(id, address, true);
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (text !== url && url) return setTyped(null);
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
      value={typed ?? (here ? url : shortOf(url))}
      onFocus={(e: FocusEvent<HTMLInputElement>) => {
        const { target } = e;
        setHere(true);
        // After the click that led here has set its caret; and select() would bring the keyboard back once it has left.
        requestAnimationFrame(() => document.activeElement === target && target.value === url && target.select());
      }}
      onBlur={() => {
        setHere(false);
        setTyped(null);
        setWrong(false);
      }}
      onChange={(e) => {
        setTyped(e.target.value);
        setWrong(false);
      }}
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
    // Its size changes with everything that moves it, as it stands at the right end of the window.
    const sizes = new ResizeObserver(() => void put());
    // While the pane still comes in, its place is not where it will be.
    const moves = here.closest(".slide")?.getAnimations() ?? [];
    void Promise.allSettled(moves.map((m) => m.finished)).then(() => {
      if (left) return;
      void look();
      sizes.observe(here);
    });
    const look = async () => {
      const at = here.getBoundingClientRect();
      // Behind a dialog all of the window is in the shade.
      const over = [...document.querySelectorAll(":popover-open, dialog[open]")].some(
        (o) => o.matches("dialog") || meets(o.getBoundingClientRect(), at),
      );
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
      document.removeEventListener("toggle", look, true);
      setStill("");
      hide();
    };
  }, [box, id, shown, hide]);
  return { still, drawn: () => covered.current && hide() };
}
