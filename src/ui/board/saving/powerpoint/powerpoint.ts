// Pages of the board as one PowerPoint file: what is text in a page is text there, over a picture of all the rest, and what the speaker
// says goes along. Loaded only when somebody asks for it, as the library is large.
import PowerPoint from "pptxgenjs";
import { firstLook } from "../../first-look.ts";
import { laidOut } from "../../laid-out.ts";
import type { Page } from "../../pick.ts";
import { pageImage } from "../../picture.ts";
import { type Block, takeTexts } from "./texts.ts";

/** The longer side of a slide in inches, as PowerPoint has it, and points in one. */
const LONG = 13.333;
const POINTS = 72;
/** The same words take a little more room with another program's letters. */
const LOOSE = 1.03;
/** What stands in for the font of the system. */
const USUAL = { cjk: "Microsoft YaHei", other: "Segoe UI" };
const CJK = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/;

/** The page without the texts that are taken out of it, and these. */
const apart = async (page: Page): Promise<{ behind: Page; blocks: Block[] }> =>
  laidOut(await firstLook(page), page.w, page.h, (drawn) => {
    const blocks = takeTexts(drawn, page.w, page.h);
    // It is drawn as it is now, and not run once more.
    for (const e of drawn.querySelectorAll("script")) e.remove();
    drawn.body.removeAttribute("onload");
    return { behind: { ...page, html: `<!doctype html>${drawn.documentElement.outerHTML}` }, blocks };
  });

/** `drawn`: says which page it was when one can't be drawn. */
export async function powerPointOf(
  pages: readonly Page[],
  title: string,
  drawn: <T>(page: Page, made: Promise<T>) => Promise<T>,
): Promise<Blob> {
  const file = new PowerPoint();
  file.title = title;
  // All slides of a file have one size. A page of another shape stands in the middle.
  const { w, h } = pages[0]!;
  const inch = LONG / Math.max(w, h);
  const [wide, high] = [w * inch, h * inch];
  file.defineLayout({ name: "pages", width: wide, height: high });
  file.layout = "pages";
  for (const page of pages) {
    const { behind, blocks } = await drawn(page, apart(page));
    const by = Math.min(wide / page.w, high / page.h);
    const [left, top] = [(wide - page.w * by) / 2, (high - page.h * by) / 2];
    const slide = file.addSlide();
    slide.addImage({ data: await drawn(page, pageImage(behind, 2)), x: left, y: top, w: page.w * by, h: page.h * by });
    for (const b of blocks) {
      // One line stays one; more of them break where there is no more room, as in the page.
      const room = (b.w * LOOSE - b.w) * by;
      const shift = b.align === "center" ? room / 2 : b.align === "right" ? room : 0;
      slide.addText(
        b.runs.map((r) => ({
          text: r.text,
          options: {
            fontSize: Math.round(r.size * by * POINTS * 10) / 10,
            color: r.colour,
            ...(r.clear > 0 && { transparency: Math.round(r.clear * 100) }),
            bold: r.bold,
            italic: r.italic,
            ...(r.underline && { underline: { style: "sng" as const } }),
            fontFace: r.face || (CJK.test(r.text) ? USUAL.cjk : USUAL.other),
            ...(r.spacing && { charSpacing: Math.round(r.spacing * by * POINTS * 10) / 10 }),
            breakLine: r.ends,
          },
        })),
        {
          ...{ x: left + b.x * by - shift, y: top + b.y * by, w: b.w * by + room, h: b.h * by },
          ...{ margin: 0, align: b.align, valign: "middle", wrap: b.lines > 1, fit: "none" },
          ...(b.lines > 1 && { lineSpacing: Math.round(b.leading * by * POINTS * 10) / 10 }),
        },
      );
    }
    if (page.notes) slide.addNotes(page.notes);
  }
  return (await file.write({ outputType: "blob" })) as Blob;
}
