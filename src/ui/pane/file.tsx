// One file of the project to read in the pane, in a tab: as it is meant to look, or as it is written. The tree of the files
// can stand beside it.
import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { FileContent } from "../../shared/bridge.ts";
import { useSource } from "../code/source.ts";
import { useWords } from "../context.ts";
import { openMenu } from "../parts/context-menu.tsx";
import { copyText } from "../parts/copy.ts";
import { IconButton } from "../parts/icons.tsx";
import { Seg } from "../parts/seg.tsx";
import { SaveDocument } from "../saving/document/save-document.tsx";
import type { Task } from "../state/state.ts";
import { showInTree, toggleTree } from "../state/view.ts";
import { Quoting } from "../talk/notes/quote.tsx";
import { Within } from "../talk/scroll/find-in-page.tsx";
import { fileActions } from "./file-name.tsx";
import { useStamp } from "./files.tsx";
import { useKept } from "./kept.ts";
import { useOnView } from "./on-view.ts";
import { PaneIcon } from "./pane-icons.tsx";
import { Writing } from "./paper/edit/writing.tsx";
import { Paper } from "./paper/paper.tsx";
import type { Spot } from "./paper/spot.ts";
import { fullPath } from "./tree.ts";

/** Markdown longer than this is shown as it is written. */
const LONG = 200_000;

/** `finds`: the words that are looked for in it, null while the box for that is not open. `tree`: the files stand beside it. `copy`: see tabs.ts. */
export function Read({
  task,
  path,
  copy,
  finds,
  tree,
}: {
  task: Task;
  path: string;
  copy: string | undefined;
  finds: string | null;
  tree: boolean;
}): ReactNode {
  return <File project={copy ?? task.project} copied={!!copy} path={path} stamp={useStamp(task)} finds={finds} tree={tree} />;
}

/** What a file that has two faces is made of; null for all others. */
function writtenIn(file: FileContent | "closed" | null, path: string): string | null {
  if (!file || file === "closed") return null;
  if (file.kind === "text") return /\.(md|markdown)$/i.test(path) && file.text.length <= LONG ? file.text : null;
  if (file.kind !== "picture" || !/\.svg$/i.test(path)) return null;
  const bytes = Uint8Array.from(atob(file.url.slice(file.url.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

const File = memo(function File(p: {
  project: string;
  copied: boolean;
  path: string;
  stamp: string;
  finds: string | null;
  tree: boolean;
}): ReactNode {
  const { project, copied, path, stamp, finds, tree } = p;
  const box = useRef<HTMLDivElement>(null);
  const { t } = useWords();
  const on = useOnView();
  const [file, setFile] = useState<FileContent | "closed" | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another stamp reads it again
  useEffect(() => {
    if (!on) return;
    let current = true;
    window.studio.read(project, path).then(
      (f) => current && setFile(f),
      () => current && setFile("closed"),
    );
    return () => {
      current = false;
    };
  }, [project, path, stamp, on]);
  const cut = path.lastIndexOf("/") + 1;
  const written = useMemo(() => writtenIn(file, path), [file, path]);
  const [face, setFace] = useKept<"meant" | "edit" | "written">(`face ${project} ${path}`, "meant");
  const spot = useRef<Spot | null>(null);
  const latest = useRef<(() => string) | null>(null);
  /** A document can be changed where it is read; a worker's copy is only looked at. */
  const text = !copied && file && file !== "closed" && file.kind === "text" && written !== null ? file.text : null;
  const edits = face === "edit" && text !== null;
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the menu is also on its tab */}
      <div className="sub path" onContextMenu={(e) => openMenu(e, fileActions(t, project, path))}>
        {copied ? (
          <span className="cut" title={project}>
            <span>{`${t("单独副本")} / ${path.slice(0, cut)}`}</span>
            {path.slice(cut)}
          </span>
        ) : (
          <button
            type="button"
            className="link cut"
            aria-label={t("在文件里显示")}
            title={t("在文件里显示")}
            onClick={() => showInTree(path)}
          >
            <span>{path.slice(0, cut)}</span>
            {path.slice(cut)}
          </button>
        )}
        {written !== null && (
          <Seg
            label={t("显示方式")}
            value={face === "edit" && !edits ? "meant" : face}
            options={[["meant", t("预览")], ...(text === null ? [] : [["edit", t("编辑")] as ["edit", string]]), ["written", t("源码")]]}
            pick={setFace}
          />
        )}
        {file && file !== "closed" && file.kind === "text" ? (
          <Copy text={() => latest.current?.() ?? file.text} label={t("复制全文")} />
        ) : (
          <Copy text={() => fullPath(project, path)} label={t("复制路径")} />
        )}
        {file && file !== "closed" && file.kind === "text" && written !== null && (
          <SaveDocument project={project} path={path} text={() => latest.current?.() ?? file.text} />
        )}
        <IconButton name="folder" label={t("在文件夹中显示")} onClick={() => void window.studio.reveal(project, path).catch(() => {})} />
        {!copied && (
          <button type="button" className="round" aria-label={t("文件树")} title={t("文件树")} aria-pressed={tree} onClick={toggleTree}>
            <PaneIcon name="tree" />
          </button>
        )}
      </div>
      <div className="reads" ref={box}>
        {file && finds !== null && <Within box={box} label={t("在文件中查找")} text={finds} words={finds.trim().toLowerCase()} />}
        {file &&
          (edits ? (
            <Writing
              project={project}
              path={path}
              was={text}
              stamp={stamp}
              spot={spot}
              latest={latest}
              left={(now) => setFile({ kind: "text", text: now })}
            />
          ) : written !== null && face === "written" ? (
            <Source text={written} path={path} />
          ) : (
            <Content file={file} path={path} project={project} copied={copied} spot={spot} />
          ))}
        {on && <Quoting within={box} from={path} />}
      </div>
    </>
  );
});

/** Copies what `label` says, and shows for a moment that it is there. */
function Copy({ text, label }: { text: () => string; label: string }): ReactNode {
  const { t } = useWords();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 1500);
    return () => clearTimeout(timer);
  }, [done]);
  return <IconButton name={done ? "ok" : "copy"} label={done ? t("已复制") : label} onClick={() => void copyText(text()).then(setDone)} />;
}

