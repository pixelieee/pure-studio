// Takes the pictures of a page that go to a model.
import { nativeImage, type WebContents } from "electron";
import type { Frames, Send } from "./frames.ts";
import { HIDDEN, SHOWN } from "./pointer.ts";
import type { Shot } from "./shot.ts";
import type { World } from "./world.ts";

/** The widest picture, in px, and how good it is: more tells a model nothing. */
const WIDE = 1280;
const QUALITY = 75;

export class Camera {
  private readonly contents: WebContents;
  private readonly send: Send;
  private readonly frames: Frames;
  private readonly world: World;
  private readonly unseen: () => boolean;

  /** `unseen`: whether nobody sees the page now. */
  constructor(contents: WebContents, send: Send, frames: Frames, world: World, unseen: () => boolean) {
    this.contents = contents;
    this.send = send;
    this.frames = frames;
    this.world = world;
    this.unseen = unseen;
  }

  /** What can be seen of the page. */
  async take(): Promise<Shot> {
    const { cssVisualViewport: v } = await this.send<{
      cssVisualViewport: Record<"pageX" | "pageY" | "clientWidth" | "clientHeight", number>;
    }>("Page.getLayoutMetrics");
    const dense = await this.world.evaluate<number>("devicePixelRatio");
    const scale = Math.min(1, WIDE / v.clientWidth) / (dense || 1);
    const clip = { x: v.pageX, y: v.pageY, width: v.clientWidth, height: v.clientHeight, scale };
    const of = [(await this.frames.all())[0]?.loader, v.pageX, v.pageY, v.clientWidth, v.clientHeight].join(" ");
    await this.world.evaluate(HIDDEN);
    try {
      // The debugger draws the page anew for a picture, which somebody who looks at it would see.
      const seen = this.unseen() ? null : await this.contents.capturePage();
      if (seen && !seen.isEmpty()) {
        const wide = await this.world.evaluate<number>("innerWidth");
        const image = seen.resize({ width: Math.round(Math.min(wide, WIDE)), quality: "best" });
        const { width, height } = image.getSize();
        return { data: image.toJPEG(QUALITY).toString("base64"), width, height, scale: width / wide, of };
      }
      const { data } = await this.send<{ data: string }>("Page.captureScreenshot", { format: "jpeg", quality: QUALITY, clip });
      const { width, height } = nativeImage.createFromBuffer(Buffer.from(data, "base64")).getSize();
      return { data, width, height, scale: width / v.clientWidth, of };
    } finally {
      await this.world.evaluate(SHOWN).catch(() => {});
    }
  }
}
