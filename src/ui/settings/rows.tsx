// What the pages of the settings are made of: groups of rows, a choice, a switch.
import type { ReactNode } from "react";
import { Entry, Menu } from "../menu.tsx";

/** Rows that belong together. `foot`: what to know about all of them, only where the rows do not say it. */
export function Group({ title, foot, children }: { title?: string; foot?: string; children: ReactNode }): ReactNode {
  return (
    <section>
      {title && <h2>{title}</h2>}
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

export function Choice<V extends string | number>({
  name,
  note,
  value,
  options,
  pick,
}: {
  name: string;
  note?: string;
  value: V;
  options: [V, string][];
  pick: (v: V) => void;
}): ReactNode {
  return (
    <div className="setting">
      <Name note={note}>{name}</Name>
      <Menu label={name} text={options.find(([v]) => v === value)?.[1]} className="plain">
        {(close) =>
          options.map(([v, label]) => (
            <Entry
              key={v}
              name={label}
              on={v === value}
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

export const Switch = ({ name, note, on, set }: { name: string; note?: string; on: boolean; set: (on: boolean) => void }): ReactNode => (
  <div className="setting">
    <Name note={note}>{name}</Name>
    <button type="button" role="switch" className="switch" aria-label={name} aria-checked={on} onClick={() => set(!on)} />
  </div>
);
