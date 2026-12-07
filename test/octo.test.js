import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../public/js/graph.js", import.meta.url), "utf8");
const body = src.slice(src.indexOf("function octoPts"), src.indexOf("function renderGraph"));
const octoPts = new Function(body + "\nreturn octoPts;")();

function dirs(pts) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    const flat = Math.abs(dy) < 0.6;
    const upright = Math.abs(dx) < 0.6;
    const diag = Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.6;
    out.push(flat || upright || diag);
  }
  return out;
}

test("octagonal routes use only flat, upright, and 45 degree segments", () => {
  const cases = [
    [0, 40, 160, 40],
    [0, 0, 120, 30],
    [0, 0, 20, 80],
    [200, 40, 40, 120],
    [80, 10, 70, 90],
    [10, 10, 40, 11]
  ];
  cases.forEach((c) => {
    const pts = octoPts(c[0], c[1], c[2], c[3]);
    assert.deepEqual(dirs(pts), dirs(pts).map(() => true), c.join(","));
    const last = pts[pts.length - 1];
    assert.equal(last[0], c[2]);
    assert.equal(last[1], c[3]);
  });
});
