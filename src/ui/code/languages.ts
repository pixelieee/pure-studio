// What the languages look like, as far as their colours need it: words, strings, numbers, names and notes. Not grammars.
// A text over several lines that is not closed goes on to the end, as while a reply is being written. What would search
// on and on is bounded, so that reading takes no longer than the text is long.

/** What a piece of code is. A note is a comment; a name is a function, a key or an attribute. */
export type Kind = "word" | "string" | "number" | "name" | "note";

/**
 * What may stand at a place: its kind ("" is plain, "id" is decided by the words of the language), its pattern, and
 * where that leads: into a part of the language, "-" back out of this one, or "=" and a part in place of this one.
 */
export type Rule = [kind: Kind | "" | "id", pattern: string, next?: string];

export interface Language {
  /** A text begins in `main`. Between the rules, blanks and single characters are plain. */
  parts: { main: Rule[]; [part: string]: Rule[] };
  words: Set<string>;
  /** Words that are values, as numbers are. */
  values: Set<string>;
  /** SELECT is select. */
  loose?: true;
}

const { raw } = String;
const END = raw`(?![\s\S])`;
/** At the start of a line, after its indent. */
const LINE = raw`(?<=^[ \t]*)`;
const TICK = "`";
const BLOCK = raw`/\*[\s\S]*?(?:\*/|${END})`;
const NOTE = raw`//[^\n]*|${BLOCK}`;
/** On one line; only at the end of the text it need not be closed yet. */
const DOUBLE = raw`"(?:[^"\\\n]|\\[\s\S])*(?:"|${END})`;
const SINGLE = raw`'(?:[^'\\\n]|\\[\s\S])*(?:'|${END})`;
const THREE = raw`"""(?:[^\\]|\\[\s\S])*?(?:"""|${END})`;
const TICKED = raw`${TICK}[^${TICK}]*(?:${TICK}|${END})`;
const NUMBER = raw`\.?\d(?:[\w.]|(?<=[eE])[+-])*`;
const ID = raw`[A-Za-z_$\x80-\uffff][\w$\x80-\uffff]*`;
const ESCAPE: Rule = ["", raw`\\[\s\S]`];

const set = (words = "") => new Set(words.split(" "));
const VALUES = "true false null nil undefined NaN Infinity None True False nullptr NULL";
const language = (main: Rule[], words?: string, values?: string): Language => ({ parts: { main }, words: set(words), values: set(values) });

/** Languages with braces: their words, and what comes before what they share. */
const braces = (words: string, ...first: Rule[]): Language =>
  language([["note", NOTE], ...first, ["string", `${DOUBLE}|${SINGLE}`], ESCAPE, ["number", NUMBER], ["id", ID]], words, VALUES);

const JS = braces(
  "as async await break case catch class const continue debugger default delete do else enum export extends finally for function if implements import in instanceof interface keyof let new private protected public readonly return satisfies static super switch this throw try typeof var void while with yield",
  ["string", TICK, "template"],
  ["", raw`(?<=\w)'`], // of a text between tags
  // A slash begins a pattern where no value stands before it.
  ["string", raw`/(?<=(?:^|[=(,:;!&|?{}[>]|\breturn)[ \t]*/)(?![/*])(?:[^/\\[\n]|\\[^\n]|\[(?:[^\]\\\n]|\\[^\n]){0,200}\]){1,500}/[a-z]*`],
  // A tag; a<b and Map<string> are none.
  ["word", raw`(?:</|<(?<![\w$)\].]<))[A-Za-z][\w.:-]*`],
  // These are words only before something they can belong to; elsewhere they are names like any other.
  ["word", raw`(?<!\.)(?:abstract|declare|from|get|infer|is|namespace|of|override|set|type)(?=[ \t]+[\w$"'{[*])`],
  ["name", raw`@[\w.]+`],
);
/** Inside `${ }` of a template; its own braces are counted. */
const HOLE: Rule[] = [["", raw`\{`, "hole"], ["", raw`\}`, "-"], ...JS.parts.main];
const TEMPLATE: Rule[] = [
  ["string", raw`(?:[^${TICK}\\$]|\\[\s\S]|\$(?!\{))+`],
  ["string", TICK, "-"],
  ["", raw`\$\{`, "hole"],
];
Object.assign(JS.parts, { hole: HOLE, template: TEMPLATE });

