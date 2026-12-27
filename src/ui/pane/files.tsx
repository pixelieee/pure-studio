// The project's files in the pane: its tree, and one file to read, each in a tab. What is in front is read again when the
// agent may have changed something, and when the user comes back to it or to the window.
import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { FileContent, Folder } from "../../shared/bridge.ts";
import { useSource } from "../code/source.ts";
import { useWords } from "../context.ts";
import { openMenu } from "../parts/context-menu.tsx";
import { copyText } from "../parts/copy.ts";
import { Icon, IconButton } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import type { Task } from "../state/state.ts";
import { foldFolder, openFile, showInTree } from "../state/view.ts";
import { Prose } from "../talk/prose.tsx";
import type { Item } from "../talk/thread.ts";
import { Within } from "../talk/within.tsx";
import { fileActions, Kind } from "./file-name.tsx";
import { FileSearch } from "./file-search.tsx";
import { lastAsked } from "./last-asked.ts";
import { useOnView } from "./on-view.ts";
import { fullPath, type Tree } from "./tree.ts";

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

/** Another value: what is shown has to be read again. */
const useStamp = ({ thread }: Task): string => `${lastChange(thread.items)} ${thread.running} ${useReturns()}`;

/** `seek`: the search over the tree is to take the keyboard. */
export function Files({ task, seek }: { task: Task; seek: boolean }): ReactNode {
  const { t } = useWords();
  const { id, project, tree } = task;
  const stamp = useStamp(task);
  return (
    <FileSearch
      project={project}
      seek={seek}
      beside={<IconButton name="folder" label={t("打开所在文件夹")} onClick={() => void window.studio.reveal(project).catch(() => {})} />}
    >
      <Folders task={id} project={project} tree={tree} stamp={stamp} />
    </FileSearch>
  );
}

/** `finds`: the words that are looked for in it, null while the box for that is not open. */
export function Read({ task, path, finds }: { task: Task; path: string; finds: string | null }): ReactNode {
  return <File project={task.project} path={path} stamp={useStamp(task)} finds={finds} />;
}

type Lists = Record<string, Folder>;
const NOTHING: Folder = { entries: [], more: 0 };

const Folders = memo(function Folders(p: { task: string; project: string; tree: Tree; stamp: string }): ReactNode {
  const { task, project, tree, stamp } = p;
  const [lists, setLists] = useState<Lists>({});
  const read = useMemo(() => {
    const ask = lastAsked((folder) => window.studio.list(project, folder).catch(() => NOTHING));
    return async (folders: readonly string[]) => {
      const found = await ask(folders);
      setLists((old) => ({ ...old, ...Object.fromEntries(found) }));
    };
  }, [project]);
  const on = useOnView();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a folder is read when it opens, all of them when the stamp changes
  useEffect(() => {
    if (on) void read(["", ...tree.folders]);
  }, [read, stamp, on]);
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
              data-path={path}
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
            <button
              type="button"
              className="leaf"
              data-path={path}
              style={style}
              aria-expanded={open}
              onClick={() => toggle(path)}
              onContextMenu={menu}
            >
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

const File = memo(function File(p: { project: string; path: string; stamp: string; finds: string | null }): ReactNode {
  const { project, path, stamp, finds } = p;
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
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the menu is also on its tab */}
      <div className="sub path" onContextMenu={(e) => openMenu(e, fileActions(t, project, path))}>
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
        <Copy text={fullPath(project, path)} />
        <IconButton name="folder" label={t("在文件夹中显示")} onClick={() => void window.studio.reveal(project, path).catch(() => {})} />
      </div>
      <div className="reads" ref={box}>
        {file && finds !== null && <Within box={box} label={t("在文件中查找")} text={finds} words={finds.trim().toLowerCase()} />}
        {file && <Content file={file} path={path} />}
      </div>
    </>
  );
});

/** Copies the path, and shows for a moment that it is there. */
function Copy({ text }: { text: string }): ReactNode {
  const { t } = useWords();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 1500);
    return () => clearTimeout(timer);
  }, [done]);
  return (
    <IconButton name={done ? "ok" : "copy"} label={t(done ? "已复制" : "复制路径")} onClick={() => void copyText(text).then(setDone)} />
  );
}

function Content({ file, path }: { file: FileContent | "closed"; path: string }): ReactNode {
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
        <div className="files paper scroll" tabIndex={-1}>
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
