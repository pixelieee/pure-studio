// What an agent does in the web pages of its task, for people to read: "点击“登录”" and not "browser_click e12". A call
// names an element by a ref; what that is stands in the results before it, which the main process writes
// (main/browser/tools.ts). Pure.
import { addressOf, shortOf } from "../../../shared/address.ts";
import { AT, FRAME, KEYS, type PageTool, pageTool } from "../../../shared/browser.ts";
import type { T, Word } from "../../words.ts";

interface Element {
  role: string;
  name: string;
  /** The page that it is in. */
  tab: string;
  /** The site of the frame that it is in, when that is another than the page's. */
  site: string;
}
/** A picture of a page, as an agent was given it. */
export interface Picture {
  src: string;
  /** Its size, in its own pixels. */
  width: number;
  height: number;
  tab: string;
}
/** What one agent was told of the pages: the elements by their refs, the address of each tab, the site that keys go to there when it is another, the tab used last, and the last picture. */
export interface Told {
  elements: Readonly<Record<string, Element>>;
  tabs: Readonly<Record<string, string>>;
  keys: Readonly<Record<string, string>>;
  last: string;
  picture: Picture | null;
}
export const UNTOLD: Told = { elements: {}, tabs: {}, keys: {}, last: "", picture: null };

/** One thing done in a page. What is "" is not known, or not there. */
export interface Deed {
  tool: PageTool;
  /** The page in which it is done, or the one that is opened. */
  at: string;
  /** The tab that it is done in, by its name; for a page that is opened only when one was named. */
  tab: string;
  /** The element: what it is, and what it is called. */
  role: string;
  name: string;
  /** It is a place in a picture of the page, and no element. No picture: the agent has none of this page. */
  spot: { x: number; y: number; picture: Picture | null } | null;
  /** What is typed, or the key. */
  text: string;
  /** Enter is pressed after it. */
  enter: boolean;
  /** The page may ask to confirm, and is told yes. */
  accept: boolean;
}

/** A line about an element. A name is a text in quotes, so what a page wrote in it is not taken for a ref. */
const ELEMENT = /^\s*[-+] (?:- )?([\w-]+)(?: ("(?:[^"\\]|\\.)*"))? \[ref=(e\d+)\]/;

/** What the agent knows after a result. `src`: the picture that came with it. */
export function learned(before: Told, result: string, src?: string): Told {
  if (!result.startsWith(AT)) return before;
  const [first = "", second = "", ...lines] = result.split("\n");
  const tab = /^tab: ([\w ]+)/.exec(second)?.[1] ?? "";
  // What a page wrote stands below the first mark, and could look like a line of ours.
  const mark = lines.findIndex((l) => l.startsWith("[page content "));
  const ours = mark < 0 ? lines : lines.slice(0, mark);
  const after = (mark: string) => ours.filter((l) => l.startsWith(mark)).map((l) => l.slice(mark.length));
  const sites = new Map(
    after(FRAME).flatMap((l) =>
      l
        .slice(l.indexOf(": ") + 2)
        .split(" ")
        .map((ref) => [ref, l.slice(0, l.indexOf(": "))]),
    ),
  );
  const elements: Record<string, Element> = { ...before.elements };
  for (const line of lines) {
    const [, role = "", name, ref] = ELEMENT.exec(line) ?? [];
    if (ref) elements[ref] = { role, name: name ? (JSON.parse(name) as string) : "", tab, site: sites.get(ref) ?? "" };
  }
  const [keys = ""] = after(KEYS);
  const [, width, height] = ours.map((l) => /^The picture is (\d+) x (\d+)\.$/.exec(l)).find(Boolean) ?? [];
  return {
    elements,
    tabs: { ...before.tabs, [tab]: first.slice(AT.length) },
    keys: { ...before.keys, [tab]: keys },
    last: tab,
    picture: src && width ? { src, width: Number(width), height: Number(height), tab } : before.picture,
  };
}

/** What a call does; null when it is for no page. */
export function deedOf(tool: string, input: Record<string, unknown>, known: Told): Deed | null {
  const kind = pageTool(tool);
  if (!kind) return null;
  const said = (name: string) => (typeof input[name] === "string" ? input[name] : "");
  const ref = kind === "browser_login" ? said("password") || said("name") : said("ref");
  const element = known.elements[ref];
  const url = said("url");
  const tab = element?.tab ?? (said("tab") || known.last);
  const { picture } = known;
  const [x, y] = [input.x, input.y].map((v) => (typeof v === "number" ? v : -1)) as [number, number];
  const shown = picture?.tab === known.last && x >= 0 && y >= 0 && x < picture.width && y < picture.height;
  const site = element?.site || (kind === "browser_press" && known.keys[tab]);
  return {
    tool: kind,
    at: kind === "browser_open" ? (addressOf(url) ?? url) : site || (known.tabs[tab] ?? ""),
    tab: kind === "browser_open" ? said("tab") : tab,
    role: element?.role ?? "",
    // One that nobody has heard of is refused; until then it goes by its ref.
    name: element ? element.name : ref,
    spot: kind === "browser_click" && !ref ? { x, y, picture: shown ? picture : null } : null,
    text: said("text") || said("key"),
    enter: input.enter === true,
    accept: input.accept === true,
  };
}

const VERBS: Record<PageTool, Word> = {
  browser_open: "打开",
  browser_read: "读取网页",
  browser_click: "点击",
  browser_type: "填入",
  browser_press: "按下",
  browser_login: "填入登录信息",
  browser_scroll: "滚动网页",
  browser_screenshot: "截图",
};
export const verbIn = (tool: PageTool): Word => VERBS[tool];

const ROLES: Record<string, Word> = {
  button: "按钮",
  link: "链接",
  textbox: "输入框",
  searchbox: "输入框",
  combobox: "列表",
  checkbox: "复选框",
  radio: "单选框",
};

/** An element by its name, or by what it is where it has none. */
export const elementOf = ({ role, name }: Pick<Deed, "role" | "name">, t: T): string =>
  name ? `“${name}”` : t(ROLES[role] ?? "网页中的一处");

/** What was done and to what: "点击", "“登录”". */
export function toldOf(deed: Deed, t: T): [verb: string, what: string] {
  const { tool, at, text } = deed;
  if (deed.spot) return [t("在画面上点击"), shortOf(at)];
  const what =
    tool === "browser_click" ? elementOf(deed, t) : tool === "browser_type" ? `“${text}”` : tool === "browser_press" ? text : shortOf(at);
  return [t(VERBS[tool]), what];
}

/** A result without what is only for the model. */
export const readable = (result: string): string =>
  result.startsWith(AT)
    ? result
        .split("\n")
        .filter((line) => !/^(page: |tab: |frame of \S+: |keyboard in |\[(end of )?page content \w+[:\]])/.test(line))
        .map((line) =>
          line.replace(/^(\s*(?:[-+] )?- [\w-]+(?: "(?:[^"\\]|\\.)*")?|[-+] [\w-]+(?: "(?:[^"\\]|\\.)*")?) \[ref=e\d+\]/, "$1"),
        )
        .join("\n")
    : result;