/** A text in quotes that values and commands stand in. `plain`: what is only text, `close`: its end, `name`: a value, `open`: a hole begins. */
const quoted = (plain: string, close: string, open: string, name?: string): Rule[] => [
  ["string", `(?:${plain})+`],
  ["string", close, "-"],
  ...(name ? [["name", name] as Rule] : []),
  ["", open, "hole"],
];

const JSON_ = language(
  [
    ["note", NOTE],
    ["name", raw`"(?:[^"\\\n]|\\.)*"(?=\s*:)`],
    ["string", DOUBLE],
    ["number", `-?${NUMBER}`],
    ["id", ID],
  ],
  "",
  VALUES,
);

/** f"", whose holes are in braces; it opens only where it closes too, or where the text ends. */
const F = raw`(?:[fF][rR]?|[rR][fF])`;
const PYTHON = language(
  [
    ["note", raw`#[^\n]*`],
    ["string", raw`${F}"""`, "f3"],
    ["string", raw`${F}'''`, "f3s"],
    ["string", raw`${F}"(?=(?:[^"\\\n]|\\[\s\S])*(?:"|${END}))`, "f1"],
    ["string", raw`${F}'(?=(?:[^'\\\n]|\\[\s\S])*(?:'|${END}))`, "f1s"],
    ["string", raw`[rbfuRBFU]{0,2}(?:${THREE}|${THREE.replaceAll('"', "'")}|${DOUBLE}|${SINGLE})`],
    ["name", raw`@[\w.]+`],
    ["number", NUMBER],
    ["id", ID],
  ],
  "and as assert async await break case class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return self try while with yield",
  VALUES,
);

const inF = (close: string) => quoted(raw`(?!${close})[^{\\]|\\[\s\S]|\{\{`, close, raw`\{`);
Object.assign(PYTHON.parts, {
  hole: [["", raw`\{`, "hole"], ["", raw`\}`, "-"], ...PYTHON.parts.main],
  f3: inF('"""'),
  f3s: inF("'''"),
  f1: inF('"'),
  f1s: inF("'"),
});

const VARIABLE = raw`\$(?:\w+|\{[^}\n]{0,200}\}|[@*#?!$-])`;
/** Inside `$( )`; its own brackets are counted. */
const inBrackets = (main: Rule[]): Rule[] => [["", raw`\(`, "hole"], ["", raw`\)`, "-"], ...main];
const SHELL = language(
  [
    ["note", raw`#(?<![^\s;&|(]#)[^\n]*`],
    ["string", raw`<<(?<!<<<)-?[ \t]*(?<q>["']?)(?<end>\w+)\k<q>[^\n]{0,500}\n[\s\S]*?(?:^[ \t]*\k<end>$|${END})`],
    ["string", raw`'[^']*(?:'|${END})`],
    ["string", '"', "quoted"],
    ESCAPE,
    ["name", VARIABLE],
    // What a command is told to do otherwise, in the colour of values.
    ["number", raw`--?[A-Za-z\d][\w-]*`],
    ["id", raw`[\w./~:@%+=\x80-\uffff-]+`],
  ],
  "case do done elif else esac exit export fi for function if in local return set then unset until while",
  "true false",
);

Object.assign(SHELL.parts, {
  quoted: quoted(raw`[^"\\$]|\\[\s\S]|\$(?![\w{(@*#?!$-])`, '"', raw`\$\(`, VARIABLE),
  hole: inBrackets(SHELL.parts.main),
});

const POWERSHELL: Language = {
  ...language(
    [
      ["note", raw`<#[\s\S]*?(?:#>|${END})|#[^\n]*`],
      ["string", raw`@(?<q>["'])\r?\n[\s\S]*?(?:^\k<q>@|${END})`],
      ["string", raw`'[^']*(?:'|${END})`],
      ["string", '"', "quoted"],
      ["", raw`${TICK}[\s\S]`],
      ["number", raw`\$(?:true|false|null)\b`],
      ["name", raw`\$(?:[\w:]+|\{[^}\n]{0,200}\}|[?^$])`],
      ["name", raw`[a-z]+-[a-z]\w*`],
      ["number", raw`-[a-z]\w*`],
      ["number", NUMBER],
      ["id", raw`[\w\x80-\uffff]+`],
    ],
    "begin break catch class continue do else elseif end enum exit filter finally for foreach function if in param process return switch throw trap try until using while",
  ),
  loose: true,
};

