// The place of something that is on its way: pale lines, and only when it takes longer than a moment.
import type { ReactNode } from "react";

export const Soon = (): ReactNode => (
  <div className="soon" aria-busy="true">
    <i />
    <i />
    <i />
  </div>
);
