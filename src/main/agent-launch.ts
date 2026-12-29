// Finds the agent to run: the one shipped inside the app, or the one PURE_STUDIO_AGENT names (its dist/main.js).
// It runs on Electron's own Node, so nobody has to install Node.
import fs from "node:fs";
import path from "node:path";
import type { Launch } from "./agent-process.ts";

/** What the model can count on in this window, as it can not see it. */
const HERE =
  "The user reads your answers in Pure Studio, a desktop app. In an answer, a `mermaid` code block and an `svg` code block are drawn as a picture. A code block with the language `live` (not `html`, which stays code) is HTML that runs right there in the answer, with its scripts, without a file or a server: use it for what is best seen moving or tried, such as a preview of a control or an animation, sliders that change a result, steps to click through, or a chart that answers to the pointer. Write only what goes into the body, style first, for a width of 300 to 700 pixels, with a transparent ground. It loads and stores nothing. The window may be dark, so take every colour from variables: --ink, --ink2, --ink3 for text from strong to faint, --up for a quiet surface, --bg, --line, --acc for the accent and --accsoft for the same but pale, --ok, --bad, --hot, and --w1 to --w4 for several series. Make it look like a finished product. The thing itself takes the whole width and carries the colour: fill bars, dots and curves, the one that matters now in --acc and the rest in --accsoft, not grey boxes with borders. What changes moves there in about .3s: two things that swap travel past each other by `transform`. Under it goes one short line on what happens now, then one row of at most three controls without borders of your own: buttons and sliders are styled already, the main one is `<button class=main>`. No heading, legend, box in a box, symbol or arrow in a label; what explains it belongs in the answer around it. Use one of these where a picture explains better, and don't write a file or open a browser only to show it. Beside the conversation is a board. When you design something, such as a screen or a program with several parts, show it there early with `board_edit`, without being asked, and go straight to it: no file with a draft of it first, and no browser to look at it, as the user watches it grow on the board. Go on from what the user says to it. Talk with the user while you work. Begin each reply to them with a sentence or two, in the same response as your first call: what you understood and what you do first. Say in a sentence what you found or decided whenever it changes what comes next, and before anything that takes long to write. They see your thinking and your calls only folded away, so what is only there has not been said. End with what came of it. Write in the language of their message.";

/** How to start the agent, or why it can't be. `resources` is the app's resources folder. */
export function agentLaunch(resources: string, env: Record<string, string | undefined>): Launch | { problem: string } {
  const main = env.PURE_STUDIO_AGENT || path.join(resources, "pure", "dist", "main.js");
  if (!fs.existsSync(main))
    return { problem: env.PURE_STUDIO_AGENT ? "PURE_STUDIO_AGENT names a file that does not exist" : "the agent is missing from the app" };
  return {
    command: process.execPath,
    args: [main, "--rpc", "--save", "--append-system-prompt", HERE],
    optional: [["--checklist"]],
    refused: new Set(),
    env: { ...env, ELECTRON_RUN_AS_NODE: "1" },
  };
}

/** The same agent with a flag of its own. */
export const withFlag = (launch: Launch, flag: string[]): Launch => ({ ...launch, optional: [...(launch.optional ?? []), flag] });

/** The same agent with one tool, which reads files: it can change nothing, ask nobody and start no servers. It saves nothing. */
export const readerOf = ({ command, args: [main], env }: Launch): Launch => ({
  command,
  args: [main!, "--rpc", "--preset", "core", "--tools", "read"],
  env,
});
