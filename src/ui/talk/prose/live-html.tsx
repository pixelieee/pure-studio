// A picture that moves and answers: HTML the agent wrote into its answer as a `live` block. It runs in a frame of its own,
// where it reaches nothing (main/board/run-page.ts), and stands in the text as if it were part of it.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Code } from "../../code/code.tsx";
import { useWords } from "../../context.ts";
import { CopyButton } from "../../parts/copy-button.tsx";
import { useDark } from "../../parts/dark.ts";
import { Beat, IconButton } from "../../parts/icons.tsx";

/** What the picture may colour with: the names of our own colours. */
const COLOURS = ["ink", "ink2", "ink3", "bg", "up", "line", "acc", "ok", "bad", "hot", "w1", "w2", "w3", "w4"];

/** The colours as they are now, as declarations. */
function colours(dark: boolean): string {
  const now = getComputedStyle(document.documentElement);
  return [`color-scheme:${dark ? "dark" : "light"}`, ...COLOURS.map((c) => `--${c}:${now.getPropertyValue(`--${c}`)}`)].join(";");
}

/** How it looks when it says nothing itself: calm controls, so that the picture is what is seen. */
const STYLE = `<style>
:root{--accsoft:color-mix(in srgb,var(--acc) 22%,transparent)}
*{box-sizing:border-box}
body{margin:0;padding:20px;overflow-wrap:break-word;color:var(--ink);accent-color:var(--acc);font:14px/1.6 "Segoe UI","Noto Sans SC","PingFang SC","Microsoft YaHei UI",system-ui,sans-serif;font-variant-numeric:tabular-nums}
button,input,select,textarea{font:inherit;color:inherit}
button,select,input:not([type=range],[type=checkbox],[type=radio],[type=color]),textarea{height:32px;padding:0 14px;border:0;border-radius:8px;background:var(--up)}
textarea{height:auto;padding:8px 14px}
button{cursor:pointer;transition:background .15s,transform .1s}
button:hover{background:color-mix(in srgb,var(--ink) 9%,var(--up))}
button:active{transform:scale(.97)}
button:disabled{opacity:.4;cursor:default}
button.main{background:var(--acc);color:var(--bg)}
button.main:hover{background:color-mix(in srgb,var(--ink) 14%,var(--acc))}
input[type=range]{appearance:none;height:20px;background:none;cursor:pointer}
input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:var(--accsoft)}
input[type=range]::-webkit-slider-thumb{appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:50%;background:var(--acc);transition:transform .1s}
input[type=range]:active::-webkit-slider-thumb{transform:scale(1.2)}
:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
</style>`;

/**
 * Until the reader has clicked into it, it takes neither the keyboard nor the scroll: a picture may focus a field of its own
 * when it begins, and that would take the keys from who is writing a message.
 */
const WAITS = `<script>
for (const [on, name] of [[HTMLElement.prototype, "focus"], [SVGElement.prototype, "focus"], [Element.prototype, "scrollIntoView"]]) {
  const does = on[name];
  on[name] = function (...how) {
    if (navigator.userActivation.hasBeenActive) does.apply(this, how);
  };
}
new MutationObserver((seen) => {
  for (const { addedNodes } of seen) for (const e of addedNodes) if (e instanceof Element && e.hasAttribute("autofocus")) e.removeAttribute("autofocus");
}).observe(document, { childList: true, subtree: true });
</script>`;

/** Tells how tall it is whenever that changes, and takes new colours. */
const TELLS = `<script>
new ResizeObserver(() => parent.postMessage({ tall: Math.ceil(document.documentElement.getBoundingClientRect().height) }, "*")).observe(document.documentElement);
addEventListener("message", (e) => e.source === parent && typeof e.data?.colours === "string" && (document.documentElement.style.cssText = e.data.colours));
</script>`;

const LOW = 40;
const HIGH = 1200;
/** How tall each was, so that a conversation that is opened again does not move under the reader. */
const tallness = new Map<string, number>();

export function LivePicture({ text }: { text: string }): ReactNode {
  const { t } = useWords();
  const dark = useDark();
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [tall, setTall] = useState(() => tallness.get(text) ?? 160);
  const [near, setNear] = useState(false);
  const [address, setAddress] = useState("");
  const [round, setRound] = useState(0);
  const [code, setCode] = useState(false);

  // One far away waits until the reader comes by.
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => e?.isIntersecting && setNear(true), { rootMargin: "600px" });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: new colours are told to the frame below, so it keeps its state; `round` starts it anew
  useEffect(() => {
    if (!near) return;
    let on = true;
    const html = `<!doctype html><html style="${colours(dark).replaceAll('"', "'")}"><meta charset="utf-8">${STYLE}${WAITS}${text}${TELLS}`;
    void window.studio.runPage(html).then((a) => on && setAddress(a));
    return () => {
      on = false;
    };
  }, [near, text, round]);
  useEffect(() => frame.current?.contentWindow?.postMessage({ colours: colours(dark) }, "*"), [dark]);

  useEffect(() => {
    // What it says may be anything.
    const hear = (e: MessageEvent<unknown>) => {
      if (!frame.current || e.source !== frame.current.contentWindow || typeof e.data !== "object" || !e.data) return;
      if (!("tall" in e.data) || typeof e.data.tall !== "number" || !Number.isFinite(e.data.tall)) return;
      const now = Math.min(HIGH, Math.max(LOW, e.data.tall));
      tallness.set(text, now);
      setTall(now);
    };
    window.addEventListener("message", hear);
    return () => window.removeEventListener("message", hear);
  }, [text]);

  return (
    <div ref={box} className={`code moving ${code ? "slab" : ""}`}>
      {code && <Code text={text} lang="html" />}
      <div hidden={code} style={{ height: tall }}>
        {address && <iframe key={address} ref={frame} title={t("可交互的图")} sandbox="allow-scripts allow-forms" src={address} />}
      </div>
      <div className="tools">
        {!code && <IconButton name="undo" label={t("重新开始")} size={15} onClick={() => setRound(round + 1)} />}
        <IconButton name={code ? "eye" : "code"} label={t(code ? "预览" : "源码")} size={15} onClick={() => setCode(!code)} />
        <CopyButton text={text} />
      </div>
    </div>
  );
}

/** In its place while it is still being written. */
export function Drawing(): ReactNode {
  const { t } = useWords();
  return (
    <div className="moving drawn">
      <Beat label={t("正在画图")} />
      <span aria-hidden>{t("正在画图")}</span>
    </div>
  );
}