function Content(p: {
  file: FileContent | "closed";
  path: string;
  project: string;
  copied: boolean;
  spot: { current: Spot | null };
}): ReactNode {
  const { file, path, project, copied, spot } = p;
  const { t } = useWords();
  if (file === "closed") return <p className="shut">{t("无法打开这个文件")}</p>;
  switch (file.kind) {
    case "gone":
      return <p className="shut">{t("文件已不存在")}</p>;
    case "big":
    case "binary":
      return (
        <p className="shut">
          {t(file.kind === "big" ? "文件太大，无法预览" : "二进制文件")}
          <span>{sizeOf(file.size)}</span>
        </p>
      );
    case "picture":
      return (
        <div className={/\.svg$/i.test(path) ? "files image svg scroll" : "files image scroll"}>
          <img src={file.url} alt={path} />
        </div>
      );
    case "text":
      return /\.(md|markdown)$/i.test(path) && file.text.length <= LONG ? (
        <Paper
          text={file.text}
          spot={spot}
          place={{ project, copy: copied ? project : undefined, folder: path.slice(0, Math.max(0, path.lastIndexOf("/"))) }}
        />
      ) : (
        <Source text={file.text} path={path} />
      );
  }
}

/** Text with its line numbers: two blocks beside each other, so that a long file is not a thousand elements. */
function Source({ text, path }: { text: string; path: string }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const pre = useRef<HTMLPreElement>(null);
  useSource(box, pre, text, path, useOnView());
  const numbers = useMemo(() => {
    const count = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
    return Array.from({ length: Math.max(1, count) }, (_, i) => i + 1).join("\n");
  }, [text]);
  return (
    <div ref={box} className="source scroll" tabIndex={-1}>
      <pre aria-hidden="true">{numbers}</pre>
      <pre ref={pre}>{text}</pre>
    </div>
  );
}

function sizeOf(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return kb < 1024 ? `${Math.round(kb)} KB` : `${(kb / 1024).toFixed(1)} MB`;
}
