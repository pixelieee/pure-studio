// Whether a part of the pane is in front. A tab that was looked at stays as it is behind the others, and does nothing.
import { createContext, useContext } from "react";

export const OnView = createContext(true);
export const useOnView = (): boolean => useContext(OnView);
