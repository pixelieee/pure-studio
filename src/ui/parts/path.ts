// Paths as they are shown.

/** The last part of a path: the name of the file or folder. */
export const baseName = (path: string): string => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;

/** Where the file or folder lies. */
export const folderOf = (path: string): string => path.replace(/(?<=.)[\\/][^\\/]+[\\/]?$/, "");
