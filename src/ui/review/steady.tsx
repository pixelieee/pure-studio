// The list of changed files: when other changes come in, the line that the reader has before them stays where it is.
import { Component, createRef, type ReactNode } from "react";
import type { Pane } from "../state/state.ts";

/** A line or the head of a file that can be seen, and how far down in the list. */
interface Mark {
  path: string;
  /** Null for the head. */
  text: string | null;
  top: number;
}

const topOf = (e: Element): number => e.getBoundingClientRect().top;
const linesOf = (file: Element): Element[] => [...file.querySelectorAll("tr[data-at]")];
/** A line by its words, when these stand in the file once only. */
function lineIn(file: Element, text: string): Element | undefined {
  const same = linesOf(file).filter((l) => l.lastElementChild!.textContent === text);
  return same.length === 1 ? same[0] : undefined;
}

/** What can be seen, from the top: the lines, as they say best where the reader is, then the heads. */
function seenIn(list: Element): Mark[] {
  const { top, bottom } = list.getBoundingClientRect();
  const isSeen = (e: Element): boolean => {
    const at = e.getBoundingClientRect();
    return at.bottom > top && at.top < bottom;
  };
  const files = [...list.querySelectorAll("[data-path]")].filter(isSeen);
  const mark = (path: string, text: string | null, e: Element): Mark => ({ path, text, top: topOf(e) - top });
  return [
    ...files.flatMap((file) =>
      linesOf(file).flatMap((line) => {
        const text = line.lastElementChild!.textContent;
        return text.trim() && isSeen(line) ? [mark(file.getAttribute("data-path")!, text, line)] : [];
      }),
    ),
    ...files.map((file) => mark(file.getAttribute("data-path")!, null, file)),
  ];
}

/** A class, as only these are asked right before the page is changed. */
export class Steady extends Component<{ shows: Pane; children: ReactNode }> {
  private readonly list = createRef<HTMLDivElement>();

  override getSnapshotBeforeUpdate({ shows }: { shows: Pane }): Mark[] {
    const list = this.list.current!;
    // Who is at the top sees what comes in there.
    return shows !== this.props.shows && shows.of === this.props.shows.of && list.scrollTop > 0 ? seenIn(list) : [];
  }

  override componentDidUpdate(_: unknown, __: unknown, marks: Mark[]): void {
    const list = this.list.current!;
    for (const { path, text, top } of marks) {
      const file = list.querySelector(`[data-path="${CSS.escape(path)}"]`);
      const it = file && (text === null ? file : lineIn(file, text));
      if (!it) continue;
      list.scrollTop += topOf(it) - topOf(list) - top;
      return;
    }
  }

  override render(): ReactNode {
    return (
      <div ref={this.list} className="files scroll">
        {this.props.children}
      </div>
    );
  }
}
