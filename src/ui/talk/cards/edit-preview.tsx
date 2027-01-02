// What an edit that waits for the user's word would change in its file.
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useWords } from "../../context.ts";
import { FileName, Ground, Kind } from "../../pane/file-name.tsx";
import { within } from "../../pane/tree.ts";
import { exactLine } from "../../parts/exact.ts";
import { Middle } from "../../parts/middle.tsx";
import { baseName, folderOf } from "../../parts/path.ts";
import { brief, compare } from "../../review/compare.ts";
import type { Row } from "../../review/diff.ts";
import { Lines } from "../../review/lines.tsx";

const linesOf = (text: string): string[] => (text ? text.replace(/\r?\n$/, "").split(/\r?\n/) : []);
const textOf = (r: Row): string => (r.kind === "gap" ? "" : r.text);

/** So many letters at the end of a folder stay, where there is no room for all of it. */
const NEAR = 28;

/** A file elsewhere on the computer: its name first, as with those of the project. */
function Outside({ path }: { path: string }): ReactNode {
  return (
    <>
      <Kind path={path} />
      <span className="base" title={path}>
        {exactLine(baseName(path))}
      </span>
      <span className="dir cut">
        <Middle text={exactLine(folderOf(path))} keep={NEAR} />
      </span>
    </>
  );
}

/**
 * `whole`: the call gives the file's whole text, so what is there now is read and compared with it. A new file stands as
 * it will be, and so does one that can't be compared, which is said. Nothing outside the project is looked at.
 */
export function AskedChange(asked: {
  project: string;
  /** The worker's own copy of the project, where it works in one. */
  copy: string | undefined;
  path: string;
  change: Row[];
  whole: boolean;
}): ReactNode {
  const { path, change, whole } = asked;
  const copy = asked.copy && within(asked.copy, path) ? asked.copy : undefined;
  const project = copy ?? asked.project;
  const { t } = useWords();
  const inside = within(project, path);
  const [blind, setBlind] = useState(false);
  // undefined: not known yet, for a moment.
  const [old, setOld] = useState<string | null | undefined>(whole ? undefined : null);
  useEffect(() => {
    if (!whole) return;
    let here = true;
    const say = (text: string | null) => here && setOld(text);
    window.studio.read(project, path).then(
      (file) => {
        if (here) setBlind(file.kind !== "text" && file.kind !== "gone");
        say(file.kind === "text" ? file.text : null);
      },
      () => say(null),
    );
    return () => {
      here = false;
    };
  }, [project, path, whole]);
  const rows = useMemo(() => {
    const told = old ? brief(compare(linesOf(old), change.map(textOf))) : change;
    // A line of a file with Windows line ends keeps its \r, which is no secret.
    return told.map((r) => (r.kind === "gap" ? r : { ...r, text: exactLine(r.text.replace(/\r$/, "")) }));
  }, [old, change]);
  return (
    <div className="change slab">
      <div className="file-row">
        {inside ? (
          <Ground.Provider value={copy}>
            <FileName path={inside} link />
          </Ground.Provider>
        ) : (
          <Outside path={path} />
        )}
      </div>
      {!inside ? (
        <p className="replaced">{t(whole ? "项目外的文件，已有的内容会被覆盖" : "项目外的文件")}</p>
      ) : (
        blind && <p className="replaced">{t("会覆盖原来的内容")}</p>
      )}
      {old !== undefined && (
        <div className="lines scroll">
          <Lines rows={rows} path={path} />
        </div>
      )}
    </div>
  );
}
