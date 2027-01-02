// The style sheet of a page with other values for one kind of its parts. All else in it stays letter by letter, as the agent wrote
// it and may look for it again.
import { decl, parse, type Rule, rule } from "postcss";

/** Names of CSS properties, and what they are to be. */
export type Styles = Readonly<Record<string, string>>;

/** What a declaration says as well, and what would be said over again behind it. */
const PARTS: Readonly<Record<string, readonly string[]>> = { background: ["background-color", "background-image"] };

/** The rule that is for exactly these parts, and for them always: one within `@media` holds only now and then. */
export const ruleIn = (css: string, selector: string): boolean => {
  try {
    return parse(css).nodes.some((n) => n.type === "rule" && n.selector === selector);
  } catch {
    return false;
  }
};

/** `firm`: over what other rules say of the same parts. What is no CSS is left as it is, and the rule goes behind it. */
export function withRule(css: string, selector: string, styles: Styles, firm: boolean): string {
  const set = (it: Rule) => {
    for (const [prop, value] of Object.entries(styles)) {
      it.each((n) => {
        if (n.type === "decl" && PARTS[prop]?.includes(n.prop)) n.remove();
      });
      const said = it.nodes.findLast((n) => n.type === "decl" && n.prop === prop);
      if (said?.type === "decl") Object.assign(said, { value, important: firm || said.important });
      else it.append(decl({ prop, value, important: firm }));
    }
    return it;
  };
  try {
    const sheet = parse(css);
    const there = sheet.nodes.findLast((n) => n.type === "rule" && n.selector === selector);
    if (there?.type === "rule") set(there);
    else sheet.append(set(rule({ selector })));
    return sheet.toString();
  } catch {
    return `${css}\n${set(rule({ selector })).toString()}`;
  }
}
