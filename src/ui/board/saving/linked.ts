// A page of the board as a file beside the files of the others. On the board its links and its script lead to another page by
// `#id` (main/board/run-page.ts); among files they lead to the file of that page.
import type { Page } from "../pick.ts";

/** `files`: the name of its file for the id of each page. */
export function linked(page: Page, files: Readonly<Record<string, string>>): string {
  const others = Object.entries(files).filter(([id]) => id !== page.id && page.html.includes(`#${id}`));
  if (!others.length) return page.html;
  const held = JSON.stringify(Object.fromEntries(others)).replace(/</g, "\\u003c");
  return `${page.html}
<script>
{
  const pages = new Map(Object.entries(${held}));
  const fileOf = (to) => (to?.startsWith("#") && !document.getElementById(to.slice(1)) ? pages.get(to.slice(1)) : undefined);
  const go = (file) => { location.href = encodeURIComponent(file); };
  addEventListener("click", (e) => {
    const file = e.target instanceof Element && fileOf(e.target.closest("a[href]")?.getAttribute("href"));
    if (!file || e.defaultPrevented) return;
    e.preventDefault();
    go(file);
  });
  addEventListener("hashchange", () => {
    const file = fileOf(location.hash);
    if (!file) return;
    history.replaceState(null, "", "#");
    go(file);
  });
}
</script>
`;
}
