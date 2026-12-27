// The search among the project's files, on the page without a tab and over the tree. The field keeps the keyboard; what
// is found takes the place of what stands below it.
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { addressOf, isSurely, shortOf } from "../../shared/address.ts";
import { useWords } from "../context.ts";
import { openMenu } from "../parts/context-menu.tsx";
import { Icon } from "../parts/icons.tsx";
import { openFile, seekTaken } from "../state/view.ts";
import { openWeb } from "../state/web.ts";
import { FileName, fileActions } from "./file-name.tsx";

/** `seek`: the field is to take the keyboard. `beside`: what stands at the end of its row. `aside`: there may be another. */
export function FileSearch({
  project,
  seek,
  aside,
  beside,
  children,
}: {
  project: string;
  seek: boolean;
  aside?: boolean;
  beside?: ReactNode;
  children: ReactNode;
}): ReactNode {
  const { t } = useWords();
  const hits = aside ? "found-aside" : "found";
  const field = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  /** For which letters, and what they found; null until the first answer. */
  const [found, setFound] = useState<string[] | null>(null);
  const [at, setAt] = useState(0);
  const last = useRef("");
  /** The letters that `found` answers, and whether Enter waits for the answer to the last ones. */
  const answered = useRef("");
  const waits = useRef(false);
  useEffect(() => {
    if (!seek) return;
    field.current?.focus();
    field.current?.select();
    seekTaken();
  }, [seek]);
  const search = async (typed: string) => {
    last.current = typed;
    waits.current = false;
    setText(typed);
    if (!typed) return setFound(null);
    const files = await window.studio.findFiles(project, typed).catch(() => []);
    if (last.current !== typed) return;
    answered.current = typed;
    if (waits.current && files[0]) return take(files[0]);
    setFound(files);
    setAt(0);
  };
  /** The search is over: behind the file is the tree again, open at its place. */
  const take = (path: string) => {
    void search("");
    openFile(path);
  };
  /** An address is typed, and no file. */
  const web = isSurely(text) ? addressOf(text) : null;
  const goTo = (url: string) => {
    void search("");
    openWeb(url);
  };
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && found?.length) {
      const next = (at + step + found.length) % found.length;
      setAt(next);
      document.getElementById(`${hits}${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && web) goTo(web);
    else if (e.key === "Enter" && text && answered.current !== text) waits.current = true;
    else if (e.key === "Enter" && found?.[at]) take(found[at]);
    else if (e.key === "Escape" && text) void search("");
    // Over the conversation the pane itself closes.
    else if (e.key === "Escape" && !e.currentTarget.closest(".narrow")) document.getElementById("message")?.focus();
    else return;
    e.preventDefault();
  };
  return (
    <>
      <div className="hunt">
        <label>
          <Icon name="find" />
          <input
            ref={field}
            // The names are read anew: the task may have made files since the last search.
            onFocus={() => void window.studio.findFiles(project, "").catch(() => {})}
            role="combobox"
            aria-label={t("搜索文件")}
            aria-expanded={!!found || !!web}
            aria-controls={hits}
            aria-activedescendant={web ? `${hits}0` : found?.length ? `${hits}${at}` : undefined}
            placeholder={t(beside ? "搜索文件" : "搜索文件或输入网址")}
            spellCheck={false}
            value={text}
            onChange={(e) => void search(e.target.value)}
            onKeyDown={key}
          />
        </label>
        {beside}
      </div>
      {web ? (
        <div id={hits} role="listbox" aria-label={t("文件")} className="found scroll">
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: the field has the keys */}
          {/* biome-ignore lint/a11y/useFocusableInteractive: the field keeps the focus */}
          <div
            id={`${hits}0`}
            role="option"
            className="hit"
            aria-selected={true}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => goTo(web)}
          >
            <Icon name="web" />
            <span className="base">{shortOf(web)}</span>
          </div>
        </div>
      ) : found ? (
        <div id={hits} role="listbox" aria-label={t("文件")} className="found scroll">
          {found.map((path, i) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the field has the keys
            // biome-ignore lint/a11y/useFocusableInteractive: the field keeps the focus
            <div
              key={path}
              id={`${hits}${i}`}
              role="option"
              className="hit"
              aria-selected={i === at}
              title={path}
              onMouseMove={() => setAt(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => take(path)}
              onContextMenu={(e) => openMenu(e, fileActions(t, project, path))}
            >
              <FileName path={path} />
            </div>
          ))}
          {!found.length && <p className="none">{t("没有结果")}</p>}
        </div>
      ) : (
        children
      )}
    </>
  );
}
