// What a text leads to without an address of the web: another file of the project, a picture in it, or a heading of the same
// document. Anything else stays as it was written.
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { FileLink, Ground } from "../../pane/file-name.tsx";
import { within } from "../../pane/tree.ts";
import { useProject } from "../../state/state.ts";
import { Enlarge } from "../pictures/enlargeable.tsx";
import type { Inline } from "./markdown.ts";
import { pathOf } from "./near-path.ts";

/** Where a document is. */
export interface Place {
  project: string;
  /** The worker's copy of the project that it was read from. */
  copy: string | undefined;
  /** Its folder in the project, "" for the project itself. */
  folder: string;
  /** To the heading of this name. */
  goTo: (slug: string) => void;
}

const Document = createContext<Place | null>(null);
export const Nearby = Document.Provider;

export function Near({ part }: { part: Inline & { kind: "near" } }): ReactNode {
  const { text, href, raw, picture } = part;
  const place = useContext(Document);
  const copy = useContext(Ground);
  const own = useProject();
  const project = place?.project ?? copy ?? own;
  if (href.startsWith("#"))
    return place ? (
      <button type="button" className="link leads" onClick={() => place.goTo(decodeURIComponent(href.slice(1)).toLowerCase())}>
        {text}
      </button>
    ) : (
      raw
    );
  // In a conversation a path with a "/" before it is one of the computer.
  const path = project && within(project, place || !href.startsWith("/") ? pathOf(href, place?.folder ?? "") : href);
  if (!path) return raw;
  if (picture) return <Shown project={project} path={path} text={text} />;
  return (
    <Ground value={place ? place.copy : copy}>
      <FileLink path={path} text={text || path} className="leads" />
    </Ground>
  );
}

/** A picture of the project. Its words stand there where it can't be shown. */
function Shown({ project, path, text }: { project: string; path: string; text: string }): ReactNode {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let current = true;
    window.studio.read(project, path).then(
      (f) => current && setSrc(f.kind === "picture" ? f.url : ""),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [project, path]);
  if (!src) return text || path;
  return (
    <Enlarge src={src} className="inlaid">
      <img src={src} alt={text} />
    </Enlarge>
  );
}
