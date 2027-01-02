// Where an agent would click in the picture that it was given of a page: a part of that very picture around the place,
// in its own size, so that what is written there can be read, with a ring at the place.
import type { CSSProperties, ReactNode } from "react";
import { useWords } from "../../context.ts";
import type { Picture } from "../labels/browser-label.ts";

export function Spot({ picture, x, y }: { picture: Picture; x: number; y: number }): ReactNode {
  const { t } = useWords();
  const { src, width, height } = picture;
  return (
    <div
      className="spot"
      role="img"
      aria-label={t("要点击的位置")}
      style={{ "--w": `${width}px`, "--h": `${height}px`, "--x": `${x}px`, "--y": `${y}px` } as CSSProperties}
    >
      <img src={src} alt="" draggable={false} />
      <i />
    </div>
  );
}
