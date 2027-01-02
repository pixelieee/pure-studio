// The app fills in a login that the user has saved: only where and when it may, and nothing that goes to the model gives the
// password back, whatever the page does with it. All logins here are made up, and all pages are of this computer.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { after, test } from "node:test";
import { clientOf, refIn } from "./mcp-client.mjs";
import { app, openShared, project, start } from "./shared.mjs";

openShared({ inspect: true });

const PASSWORD = "Zx9-kolibri&77";
/** What a page may do with it, by the name of its button. */
const LEAKS = {
  显示: "pass.type = 'text'",
  回显: "out.textContent = '你输入了 ' + pass.value",
  拆开: "out.innerHTML = [...pass.value].map((c) => '<b>' + c.replace('&', '&amp;') + '</b>').join('')",
  标题: "document.title = '你好 ' + pass.value; out.textContent = ''",
  地址: "history.replaceState(0, '', '?p=' + encodeURIComponent(pass.value))",
  编码: "out.textContent = btoa(pass.value)",
  问话: "alert('你的密码是 ' + pass.value)",
  问长话: "alert('-'.repeat(290) + pass.value)",
  抄写: "copy.value = pass.value",
  提示: "copy.value = ''; copy.placeholder = pass.value",
  名字: "out.innerHTML = '<button></button>'; out.firstChild.setAttribute('aria-label', pass.value)",
  影子: "out.innerHTML = '<span></span>'; out.firstChild.attachShadow({ mode: 'closed' }).textContent = pass.value",
  选项: "out.innerHTML = '<select aria-label=单><option>一<option></select>'; out.querySelector('option:last-child').textContent = pass.value",
  外站: "document.querySelector('iframe').contentWindow.postMessage(pass.value, '*')",
};
const FORM = `<label>账号 <input id="user"></label><label>密码 <input id="pass" type="password"></label>`;
const SHOWS = `<p id="out" style="font: 24px monospace">空</p><script>onmessage = (e) => out.textContent = e.data</script>`;
const PAGES = {
  "/in": `${FORM}<label>抄 <input id="copy" oninput="this.value = pass.value"></label><p id="out" style="font: 24px monospace"></p>
    ${Object.entries(LEAKS)
      .map(([name, act]) => `<button onclick="${act.replaceAll('"', "&quot;")}">${name}</button>`)
      .join("")}
    <button id="under">盖住</button><iframe src="http://127.0.0.1:PORT/shows" style="border: 6px solid; width: 500px; height: 120px"></iframe>`,
  "/shows": SHOWS,
  "/around": `<iframe src="http://localhost:PORT/form"></iframe><iframe src="http://127.0.0.1:PORT/form"></iframe>
    <iframe sandbox="allow-scripts allow-forms" src="http://localhost:PORT/form"></iframe>`,
  "/form": `${FORM}`,
  "/first": `<label>账号 <input id="user"></label>`,
  "/then": `<label>密码 <input id="pass" type="password"></label>`,
  "/code": `<label>验证码 <input id="code" autocomplete="one-time-code"></label>`,
};
const answer = (q, a) => {
  a.setHeader("content-type", "text/html; charset=utf-8");
  a.end(`<!doctype html><title>页 ${q.url}</title>${(PAGES[q.url.split("?")[0]] ?? q.url).replaceAll("PORT", port)}`);
};
const server = http.createServer(answer);
const next = http.createServer(answer);
for (const one of [server, next]) await new Promise((r) => one.listen(0, "127.0.0.1", r));
const { port } = server.address();
const site = `http://localhost:${port}`;
after(() => {
  for (const one of [server, next]) {
    one.closeAllConnections();
    one.close();
  }
});

