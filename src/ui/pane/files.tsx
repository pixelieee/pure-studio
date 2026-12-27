// The project's files in the pane as a tree: in a tab, or beside a file that is read (file.tsx). What is in front is read
// again when the agent may have changed something, and when the user comes back to it or to the window.
import { memo, type ReactNode, useEffect, useMemo, useState } from "react";
import type { Folder } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { openMenu } from "../parts/context-menu.tsx";
import { Icon, IconButton } from "../parts/icons.tsx";
import { Motion } from "../parts/motion.tsx";
import type { Task } from "../state/state.ts";
import { foldFolder, openFile } from "../state/view.ts";
import type { Item } from "../talk/thread.ts";
import { fileActions, Kind } from "./file-name.tsx";
import { FileSearch } from "./file-search.tsx";
import { lastAsked } from "./last-asked.ts";
import { useOnView } from "./on-view.ts";
import type { Tree } from "./tree.ts";

/** Tools that leave the files as they are. */
const LOOKS = ["read", "ls", "grep", "glob", "checklist"];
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
export const useStamp = ({ thread }: Task): string => `${lastChange(thread.items)} ${thread.running} ${useReturns()}`;

/** `seek`: the search over the tree is to take the keyboard. `aside`: it stands beside a file. */
export function Files({ task, seek, aside }: { task: Task; seek: boolean; aside?: boolean }): ReactNode {
  const { t } = useWords();
  const { id, project, tree } = task;
  const stamp = useStamp(task);
  return (
    <FileSearch
      project={project}
      seek={seek}
      aside={aside}
      beside={<IconButton name="folder" label={t("打开所在文件夹")} onClick={() => void window.studio.reveal(project).catch(() => {})} />}
    >
      <Folders task={id} project={project} tree={tree} stamp={stamp} />
    </FileSearch>
  );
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
