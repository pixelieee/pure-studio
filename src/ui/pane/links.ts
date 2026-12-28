// Addresses in what a terminal shows. A click opens one, where the window opens its links (main/main.ts).
import type { ILink, ILinkProvider, Terminal } from "@xterm/xterm";

/** With its scheme, or as servers of this computer are often named without one. What ends a sentence is no part of it. */
const ADDRESS = /(?:https?:\/\/|\blocalhost:\d)[^\s"'<>|\\^`{}]*[^\s"'<>|\\^`{}.,:;!?)\]]/g;

/** The addresses in a text, with where each begins. */
export function addressesIn(text: string): { at: number; text: string }[] {
  return [...text.matchAll(ADDRESS)].map((m) => ({ at: m.index, text: m[0] }));
}

/** A line of the terminal is as long as it is wide; a longer text goes on in the next ones. */
export function linksOf(terminal: Terminal): ILinkProvider {
  return {
    provideLinks(y, done) {
      const { active } = terminal.buffer;
      let first = y - 1;
      while (first > 0 && active.getLine(first)?.isWrapped) first--;
      // Letters that take two cells, such as Chinese, are one in the text: each cell says where in the text it is.
      const cells: { x: number; y: number }[] = [];
      let text = "";
      for (let row = first; row === first || active.getLine(row)?.isWrapped; row++) {
        const line = active.getLine(row);
        if (!line) break;
        for (let x = 0; x < line.length; x++) {
          const cell = line.getCell(x);
          if (!cell?.getWidth()) continue;
          for (const letter of cell.getChars() || " ") {
            cells.push({ x: x + 1, y: row + 1 });
            for (let i = 1; i < letter.length; i++) cells.push({ x: x + 1, y: row + 1 });
            text += letter;
          }
        }
      }
      const links = addressesIn(text).map(
        ({ at, text }): ILink => ({
          text,
          range: { start: cells[at]!, end: cells[at + text.length - 1]! },
          activate: () => void window.open(text.startsWith("localhost") ? `http://${text}` : text),
        }),
      );
      done(links.length ? links : undefined);
    },
  };
}
