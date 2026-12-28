// Calls the tools of the app as an agent does, by the file of its `--mcp-config`.
import fs from "node:fs";

/** One client. `say` sends a message and gives the answer; `use` runs a tool and gives its text, or throws what it says. `server`: not the first. */
export async function clientOf(file, server) {
  const { mcpServers } = JSON.parse(fs.readFileSync(file, "utf8"));
  const { url, headers } = server ? mcpServers[server] : Object.values(mcpServers)[0];
  let session = {};
  let id = 0;
  const say = async (method, params, more = {}) =>
    fetch(url, {
      method: "POST",
      headers: { ...headers, ...session, "content-type": "application/json", accept: "application/json, text/event-stream", ...more },
      body: JSON.stringify({ jsonrpc: "2.0", ...(!method.startsWith("notifications/") && { id: ++id }), method, params }),
    });
  const hello = { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } };
  const began = await say("initialize", hello);
  session = { "mcp-session-id": began.headers.get("mcp-session-id") };
  await say("notifications/initialized", {});
  /** The whole result of a tool. */
  const call = async (name, input = {}) => (await (await say("tools/call", { name, arguments: input })).json()).result;
  const use = async (name, input) => {
    const { content, isError } = await call(name, input);
    if (isError) throw new Error(content[0].text);
    return content[0].text;
  };
  return { url, headers, say, call, use, began: await began.json() };
}

/** The ref in a result of what is called so, such as `button "Save"`. */
export const refIn = (text, what) => {
  const line = text.split("\n").find((l) => l.includes(`${what} [ref=`));
  if (!line) throw new Error(`no ${what} in:\n${text}`);
  return /\[ref=(e\d+)\]/.exec(line)[1];
};