Object.assign(POWERSHELL.parts, {
  quoted: quoted(raw`[^"$${TICK}]|${TICK}[\s\S]|\$(?![\w{(?^$])`, '"', raw`\$\(`, raw`\$(?:\w+(?::\w+)?|\{[^}\n]{0,200}\}|[?^$])`),
  hole: inBrackets(POWERSHELL.parts.main),
});

const css = (...first: Rule[]): Language =>
  language([
    ["note", BLOCK],
    ...first,
    ["string", `${DOUBLE}|${SINGLE}`],
    ["word", raw`@[\w-]+|!important`],
    // A property, and not a selector such as a:hover.
    ["name", raw`-{0,2}[A-Za-z][\w-]*(?=\s{0,9}:(?![^;{}]{0,300}\{))`],
    ["number", raw`#[0-9a-fA-F]{3,8}\b|[-+]?\.?\d[\w.%]*`],
    ["", raw`[\w#.-]+`],
  ]);
const CSS_ = css();
const SCSS = css(["note", raw`//(?<!:/{2})[^\n]*`], ["name", raw`\$[\w-]+`]);

/** What stands in a tag. */
const INSIDE: Rule[] = [
  ["string", raw`"[^"]*(?:"|${END})|'[^']*(?:'|${END})`],
  ["name", raw`[^\s"'=<>/]+`],
];
const HTML: Language = {
  parts: {
    main: [
      ["note", raw`<!--[\s\S]*?(?:-->|${END})|<[!?][^>]*>?`],
      ["word", raw`<script\b`, "script"],
      ["word", raw`<style\b`, "style"],
      ["word", raw`</?[A-Za-z][\w:.-]*`, "tag"],
      ["number", raw`&#?\w{1,30};`],
      ["", raw`[^<&\s]+`],
    ],
    tag: [["word", "/?>", "-"], ...INSIDE],
    script: [["word", "/>", "-"], ["word", ">", "=js"], ...INSIDE],
    style: [["word", "/>", "-"], ["word", ">", "=css"], ...INSIDE],
    js: [["word", raw`</script\b`, "=tag"], ...JS.parts.main],
    css: [["word", raw`</style\b`, "=tag"], ...CSS_.parts.main],
    template: TEMPLATE,
    hole: HOLE,
  },
  words: JS.words,
  values: JS.values,
};

const MARKDOWN = language([
  ["word", raw`${LINE}#{1,6}[ \t][^\n]*`],
  ["string", raw`${LINE}(?<f>${TICK}{3,}(?!${TICK})|~{3,}(?!~))[^\n]*\n[\s\S]*?(?:^[ \t]*\k<f>|${END})`],
  ["string", raw`${TICK}[^${TICK}\n]{1,500}${TICK}`],
  ["name", raw`!?\[[^\]\n]{0,500}\]\([^)\n]{0,2000}\)|https?://[^\s)>]+`],
  ["note", raw`<!--[\s\S]*?(?:-->|${END})|${LINE}>[^\n]*`],
  ["number", raw`${LINE}(?:[-*+]|\d{1,9}[.)])(?=[ \t])`],
  ESCAPE,
  ["", raw`[\w\x80-\uffff]+`],
]);

const SQL: Language = {
  ...language(
    [
      ["note", raw`--[^\n]*|${BLOCK}`],
      ["string", raw`'[^']*(?:'|${END})`],
      ["", raw`"[^"\n]*"?|${TICKED}`],
      ["number", NUMBER],
      ["id", ID],
    ],
    "add all alter and any as asc begin between by cascade case check column commit constraint create cross database default delete desc distinct drop else end exists foreign from full function group having if in index inner insert into is join key left like limit not offset on or order outer over partition primary references returning right rollback select set table then to transaction trigger truncate union unique update using values view when where with",
    "null true false",
  ),
  loose: true,
};

const YAML = language([
  ["", raw`-(?=\s)`],
  ["note", raw`#(?<!\S#)[^\n]*`],
  ["name", raw`(?:"[^"\n]*"|'[^'\n]*'|[^\s#:,[\]{}"'&*!|>-][^\n:#,{}[\]]*)(?=:(?:\s|${END}))`],
  ["string", raw`"(?:[^"\\]|\\[\s\S])*(?:"|${END})|'[^']*(?:'|${END})`],
  // A value is one only when nothing else stands on its line, or in its place of a list.
  ["number", raw`(?:true|false|null|yes|no|on|off|~|[-+]?\.?\d[\w.:+-]*)(?=[ \t]*(?:$|[,\]}#]))`],
  ["word", raw`[&*!][\w./!-]+`],
  ["", raw`[^\s#:,[\]{}"'][^\n:#,{}[\]]*`],
]);

