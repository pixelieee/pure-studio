// The screens of the terminals. Each lives as long as its shell, also while another tab or task is in front.

import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { isTerminalKey } from "../keys.ts";
import { copyText } from "../parts/copy.ts";

interface Screen {
  terminal: Terminal;
  fit: FitAddon;
  /** What is put into the page. */
  place: HTMLElement;
  /** Its shell has ended; the next Enter starts another. */
  over: boolean;
  bye: () => string;
}

const screens = new Map<string, Screen>();
const LINES_KEPT = 5000;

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
  };
}

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  for (const { terminal } of screens.values()) terminal.options.theme = theme();
});

window.studio.onShell(({ task, text, ended }) => {
  const s = screens.get(task);
  if (!s) return;
  if (text) s.terminal.write(text, () => window.studio.drawnShell(task, text.length));
  if (!ended) return;
  s.over = true;
  if (s.place.isConnected) s.terminal.write(`\r\n\x1b[2m${s.bye()}\x1b[0m`);
  else {
    // Nobody looks at it: the next time the tab opens there is a new one.
    screens.delete(task);
    s.terminal.dispose();
  }
});

async function start(task: string, project: string, s: Screen): Promise<void> {
  s.over = false;
  try {
    await window.studio.openShell(task, project, s.terminal.cols, s.terminal.rows);
  } catch (e) {
    s.over = true;
    s.terminal.write(`${e instanceof Error ? e.message : String(e)}\r\n\x1b[2m${s.bye()}\x1b[0m`);
  }
}

function make(task: string, project: string, bye: () => string): Screen {
  const terminal = new Terminal({
    fontFamily: '"Geist Mono", "Cascadia Mono", Consolas, "Noto Sans SC", "Microsoft YaHei UI", monospace',
    fontSize: 12.5,
    lineHeight: 1.3,
    scrollback: LINES_KEPT,
    cursorStyle: "bar",
    // Programs choose colours for a dark ground; on a light one they stay readable.
    minimumContrastRatio: 4.5,
    theme: theme(),
  });
  const fit = new FitAddon();
  terminal.loadAddon(fit);
  const place = document.createElement("div");
  const s: Screen = { terminal, fit, place, over: false, bye };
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
    if (!s.over) window.studio.writeShell(task, text);
    else if (text === "\r") {
      terminal.reset();
      void start(task, project, s);
    }
  });
  terminal.onResize(({ cols, rows }) => window.studio.sizeShell(task, cols, rows));
  // The keys belong to the shell: Esc must not stop the task, nor Ctrl+N begin another.
  place.addEventListener("keydown", (e) => !isTerminalKey(e) && e.stopPropagation());
  return s;
}

/** Put the screen of a task into `box` and give it the keyboard; a new one gets its shell. Returns what takes it out again. */
export async function showScreen(box: HTMLElement, task: string, project: string, bye: () => string): Promise<() => void> {
  // The size of a cell is measured once, so the font has to be there.
  await document.fonts.load('12.5px "Geist Mono"');
  if (!box.isConnected) return () => {};
  const known = screens.get(task);
  const s = known ?? make(task, project, bye);
  screens.set(task, s);
  box.append(s.place);
  if (!known) s.terminal.open(s.place);
  s.fit.fit();
  s.terminal.focus();
  const sizes = new ResizeObserver(() => s.fit.fit());
  sizes.observe(box);
  if (!known) await start(task, project, s);
  return () => {
    sizes.disconnect();
    // The key that closes the pane comes up elsewhere. A terminal that takes it for held down drops what is not typed
    // key by key, such as dictation.
    s.terminal.textarea?.dispatchEvent(new KeyboardEvent("keyup", { key: "Control", keyCode: 17 }));
    s.place.remove();
  };
}
