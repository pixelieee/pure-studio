// Pictures of a message, as data URLs: read from what the user pastes or picks, and from the agent's content blocks.

const KINDS = ["image/png", "image/jpeg", "image/gif", "image/webp"];
/** What goes out as it is. Larger ones are redrawn: models look at no more than this, and pay for it. */
const SIDE = 2000;
const BYTES = 1_500_000;
export const MOST = 20;

const read = (file: Blob): Promise<string> =>
  new Promise((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => failed(reader.error);
    reader.readAsDataURL(file);
  });

/** Whether a model can look at it. A drawing in words is read as a file. */
export const isPicture = (file: File): boolean => file.type.startsWith("image/") && file.type !== "image/svg+xml";

/** Pictures among files, ready to send; what is no picture, or can't be read, is left out. */
export async function picturesOf(files: Iterable<File>): Promise<string[]> {
  const all = [...files].filter(isPicture);
  const read = await Promise.all(all.map((f) => ready(f).catch(() => "")));
  return read.filter(Boolean);
}

async function ready(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const by = Math.min(1, SIDE / Math.max(image.width, image.height));
  if (by === 1 && file.size <= BYTES && KINDS.includes(file.type)) return read(file);
  const canvas = new OffscreenCanvas(Math.round(image.width * by), Math.round(image.height * by));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return read(await canvas.convertToBlob({ type: "image/webp", quality: 0.92 }));
}

/** As pure takes them. */
export const forAgent = (pictures: readonly string[]): { images?: { media_type: string; data: string }[] } =>
  pictures.length ? { images: pictures.map((p) => ({ media_type: p.slice(5, p.indexOf(";")), data: p.slice(p.indexOf(",") + 1) })) } : {};

interface Block {
  type: string;
  source?: { type: string; media_type?: string; data?: string };
}

/** The pictures in a message or in what a tool gave back. Only bytes that came along: nothing is loaded from the web. */
export const picturesIn = (content: string | readonly Block[]): string[] =>
  typeof content === "string"
    ? []
    : content.flatMap(({ type, source: s }) =>
        type === "image" && s?.type === "base64" && KINDS.includes(s.media_type ?? "") ? [`data:${s.media_type};base64,${s.data}`] : [],
      );
