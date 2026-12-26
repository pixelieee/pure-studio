// What the pages of the settings are made of: groups of rows, a choice, a switch.
import type { ReactNode } from "react";
import { useWords } from "./context.ts";
import { Entry, Menu } from "./menu.tsx";
import type { Word } from "./words.ts";

/** Rows that belong together. `foot`: what to know about all of them, only where the rows do not say it. */
export function Group({ title, foot, children }: { title?: Word; foot?: Word; children: ReactNode }): ReactNode {
  const { t } = useWords();
  return (
    <section>
      {title && <h2>{t(title)}</h2>}
      <div className="card">{children}</div>
      {foot && <p className="hint">{t(foot)}</p>}
    </section>
  );
}

export function Choice<V extends string | number>({
  name,
  value,
  options,
  pick,
}: {
  name: string;
  value: V;
  options: [V, string][];
  pick: (v: V) => void;
}): ReactNode {
  return (
    <div className="setting">
      <span>{name}</span>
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

export const Switch = ({ name, on, set }: { name: string; on: boolean; set: (on: boolean) => void }): ReactNode => (
  <div className="setting">
    <span>{name}</span>
    <button type="button" role="switch" className="switch" aria-label={name} aria-checked={on} onClick={() => set(!on)} />
  </div>
);
