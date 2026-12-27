// What an edit that waits for the user's word would change in its file.
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { FileName } from "../pane/file-name.tsx";
import { exactLine } from "../parts/exact.ts";
import { brief, compare } from "../review/compare.ts";
import type { Row } from "../review/diff.ts";
import { Lines } from "../review/lines.tsx";

const linesOf = (text: string): string[] => (text ? text.replace(/\r?\n$/, "").split(/\r?\n/) : []);
const textOf = (r: Row): string => (r.kind === "gap" ? "" : r.text);

/**
 * `whole`: the call gives the file's whole text, so what is there now is read and compared with it. A file that is new,
 * or can't be read, stands as it will be.
 */
export function AskedChange({ project, path, change, whole }: { project: string; path: string; change: Row[]; whole: boolean }): ReactNode {
  // undefined: not known yet, for a moment.
  const [old, setOld] = useState<string | null | undefined>(whole ? undefined : null);
  useEffect(() => {
    if (!whole) return;
    let here = true;
    const say = (text: string | null) => here && setOld(text);
    window.studio.read(project, path).then(
      (file) => say(file.kind === "text" ? file.text : null),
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
    <div className="change">
      <div className="file-row">
        <FileName path={path} link />
      </div>
      {old !== undefined && (
        <div className="lines scroll">
          <Lines rows={rows} path={path} />
        </div>
      )}
    </div>
  );
}
