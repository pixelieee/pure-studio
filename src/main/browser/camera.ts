// Takes the pictures of a page that go to a model. What a model is not to see is painted over in them.
import { type NativeImage, nativeImage, type WebContents } from "electron";
import type { Frames, Send } from "./frames.ts";
import { HIDDEN, SHOWN } from "./pointer.ts";
import type { Secrets } from "./secrets.ts";
import { type Box, covered, type Shot } from "./shot.ts";
import type { World } from "./world.ts";

/** The widest picture, in px, and how good it is: more tells a model nothing. */
const WIDE = 1280;
const QUALITY = 75;

export class Camera {
  private readonly contents: WebContents;
  private readonly send: Send;
  private readonly frames: Frames;
  private readonly world: World;
  private readonly secrets: Secrets;
  private readonly unseen: () => boolean;

  /** `unseen`: whether nobody sees the page now. */
  constructor(contents: WebContents, send: Send, frames: Frames, world: World, secrets: Secrets, unseen: () => boolean) {
    this.contents = contents;
    this.send = send;
    this.frames = frames;
    this.world = world;
    this.secrets = secrets;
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
      const [seen, hidden] = this.unseen() ? [null, []] : await this.hiding(() => this.contents.capturePage());
      if (seen && !seen.isEmpty()) {
        const wide = await this.world.evaluate<number>("innerWidth");
        const image = seen.resize({ width: Math.round(Math.min(wide, WIDE)), quality: "best" });
        const { width, height } = image.getSize();
        const data = covered(image, hidden, width / wide)
          .toJPEG(QUALITY)
          .toString("base64");
        return { data, width, height, scale: width / wide, of };
      }
      const [taken, boxes] = await this.hiding(() =>
        this.send<{ data: string }>("Page.captureScreenshot", { format: "jpeg", quality: QUALITY, clip }),
      );
      const image = nativeImage.createFromBuffer(Buffer.from(taken.data, "base64"));
      const { width, height } = image.getSize();
      const scale = width / v.clientWidth;
      const data = boxes.length ? covered(image, boxes, scale).toJPEG(QUALITY).toString("base64") : taken.data;
      return { data, width, height, scale, of };
    } finally {
      await this.world.evaluate(SHOWN).catch(() => {});
    }
  }

  /** Cover a picture that the user takes of the page as they see it: it goes to a model too. */
  async cover(take: () => Promise<NativeImage | null>): Promise<NativeImage | null> {
    const [taken, hidden] = await this.hiding(take);
    if (!taken || !hidden.length) return taken;
    // One for a dense screen has pictures for two sizes in it.
    const image = nativeImage.createFromBuffer(taken.toPNG({ scaleFactor: Math.max(...taken.getScaleFactors()) }));
    return covered(image, hidden, image.getSize().width / (await this.world.evaluate<number>("innerWidth")));
  }

  /** What was taken, and what is to be covered in it, as the page was before and after: it may have changed meanwhile. */
  private async hiding<T>(take: () => Promise<T>): Promise<[T, Box[]]> {
    const before = await this.secrets.boxes();
    const taken = await take();
    return [taken, [...before, ...(await this.secrets.boxes())]];
  }
}
