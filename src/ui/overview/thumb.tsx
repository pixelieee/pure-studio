// A picture that the task made, as small as the sign of a file. The file is read once, and only the small one is kept.
import { type ReactNode, useEffect, useState } from "react";
import { Kind } from "../pane/file-name.tsx";

/** In pixels of the screen, for one that draws two in the place of each. */
const SIDE = 40;
const KEPT = 40;

/** Small pictures by the file and its change. */
const small = new Map<string, string>();

export const isPicture = (path: string): boolean => /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i.test(path);

async function draw(project: string, path: string): Promise<string> {
  const file = await window.studio.read(project, path);
  if (file.kind !== "picture") return "";
  const image = new Image();
  image.src = file.url;
  await image.decode();
  // The middle of it, as a square. A drawing may have no size of its own.
  const [w, h] = [image.naturalWidth || SIDE, image.naturalHeight || SIDE];
  const side = Math.min(w, h);
  const canvas = Object.assign(document.createElement("canvas"), { width: SIDE, height: SIDE });
  const pen = canvas.getContext("2d")!;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(image, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIDE, SIDE);
  return canvas.toDataURL();
}

/** `id` names the change, so that a picture that was made anew is read anew. */
export function Thumbnail({ project, path, id }: { project: string; path: string; id: string }): ReactNode {
  const key = `${project} ${path} ${id}`;
  const [src, setSrc] = useState(small.get(key) ?? "");
  useEffect(() => {
    let current = true;
    if (!small.has(key))
      draw(project, path).then(
        (made) => {
          small.set(key, made);
          if (small.size > KEPT) small.delete(small.keys().next().value!);
          if (current) setSrc(made);
        },
        () => {},
      );
    return () => {
      current = false;
    };
  }, [key, project, path]);
  return src ? <img className="tiny" src={src} alt="" /> : <Kind path={path} />;
}
