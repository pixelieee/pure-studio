// The rows of a change in a file, as a table.
import { Fragment, type ReactNode } from "react";
import { useRows } from "../code/code.tsx";
import { useWords } from "../context.ts";
import type { Row } from "./diff.ts";

const SIGN = { add: "+", del: "−", same: "" } as const;

/** `under`: what stands below a row, by the row's place. */
export function Lines({ rows, path, under }: { rows: readonly Row[]; path: string; under?: ReadonlyMap<number, ReactNode> }): ReactNode {
  const { lang } = useWords();
  const { box, textOf } = useRows<HTMLTableElement>(rows, path);
  return (
    <table ref={box}>
      <tbody>
        {rows.map((r, i) => (
          <Fragment key={i}>
            {r.kind === "gap" ? (
              <tr className="gap">
                <td colSpan={3}>{lang === "zh" ? `${r.hidden} 行未改动` : `${r.hidden} unchanged`}</td>
              </tr>
            ) : (
              <tr className={r.kind} data-at={under && i}>
                <td>{r.line || ""}</td>
                <td>{SIGN[r.kind]}</td>
                <td>{textOf(i, r.text)}</td>
              </tr>
            )}
            {under?.has(i) && (
              <tr className="noted">
                <td colSpan={3}>{under.get(i)}</td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
