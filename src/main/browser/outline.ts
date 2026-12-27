// A page as text for a model: Chromium's accessibility tree, one line for each thing that means something, indented by
// depth, with a ref on what can be used. Pure: the page gives the nodes, and the caller gives the refs.
//
//   - heading "Sign in" [level=1]
//   - textbox "Email" [ref=e3] [required] value="ada@example.com"
//   - button "Continue" [ref=e4]
//
// What the page wrote stands in quotes, on one line, so that no part of it passes for a line of its own.

/** What is read of a node of the tree (Accessibility.AXNode). */
export interface AXNode {
  nodeId: string;
  ignored?: boolean;
  role?: { value?: unknown };
  name?: { value?: unknown };
  value?: { value?: unknown };
  properties?: { name: string; value: { value?: unknown } }[];
  childIds?: string[];
  parentId?: string;
  backendDOMNodeId?: number;
}

/** What a thing is and is called: what one goes by when it is used later. */
export interface Named {
  role: string;
  name: string;
}

export interface OutlineOptions {
  refFor(node: number, what: Named): string;
  /** Why the value of a field is not told: it is the user's secret, or this app has filled it in. "" when it is told. */
  hidden(node: number): "" | "secret" | "filled";
  /** The lines of the frame that an <iframe> holds, by its node. One that is not there could not be read. */
  frames: ReadonlyMap<number, string[]>;
}

/** Stands behind a field for a password, and behind one that a part of a saved login was put into. */
export const ONLY_USER = "[password: browser_login fills in a saved one, else only the user]";
const FILLED = "[filled in by the app]";
/** What can be used, and gets a ref. */
const USED = new Set(
  "Date DateTime InputTime ColorWell button link textbox searchbox combobox listbox option checkbox radio switch slider spinbutton menuitem menuitemcheckbox menuitemradio tab treeitem".split(
    " ",
  ),
);
/** What gives a page its shape. Of everything else only the content is shown. */
const SHAPE = new Set(
  "heading dialog alertdialog alert status log navigation main form search list listitem table row cell columnheader rowheader grid gridcell img image figure region banner contentinfo complementary tablist tabpanel menu menubar toolbar group article tree progressbar meter Iframe".split(
    " ",
  ),
);
/** Shape that is shown without a name too. */
const ALWAYS = new Set("dialog alertdialog alert form table list tablist menu menubar Iframe main navigation heading img".split(" "));
const DROPPED = new Set(["InlineTextBox", "LineBreak", "ListMarker"]);
/** One field each, although the tree has their parts too. */
const DATES = new Set(["Date", "DateTime", "InputTime"]);
const FIELDS = new Set(["textbox", "searchbox"]);
/** What somebody writes something into. */
const WRITTEN = new Set([...FIELDS, "combobox", "spinbutton"]);
const VALUED = new Set([...DATES, ...FIELDS, "combobox", "slider", "spinbutton", "progressbar", "meter", "ColorWell"]);
/** So many choices of a list are named. */
const CHOICES = 25;

/** A text that is too long ends in "…": what takes passwords out knows by that that one may have been cut. */
export const clip = (text: string, most: number): string => (text.length > most ? `${text.slice(0, most - 1)}…` : text);
/** A text of the page on one line. */
export const oneLine = (v: unknown): string =>
  String(v ?? "")
    .replace(/[\s\p{Cc}\p{Zl}\p{Zp}]+/gu, " ")
    .trim();
const quote = (text: string, most: number): string => JSON.stringify(clip(text, most));

const roleOf = (node: AXNode): string => oneLine(node.role?.value);
const prop = (node: AXNode, name: string): unknown => node.properties?.find((p) => p.name === name)?.value.value;

/** What a node is and is called, as the outline has it. */
export const namedOf = (node: AXNode): Named => ({ role: roleOf(node), name: clip(oneLine(node.name?.value), 120) });

/** What can be used of what a node is, or is in, by its own nodes and those above; null when it is none and has no ref. */
export function usedAround(nodes: readonly AXNode[], node: number): Named | null {
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  let now = nodes.find((n) => n.backendDOMNodeId === node);
  while (now && (now.ignored || !USED.has(roleOf(now)))) now = byId.get(now.parentId ?? "");
  return now ? namedOf(now) : null;
}

/** The nodes of a tree that hold what somebody wrote. */
export const fieldsOf = (nodes: readonly AXNode[]): number[] =>
  nodes.flatMap((n) => (!n.ignored && WRITTEN.has(roleOf(n)) && n.backendDOMNodeId !== undefined ? [n.backendDOMNodeId] : []));

function flags(node: AXNode, role: string): string[] {
  const is = (name: string) => [true, "true"].includes(prop(node, name) as boolean | string);
  const level = prop(node, "level");
  const expanded = prop(node, "expanded");
  const invalid = prop(node, "invalid");
  return [
    role === "heading" && level !== undefined && `level=${level}`,
    is("checked") && "checked",
    prop(node, "checked") === "mixed" && "checked=mixed",
    is("pressed") && "pressed",
    is("selected") && "selected",
    expanded === true && "expanded",
    expanded === false && "collapsed",
    is("disabled") && "disabled",
    is("required") && "required",
    invalid !== undefined && invalid !== "false" && invalid !== false && "invalid",
    is("readonly") && VALUED.has(role) && "readonly",
    is("focused") && "focused",
  ].flatMap((f) => (f ? [`[${f}]`] : []));
}

