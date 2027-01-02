// The part of the stand-in for pure that uses the web pages of its task: "browse" and a list of calls. What stands in
// place of a ref, such as `button "Save"`, is looked up in what the calls before it gave. "browse!" asks for nothing. A call
// with a third part is one of a sub-agent with that name. What the calls gave is in the file FAKE_TOLD, when that is set.
import fs from "node:fs";
import { clientOf, refIn } from "./mcp-client.mjs";

/** `plan`: opening a page asks each time, and says so. */
export async function browse(say, content, allowed, plan) {
  const clients = {};
  const file = process.argv[process.argv.indexOf("--mcp-config") + 1];
  let seen = "";
  for (const [i, [tool, given, by]] of JSON.parse(content.slice(content.indexOf("["))).entries()) {
    const input = Object.fromEntries(
      Object.entries(given).map(([k, v]) => [k, ["ref", "name", "password"].includes(k) ? refIn(seen, v) : v]),
    );
    const server = tool.startsWith("board_") ? "pure_studio_board" : "pure_studio";
    clients[server] ??= await clientOf(file, server);
    const call = { id: `b${i}`, name: `mcp__${server}__${tool}` };
    const tell = (event) => say(event, by && `agent/${by}`);
    tell({ type: "tool_call", ...call, input });
    if (!content.startsWith("browse!") && !/read|login|scroll|screenshot/.test(tool)) {
      tell({
        type: "approval_request",
        ...call,
        input,
        permission: "exec",
        ...(plan ? { reason: "in plan mode this tool asks each time" } : { always: call.name }),
      });
      const allow = await allowed();
      tell({ type: "approval", id: call.id, allow });
      if (!allow) {
        tell({ type: "tool_result", ...call, output: "denied", isError: true });
        continue;
      }
    }
    const { content: output, isError = false } = await clients[server].call(tool, input);
    seen += `\n${output[0].text}`;
    if (process.env.FAKE_TOLD) fs.writeFileSync(process.env.FAKE_TOLD, seen);
    tell({
      type: "tool_result",
      ...call,
      output: output.map((c) =>
        c.type === "image" ? { type: "image", source: { type: "base64", media_type: c.mimeType, data: c.data } } : c,
      ),
      isError,
    });
  }
}
