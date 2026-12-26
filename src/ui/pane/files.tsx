// The project's files in the pane: its tree, and one file to read. What it shows is read again when the agent may have
// changed something, and when the user comes back to the window.
import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FileContent, Folder } from "../../shared/bridge.ts";
import { useSource } from "../code/source.ts";
import { useWords } from "../context.ts";
import { openMenu } from "../parts/context-menu.tsx";
import { Icon, IconButton } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import type { Task } from "../state/state.ts";
import { foldFolder, openFile } from "../state/view.ts";
import { Prose } from "../talk/prose.tsx";
import type { Item } from "../talk/thread.ts";
import { FileName, fileActions, Kind } from "./file-name.tsx";
import type { Tree } from "./tree.ts";

/** Tools that leave the files as they are. */
const LOOKS = ["read", "ls", "grep", "glob", "checklist"];
/** Markdown longer than this is shown as it is written. */
const LONG = 200_000;

/** The last step that may have changed a file. */
function lastChange(items: readonly Item[]): string {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!;
    const step = item.kind === "steps" && item.steps.findLast((s) => s.state !== "running" && !LOOKS.includes(s.tool));
    if (step) return step.id;
  }
  return "";
}

/** How often the user came back to the window. */
function useReturns(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const back = () => setN((n) => n + 1);
    addEventListener("focus", back);
    return () => removeEventListener("focus", back);
  }, []);
  return n;
}

export function Files({ task }: { task: Task }): ReactNode {
  const { id, project, tree, thread } = task;
  const returns = useReturns();
  /** Another value: read again. */
  const stamp = `${lastChange(thread.items)} ${thread.running} ${returns}`;
  return tree.file ? (
    <Read key={tree.file} project={project} path={tree.file} stamp={stamp} />
  ) : (
    <Folders task={id} project={project} tree={tree} stamp={stamp} />
  );
}

type Lists = Record<string, Folder>;
const NOTHING: Folder = { entries: [], more: 0 };

const Folders = memo(function Folders(p: { task: string; project: string; tree: Tree; stamp: string }): ReactNode {
  const { task, project, tree, stamp } = p;
  const [lists, setLists] = useState<Lists>({});
  const read = useCallback(
    async (folders: readonly string[]) => {
      const found = await Promise.all(folders.map(async (f) => [f, await window.studio.list(project, f).catch(() => NOTHING)] as const));
      setLists((old) => ({ ...old, ...Object.fromEntries(found) }));
    },
    [project],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: a folder is read when it opens, all of them when the stamp changes
  useEffect(() => {
    void read(["", ...tree.folders]);
  }, [read, stamp]);
  const toggle = async (folder: string) => {
    if (!tree.folders.includes(folder)) await read([folder]);
    foldFolder(task, folder);
  };
  return (
    <div className="files tree scroll">
      <Branch at="" depth={0} lists={lists} project={project} tree={tree} toggle={(f) => void toggle(f)} />
    </div>
  );
});

// One function for every row: a new one would run, and scroll, at each drawing.
const intoView = (row: HTMLElement | null) => row?.scrollIntoView({ block: "nearest" });

interface BranchProps {
  at: string;
  depth: number;
  lists: Lists;
  project: string;
  tree: Tree;
  toggle: (folder: string) => void;
}

function Branch({ at, depth, ...rest }: BranchProps): ReactNode {
  const { t, lang } = useWords();
  const { lists, project, tree, toggle } = rest;
  const { entries, more } = lists[at] ?? NOTHING;
  const style = { paddingLeft: 8 + depth * 18 };
  return (
    <>
      {entries.map(({ name, folder }) => {
        const path = at ? `${at}/${name}` : name;
        const menu = (e: React.MouseEvent<HTMLElement>) => openMenu(e, fileActions(t, project, path));
        if (!folder)
          return (
            <button
              key={name}
              type="button"
              className="leaf"
              style={style}
              aria-current={path === tree.last}
              ref={path === tree.last ? intoView : undefined}
              onClick={() => openFile(path)}
              onContextMenu={menu}
            >
              <Kind path={name} />
              <span className="cut">{name}</span>
            </button>
          );
        const open = tree.folders.includes(path);
        return (
          <div key={`${name}/`}>
            <button type="button" className="leaf" style={style} aria-expanded={open} onClick={() => toggle(path)} onContextMenu={menu}>
              <Icon name="next" size={14} />
              <span className="cut">{name}</span>
            </button>
            <Motion on={open} kind="grow">
              <Branch at={path} depth={depth + 1} {...rest} />
            </Motion>
          </div>
        );
      })}
      {more > 0 && (
        <p className="none" style={style}>
          {lang === "zh" ? `还有 ${more} 个` : `${more} more`}
        </p>
      )}
    </>
  );
}

const Read = memo(function Read({ project, path, stamp }: { project: string; path: string; stamp: string }): ReactNode {
  const { t } = useWords();
  const [file, setFile] = useState<FileContent | "closed" | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another stamp reads it again
  useEffect(() => {
    let current = true;
    window.studio.read(project, path).then(
      (f) => current && setFile(f),
      () => current && setFile("closed"),
    );
    return () => {
      current = false;
    };
  }, [project, path, stamp]);
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the menu is also in the tree, on a button */}
      <div className="sub" onContextMenu={(e) => openMenu(e, fileActions(t, project, path))}>
        <IconButton name="back" label={t("返回")} onClick={() => openFile("")} />
        <FileName path={path} />
      </div>
      {file && <Content file={file} path={path} />}
    </>
  );
});

function Content({ file, path }: { file: FileContent | "closed"; path: string }): ReactNode {
  const { t } = useWords();
  if (file === "closed") return <p className="shut">{t("打不开这个文件")}</p>;
  switch (file.kind) {
    case "gone":
      return <p className="shut">{t("文件已经不在了")}</p>;
    case "big":
    case "binary":
      return (
        <p className="shut">
          {t(file.kind === "big" ? "文件太大，不在这里显示" : "二进制文件")}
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
        <div className="files paper scroll">
          <Prose text={file.text} />
        </div>
      ) : (
        <Source text={file.text} path={path} />
      );
  }
}

/** Text with its line numbers: two blocks beside each other, so that a long file is not a thousand elements. */
function Source({ text, path }: { text: string; path: string }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const pre = useRef<HTMLPreElement>(null);
  useSource(box, pre, text, path);
  const numbers = useMemo(() => {
    const count = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
    return Array.from({ length: Math.max(1, count) }, (_, i) => i + 1).join("\n");
  }, [text]);
  return (
    <div ref={box} className="source scroll">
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
