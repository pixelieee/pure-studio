// A few choices side by side: all of them are seen, and one click takes another.
import type { ReactNode } from "react";

export const Seg = <V extends string | number>({
  label,
  value,
  options,
  pick,
}: {
  label: string;
  value: V | null;
  options: [V, string][];
  pick: (v: V) => void;
}): ReactNode => (
  <div className="seg" role="radiogroup" aria-label={label}>
    {options.map(([v, name]) => (
      <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => pick(v)}>
        {name}
      </button>
    ))}
  </div>
);
