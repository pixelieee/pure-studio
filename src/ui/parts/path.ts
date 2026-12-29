// Paths as they are shown.

/** The last part of a path: the name of the file or folder. */
export const baseName = (path: string): string => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;

/** The name with the folder it lies in, for a place where nobody can see which others there are. */
export const nearName = (path: string): string => path.split(/[\\/]/).filter(Boolean).slice(-2).join("/");

/** Where the file or folder lies. */
export const folderOf = (path: string): string => path.replace(/(?<=.)[\\/][^\\/]+[\\/]?$/, "");

/** The path of something in the project from there, with `/`; one that lies elsewhere stays as it is. */
export function inProject(path: string, project: string): string {
  const [all, root] = [path, project].map((p) => p.replaceAll("\\", "/")) as [string, string];
  return all.toLowerCase().startsWith(`${root.toLowerCase()}/`) ? all.slice(root.length + 1) : all.replace(/^\.\//, "");
}

/** For one of several projects of the same name: as much of the folder it lies in as tells it from the others, else "". */
export function folderApart(path: string, projects: readonly string[]): string {
  const same = projects.filter((p) => p !== path && baseName(p) === baseName(path));
  if (!same.length) return "";
  const names = (p: string) => p.split(/[\\/]/).filter(Boolean).slice(0, -1);
  // From the project upwards, until no other one goes the same way.
  let depth = 1;
  const way = (p: string) => names(p).slice(-depth).join(signOf(path));
  while (depth < names(path).length && same.some((p) => way(p) === way(path))) depth++;
  return way(path);
}

/** The name of a project where there are only words, with that folder before it. */
export function nameAmong(path: string, projects: readonly string[]): string {
  const folder = folderApart(path, projects);
  return folder ? `${folder}${signOf(path)}${baseName(path)}` : baseName(path);
}

const signOf = (path: string): string => (path.includes("\\") ? "\\" : "/");
