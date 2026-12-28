// Pure. What another program sent, looked at piece by piece: nothing of it is trusted to have the shape it should.

export type Json = Record<string, unknown>;

export const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
/** Its fields; none for what is no object. */
export const fields = (v: unknown): Json => (isObject(v) ? v : {});
export const items = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const words = (v: unknown): string => (typeof v === "string" ? v : "");
/** A capability is there when it is `true` or an object, however empty; left out or null it is not. */
export const can = (v: unknown): boolean => v === true || isObject(v);