const TOML = language(
  [
    ["note", raw`#[^\n]*|${LINE};[^\n]*`],
    ["word", raw`${LINE}\[[^\n=]*\](?=[ \t]*(?:$|#))`],
    ["name", raw`(?:[\w.-]+|"[^"\n]*"|'[^'\n]*')(?=[ \t]*=)`],
    ["string", raw`${THREE}|'''[\s\S]*?(?:'''|${END})|${DOUBLE}|'[^'\n]*'?`],
    ["number", raw`[-+]?\d[\w.:+-]*`],
    ["id", raw`[\w.-]+`],
  ],
  "",
  VALUES,
);

const GO = braces(
  "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var",
  ["string", TICKED],
);
const RUST = braces(
  "as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type union unsafe use where while",
  ["string", raw`b?r(?<r>#*)"[\s\S]*?(?:"\k<r>|${END})`],
  ["string", raw`"(?:[^"\\]|\\[\s\S])*(?:"|${END})|'(?:[^'\\\n]|\\[^\n][^'\n]{0,9})'`],
  ["", raw`'\w*`], // a lifetime
  ["name", raw`[a-z_]\w*!(?=[([{ ])`],
);
const JAVA = braces(
  "abstract assert boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package permits private protected public record return sealed short static super switch synchronized this throw throws transient try var void volatile while yield",
  ["string", THREE],
  ["name", raw`@[\w.]+`],
);
const C = braces(
  "alignas alignof auto bool break case catch char class concept const constexpr const_cast continue decltype default delete do double dynamic_cast else enum explicit export extern final float for friend goto if inline int long mutable namespace new noexcept operator override private protected public register reinterpret_cast requires return short signed sizeof static static_cast struct switch template this throw try typedef typename union unsigned using virtual void volatile while",
  ["string", raw`R"(?<d>\w{0,16})\([\s\S]*?(?:\)\k<d>"|${END})|<(?<=^[ \t]*#[ \t]*include[ \t]*<)[^>\n]*>`],
  ["word", raw`${LINE}#[ \t]*\w+`],
);
const CSHARP = braces(
  "abstract as async await base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern finally fixed float for foreach get goto if implicit in init int interface internal is lock long namespace new object operator out override params partial private protected public readonly record ref return sbyte sealed set short sizeof stackalloc static string struct switch this throw try typeof uint ulong unchecked unsafe ushort using var virtual void volatile when where while yield",
  ["string", raw`\$*"""[\s\S]*?(?:"""|${END})|(?:@\$?|\$@)"(?:[^"]|"")*(?:"|${END})|\$${DOUBLE}`],
  ["word", raw`${LINE}#[ \t]*\w+`],
);

/** By the names that stand at a code block, and by the ends of file names. */
const NAMES: [string, Language][] = [
  ["ts tsx mts cts typescript js jsx mjs cjs javascript", JS],
  ["json jsonc json5 webmanifest", JSON_],
  ["py pyi python python3", PYTHON],
  ["sh bash zsh shell console", SHELL],
  ["ps1 psm1 psd1 powershell pwsh", POWERSHELL],
  ["css", CSS_],
  ["scss less", SCSS],
  ["html htm xhtml xml svg vue svelte xaml csproj plist", HTML],
  ["md markdown mdx", MARKDOWN],
  ["go golang", GO],
  ["rs rust", RUST],
  ["java", JAVA],
  ["c h cc cpp cxx hh hpp hxx c++", C],
  ["cs csharp c#", CSHARP],
  ["sql", SQL],
  ["yaml yml", YAML],
  ["toml ini", TOML],
];
const BY_NAME = new Map(NAMES.flatMap(([names, l]) => names.split(" ").map((n) => [n, l] as const)));

/** The language of a code block or a file, by its name; undefined for one that stays plain. */
export const languageOf = (name: string): Language | undefined => BY_NAME.get(name.slice(name.lastIndexOf(".") + 1).toLowerCase());
