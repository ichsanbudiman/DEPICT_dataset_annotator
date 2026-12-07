import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../public/js/highlight.js", import.meta.url), "utf8");
const javaTokens = new Function(src + "\nreturn javaTokens;")();

function kinds(line, state) {
  const res = javaTokens(line, state || "");
  return { cls: res.tokens.filter(t => t.cls).map(t => t.cls + ":" + t.text), state: res.state };
}

test("java source is split into keyword, type, method, string, and comment", () => {
  const line = kinds('public List<String> load(int n) { return "ok"; } // done');
  assert.deepEqual(line.cls, [
    "kw:public", "type:List", "type:String", "fn:load", "kw:int", "var:n",
    "kw:return", "str:\"ok\"", "com:// done"
  ]);
  assert.equal(line.state, "");
});

test("a block comment keeps its colour on the next line", () => {
  const open = kinds("int x; /* start");
  assert.equal(open.state, "block");
  assert.deepEqual(open.cls, ["kw:int", "var:x", "com:/* start"]);
  const rest = kinds(" still */ store", open.state);
  assert.equal(rest.state, "");
  assert.deepEqual(rest.cls, ["com: still */", "var:store"]);
});

test("numbers and annotations are their own colour", () => {
  assert.deepEqual(kinds("@Override void run() { return 12; }").cls, [
    "ann:@Override", "kw:void", "fn:run", "kw:return", "num:12"
  ]);
});
