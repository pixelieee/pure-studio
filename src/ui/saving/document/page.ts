// A document as a page of its own, for a browser and for a PDF. Pure. Its words never become markup, and it loads nothing.

import { slugOf, wordsOf } from "../../pane/paper/heads.ts";
import type { Block, Inline } from "../../talk/prose/markdown.ts";
import { nameOf, type Pictures } from "./pictures.ts";

const SIGNS: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const safe = (text: string): string => text.replace(/[&<>"]/g, (c) => SIGNS[c]!);

const LOOK = `:root{color-scheme:light}
*{box-sizing:border-box}
body{margin:0 auto;max-width:800px;padding:48px 40px 80px;color:#1a1a1c;background:#fff;font:15px/1.75 "Segoe UI",system-ui,"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif;overflow-wrap:break-word}
h1,h2,h3,h4,h5,h6{line-height:1.35;margin:1.6em 0 .6em;break-after:avoid}
h1{font-size:28px}h2{font-size:21px}h3{font-size:17px}h4,h5,h6{font-size:15px}
body>:first-child{margin-top:0}
p,ul,ol,pre,blockquote,table,figure{margin:0 0 1em}
ul,ol{padding-left:1.6em}li{margin:.25em 0}li>ul,li>ol{margin:.25em 0}
li.tick{list-style:none}li.tick>input{margin:0 .5em 0 -1.4em;vertical-align:-.1em;accent-color:#0b64c0;pointer-events:none}
a{color:#0b64c0;text-decoration:none}
code,pre{font-family:Consolas,"Cascadia Mono",Menlo,"Microsoft YaHei",monospace;font-size:.9em}
code{background:#f3f3f5;border-radius:4px;padding:.1em .35em}
pre{background:#f6f6f8;border-radius:8px;padding:14px 16px;white-space:pre-wrap;line-height:1.6}pre code{background:none;padding:0;font-size:1em}
blockquote{border-left:3px solid #d9d9de;padding-left:14px;color:#5c5c63}blockquote>:last-child{margin-bottom:0}
table{border-collapse:collapse;max-width:100%}th,td{border:1px solid #dcdce0;padding:6px 11px;text-align:left;vertical-align:top;min-width:5em}th{background:#f6f6f8}
img{max-width:100%;height:auto;vertical-align:middle}figure{text-align:center}
hr{border:0;border-top:1px solid #dcdce0;margin:2em 0}
@page{size:A4;margin:18mm 18mm 20mm}
@media print{body{max-width:none;padding:0;font-size:10.5pt;print-color-adjust:exact}h1{font-size:20pt}h2{font-size:15pt}h3{font-size:12.5pt}h4,h5,h6{font-size:10.5pt}tr,figure,img{break-inside:avoid}p,li{orphans:2;widows:2}figure img{max-height:230mm}}`;

/** `title`: what the page is called. */
export function pageOf(list: readonly Block[], pictures: Pictures, title: string, lang: "zh" | "en"): string {
  const slugs = new Set<string>();
  const picture = (name: string, words: string): string | null => {
    const p = pictures.get(name);
    return p ? `<img src="${safe(p.url)}" alt="${safe(words)}" width="${p.w}" height="${p.h}">` : null;
  };
  const one = (part: Inline): string => {
    switch (part.kind) {
      case "text":
        return safe(part.text);
      case "br":
        return "<br>";
      case "code":
        return `<code>${safe(part.text)}</code>`;
      case "link":
        return `<a href="${safe(part.href)}">${safe(part.text)}</a>`;
      case "near":
        if (part.picture) return picture(nameOf(part), part.text) ?? safe(part.text || part.raw);
        // A file of the project is not beside this page.
        return part.href.startsWith("#") ? `<a href="${safe(part.href)}">${safe(part.text)}</a>` : safe(part.text || part.raw);
      default:
        return `<${part.kind}>${line(part.parts)}</${part.kind}>`;
    }
  };
  const line = (parts: readonly Inline[]): string => parts.map(one).join("");
  const many = (all: readonly Block[]): string => all.map(block).join("\n");
  const block = (b: Block): string => {
    switch (b.kind) {
      case "p":
        return `<p>${line(b.parts)}</p>`;
      case "h": {
        const slug = slugOf(wordsOf(b.parts));
        const id = slug && !slugs.has(slug) ? ` id="${safe(slug)}"` : "";
        slugs.add(slug);
        return `<h${b.level}${id}>${line(b.parts)}</h${b.level}>`;
      }
      case "list": {
        const items = b.items.map(({ blocks: [first, ...rest], done }) => {
          const tick = done === undefined ? "" : `<input type="checkbox" tabindex="-1"${done ? " checked" : ""}>`;
          const words = first?.kind === "p" ? line(first.parts) : first ? block(first) : "";
          return `<li${tick && ' class="tick"'}>${tick}${words}${many(rest)}</li>`;
        });
        return b.ordered ? `<ol start="${b.start}">${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`;
      }
      case "code": {
        const drawn = picture(nameOf(b), "");
        return drawn ? `<figure>${drawn}</figure>` : `<pre><code>${safe(b.text)}</code></pre>`;
      }
      case "quote":
        return `<blockquote>${many(b.blocks)}</blockquote>`;
      case "table": {
        const row = (cells: Inline[][], tag: "th" | "td") =>
          `<tr>${cells.map((c, i) => `<${tag}${b.sides[i] ? ` style="text-align:${b.sides[i]}"` : ""}>${line(c)}</${tag}>`).join("")}</tr>`;
        return `<table><thead>${row(b.head, "th")}</thead><tbody>${b.rows.map((r) => row(r, "td")).join("")}</tbody></table>`;
      }
      case "rule":
        return "<hr>";
    }
  };
  return `<!doctype html>
<html lang="${lang === "zh" ? "zh-CN" : "en"}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${safe(title)}</title>
<style>${LOOK}</style></head>
<body>
${many(list)}
</body>
</html>
`;
}
