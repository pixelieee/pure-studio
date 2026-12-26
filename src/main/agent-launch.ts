// Finds the agent to run: the one shipped inside the app, or the one PURE_STUDIO_AGENT names (its dist/main.js).
// It runs on Electron's own Node, so nobody has to install Node.
import fs from "node:fs";
import path from "node:path";
import type { Launch } from "./agent-process.ts";

/** How to start the agent, or why it can't be. `resources` is the app's resources folder. */
export function agentLaunch(resources: string, env: Record<string, string | undefined>): Launch | { problem: string } {
  const main = env.PURE_STUDIO_AGENT || path.join(resources, "pure", "dist", "main.js");
  if (!fs.existsSync(main))
    return { problem: env.PURE_STUDIO_AGENT ? "PURE_STUDIO_AGENT names a file that does not exist" : "the agent is missing from the app" };
  return {
    command: process.execPath,
    args: [main, "--rpc", "--save"],
    optional: ["--checklist"],
    env: { ...env, ELECTRON_RUN_AS_NODE: "1" },
  };
}
