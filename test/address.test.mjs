import assert from "node:assert/strict";
import { test } from "node:test";
import { failureOf, keyOf } from "../src/main/web/page-names.ts";
import { addressOf, faultOf, isLocal, isSurely, isWeb, shortOf } from "../src/shared/address.ts";
import { addressesIn } from "../src/ui/pane/links.ts";
import { meantBy } from "../src/ui/pane/web-offers.ts";

test("what is typed becomes an address: this computer without a certificate, the web with one", () => {
  for (const [typed, address] of [
    ["localhost:3000", "http://localhost:3000/"],
    [":3000/a?b=1#c", "http://localhost:3000/a?b=1#c"],
    [" localhost ", "http://localhost/"],
    ["127.0.0.1:8080/x", "http://127.0.0.1:8080/x"],
    ["[::1]:5173", "http://[::1]:5173/"],
    ["0.0.0.0:8000", "http://localhost:8000/"],
    ["app.localhost:3000", "http://app.localhost:3000/"],
    ["192.168.1.4:80", "http://192.168.1.4/"],
    ["example.com", "https://example.com/"],
    ["example.com:8443/a", "https://example.com:8443/a"],
    ["HTTP://Example.com", "http://example.com/"],
    ["https://bank.example@evil.example/x", "https://evil.example/x"],
  ])
    assert.equal(addressOf(typed), address, typed);
});

test("what is no address of the web is none, whatever it looks like", () => {
  for (const typed of [
    ...["", "hello", "two words.com", "file:///c:/windows", "file:1", "javascript:alert(1)", "javascript:1", "data:text/html,x"],
    ...["chrome://gpu", "vscode://file/x", "about:blank", "https://", "http://a b", "localhost:99999", "user@example.com", "//example.com"],
    ...["45871", "3000/a", "1.2", "10.0.1:80"],
  ])
    assert.equal(addressOf(typed), null, typed);
  for (const address of ["file:///c:/x", "javascript:1", "blob:http://a.b/1", "", "x"]) assert.equal(isWeb(address), false, address);
});

test("what is wrong with an address is told", () => {
  for (const [typed, fault] of [
    ["two words", "space"],
    ["http://a b", "space"],
    ["file:///c:/windows", "scheme"],
    ["javascript:alert(1)", "scheme"],
    ["about:blank", "scheme"],
    ["localhost:99999", "port"],
    ["http://localhost:99999/a", "port"],
    [":99999", "port"],
    ["99999", "port"],
    ["hello", "short"],
    ["https://", "short"],
    ["不是地址", "short"],
    ["user@example.com", "short"],
  ])
    assert.equal(faultOf(typed), fault, typed);
});

test("Enter leads to the address, else to the first offer; a number is a port of this computer", () => {
  const rows = ["http://localhost:13000/", "http://localhost:3000/"].map((url) => ({ url, name: "", about: "" }));
  for (const [typed, offers, address] of [
    ["example.com", rows, "https://example.com/"],
    ["shop", rows, "http://localhost:13000/"],
    ["130", rows, "http://localhost:13000/"],
    ["3000", rows, "http://localhost:3000/"],
    ["45871", [], "http://localhost:45871/"],
    ["99999", [], null],
    ["shop", [], null],
    [" ", rows, null],
  ])
    assert.equal(meantBy(typed, offers), address, typed);
});

test("only this computer is local, and only what can be no file is an address in the search", () => {
  for (const yes of ["http://localhost:1/", "https://a.localhost/", "http://127.0.0.1/", "http://[::1]:3/"]) assert.ok(isLocal(yes), yes);
  for (const no of ["http://localhost.example.com/", "http://example.com/localhost", "http://localhost@example.com/", "file://localhost/x"])
    assert.ok(!isLocal(no), no);
  for (const yes of [":3000", "localhost", "localhost:3000/a", "https://example.com"]) assert.ok(isSurely(yes), yes);
  for (const no of ["index.html", "localhost.ts", "src/a.ts", "http"]) assert.ok(!isSurely(no), no);
});

test("an address is read without what goes without saying, but an unprotected page of the web says so", () => {
  assert.equal(shortOf("http://localhost:3000/"), "localhost:3000");
  assert.equal(shortOf("https://example.com/a/"), "example.com/a/");
  assert.equal(shortOf("http://example.com/"), "http://example.com");
  assert.equal(shortOf(""), "");
});

test("an address is read in letters, but nothing in it that could mislead", () => {
  assert.equal(shortOf("http://localhost:3000/#/note/双链笔记"), "localhost:3000/#/note/双链笔记");
  for (const kept of ["a%20b", "a%2Fb%3F", "%E2%80%AEtxt", "%E3%85%A4", "%E7%AC", "%EF%BC%8F"])
    assert.equal(shortOf(`https://example.com/${kept}`), `example.com/${kept}`);
});

test("addresses in a terminal end where the sentence goes on", () => {
  const found = (text) => addressesIn(text).map((a) => a.text);
  assert.deepEqual(found("  Local:   http://localhost:5173/  ready"), ["http://localhost:5173/"]);
  assert.deepEqual(found("Serving on localhost:8000, see (https://a.dev/x?y=1)."), ["localhost:8000", "https://a.dev/x?y=1"]);
  assert.deepEqual(found("file:///c:/x mylocalhost:1 localhost:x"), []);
  assert.equal(addressesIn("在 http://localhost:1/a 上")[0].at, 2);
});

test("keys and failures go by the window's names for them", () => {
  const key = (key, more = {}) => keyOf({ key, code: "", control: false, meta: false, alt: false, shift: false, ...more });
  assert.equal(key("Tab", { control: true, shift: true }), "Ctrl+Shift+Tab");
  assert.equal(key("w", { control: true }), "Ctrl+W");
  assert.equal(key("Dead", { code: "Backquote", control: true }), "Ctrl+`");
  assert.equal(key("ArrowLeft", { alt: true }), "Alt+←");
  assert.equal(failureOf(-3), undefined);
  assert.equal(failureOf(-102), "refused");
  assert.equal(failureOf(-202), "unsafe");
  assert.equal(failureOf(-999), "other");
});
