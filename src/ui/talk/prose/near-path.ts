// Where an address in a Markdown file leads, when it is no address of the web.

/** The path that an address gives from `folder`; "/" begins at the project, as it does where projects are shown in the web. */
export function pathOf(href: string, folder: string): string {
  let path = href.replace(/[?#].*$/, "");
  try {
    path = decodeURIComponent(path);
  } catch {} // a sign of percent that is one
  if (/^[a-z]:[\\/]/i.test(path)) return path;
  return path.startsWith("/") ? path.slice(1) : `${folder && `${folder}/`}${path}`;
}
