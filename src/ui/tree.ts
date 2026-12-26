// What the pane shows of a project's files, and the paths in it. Pure functions; paths are inside the project, with "/".

export interface Tree {
  /** The file being read; "" shows the tree. */
  file: string;
  /** The file read last, marked in the tree. */
  last: string;
  /** The folders that stand open. */
  folders: readonly string[];
}
export const UNOPENED: Tree = { file: "", last: "", folders: [] };

/** Read a file, with the folders above it open for the way back. "" goes back to the tree. */
export function look(tree: Tree, file: string): Tree {
  if (!file) return { ...tree, file };
  const names = file.split("/").slice(0, -1);
  const above = names.map((_, i) => names.slice(0, i + 1).join("/"));
  return { file, last: file, folders: [...new Set([...tree.folders, ...above])] };
}

/** Open a folder, or close it. */
export const fold = (tree: Tree, folder: string): Tree => ({
  ...tree,
  folders: tree.folders.includes(folder) ? tree.folders.filter((f) => f !== folder) : [...tree.folders, folder],
});

/** A path as an agent writes it, full or from the project's folder, as a path in the project; null when it leads out. */
export function within(project: string, path: string): string | null {
  const windows = /^([a-z]:|\\\\)/i.test(project);
  const flat = (p: string) => (windows ? p.replaceAll("\\", "/") : p);
  const same = (p: string) => (windows ? p.toLowerCase() : p);
  const root = flat(project).replace(/\/+$/, "");
  let rest = flat(path);
  if (rest.startsWith("/") || (windows && /^[a-z]:/i.test(rest))) {
    if (!same(rest).startsWith(`${same(root)}/`)) return null;
    rest = rest.slice(root.length + 1);
  }
  const names: string[] = [];
  for (const name of rest.split("/")) {
    if (name === "..") {
      if (!names.pop()) return null;
    } else if (name && name !== ".") names.push(name);
  }
  return names.join("/") || null;
}

/** The full path of something in a project, as the system writes it. */
export function fullPath(project: string, path: string): string {
  const sign = project.includes("\\") ? "\\" : "/";
  return project.replace(/[\\/]+$/, "") + sign + path.replaceAll("/", sign);
}
