import { Router } from "express";
import { db, instancesVersion } from "../db.js";
import { etagMatch, setEtag } from "../lib/etag.js";
import { requireUser, requireOwner } from "../auth.js";
import { forClient, assertClean } from "../lib/sanitise.js";
import { prepareBundle } from "../lib/bundle.js";
import { instanceSummary, mergePrepared } from "../lib/corpus.js";

function catalogueDoc(row) {
  let summary = {};
  try { summary = JSON.parse(row.summary || "{}"); }
  catch { summary = {}; }
  const doc = {
    id: row.id,
    ord: row.ord,
    project: row.project || "",
    blind: !!row.blind,
    root: summary.root || "",
    hops: summary.hops ?? null,
    neighbourhood: summary.neighbourhood || null,
    updated: row.updated_at || ""
  };
  if (!row.blind) doc.proposed = Array.isArray(summary.proposed) ? summary.proposed : [];
  return doc;
}

export const instances = Router();

instances.get("/", requireUser, (req, res) => {
  const version = instancesVersion();
  if (etagMatch(req, version)) return res.status(304).end();
  const rows = db.prepare(
    "SELECT id, ord, blind, project, summary, updated_at FROM instances ORDER BY ord ASC"
  ).all();
  const docs = rows.map(catalogueDoc);
  res.set("Cache-Control", "private, no-cache").set("Vary", "Cookie");
  setEtag(res, version);
  res.json({ version, docs });
});

instances.get("/:id", requireUser, (req, res) => {
  const row = db.prepare("SELECT id, body FROM instances WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "not_found" });
  const clean = forClient({ ...JSON.parse(row.body), id: row.id });
  assertClean(clean);
  res.json(clean);
});

instances.put("/", requireOwner, (req, res) => {
  const out = prepareBundle(req.body);
  if (out.error) {
    return res.status(400).json({
      error: out.error,
      expected: out.expected,
      detail: out.detail
    });
  }
  res.json(mergePrepared(db, out.prepared));
});

instances.put("/:id", requireOwner, (req, res) => {
  const body = req.body || {};
  if (!body || typeof body !== "object") return res.status(400).json({ error: "bad_body" });
  const clean = forClient({ ...body, id: req.params.id });
  try {
    assertClean(clean);
  } catch (e) {
    return res.status(400).json({ error: "would_leak", detail: e.message });
  }
  const ord = Number.isFinite(body.ord) ? body.ord : 0;
  const project = typeof clean.project === "string" ? clean.project : "";
  db.prepare(
    `INSERT INTO instances (id, ord, blind, project, summary, body, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET ord = excluded.ord, blind = excluded.blind,
       project = excluded.project, summary = excluded.summary,
       body = excluded.body, updated_at = excluded.updated_at`
  ).run(req.params.id, ord, clean.blind ? 1 : 0, project,
        JSON.stringify(instanceSummary(clean)), JSON.stringify(clean),
        new Date().toISOString());
  res.json({ ok: true });
});

instances.delete("/", requireOwner, (req, res) => {
  if (req.query.confirm !== "empty-the-corpus") {
    return res.status(400).json({ error: "confirm_required", hint: "append ?confirm=empty-the-corpus" });
  }

  const info = db.prepare("DELETE FROM instances").run();
  const orphaned = db.prepare(
    "SELECT COUNT(*) AS n FROM records WHERE instance_id NOT IN (SELECT id FROM instances)"
  ).get().n;
  res.json({ removed: info.changes, recordsKept: orphaned });
});
