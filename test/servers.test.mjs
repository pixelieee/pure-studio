import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fromLinux, fromMac, fromWindows, Names, pagesOf } from "../src/main/web/local-servers.ts";
import { Visits } from "../src/main/web/visits.ts";
import { offersOf } from "../src/ui/pane/web-offers.ts";
import { clean } from "./clean.mjs";

const urls = (all) => pagesOf(all).map((s) => `${s.url} ${s.program}`);

test("the servers are read from what Windows says, whatever its language, and a program is named once", async () => {
  const ports = `
Aktive Verbindungen

  Proto  Lokale Adresse         Remoteadresse          Status           PID
  TCP    0.0.0.0:135            0.0.0.0:0              ABHÖREN         1200
  TCP    0.0.0.0:8000           0.0.0.0:0              ABHÖREN         41
  TCP    127.0.0.1:3000         0.0.0.0:0              ABHÖREN         40
  TCP    127.0.0.1:3000         127.0.0.1:50100        HERGESTELLT     40
  TCP    127.0.0.1:4100         127.0.0.1:50101        HERGESTELLT     40
  TCP    192.168.0.4:4200       0.0.0.0:0              ABHÖREN         40
  TCP    127.0.0.1:9229         0.0.0.0:0              ABHÖREN         40
  TCP    127.0.0.1:50200        0.0.0.0:0              ABHÖREN         40
  TCP    127.0.0.1:5040         0.0.0.0:0              ABHÖREN         42
  TCP    [::1]:5173             [::]:0                 ABHÖREN         40
  TCP    [::]:8000              [::]:0                 ABHÖREN         41
  UDP    0.0.0.0:6000           *:*                                    40
`.replaceAll("\n", "\r\n");
  const running = new Map([
    [40, "node"],
    [41, "python"],
    [42, "Chat App"],
  ]);
  const asked = [];
  const names = new Names(async (pids) => {
    asked.push(pids);
    return new Map(pids.filter((p) => running.has(p)).map((p) => [p, running.get(p)]));
  });
  const now = async (text = ports) => urls(await names.of(fromWindows(text)));
  const all = ["http://localhost:3000/ node", "http://localhost:5173/ node", "http://localhost:8000/ python"];
  assert.deepEqual(await now(), all);
  assert.deepEqual(await now(), all);
  assert.deepEqual(asked.splice(0), [[41, 40, 42]], "those that may have a page, and not again");
  // A server that is new, first too young to have a name.
  const more = `${ports}  TCP    127.0.0.1:6100         0.0.0.0:0              ABHÖREN         43\r\n`;
  assert.deepEqual(await now(more), all);
  running.set(43, "bun");
  assert.deepEqual(await now(more), [...all.slice(0, 2), "http://localhost:6100/ bun", all[2]]);
  // The number of one that has ended goes to another program.
  assert.deepEqual(await now(""), []);
  running.set(40, "Mail");
  assert.deepEqual(await now(), [all[2]]);
  assert.deepEqual(asked, [[43], [43], [41, 40, 42]]);
});

test("and from what Linux and a Mac say", () => {
  const linux = `LISTEN 0      511          127.0.0.1:3000      0.0.0.0:*    users:(("node",pid=7,fd=21))
LISTEN 0      4096   127.0.0.53%lo:53        0.0.0.0:*
LISTEN 0      511                *:8080            *:*    users:(("python3",pid=8,fd=3),("python3",pid=9,fd=3))
LISTEN 0      511            [::1]:5173         [::]:*    users:(("MainThread",pid=7,fd=22))
`;
  assert.deepEqual(urls(fromLinux(linux)), [
    "http://localhost:3000/ node",
    "http://localhost:5173/ node",
    "http://localhost:8080/ python3",
  ]);
  const mac = "p1\ncrapportd\nf8\nn*:7000\np40\ncnode\nf21\nn[::1]:5173\nf22\nn127.0.0.1:3000\np41\ncPython\nf3\nn*:8000\n";
  assert.deepEqual(urls(fromMac(mac)), ["http://localhost:3000/ node", "http://localhost:5173/ node", "http://localhost:8000/ python"]);
});

test("the addresses opened last are kept, each once, and forgotten", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "visits-"));
  t.after(() => clean(dir));
  const file = path.join(dir, "visits.json");
  const visits = new Visits(file);
  assert.deepEqual(visits.list(), []);
  visits.add("http://localhost:1/");
  visits.name("http://localhost:1/", "One");
  visits.add("https://b.example/");
  visits.name("https://never.example/", "Never");
  visits.add("http://localhost:1/");
  const both = [
    { url: "http://localhost:1/", title: "One" },
    { url: "https://b.example/", title: "" },
  ];
  assert.deepEqual(new Visits(file).list(), both);
  for (let i = 0; i < 60; i++) visits.add(`https://a.example/${i}`);
  assert.equal(new Visits(file).list().length, 50);
  visits.clear();
  assert.deepEqual([visits.list(), fs.existsSync(file)], [[], false]);
  fs.writeFileSync(file, '[{"url":"javascript:1","title":""},null,{"url":"https://a.example/","title":"A","x":1}]');
  assert.deepEqual(new Visits(file).list(), [{ url: "https://a.example/", title: "A" }]);
  fs.writeFileSync(file, "{");
  assert.deepEqual(new Visits(file).list(), []);
});

test("a server that was opened before goes by its title, and stands there once", () => {
  const servers = [
    { url: "http://localhost:3000/", program: "node" },
    { url: "http://localhost:8000/", program: "python" },
  ];
  const visits = [
    { url: "http://localhost:3000/", title: "Shop" },
    { url: "http://localhost:3000/cart", title: "Cart" },
    { url: "https://docs.example/", title: "" },
  ];
  const rows = (written) => offersOf(servers, visits, written).map((o) => o.rows.map((r) => `${r.name}|${r.about}`));
  assert.deepEqual(rows(""), [["Shop|localhost:3000", "Cart|localhost:3000/cart", "docs.example|"], ["localhost:8000|python"]]);
  assert.deepEqual(rows("CART"), [["Cart|localhost:3000/cart"]]);
  assert.deepEqual(rows("nothing"), []);
  // Out of sight among the last ones, but it runs.
  visits.unshift(...[1, 2, 3, 4, 5].map((n) => ({ url: `https://a.example/${n}`, title: "" })));
  assert.deepEqual(rows("")[1], ["Shop|localhost:3000", "localhost:8000|python"]);
});