/** The lines of one frame. */
export function outline(nodes: readonly AXNode[], o: OutlineOptions): string[] {
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const root = nodes.find((n) => !n.parentId) ?? nodes[0];
  const lines: string[] = [];
  const emit = (depth: number, text: string) => void lines.push(`${"  ".repeat(depth)}- ${text}`);
  const childrenOf = (n: AXNode) => (n.childIds ?? []).flatMap((id) => byId.get(id) ?? []);
  const textOf = (n: AXNode): string => (roleOf(n) === "StaticText" ? oneLine(n.name?.value) : childrenOf(n).map(textOf).join(" ").trim());

  // They may stand in groups.
  const choicesIn = (n: AXNode): AXNode[] => childrenOf(n).flatMap((c) => (roleOf(c) === "option" ? [c] : choicesIn(c)));

  const walk = (node: AXNode, depth: number, above: string): void => {
    const { role, name } = namedOf(node);
    if (DROPPED.has(role)) return;
    const children = childrenOf(node);
    if (role === "StaticText") {
      const text = oneLine(node.name?.value);
      if (text && text !== above) emit(depth, `text ${quote(text, 400)}`);
      return;
    }
    const used = !node.ignored && USED.has(role);
    // Made to be used by a script, and not said to be anything.
    const reached = !node.ignored && prop(node, "focusable") === true && !!name && !SHAPE.has(role) && role !== "RootWebArea";
    if (!used && !reached && (node.ignored || !SHAPE.has(role) || !(name || ALWAYS.has(role)))) {
      for (const child of children) walk(child, depth, above);
      return;
    }
    const at = node.backendDOMNodeId;
    const value = oneLine(node.value?.value);
    // Only the button of a file field has a value: the file that was chosen.
    const file = role === "button" && !!value;
    const hidden = at !== undefined && WRITTEN.has(role) ? o.hidden(at) : "";
    const parts = [file ? "file" : role === "Iframe" ? "iframe" : DATES.has(role) ? role.toLowerCase() : role || "generic"];
    if (name) parts.push(quote(name, 120));
    if ((used || reached) && at !== undefined) parts.push(`[ref=${o.refFor(at, { role, name })}]`);
    parts.push(...flags(node, role));
    if (hidden) parts.push(hidden === "filled" ? FILLED : ONLY_USER);
    else if ((VALUED.has(role) || file) && value && value !== name) parts.push(`value=${quote(value, 80)}`);
    const menu = role === "combobox" ? children.find((c) => roleOf(c) === "MenuListPopup") : undefined;
    if (menu) {
      const names = choicesIn(menu).map((c) => clip(oneLine(c.name?.value), 60));
      const more = names.length - CHOICES;
      parts.push(`options=${JSON.stringify(names.slice(0, CHOICES))}${more > 0 ? ` (${more} more)` : ""}`);
    }
    const frame = role === "Iframe" ? o.frames.get(at ?? -1) : undefined;
    if (role === "Iframe" && !frame) parts.push("(can't be read)");
    emit(depth, parts.join(" "));
    // What is in a field is its value.
    if (menu || FIELDS.has(role) || DATES.has(role)) return;
    if (role === "Iframe") for (const line of frame ?? []) lines.push(`${"  ".repeat(depth + 1)}${line}`);
    // A link "Docs" needs no text "Docs" below it.
    else for (const child of children) walk(child, depth + 1, name && textOf(node) === name ? name : above);
  };
  if (root) walk(root, 0, "");
  return tidy(lines);
}

const TEXT = /^(\s*)- text (".*")$/;
const HEAD = /^\s*- [\w-]+ ("(?:[^"\\]|\\.)*")/;

/** Texts one after the other become one, and a label is left out where the field below it has it as its name. */
function tidy(lines: readonly string[]): string[] {
  const out: string[] = [];
  lines.forEach((line, i) => {
    const [, indent, text] = TEXT.exec(line) ?? [];
    if (indent === undefined || !text) {
      out.push(line);
      return;
    }
    const next = lines[i + 1];
    if (next?.startsWith(`${indent}- `) && !TEXT.test(next) && HEAD.exec(next)?.[1] === text) return;
    const [, over, before] = TEXT.exec(out.at(-1) ?? "") ?? [];
    if (over === indent && before && before.length + text.length < 600)
      out[out.length - 1] = `${indent}- text ${before.slice(0, -1)} ${text.slice(1)}`;
    else out.push(line);
  });
  return out;
}

/** A line as it is compared: where the focus is changes with every step. */
const essence = (line: string): string => line.trim().replace(/^- /, "").replace(" [focused]", "");

/** What came ("+ …") and went ("- …") between two outlines of one document. What only moved is not told. */
export function changesIn(before: readonly string[], after: readonly string[]): string[] {
  const without = (lines: readonly string[], others: readonly string[]) => {
    const left = new Map<string, number>();
    for (const l of others) left.set(essence(l), (left.get(essence(l)) ?? 0) + 1);
    return lines.map(essence).filter((l) => {
      const n = left.get(l) ?? 0;
      left.set(l, n - 1);
      return n <= 0;
    });
  };
  return [...without(before, after).map((l) => `- ${l}`), ...without(after, before).map((l) => `+ ${l}`)];
}

/** As many lines as fit into so many characters, and how many are left out. */
export function within(lines: readonly string[], most: number): { lines: string[]; more: number } {
  let size = 0;
  const end = lines.findIndex((l) => {
    size += l.length + 1;
    return size > most;
  });
  return end < 0 ? { lines: [...lines], more: 0 } : { lines: lines.slice(0, end), more: lines.length - end };
}
