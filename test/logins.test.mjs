// The logins that are saved: what the file holds, what is told, and how a password is found in a text, whoever wrote it.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { isFindable, takesOut } from "../src/main/browser/taken-out.ts";
import { Logins } from "../src/main/web/saved-logins.ts";
import { loginSiteOf } from "../src/shared/address.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "logins-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const turned = (b) => Buffer.from(b.map((x) => x ^ 0x5a));
/** Stands in for the system's store. */
const sealer = (can = true) => ({
  can: async () => can,
  seal: async (text) => turned(Buffer.from(text)),
  open: async (sealed) => turned(sealed).toString(),
});

const PASSWORD = 'Ge"h&im\\ 77/ü';
const { from, find } = takesOut([{ name: "ada", password: PASSWORD }]);

test("a password is taken out of a text in every form in which a page or an address has it", () => {
  const b64 = (s) => Buffer.from(s).toString("base64");
  for (const text of [
    PASSWORD,
    JSON.stringify(PASSWORD),
    JSON.stringify(JSON.stringify(PASSWORD)),
    PASSWORD.toUpperCase(),
    encodeURIComponent(PASSWORD),
    encodeURI(PASSWORD),
    new URLSearchParams({ p: PASSWORD }).toString(),
    "Ge&quot;h&amp;im\\ 77/&#252;",
    [...PASSWORD].join(" "),
    [...PASSWORD].join("\u200b"),
    PASSWORD.replace(" ", "   "),
    `${PASSWORD.slice(0, 6)}…`,
    b64(PASSWORD),
    b64(`ada:${PASSWORD}`),
    b64(`{"p":"${PASSWORD}"}`).replaceAll("+", "-").replaceAll("/", "_"),
    b64(`x${PASSWORD}y`),
  ]) {
    const left = from(`a ${text} z`);
    assert.match(left, /\[saved password\]/, text);
    assert.doesNotMatch(left, /Ge|77|im/i, text);
    assert.match(left, /^a .* z$/, text);
  }
  assert.deepEqual(find(`12${PASSWORD}3`), [[2, 2 + PASSWORD.length]]);
  assert.equal(from("Gehen Sie zu 77"), "Gehen Sie zu 77");
});

test("what is taken out leaves a name in quotes one, and a short password is one only where it stands alone", () => {
  for (const password of ['"quoted"', "back\\", '\\"xyz"\\'])
    assert.doesNotThrow(() => JSON.parse(takesOut([{ name: "", password }]).from(JSON.stringify(`see ${password}`))), password);
  assert.equal(takesOut([{ name: "", password: "a1" }]).from("a1 ba1 a12"), "[saved password] ba1 a12");
  assert.equal(takesOut([{ name: "", password: "   " }]).from("a   b"), "a   b");
  const two = takesOut([
    { name: "", password: "hunter" },
    { name: "", password: "hunter2" },
  ]);
  assert.equal(two.from("hunter2 hunter"), "[saved password] [saved password]");
});

test("a login is for a site that comes protected, or for this computer", () => {
  assert.equal(loginSiteOf("example.com/login?x=1"), "https://example.com");
  assert.equal(loginSiteOf("https://a.example.com:8443"), "https://a.example.com:8443");
  assert.equal(loginSiteOf("localhost:3000/a"), "http://localhost:3000");
  for (const none of ["http://example.com", "192.168.1.5", "file:///c:/", "example", ""]) assert.equal(loginSiteOf(none), null, none);
});

