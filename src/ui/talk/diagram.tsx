// A diagram a model wrote, as Mermaid or as SVG. It is shown as an image: nothing in it runs, loads or becomes part
// of the page. What can't be drawn stays the code it was.
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Code } from "../code/code.tsx";
import { useWords } from "../context.ts";
import { IconButton } from "../parts/icons.tsx";
import { CopyButton } from "./prose.tsx";

const dark = matchMedia("(prefers-color-scheme: dark)");
/** Whether the window is dark now. */
export const useDark = (): boolean =>
  useSyncExternalStore(
    (listener) => {
      dark.addEventListener("change", listener);
      return () => dark.removeEventListener("change", listener);
    },
    () => dark.matches,
  );

/** Drawn before, so that a task that comes back to the front does not draw again. */
const drawn = new Map<string, string>();
const KEPT = 40;

async function picture(lang: string, text: string, inDark: boolean): Promise<string> {
  const key = `${inDark}${text}`;
  let svg = drawn.get(key);
  if (!svg) {
    svg = lang === "svg" ? text.trim() : await (await import("./draw.ts")).draw(text, inDark);
    // As an image it has to name its namespace; in a page it need not.
    if (!/^<svg[^>]*\sxmlns=/.test(svg)) svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    drawn.set(key, svg);
    if (drawn.size > KEPT) drawn.delete(drawn.keys().next().value!);
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const drawable = (lang: string, text: string): boolean =>
  lang === "mermaid" || ((lang === "svg" || lang === "xml" || lang === "html") && /^\s*<svg[\s>][\s\S]*<\/svg>\s*$/.test(text));

export function Diagram({ lang, text }: { lang: string; text: string }): ReactNode {
  const { t } = useWords();
  const inDark = useDark();
  const kind = lang === "mermaid" ? "mermaid" : "svg";
  const [src, setSrc] = useState("");
  const [code, setCode] = useState(false);
  const whole = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let current = true;
    picture(kind, text, inDark)
      .then((s) => current && setSrc(s))
      .catch(() => current && setSrc(""));
    return () => {
      current = false;
    };
  }, [kind, text, inDark]);
  const failed = () => setSrc("");
  return (
    <div className={`code slab ${src && !code ? `drawing ${kind}` : ""}`}>
      {src && !code ? (
        <button type="button" className="picture" title={t("放大")} onClick={() => whole.current?.showModal()}>
          <img src={src} alt={t("图")} onError={failed} />
        </button>
      ) : (
        <Code text={text} lang={kind} />
      )}
      <div className="tools">
        {src && <IconButton name={code ? "eye" : "code"} label={t(code ? "预览" : "源码")} size={15} onClick={() => setCode(!code)} />}
        <CopyButton text={text} />
      </div>
      <dialog ref={whole} className={`whole ${kind}`} aria-label={t("图")}>
        <button type="button" title={t("关闭")} onClick={() => whole.current?.close()}>
          {src && <img src={src} alt={t("图")} />}
        </button>
      </dialog>
    </div>
  );
}

/** A page that needs no script; one that does would look broken here, so it stays code. */
export const isPage = (lang: string, text: string): boolean =>
  lang === "html" && /<(body|div|main|section|table|style)[\s>]/i.test(text) && !/<script/i.test(text);

/** HTML a model wrote: code first, and on request a frame of its own with no rights and no network. */
export function Page({ text }: { text: string }): ReactNode {
  const { t } = useWords();
  const [shown, setShown] = useState(false);
  return (
    <div className={`code slab ${shown ? "drawing" : ""}`}>
      {shown ? <iframe title={t("网页")} sandbox="" srcDoc={text} /> : <Code text={text} lang="html" />}
      <div className="tools">
        <IconButton name={shown ? "code" : "eye"} label={t(shown ? "源码" : "预览")} size={15} onClick={() => setShown(!shown)} />
        <CopyButton text={text} />
      </div>
    </div>
  );
}
