// A file by its name, and what can be done with it: read it in the pane, copy its path, show it in its folder.

import { createContext, type ReactNode, useContext } from "react";
import { useWords } from "../context.ts";
import { type Action, openMenu } from "../parts/context-menu.tsx";
import { copyAndSay } from "../parts/copied.tsx";
import { Icon } from "../parts/icons.tsx";
import { useProject } from "../state/state.ts";
import { openFile } from "../state/view.ts";
import type { T } from "../words.ts";
import { fullPath, within } from "./tree.ts";

/** The worker's copy of the project that what is drawn here speaks of; undefined for the project itself. */
export const Ground = createContext<string | undefined>(undefined);

const KINDS: Record<string, [string, string]> = {
  ts: ["TS", "blue"],
  tsx: ["TS", "blue"],
  js: ["JS", "gold"],
  jsx: ["JS", "gold"],
  mjs: ["JS", "gold"],
  cjs: ["JS", "gold"],
  css: ["CSS", "blue"],
  html: ["HTM", "gold"],
  json: ["{}", "gold"],
  py: ["PY", "blue"],
  go: ["GO", "blue"],
  rs: ["RS", "gold"],
  java: ["JV", "gold"],
  md: ["MD", ""],
};

/** The kind of a file as a small sign; a sheet of paper for one we have no sign for. */
export function Kind({ path }: { path: string }): ReactNode {
  const [kind, tint] = KINDS[path.slice(path.lastIndexOf(".") + 1).toLowerCase()] ?? ["", "bare"];
  return (
    <span className={`kind ${tint}`} aria-hidden="true">
      {kind || <Icon name="file" size={15} />}
    </span>
  );
}

/** A file by its name, with its kind before it and its folder after it. `link`: a click on the name reads it. */
export function FileName({ path, link = false }: { path: string; link?: boolean }): ReactNode {
  const cut = path.lastIndexOf("/") + 1;
  const name = path.slice(cut);
  return (
    <>
      <Kind path={path} />
      {link ? <FileLink path={path} text={name} className="base" /> : <span className="base">{name}</span>}
      <span className="dir cut">{path.slice(0, cut).replace(/\/$/, "")}</span>
    </>
  );
}

/** What a right click offers on something in a project. */
export const fileActions = (t: T, project: string, path: string): Action[] => [
  { name: t("复制路径"), icon: "copy", pick: () => void copyAndSay(fullPath(project, path)) },
  { name: t("在文件夹中显示"), icon: "folder", pick: () => void window.studio.reveal(project, path).catch(() => {}) },
];

/** A path of the task in front that opens in the pane. One that leads out of the project is only text. */
export function FileLink({ path, text, className }: { path: string; text: string; className: string }): ReactNode {
  const { t } = useWords();
  const copy = useContext(Ground);
  const own = useProject();
  const project = copy ?? own;
  const file = project && within(project, path);
  if (!file) return <span className={className}>{text}</span>;
  return (
    <button
      type="button"
      className={`link ${className}`}
      title={file}
      onClick={() => openFile(file, copy)}
      onContextMenu={(e) => openMenu(e, fileActions(t, project, file))}
    >
      {text}
    </button>
  );
}
