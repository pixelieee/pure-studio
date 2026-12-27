// What the pages of the settings are made of: groups of rows, a choice, a switch.
import type { CSSProperties, ReactNode } from "react";
import { useWords } from "../context.ts";
import { IconButton } from "../parts/icons.tsx";
import { Entry, Menu } from "../parts/menu.tsx";
import { Seg } from "../parts/seg.tsx";

/** Rows that belong together. `foot`: what to know about all of them, only where the rows do not say it. */
export function Group({
  title,
  aside,
  foot,
  children,
}: {
  title?: string;
  /** At the end of the title's line. */
  aside?: ReactNode;
  foot?: string;
  children: ReactNode;
}): ReactNode {
  return (
    <section>
      {title && (
        <h2>
          {title}
          {aside}
        </h2>
      )}
      <div className="card">{children}</div>
      {foot && <p className="hint">{foot}</p>}
    </section>
  );
}

/** What a row is about; `note` only where its name does not say enough. */
const Name = ({ note, children }: { note?: string | undefined; children: ReactNode }): ReactNode => (
  <span className="said">
    {children}
    {note && <small>{note}</small>}
  </span>
);

/** More choices than this are in a menu. */
const SIDE_BY_SIDE = 3;

export function Choice<V extends string | number>({
  name,
  note,
  value,
  options,
  pick,
  fixed = false,
  drawn,
  near,
}: {
  name: string;
  note?: string;
  value: V;
  options: [V, string][];
  pick: (v: V) => void;
  /** Somebody else decides: it is only said. */
  fixed?: boolean;
  /** How the name of an option is drawn in the menu, where that shows what it is. */
  drawn?: (v: V) => CSSProperties;
  /** The option that the user is at in the open menu, null when it closes. */
  near?: (v: V | null) => void;
}): ReactNode {
  if (fixed)
    return (
      <div className="setting">
        <Name note={note}>{name}</Name>
        <span className="hint">{options.find(([v]) => v === value)?.[1]}</span>
      </div>
    );
  if (options.length <= SIDE_BY_SIDE && !drawn)
    return (
      <div className="setting">
        <Name note={note}>{name}</Name>
        <Seg label={name} value={value} options={options} pick={pick} />
      </div>
    );
  return (
    <div className="setting">
      <Name note={note}>{name}</Name>
      <Menu label={name} text={options.find(([v]) => v === value)?.[1]} className="plain" onClose={() => near?.(null)}>
        {(close) =>
          options.map(([v, label]) => (
            <Entry
              key={v}
              name={drawn ? <span style={drawn(v)}>{label}</span> : label}
              on={v === value}
              near={near && (() => near(v))}
              pick={() => {
                close();
                pick(v);
              }}
            />
          ))
        }
      </Menu>
    </div>
  );
}

/** `fixed`: somebody else decides. */
export const Switch = ({
  name,
  note,
  on,
  set,
  fixed = false,
}: {
  name: string;
  note?: string;
  on: boolean;
  set: (on: boolean) => void;
  fixed?: boolean;
}): ReactNode => (
  <div className="setting">
    <Name note={note}>{name}</Name>
    <button type="button" role="switch" className="switch" aria-label={name} aria-checked={on} disabled={fixed} onClick={() => set(!on)} />
  </div>
);

/** Show a file where it is: one of a project by its path there, without a project one in the user's own folder. */
export function Reveal({ path, project }: { path: string; project?: string | undefined }): ReactNode {
  const { t } = useWords();
  const show = () => (project ? window.studio.reveal(project, path) : window.studio.revealOwn(path));
  return <IconButton name="folder" label={t("在文件夹中显示")} onClick={() => void show().catch(() => {})} />;
}
