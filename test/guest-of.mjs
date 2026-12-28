// A conversation with the agent of another maker, seen as the window sees it.
import path from "node:path";
import { GuestAgent } from "../src/main/guests/guest.ts";
import { Kept } from "../src/main/guests/kept.ts";

/** What the tests were started with, without anybody's keys. */
export const outer = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/KEY|TOKEN|SECRET|BASE_URL|^PURE_/i.test(k)));

/** One process of it, at work in `home`. `heard` has its lines; `until` waits for one of them; `end` for why it ended. */
export function guestOf(who, home) {
  const heard = [];
  const waits = new Set();
  const look = () => {
    for (const w of [...waits])
      if (heard.some(w.fits)) {
        waits.delete(w);
        w.done(heard.find(w.fits));
      }
  };
  let ended;
  const end = new Promise((resolve) => {
    ended = resolve;
  });
  const agent = new GuestAgent(
    who,
    home,
    "1.0.0",
    new Kept(path.join(home, "guests.json")),
    (line) => {
      heard.push(line);
      look();
    },
    (why) => ended(why),
  );
  const until = (fits) =>
    new Promise((done) => {
      waits.add({ fits, done });
      look();
    });
  const events = (type) => heard.flatMap((l) => (l.kind === "event" && (!type || l.event.type === type) ? [l.event] : []));
  const event = async (type, more = () => true) => (await until((l) => l.kind === "event" && l.event.type === type && more(l.event))).event;
  const said = () =>
    events("text")
      .map((e) => e.delta)
      .join("");
  return { agent, heard, until, events, event, said, end };
}

export const prompt = (g, content, more = {}) => g.agent.send({ type: "prompt", content, ...more });
