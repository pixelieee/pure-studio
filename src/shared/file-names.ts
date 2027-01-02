// What a file is called that is made from a name of the user's or the agent's.

/** Without what no system takes in a name, or takes for something else; "page" when nothing is left. */
export function fileName(name: string): string {
  const plain = name
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, " ")
    .replace(/\s+/g, " ")
    .slice(0, 80);
  const is = plain.trim().replace(/[. ]+$/, "");
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(is) ? `${is}_`.replace(/^(\w+)(.*)_$/, "$1_$2") : is || "page";
}

/** The names of several files in one folder, one for each: a second of the same name has its number. */
export function fileNames(names: readonly string[]): string[] {
  const taken = new Set<string>();
  return names.map((name) => {
    const plain = fileName(name);
    let is = plain;
    for (let n = 2; taken.has(is.toLowerCase()); n++) is = `${plain} ${n}`;
    taken.add(is.toLowerCase());
    return is;
  });
}
