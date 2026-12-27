// The screens of the terminals. Each lives as long as its shell, also while another tab or task is in front.

import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { isTerminalKey } from "../keys.ts";
import { codeFamily, codeSize } from "../parts/code-font.ts";
import { copyText } from "../parts/copy.ts";
import { linksOf } from "./links.ts";

interface Screen {
  terminal: Terminal;
  fit: FitAddon;
  /** What is put into the page. */
  place: HTMLElement;
  /** Its shell has ended; the next Enter starts another. */
  over: boolean;
  words: Words;
}

interface Words {
  /** What stands under the last line once the shell has ended. */
  bye: () => string;
  /** The shell gives its window another title. */
  titled: (title: string) => void;
}

const screens = new Map<string, Screen>();
const LINES_KEPT = 5000;
/** A size that stays this long, in ms, is the one that was meant. */
const SETTLED = 60;

const COLOURS = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];

/** The theme's colours, from the page's own tokens. */
function theme(): Record<string, string> {
  const css = getComputedStyle(document.documentElement);
  const of = (name: string) => css.getPropertyValue(`--${name}`).trim();
  const plain = Object.fromEntries(
    COLOURS.flatMap((c) => [[c, of(`sh-${c}`)] as const, [`bright${c[0]!.toUpperCase()}${c.slice(1)}`, of(`sh-${c}`)] as const]),
  );
  return {
    ...plain,
    brightBlack: of("ink3"),
    background: of("bg"),
    foreground: of("ink"),
    cursor: of("ink"),
    cursorAccent: of("bg"),
    selectionBackground: of("sh-picked"),
    scrollbarSliderBackground: of("line"),
    scrollbarSliderHoverBackground: of("ink3"),
    scrollbarSliderActiveBackground: of("ink3"),
  };
}

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  for (const { terminal } of screens.values()) terminal.options.theme = theme();
});

window.studio.onShell(({ shell, text, runs, ended }) => {
  const s = screens.get(shell);
  if (!s) return;
  if (text) s.terminal.write(text, () => window.studio.drawnShell(shell, text.length));
  if (runs !== undefined) s.words.titled(runs);
  if (!ended) return;
  s.over = true;
  s.words.titled("");
  if (ended === "itself") return s.terminal.write(`\r\n\x1b[2m${s.words.bye()}\x1b[0m`);
  screens.delete(shell);
  s.terminal.dispose();
});

async function start(shell: string, project: string, s: Screen): Promise<void> {
  s.over = false;
  try {
    await window.studio.openShell(shell, project, s.terminal.cols, s.terminal.rows);
  } catch (e) {
    s.over = true;
    s.terminal.write(`${e instanceof Error ? e.message : String(e)}\r\n\x1b[2m${s.words.bye()}\x1b[0m`);
  }
}

function make(shell: string, project: string, words: Words): Screen {
  const terminal = new Terminal({
    fontSize: codeSize(),
    lineHeight: 1.3,
    scrollback: LINES_KEPT,
    cursorStyle: "bar",
    // Programs choose colours for a dark ground; on a light one they stay readable.
    minimumContrastRatio: 4.5,
    theme: theme(),
  });
  const fit = new FitAddon();
  terminal.loadAddon(fit);
  terminal.registerLinkProvider(linksOf(terminal));
  const place = document.createElement("div");
  const s: Screen = { terminal, fit, place, over: false, words };
  terminal.attachCustomKeyEventHandler((e) => {
    if (isTerminalKey(e)) return false;
    if (!e.ctrlKey || e.altKey || e.metaKey) return true;
    const key = e.key.toLowerCase();
    // The page pastes by itself; the shell would get a control character.
    if (key === "v") return false;
    if (key !== "c" || !terminal.hasSelection()) return true;
    if (e.type === "keydown") {
      e.preventDefault();
      void copyText(terminal.getSelection());
      terminal.clearSelection();
    }
    return false;
  });
  terminal.onData((text) => {
    if (!s.over) window.studio.writeShell(shell, text);
    else if (text === "\r") {
      terminal.reset();
      void start(shell, project, s);
    }
  });
  terminal.onResize(({ cols, rows }) => window.studio.sizeShell(shell, cols, rows));
  // Elsewhere the system knows what runs, and shells write there what the user has set up.
  if (navigator.platform.startsWith("Win")) terminal.onTitleChange((title) => s.words.titled(title));
  // The keys belong to the shell: Esc must not stop the task, nor Ctrl+N begin another.
  place.addEventListener("keydown", (e) => !isTerminalKey(e) && e.stopPropagation());
  return s;
}

/**
 * Put the screen of a shell into `box`; a new one gets its shell. `shown` hears once it can take the keyboard, and how to
 * give it that. Returns what takes it out again.
 */
export async function showScreen(
  box: HTMLElement,
  shell: string,
  project: string,
  words: Words,
  shown: (focus: () => void) => void,
): Promise<() => void> {
  // The size of a cell is measured once, so the font has to be there.
  await document.fonts.load(`${codeSize()}px ${codeFamily()}`);
  if (!box.isConnected) return () => {};
  const known = screens.get(shell);
  const s = known ?? make(shell, project, words);
  s.words = words;
  screens.set(shell, s);
  // It may be another one since it was shown last.
  s.terminal.options.fontFamily = codeFamily();
  s.terminal.options.fontSize = codeSize();
  box.append(s.place);
  if (!known) s.terminal.open(s.place);
  s.fit.fit();
  shown(() => s.terminal.focus());
  // While an edge is dragged the shell hears only of the size that is left.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sizes = new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => s.fit.fit(), SETTLED);
  });
  sizes.observe(box);
  if (!known) await start(shell, project, s);
  return () => {
    sizes.disconnect();
    clearTimeout(timer);
    // The key that closes the pane comes up elsewhere. A terminal that takes it for held down drops what is not typed
    // key by key, such as dictation.
    s.terminal.textarea?.dispatchEvent(new KeyboardEvent("keyup", { key: "Control", keyCode: 17 }));
    s.place.remove();
  };
}