test("the file holds nothing that can be read, and nobody is told a password but who fills it in", async () => {
  const file = path.join(dir, "a");
  const logins = new Logins(file, sealer());
  const site = "https://shop.test";
  await Promise.all([logins.save(site, "ada", "old"), logins.save(site, "bob", "b0b-b0b"), logins.save("https://b.test", "ada", "other")]);
  await logins.save(site, "ada", PASSWORD);
  assert.doesNotMatch(fs.readFileSync(file, "latin1"), /shop|ada|Ge/);
  assert.deepEqual(fs.readdirSync(dir), ["a"]);
  const told = await logins.list();
  assert.deepEqual(told.logins.map((l) => `${l.site} ${l.name}`).sort(), ["https://b.test ada", `${site} ada`, `${site} bob`]);
  assert.deepEqual([...new Set(told.logins.flatMap(Object.keys))], ["site", "name"]);
  assert.deepEqual((await logins.namesAt(site)).sort(), ["ada", "bob"]);
  for (const other of ["http://shop.test", "https://shop.test:444", "https://a.shop.test", "null", ""])
    assert.deepEqual(await logins.namesAt(other), []);
  assert.equal(await logins.take("https://b.test", "bob"), null);
  assert.equal(logins.hides.from("b0b-b0b"), "b0b-b0b", "one that was never filled in can be in no page");
  assert.equal((await logins.take(site, "ada")).password, PASSWORD);
  assert.equal(logins.hides.from(PASSWORD), "[saved password]");
  // One that is gone may still be in a page.
  await logins.save(site, "ada", "newer-one");
  assert.equal(logins.hides.from(PASSWORD), "[saved password]");
  await logins.take(site, "ada");
  const later = new Logins(file, sealer());
  await later.load();
  assert.equal(later.hides.from("newer-one b0b-b0b"), "[saved password] b0b-b0b", "after a start too");
  await later.drop(site, "ada");
  assert.deepEqual(await later.namesAt(site), ["bob"]);
});

test("nothing is saved where nothing encrypts it, and a file that can't be read is kept", async () => {
  const file = path.join(dir, "b");
  const none = new Logins(file, sealer(false));
  await assert.rejects(none.save("https://shop.test", "ada", PASSWORD), (e) => !e.message.includes("Ge"));
  assert.ok(!fs.existsSync(file) && !fs.existsSync(`${file}.new`));
  assert.deepEqual(await none.list(), { can: false, logins: [] });
  fs.writeFileSync(file, "damaged");
  const logins = new Logins(file, sealer());
  assert.deepEqual((await logins.list()).logins, []);
  await logins.save("https://shop.test", "ada", PASSWORD);
  assert.equal(fs.readFileSync(`${file}.old`, "utf8"), "damaged");
  for (const [site, name, password] of [
    ["http://shop.test", "a", "b"],
    ["https://shop.test/x", "a", "b"],
    ["https://shop.test", "", "b"],
    ["https://shop.test", "a", " "],
  ])
    await assert.rejects(logins.save(site, name, password), /expected/);
});

test("no password makes a pattern that is none, or one that takes long", () => {
  const odd = [
    "(((((",
    "[a-c",
    "a{1,",
    "$^.*+?|/-",
    "\ud800abc",
    "😀😀😀😀",
    "%41%41",
    "ＡＢＣＤ",
    "a".repeat(1000),
    `v${"\\ ".repeat(400)}wxyz`,
  ];
  for (const password of odd) {
    const { from } = takesOut([{ name: "n", password }]);
    assert.equal(from(`<${password}>`), "<[saved password]>", password.slice(0, 20));
  }
  const began = performance.now();
  takesOut(odd.map((password) => ({ name: "n", password }))).from(`${"\\ a".repeat(5000)}${"a".repeat(14_000)}`);
  assert.ok(performance.now() - began < 5000);
  assert.equal(isFindable(" \\ "), false);
  assert.equal(takesOut([{ name: "n", password: "Abcd" }]).from("ＡＢＣＤ 𝐀𝐛𝐜𝐝"), "[saved password] [saved password]");
  assert.equal(takesOut([{ name: "n", password: "Müller" }]).from("Mu\u0308ller"), "[saved password]");
  assert.equal(takesOut([{ name: "n", password: "a%b c" }]).from(encodeURIComponent(encodeURIComponent("a%b c"))), "[saved password]");
});
