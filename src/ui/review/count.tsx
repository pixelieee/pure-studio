// How many lines came and went.
import type { ReactNode } from "react";
import type { FileChange } from "../../shared/bridge.ts";

export const Count = ({ added, removed }: { added: number; removed: number }): ReactNode => (
  <span className="count">
    {added > 0 && <span className="ok">+{added}</span>}
    {removed > 0 && <span className="bad">−{removed}</span>}
  </span>
);

export const total = (files: readonly Pick<FileChange, "added" | "removed">[]): { added: number; removed: number } =>
  files.reduce((n, f) => ({ added: n.added + f.added, removed: n.removed + f.removed }), { added: 0, removed: 0 });
