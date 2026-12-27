// The part of the stand-in for pure that uses desktop programs: "programs" and a list of calls. The app asks for these
// itself, so nothing is asked here.
import { clientOf } from "./mcp-client.mjs";

const SERVER = "pure_studio_computer";

/** `runs`: whether the turn still goes on. Words in place of a call are said. */
export async function workIn(say, content, runs) {
  const client = await clientOf(process.argv[process.argv.indexOf("--mcp-config") + 1], SERVER);
  for (const [i, call] of JSON.parse(content.slice(content.indexOf("["))).entries()) {
    if (typeof call === "string") {
      say({ type: "text", delta: call });
      continue;
    }
    const [tool, input = {}] = call;
    const step = { id: `p${i}`, name: `mcp__${SERVER}__${tool}` };
    say({ type: "tool_call", ...step, input });
    const { content: output, isError = false } = await client.call(tool, input);
    if (!runs()) return;
    say({
      type: "tool_result",
      ...step,
      output: output.map((c) =>
        c.type === "image" ? { type: "image", source: { type: "base64", media_type: c.mimeType, data: c.data } } : c,
      ),
      isError,
    });
  }
}
