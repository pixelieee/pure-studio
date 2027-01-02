// What the window sends is checked before it is used: each of these gives it back as what it has to be, or throws.
import type { Shown } from "../../shared/bridge.ts";

export const text = (v: unknown): string => {
  if (typeof v !== "string") throw new Error("expected text");
  return v;
};
export const message = (v: unknown): Record<string, unknown> => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error("expected a message");
  return v as Record<string, unknown>;
};
export const count = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) throw new Error("expected a count");
  return v;
};
/** The name of a snapshot; none stands for the last commit. */
export const snapshot = (v: unknown): string | undefined => {
  if (v !== undefined && !/^[0-9a-f]{40,64}$/.test(text(v))) throw new Error("expected a snapshot");
  return v as string | undefined;
};
export const shown = (v: unknown): Shown[] => {
  if (!Array.isArray(v)) throw new Error("expected changes");
  return v.map((s) => ({ path: text(message(s).path), id: text(message(s).id) }));
};
