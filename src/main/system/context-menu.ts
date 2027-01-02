// The menu of a right click on text and pictures: the system's own, with what the place allows. What the page has a
// menu of its own for never gets here.
import type { MenuItemConstructorOptions, WebContents } from "electron";

export interface Clicked {
  editable: boolean;
  /** Something is selected. */
  selected: boolean;
  picture: boolean;
  link: string;
}

/** The entries for a click, by the names of what they do; empty where there is nothing to do. */
export function textMenu(c: Clicked): ("cut" | "copy" | "paste" | "selectAll" | "copyImage" | "copyLink")[] {
  if (c.editable) return [...(c.selected ? (["cut", "copy"] as const) : []), "paste", "selectAll"];
  return [
    ...(c.selected ? (["copy"] as const) : []),
    ...(c.picture ? (["copyImage"] as const) : []),
    ...(/^https?:/.test(c.link) ? (["copyLink"] as const) : []),
  ];
}

const NAMES = {
  zh: { cut: "剪切", copy: "复制", paste: "粘贴", selectAll: "全选", copyImage: "复制图片", copyLink: "复制链接" },
  en: { cut: "Cut", copy: "Copy", paste: "Paste", selectAll: "Select all", copyImage: "Copy image", copyLink: "Copy link" },
};

/** `show` puts the menu up. */
export function addTextMenu(
  page: WebContents,
  lang: () => "zh" | "en",
  copyLink: (url: string) => void,
  show: (template: MenuItemConstructorOptions[]) => void,
): void {
  page.on("context-menu", (_, p) => {
    const kinds = textMenu({
      editable: p.isEditable,
      selected: !!p.selectionText.trim(),
      picture: p.mediaType === "image",
      link: p.linkURL,
    });
    const template = kinds.map((kind): MenuItemConstructorOptions => {
      const label = NAMES[lang()][kind];
      if (kind === "copyImage") return { label, click: () => page.copyImageAt(p.x, p.y) };
      if (kind === "copyLink") return { label, click: () => copyLink(p.linkURL) };
      return { label, role: kind };
    });
    if (template.length) show(template);
  });
}