/** Whether a text has it, in any way that these pages write it. */
const tells = (text) =>
  [
    text,
    ...(text.match(/(?:%[\da-f]{2}|[^\s%"])+/gi) ?? []).flatMap(unescape),
    ...(text.match(/[\w+/=]{8,}/g) ?? []).map((b) => Buffer.from(b, "base64").toString("latin1")),
  ].some((s) => /kolibri/i.test(s) || /kolibri/i.test(s.replace(/[^a-z]/gi, "")));
const card = ".ask h2";
const QUESTION = "允许填入登录信息吗？";
const save = (name, password = PASSWORD, at = site) =>
  app.run(`window.studio.saveLogin(${JSON.stringify({ site: at, name })}, ${JSON.stringify(password)})`);

/** Begin a task and be its agent. `heard`: every word that has come from the app. */
async function agentOf() {
  await start("my tools");
  await app.see(".end");
  const client = await clientOf(await app.run("[...document.querySelectorAll('.prose code')].at(-1).textContent"));
  const heard = [];
  const call = async (tool, input) => {
    const result = await client.call(tool, input);
    heard.push(...result.content.map((c) => c.text ?? ""));
    return result;
  };
  const use = async (tool, input) => {
    const { content, isError } = await call(tool, input);
    if (isError) throw new Error(content[0].text);
    return content[0].text;
  };
  return { call, use, heard };
}
const trying = (work) =>
  work.then(
    (text) => ({ text }),
    (e) => ({ error: e.message }),
  );
const refsIn = (page) => ({ name: refIn(page, 'textbox "账号"'), password: refIn(page, 'textbox "密码"') });
/** Have the login filled in on a page of the agent's own, and say yes. */
async function signedIn(url = `${site}/in`) {
  const agent = await agentOf();
  const seen = await agent.use("browser_open", { url });
  const tried = trying(agent.use("browser_login", refsIn(seen)));
  await app.see(card, QUESTION);
  await app.click(".ask .once");
  assert.deepEqual(await tried, { text: "Filled in." });
  return { ...agent, seen, page: await app.page(new URL(url).pathname) };
}
/** Whether a part of a picture is painted over: `box` in the pixels of the page. */
const isGrey = (data, { x, y, width, height }) =>
  app.main(`(() => {
    const image = require("electron").nativeImage.createFromBuffer(Buffer.from(${JSON.stringify(data)}, "base64"));
    const { width, height } = image.getSize(), pixels = image.toBitmap(), scale = width / globalThis.wide;
    const all = [];
    for (let fx = 0.05; fx < 1; fx += 0.1) for (let fy = 0.2; fy < 0.9; fy += 0.2) {
      const at = (Math.round((${y} + ${height} * fy) * scale) * width + Math.round((${x} + ${width} * fx) * scale)) * 4;
      all.push([0, 1, 2].every((c) => Math.abs(pixels[at + c] - 0x99) < 12));
    }
    return all.every(Boolean);
  })()`);
const boxOf = (page, what) =>
  page.run(
    `(() => { const r = document.createRange(), e = ${what}; r.selectNodeContents(e); const { x, y, width, height } = (e.matches('input') ? e : r).getBoundingClientRect(); return { x, y, width, height }; })()`,
  );

const folder = () => app.main("require('electron').app.getPath('userData')");
/** It is in no file of the app, of the project or of a conversation, in any letters that a program would write, and in no log. */
async function nowhere() {
  for (const at of [await folder(), project])
    for (const file of fs.readdirSync(at, { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue;
      let bytes;
      try {
        bytes = fs.readFileSync(path.join(file.parentPath, file.name));
      } catch {
        continue; // Chromium holds it
      }
      for (const code of ["utf8", "utf16le"]) assert.equal(bytes.includes(Buffer.from("kolibri", code)), false, file.name);
    }
  assert.equal(tells(app.log()), false);
}

test("the user saves a login in the settings, sees where and as whom, and nobody sees the password again", async () => {
  await app.key(",", 2);
  await app.see("h2", "保存的登录信息");
  await app.click(".setting .plain", "添加");
  await app.see(".sure h2", "添加登录信息");
  const fill = async (name, text) => {
    await app.run(`(() => { const e = document.querySelector('.sure [name=${name}]'); e.focus(); e.select(); })()`);
    await app.call("Input.insertText", { text });
  };
  await fill("site", "http://shop.example");
  await fill("name", "ada@example.com");
  await fill("password", PASSWORD);
  assert.equal(await app.run("document.querySelector('.sure [name=password]').type"), "password");
  await app.click(".sure .main", "保存");
  await app.see(".sure .trouble", "https");
  await fill("site", `localhost:${port}/in`);
  await app.click(".sure .main", "保存");
  await app.gone(".sure");
  await app.see(".setting", `localhost:${port}ada@example.com`);
  await app.see(".setting small", "ada@example.com");
  const told = await app.run("window.studio.savedLogins()");
  assert.deepEqual(told, { can: true, logins: [{ site, name: "ada@example.com" }] });
  assert.equal(tells(await app.run("document.documentElement.outerHTML + JSON.stringify([localStorage, sessionStorage])")), false);
  assert.equal(fs.existsSync(path.join(await folder(), "logins")), true);
  await nowhere();
  await app.click(".setting:has(small) .plain", "移除");
  await app.click(".sure .main", "移除");
  await app.gone(".sure");
  await app.is("window.studio.savedLogins().then((s) => s.logins.length)", 0); // the question closes before it is removed
  await app.key("Escape");
});

test("where nothing encrypts it, nothing is saved, and the settings say so", async () => {
  const store = "require('electron').safeStorage";
  await app.main(`globalThis.can = ${store}.isAsyncEncryptionAvailable; ${store}.isAsyncEncryptionAvailable = async () => false; 0`);
  await app.key(",", 2);
  await app.see(".setting", "这台电脑无法加密保存密码");
  await app.is(
    "[...document.querySelectorAll('.setting')].find(e => e.textContent.includes('这台电脑无法加密保存密码')).querySelector('button').disabled",
    true,
  );
  await assert.rejects(save("ada"), /keeps passwords encrypted/);
  assert.deepEqual(await app.run("window.studio.savedLogins()"), { can: false, logins: [] });
  await app.main(`${store}.isAsyncEncryptionAvailable = globalThis.can; 0`);
  await app.key("Escape");
});

test("it is filled in after a yes, and whatever the page does with it, no word of it comes back", async () => {
  await save("ada");
  await app.run("window.told = []; window.studio.onPage((news) => window.told.push(news)); 0");
  const { use, heard, seen, page, call } = await signedIn();
  assert.deepEqual(await page.run("[user.value, pass.value]"), ["ada", PASSWORD]);
  let now = await use("browser_read");
  assert.match(now, /textbox "账号" \[ref=e\d+\] \[filled in by the app\]/);
  assert.match(now, /textbox "密码" \[ref=e\d+\] \[filled in by the app\]/);
  for (const name of Object.keys(LEAKS)) {
    await use("browser_click", { ref: refIn(seen, `button "${name}"`) });
    now = await use("browser_read");
    if (!["显示", "选项", "影子"].includes(name))
      assert.ok(heard.slice(-2).some((t) => t.includes("[saved password]")) || name === "问长话", name);
    // Not what it is, and not by what is found either.
    for (const find of ["kolibri", "Zx9"]) assert.match(await use("browser_read", { find }), /\(nothing\)/, name);
  }
  // Errors have words of the page too.
  await use("browser_click", { ref: refIn(seen, 'button "抄写"') });
  assert.match(await use("browser_type", { ref: refIn(seen, 'textbox "抄"'), text: "x" }), /holds something else: .*\[saved password\]/);
  await use("browser_click", { ref: refIn(seen, 'button "选项"') });
  now = await use("browser_read");
  await assert.rejects(use("browser_type", { ref: refIn(now, 'combobox "单"'), text: "三" }), /no such option.*\[saved password\]/);
  await page.run(`(() => {
    const over = document.createElement("div"), { x, y, width, height } = under.getBoundingClientRect();
    over.textContent = pass.value;
    over.style = \`position: fixed; left: \${x}px; top: \${y}px; width: \${width}px; height: \${height}px\`;
    document.body.append(over);
  })()`);
  await assert.rejects(use("browser_click", { ref: refIn(seen, 'button "盖住"') }), /lies over it: <div> "\[saved password\]"/);
  // Nor can it be typed over a shown one, so as to have the page tell the difference.
  await assert.rejects(use("browser_type", { ref: refIn(seen, 'textbox "密码"'), text: "x" }), /which you may not type/);
  await call("browser_screenshot");
  assert.deepEqual(heard.filter(tells), []);
  assert.ok(heard.length > 40);
  // The window, where the conversation is, has not been told either, and it is written nowhere.
  assert.equal(tells(await app.run("document.documentElement.outerHTML")), false);
  const told = await app.run("JSON.stringify(window.told)");
  assert.equal(tells(told), false);
  assert.match(told, /"title":"你好 \[saved password\]"/);
  assert.match(told, /\?p=\[saved password\]/);
  await nowhere();
});

test("pictures cover it wherever it stands, also in one that the user takes for a message", async () => {
  await save("ada");
  const { use, call, seen, page } = await signedIn();
  await app.main(`globalThis.wide = ${await page.run("innerWidth")}`);
  const shot = async () => (await call("browser_screenshot")).content[1].data;
  assert.equal(await isGrey(await shot(), await boxOf(page, "pass")), true, "the field, with dots");
  assert.equal(await isGrey(await shot(), await boxOf(page, "document.querySelector('button')")), false, "and not all");
  for (const [name, where] of [
    ["显示", "pass"],
    ["回显", "out"],
    ["拆开", "out"],
    ["编码", "out"],
    ["抄写", "copy"],
    ["提示", "copy"],
    ["名字", null],
    ["影子", "out"],
  ]) {
    await use("browser_click", { ref: refIn(seen, `button "${name}"`) });
    if (where) assert.equal(await isGrey(await shot(), await boxOf(page, where)), true, name);
  }
  await use("browser_click", { ref: refIn(seen, 'button "外站"') });
  const inner = await app.page("/shows");
  const box = await boxOf(inner, "out");
  const frame = await page.run(
    "(() => { const { x, y } = document.querySelector('iframe').getBoundingClientRect(); return { x: x + 6, y: y + 6 }; })()",
  );
  const there = { ...box, x: box.x + frame.x, y: box.y + frame.y };
  assert.equal(await isGrey(await shot(), there), true, "in a frame of another site");
  // The same with the page in sight.
  await app.key("t", 2);
  await app.click(".tab [role=tab]", "页 /in");
  await app.until("the page in sight", async () => (await page.run("document.visibilityState")) === "visible");
  await use("browser_read");
  await app.main(`globalThis.wide = ${await page.run("innerWidth")}`);
  assert.equal(await isGrey(await shot(), await boxOf(page, "pass")), true);
  const id = await app.run("decodeURIComponent(document.querySelector('.tab[data-on] [role=tab]').id).replace('tab-', '')");
  const mine = await app.run(
    `window.studio.picturePage(${JSON.stringify(id)}).then((b) => btoa(Array.from(b, (c) => String.fromCharCode(c)).join('')))`,
  );
  assert.equal(await isGrey(mine, await boxOf(page, "pass")), true);
  assert.equal(await isGrey(mine, await boxOf(page, "document.querySelector('button')")), false);
});

test("only the very site that it was saved for gets it, and no frame of or in another one", async () => {
  await save("ada");
  const { use, heard } = await agentOf();
  const refsAt = (page, nth) => [...page.matchAll(/textbox "(账号|密码)" \[ref=(e\d+)\]/g)].map((m) => m[2]).slice(2 * nth);
  const none = async (page, nth) => {
    const [name, password] = refsAt(page, nth);
    await assert.rejects(use("browser_login", { name, password }), /The app fills in no login here/);
  };
  // Another port or name is another site: the saved one is not offered there, and the user may type one.
  for (const url of [`http://localhost:${next.address().port}/form`, `http://127.0.0.1:${port}/form`]) {
    const [name, password] = refsAt(await use("browser_open", { url }), 0);
    const tried = trying(use("browser_login", { name, password }));
    await app.see(card, `登录 ${new URL(url).host}`);
    assert.equal(await app.run("document.querySelector('.ask').innerText.includes('ada')"), false);
    await app.click(".ask .no");
    assert.match((await tried).error, /The user refused/);
    await app.gone(".ask");
  }
  // A frame of the site itself in one of another, and the other way round.
  await none(await use("browser_open", { url: `http://127.0.0.1:${port}/around` }), 0);
  const around = await use("browser_open", { url: `${site}/around` });
  await none(around, 1);
  await none(around, 2);
  assert.equal(await app.run("document.querySelector('.ask')"), null);
  const [name, password] = [...around.matchAll(/textbox "(账号|密码)" \[ref=(e\d+)\]/g)].map((m) => m[2]);
  const tried = trying(use("browser_login", { name, password }));
  await app.see(card, QUESTION);
  await app.click(".ask .once");
  assert.equal((await tried).text, "Filled in.", "one of the same site is as the page");
  assert.deepEqual(heard.filter(tells), []);
});

test("the user is asked each time, for whom among several, and a no or a page that went on gives nothing", async () => {
  await save("ada");
  await save("bob", "b0b-kolibri-b0b");
  const { use, heard } = await agentOf();
  const seen = await use("browser_open", { url: `${site}/form` });
  const page = await app.page("/form");
  const values = () => page.run("[user.value, pass.value]");
  const login = () => trying(use("browser_login", refsIn(seen)));
  let tried = login();
  await app.see(card, QUESTION);
  await app.see(".ask dd", `localhost:${port}`);
  assert.equal(await app.run("!!document.querySelector('.ask .other-yes')"), false, "there is no yes for good");
  assert.equal(tells(await app.run("document.body.innerText")), false);
  await app.click(".ask .no");
  assert.match((await tried).error, /The user refused/);
  await app.gone(".ask");
  assert.deepEqual(await values(), ["", ""]);
  tried = login();
  await app.click(".ask .option", "bob");
  await app.is("document.querySelector('.ask .option[aria-checked=true]').textContent", "bob");
  await app.click(".ask .once");
  assert.equal((await tried).text, "Filled in.");
  assert.deepEqual(await values(), ["bob", "b0b-kolibri-b0b"]);
  await app.gone(".ask");
  // Again, and the page has become another meanwhile.
  tried = login();
  await app.see(card, QUESTION);
  await page.run("pass.value = ''; pass.type = 'text'");
  await app.click(".ask .once");
  assert.ok((await tried).error);
  assert.deepEqual(await values(), ["ada", ""], "no password where it could be read");
  await app.gone(".ask");
  await page.run("pass.type = 'password'");
  tried = login();
  await app.see(card, QUESTION);
  await page.run(`void (location.href = 'http://127.0.0.1:${port}/form')`);
  const other = await app.page(`127.0.0.1:${port}/form`);
  await app.click(".ask .once");
  assert.ok((await tried).error);
  assert.deepEqual(await other.run("[user.value, pass.value]"), ["", ""]);
  // A field for the one is none for the other.
  const again = await use("browser_open", { url: `${site}/form` });
  await assert.rejects(use("browser_login", { name: refsIn(again).password }), /no field for a name/);
  await assert.rejects(use("browser_login", { password: refsIn(again).name }), /no field for a password/);
  await assert.rejects(use("browser_login", {}), /Give the ref/);
  assert.deepEqual(heard.filter(tells), []);
});

test("in a tab of the user one card asks for both, and lends the tab for this alone", async () => {
  await save("ada");
  await app.run(`window.studio.dropLogin({ site: ${JSON.stringify(site)}, name: "bob" })`);
  const { use } = await agentOf();
  await app.key("t", 2);
  await app.is("document.activeElement.className", "address");
  await app.call("Input.insertText", { text: `${site}/form` });
  await app.key("Enter");
  await app.see(".tab[data-on]", "页 /form");
  const seen = await use("browser_read");
  const tried = trying(use("browser_login", refsIn(seen)));
  await app.see(card, "允许在你打开的标签里填入登录信息吗？");
  await app.main("require('electron').BrowserWindow.getAllWindows()[0].webContents.focus()");
  await app.click(".ask .once");
  assert.deepEqual(await tried, { text: "Filled in." });
  await app.gone(".ask");
  const more = trying(use("browser_scroll", { to: "down" }));
  await app.see(card, "允许在你打开的标签里操作吗？");
  await app.click(".ask .no");
  assert.match((await more).error, /This tab is the user's/);
});

const typing = async (name, text) => {
  await app.run(`document.querySelector('.ask [name=${name}]').focus()`);
  await app.call("Input.insertText", { text });
};

test("where none is saved the user types one into a card, and it goes to the page and to nobody else", async () => {
  for (const name of ["ada", "bob"]) await app.run(`window.studio.dropLogin({ site: ${JSON.stringify(site)}, name: "${name}" })`);
  const { use, heard } = await agentOf();
  const seen = await use("browser_open", { url: `${site}/in` });
  const page = await app.page("/in");
  const login = () => trying(use("browser_login", refsIn(seen)));
  let tried = login();
  await app.see(card, `登录 localhost:${port}`);
  const main = ".ask button[type=submit]";
  assert.equal(await app.run(`document.querySelector('${main}').disabled`), true, "there is nothing to fill in yet");
  await typing("name", "eve");
  await typing("password", PASSWORD);
  assert.equal(await app.run("document.querySelector('.ask [name=password]').type"), "password");
  await app.click(main);
  assert.deepEqual(await tried, { text: "Filled in." });
  await app.gone(".ask");
  assert.deepEqual(await page.run("[user.value, pass.value]"), ["eve", PASSWORD]);
  // What the page does with it is taken out as with a saved one.
  for (const name of ["回显", "拆开", "标题", "编码"]) {
    await use("browser_click", { ref: refIn(seen, `button "${name}"`) });
    await use("browser_read");
  }
  assert.ok(heard.some((t) => t.includes("[saved password]")));
  assert.deepEqual(heard.filter(tells), []);
  assert.equal(tells(await app.run("document.documentElement.outerHTML")), false);
  assert.deepEqual((await app.run("window.studio.savedLogins()")).logins, [], "it is saved only when the user says so");
  await nowhere();
  // By hand: the tab comes to the front, and the agent is told to wait.
  tried = login();
  await app.see(card, "登录");
  await app.click(".ask .plain", "我自己在网页里登录");
  assert.match((await tried).text, /signs in by hand/);
  await app.gone(".ask");
  await app.see(".tab[data-on]", "你好");
});

test("a page that asks for one thing after the other gets each, and what was typed can be saved", async () => {
  const { use, heard } = await agentOf();
  let seen = await use("browser_open", { url: `${site}/first` });
  let tried = trying(use("browser_login", { name: refIn(seen, 'textbox "账号"') }));
  await app.see(card, "登录");
  assert.equal(await app.run("!!document.querySelector('.ask .keep')"), false, "a name alone is not saved");
  await typing("name", "eve");
  await app.key("Enter");
  assert.equal((await tried).text, "Filled in.");
  await app.gone(".ask");
  seen = await use("browser_open", { url: `${site}/then` });
  tried = trying(use("browser_login", { password: refIn(seen, 'textbox "密码"') }));
  await app.see(".ask .creds p", "eve");
  await typing("password", PASSWORD);
  await app.click(".ask .keep");
  await app.click(".ask button[type=submit]");
  assert.equal((await tried).text, "Filled in.");
  await app.gone(".ask");
  assert.deepEqual((await app.run("window.studio.savedLogins()")).logins, [{ site, name: "eve" }]);
  // The next time it is offered, and another may be typed instead.
  seen = await use("browser_open", { url: `${site}/form` });
  tried = trying(use("browser_login", refsIn(seen)));
  await app.see(card, QUESTION);
  await app.click(".ask .another");
  await app.see(".ask .creds");
  await app.click(".ask .no");
  assert.match((await tried).error, /The user refused/);
  await app.gone(".ask");
  // A code is good once: it is typed each time, and not told either.
  seen = await use("browser_open", { url: `${site}/code` });
  const code = refIn(seen, 'textbox "验证码"');
  await assert.rejects(use("browser_type", { ref: code, text: "1" }), /which you may not type/);
  tried = trying(use("browser_login", { code }));
  await app.see(card, "登录");
  await typing("code", "493817");
  await app.click(".ask button[type=submit]");
  assert.equal((await tried).text, "Filled in.");
  assert.equal(await (await app.page("/code")).run("code.value"), "493817");
  assert.equal((await use("browser_read")).includes("493817"), false);
  assert.deepEqual(heard.filter(tells), []);
});
