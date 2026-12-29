// Records of makers whose program is the stand-in, for the app and for tests of the part that finds and starts them.
import path from "node:path";

const fake = path.join(import.meta.dirname, "fake-acp.mjs");

/** `like`: what this one is like, in the words of the stand-in. */
export const maker = (id, name, like = "", more = {}) => {
  const run = (command) => [fake, `--like=${like}`, command];
  return {
    id,
    name,
    page: `https://example.com/${id}`,
    program: { name: "node" },
    talk: { protocol: "acp", args: run("acp") },
    version: run("--version"),
    status: { args: run("status") },
    signIn: { method: "browser" },
    signOut: { args: run("logout") },
    modes: { default: "ask", plan: "plan", auto: "auto" },
    ...more,
  };
};
