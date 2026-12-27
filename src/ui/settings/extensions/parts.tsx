// What the pages about extensions are made of: rows of the user's own and of the project, and what waits for approval.

import { type ReactNode, useState } from "react";
import { useWords } from "../../context.ts";
import { exactLine } from "../../parts/exact.ts";
import { Icon } from "../../parts/icons.tsx";
import { Mark } from "../../parts/mark.tsx";
import { Motion } from "../../parts/motion.tsx";
import { Soon } from "../../parts/soon.tsx";
import { Group } from "../rows.tsx";

const folderName = (path: string) => path.split(/[\\/]/).findLast(Boolean) ?? path;

/** What is the user's own, then what comes with the project. `none`: said while there is nothing of the user's own. */
export function Sources<T extends { source: string }>({
  title,
  project,
  all,
  row,
  none,
  add,
  form,
}: {
  /** Of what is the user's own. */
  title?: string;
  project: string;
  all: readonly T[];
  row: (one: T) => ReactNode;
  none: string;
  /** Begins another one of the user's own. */
  add?: (() => void) | undefined;
  /** Where that one is written. */
  form?: ReactNode;
}): ReactNode {
  const { t } = useWords();
  const own = all.filter((x) => x.source !== "project");
  const theirs = all.filter((x) => x.source === "project");
  return (
    <>
      <Group
        title={title ?? t("个人")}
        aside={
          add && (
            <button type="button" className="plain with" onClick={add}>
              <Icon name="plus" size={15} />
              {t("添加")}
            </button>
          )
        }
      >
        {form}
        {own.map(row)}
        {!own.length && !form && <p className="empty">{none}</p>}
      </Group>
      {theirs.length > 0 && <Group title={folderName(project)}>{theirs.map(row)}</Group>}
    </>
  );
}

/** `mark`: of an agent, before its name. `open`: pressing the name shows more. */
export function Row({
  mark,
  name,
  note,
  mono = false,
  bad = false,
  off = false,
  open,
  brief = false,
  children,
}: {
  mark?: number;
  name: string;
  note?: string | undefined;
  mono?: boolean;
  bad?: boolean;
  off?: boolean;
  open?: (() => void) | undefined;
  /** What it says can be long: one line of it, the rest under the pointer. */
  brief?: boolean;
  children?: ReactNode;
}): ReactNode {
  const said = (
    <>
      <span className={mono ? "mono cut" : "cut"} title={name}>
        {name}
      </span>
      {note && (
        <small className={bad ? "bad" : brief ? "brief" : ""} title={note}>
          {note}
        </small>
      )}
    </>
  );
  return (
    <div className={off ? "setting is-off" : "setting"}>
      {mark !== undefined && <Mark of={mark} size={28} />}
      {open ? (
        <button type="button" className="said link" onClick={open}>
          {said}
        </button>
      ) : (
        <span className="said">{said}</span>
      )}
      {children && <span className="right">{children}</span>}
    </div>
  );
}

/** For a form that opens: all of it can be seen, with its buttons. */
export const intoView = (form: HTMLElement | null): void => form?.scrollIntoView({ block: "nearest" });

/** On or off, for a row that says itself what. */
export const Toggle = ({ name, on, busy, set }: { name: string; on: boolean; busy: boolean; set: (on: boolean) => void }): ReactNode => (
  <button type="button" role="switch" className="switch" aria-label={name} aria-checked={on} disabled={busy} onClick={() => set(!on)} />
);

export const Trouble = ({ children }: { children: ReactNode }): ReactNode =>
  children ? (
    <p className="trouble" role="alert">
      {children}
    </p>
  ) : null;

/** In the place of an answer: that it is on its way, or why there is none. */
export const Waiting = ({ error }: { error: string }): ReactNode => (error ? <Trouble>{error}</Trouble> : <Soon />);

/** A part of something and its value. `hot`: it gives leave for something, which nobody should miss. */
export type Part = readonly [name: string, value: string, tone?: "hot"];

export const Details = ({ list }: { list: readonly Part[] }): ReactNode => (
  <dl className="details">
    {list.map(([what, value, tone]) => (
      <div key={what} className={tone}>
        <dt>{what}</dt>
        <dd className="mono">{value}</dd>
      </div>
    ))}
  </dl>
);

/**
 * Something that a project brings and that would run on this computer: every detail is shown before the button that
 * lets it. `id` stands for exactly what is shown; the agent refuses it when that has changed since.
 */
export function Pending({
  name,
  note,
  details,
  busy,
  approve,
}: {
  name: string;
  note: string;
  details: readonly Part[];
  busy: boolean;
  approve: () => void;
}): ReactNode {
  const { t } = useWords();
  const [open, setOpen] = useState(false);
  return (
    <div className="pending-row">
      <Row mono name={name} note={note}>
        {!open && (
          <>
            <span className="hint hot">{t("待批准")}</span>
            <button type="button" className="plain" onClick={() => setOpen(true)}>
              {t("查看")}
            </button>
          </>
        )}
      </Row>
      <Motion on={open} kind="grow">
        <Details list={details} />
        <div className="buttons">
          <button type="button" className="plain" onClick={() => setOpen(false)}>
            {t("取消")}
          </button>
          <button type="button" className="main" disabled={busy} onClick={approve}>
            {t("批准")}
          </button>
        </div>
      </Motion>
    </div>
  );
}

/** A value as one reads it, on one line. In a list, what has blanks in it is in quotes, so that it stays one. */
export const inWords = (v: unknown): string => {
  if (Array.isArray(v))
    return v.map((x) => (typeof x === "string" && x && !/[\s"]/.test(x) ? exactLine(x) : exactLine(JSON.stringify(x)))).join(" ");
  return exactLine(typeof v === "string" ? v : JSON.stringify(v));
};
