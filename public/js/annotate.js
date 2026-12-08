function appendSubmitChrome(v, inst) {
  v.querySelectorAll(".subrow, .confirmbox").forEach(n => n.remove());
  const labels = labelsFor(inst.id);
  const all = PATTERNS.every(([n]) => labels[n]);
  if (pendingSubmit === inst.id && !all) pendingSubmit = null;

  if (pendingSubmit === inst.id && all) {
    const box = el("div", "confirmbox");
    box.append(el("div", "cb-h", "Submit this judgment?"));
    const list = el("div", "cb-list");
    PATTERNS.forEach(([n]) => {
      const r = el("div", "cb-row");
      r.append(el("span", "cb-n", n));
      r.append(el("b", "cb-v v-" + labels[n], labels[n]));
      list.append(r);
    });
    box.append(list);
    box.append(el("p", "cb-note",
      "Once submitted you cannot change these answers or the note. Only the "
      + "study owner can unlock it."));
    const row = el("div", "subrow");
    const yes = el("button", "btn primary", "Yes, submit");
    yes.addEventListener("click", () => {
      pendingSubmit = null;
      submitJudgment(inst.id);
    });
    const no = el("button", "btn", "Cancel");
    no.addEventListener("click", () => { pendingSubmit = null; appendSubmitChrome(v, inst); });
    row.append(yes, no);
    box.append(row);
    v.append(box);
  } else {
    const sub = el("div", "subrow");
    const draft = el("button", "btn", "Save draft");
    draft.disabled = canWrite === false;
    draft.addEventListener("click", () => saveDraft(inst.id));
    const btn = el("button", "btn primary", "Submit judgment");
    btn.disabled = canWrite === false || !all;
    btn.addEventListener("click", () => { pendingSubmit = inst.id; appendSubmitChrome(v, inst); });
    sub.append(draft, btn);
    sub.append(el("span", "status", all
      ? "Save a draft to come back, or submit to lock these five answers."
      : "Save a draft with whatever you have decided. Submit needs all five, and it locks them."));
    v.append(sub);
  }
}

let detailLoading = null;
function releaseOtherGraphs(id) {
  instances.forEach(inst => {
    if (inst.id === id || !inst.graph) return;
    delete inst.graph;
    delete inst.files;
    delete inst._detailLoaded;
  });
}
function ensureInstance(id) {
  if (!window.DESK_ADMIN || !window.DESK_ADMIN.loadInstance) return;
  if (detailLoading === id) return;
  releaseOtherGraphs(id);
  detailLoading = id;
  window.DESK_ADMIN.loadInstance(id).then(doc => {
    const i = instances.findIndex(x => x.id === id);
    if (i < 0 || !doc) return;
    const prev = instances[i];
    instances[i] = Object.assign({}, prev, doc, {
      ord: prev.ord,
      updated: prev.updated,
      blind: prev.blind
    });
    instances[i]._detailLoaded = true;
    delete instances[i]._detailError;
    if ((instances[cursor] || {}).id === id) render();
  }).catch(() => {
    const i = instances.findIndex(x => x.id === id);
    if (i >= 0) instances[i]._detailError = true;
    if ((instances[cursor] || {}).id === id) render();
  }).finally(() => {
    if (detailLoading === id) detailLoading = null;
  });
}

function renderSubject() {
  const host = $("subject");
  const inst = current();
  host.textContent = "";
  if (inst && !inst.graph && !inst._detailLoaded && !inst._detailError) ensureInstance(inst.id);
  if (!inst) {
    const e = el("div", "empty");
    e.append(el("h3", null, "Nothing to annotate yet"));
    const p = el("p", "prose", "Load a corpus bundle from the Corpus tab and the first instance opens here, with the five decisions beside the graph and the source beneath it.");
    p.style.margin = "0 auto"; e.append(p); host.append(e);
    return;
  }
  const rec = recordFor(inst.id);

  const h = el("div", "subject-h");
  h.append(el("h2", null, inst.root || inst.id));
  if (inst.project) h.append(el("span", "proj", inst.project));
  const cut = [];
  if (inst.hops != null && inst.hops !== "") {
    const n = Number(inst.hops);
    cut.push(Number.isFinite(n) ? (n === 1 ? "1 hop" : n + " hops") : String(inst.hops));
  }
  if (inst.neighbourhood) cut.push(String(inst.neighbourhood));
  if (cut.length) h.append(el("span", "chip", cut.join(" · ")));
  const sp = el("div"); sp.style.flex = "1 1 auto"; h.append(sp);
  if (rec.submitted) h.append(el("span", "chip done", "Submitted"));
  else if (mine.has(inst.id)) h.append(el("span", "chip draft", "Draft"));
  if (inst.sample) h.append(el("span", "chip sample", "Example"));
  if (inst.blind) h.append(el("span", "chip warn", "Blind — no proposals"));
  else if (Array.isArray(inst.proposed) && inst.proposed.length)
    h.append(el("span", "chip", "Rules propose: " + inst.proposed.join(", ")));
  host.append(h);

  const G = normalizeGraph(inst);

  if (adjudicating && adjudicating.instance === inst.id) {
    const pat = adjudicating.pattern;
    if (adjSeek && G) {
      const ev = evidenceFor(G, pat);
      if (ev) { selected = ev.node; hotEdge = ev.edge; }
      adjSeek = false;
    }
    const verdicts = currentRows().filter(r => r.instance === inst.id && isEvidence(r))
      .map(r => (r.labels || {})[pat]).filter(Boolean);
    const cur = ((finalsNow().get(inst.id) || {}).labels || {})[pat] || null;

    const bar = el("div", "adjbar");
    const txt = el("div", "adjtxt");
    txt.append(el("b", null, "Adjudicating " + pat));
    txt.append(document.createTextNode(
      verdicts.length ? " · judges said " + verdicts.join(" vs ") : " · no verdicts"));
    txt.append(el("span", "adjhint", "Opened on the relation this pattern turns on. Everything else is one click away."));
    bar.append(txt);

    const seg = el("div", "seg");
    [["yes", "Yes"], ["no", "No"]].forEach(([val, label]) => {
      const bt = el("button", null, label);
      bt.dataset.v = val;
      bt.setAttribute("aria-pressed", cur === val ? "true" : "false");
      bt.disabled = !isOwner;
      bt.addEventListener("click", () => saveFinal(inst.id, pat, cur === val ? null : val));
      seg.append(bt);
    });
    bar.append(seg);

    const back = el("button", "btn", "Back to review");
    back.addEventListener("click", () => {
      adjudicating = null; $("tab-rev").click(); render(); window.scrollTo(0, 0);
    });
    bar.append(back);
    host.append(bar);
  }

  if (!G && !inst._detailLoaded) {
    const split = el("div", "split");
    const sl = el("div", "split-l"), sr = el("div", "split-r");
    split.append(sl, sr);
    host.append(split);
    const e = el("div", "empty");
    e.append(el("p", null, inst._detailError
      ? "Could not load this graph."
      : "Loading the graph\u2026"));
    sl.append(e);
  } else if (G) {
    const rootNode = G.nodes.find(n => n.root) || G.nodes[0];
    if (!selected || !G.byId.has(selected)) { selected = rootNode.id; hotEdge = -1; }
    const sub = (keep) => {
      const ns = G.nodes.filter(n => keep.has(n.id));
      return { nodes: ns, byId: new Map(ns.map(n => [n.id, n])),
               edges: G.edges.filter(e => keep.has(e.from) && keep.has(e.to) && edgeShown(e)),
               files: G.files };
    };

    const edgeShown = (e) => !prunedGraph || e.inModel !== false || e.from === selected || e.to === selected;

    const keep = new Set([rootNode.id, selected]);
    G.nodes.forEach(n => {
      if (n.scaffold || (prunedGraph && !n.inModel)) return;
      keep.add(n.id);
    });
    let GV = sub(keep);

    if (focus && selected) {
      const near = new Set([selected, rootNode.id]);
      GV.edges.forEach(e => {
        if (e.from === selected) near.add(e.to);
        if (e.to === selected) near.add(e.from);
      });
      GV = sub(new Set(Array.from(near).filter(id => keep.has(id))));
    }
    const split = el("div", "split");
    const sl = el("div", "split-l"), sr = el("div", "split-r");
    split.append(sl, sr);
    host.append(split);
    var code = el("div", "code-pane");

    const gw = renderGraph(GV, inst, selected, hotEdge);
    if (gw) sl.append(gw);

    const key = el("div", "gkey");
    key.append(el("span", "gkey-hint", "Click a node to read its code, click a relation to name it on the graph."));
    const meta = el("div", "gkey-meta");

    const outN = G.nodes.filter(n => !n.inModel).length;
    if (outN > 0) {
      const s = el("span");
      s.append(el("b", null, "Dashed"), document.createTextNode(" removed by pruning"));
      meta.append(s);
    }
    [["Pill", "field"], ["Rounded", "method"], ["Square", "type"]].forEach(([shape, what]) => {
      const b = el("span");
      b.append(el("b", null, shape), document.createTextNode(" " + what));
      meta.append(b);
    });

    const togs = el("div", "togs");
    const hidden = GV.nodes.length;
    const mk2 = (id, on, label, set) => {
      const fl = el("label", "toggle");
      const cb = el("input"); cb.type = "checkbox"; cb.id = id; cb.checked = on;
      cb.addEventListener("change", () => { set(cb.checked); render(); });
      fl.append(cb, document.createTextNode(label));
      togs.append(fl);
    };
    mk2("focus", focus, focus ? "Focus · " + hidden + " shown" : "Focus",
        v => { focus = v; });
    mk2("octo", octagonal, "Octagonal lines", v => { octagonal = v; });
    if (outN > 0) mk2("pruned", prunedGraph, "Pruned graph", v => { prunedGraph = v; });
    meta.append(togs);
    key.append(meta);
    sl.append(key);

    const node = G.byId.get(selected) || rootNode;
    const inc = G.edges.map((e, i) => Object.assign({ _i: e._i != null ? e._i : i }, e))
      .filter(e => (e.from === node.id || e.to === node.id) && edgeShown(e));
    const ownRel = (e) => e.rels.every(r =>
      r === "has_method" || r === "has_field" || r === "has_constructor");
    const members = node.kind === "type"
      ? inc.filter(e => e.from === node.id &&
          e.rels.some(r => r === "has_method" || r === "has_field" || r === "has_constructor"))
        .map(e => G.byId.get(e.to)).filter(Boolean)
      : [];

    const ch = el("div", "code-h");
    ch.append(el("span", "nm", node.label));
    ch.append(el("span", "kind", node.kind || "type"));
    if (node.hop !== null) ch.append(el("span", "kind", "hop " + node.hop));
    if (node.bidi) ch.append(el("span", "chip", "bidirectional call"));
    if (node.inModel === false) ch.append(el("span", "chip warn", "pruned"));
    if (node.scaffold) ch.append(el("span", "chip", "declared only"));
    const sp2 = el("div"); sp2.style.flex = "1 1 auto"; ch.append(sp2);
    const hasAttrs = (node.facts && Object.keys(node.facts).some(k => factText(node.facts[k])))
      || members.length > 0;
    if (hasAttrs) {
      const al = el("label", "toggle");
      const ac = el("input");
      ac.type = "checkbox";
      ac.checked = showNodeAttrs;
      ac.addEventListener("change", () => { showNodeAttrs = ac.checked; render(); });
      al.append(ac, document.createTextNode("Attributes"));
      ch.append(al);
    }
    if (node.file && G.files && G.files[node.file] && node.lines) {
      const fl = el("label", "toggle");
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = fullSource;
      cb.addEventListener("change", () => { fullSource = cb.checked; render(); });
      fl.append(cb, document.createTextNode("Full file"));
      ch.append(fl);
    }
    ch.append(el("span", "qname", node.qname));
    code.append(ch);

    if (node.file) {
      const ph = el("div", "facts");
      ph.append(el("span", "path", node.file + (node.lines ? ":" + node.lines[0] + "\u2013" + node.lines[1] : "")));
      code.append(ph);
    }

    if (node.facts && showNodeAttrs) {
      const fs = el("div", "facts");
      Object.keys(node.facts).forEach(k => {
        const txt = factText(node.facts[k]);
        if (!txt) return;
        const f = el("span", "fact");
        f.append(document.createTextNode(k.replace(/_/g, " ") + " "));
        f.append(el("b", null, txt));
        fs.append(f);
      });
      if (fs.childNodes.length) code.append(fs);
    }

    const chips = node.kind === "type" ? inc.filter(e => !ownRel(e)) : inc;

    if (chips.length) {
      const rs = el("div", "rels");
      chips.forEach(e => {
        const other = e.from === node.id ? e.to : e.from;
        const on = e._i === hotEdge;
        const b = el("button", "rel" + (on ? " on" : ""));
        const dir = e.from === e.to ? "\u21ba " : (e.from === node.id ? "" : "\u2190 ");
        b.append(document.createTextNode(dir + e.rels.join(" + ") + " "));
        b.append(el("i", null, (G.byId.get(other) || {}).label || other));
        if (e.facts) {
          const extra = Object.keys(e.facts)
            .filter(k => k !== "via_kind" && e.facts[k] !== null && e.facts[k] !== "")
            .map(k => k === "via" ? "via " + e.facts[k]
                    : k === "count" ? "\u00d7" + e.facts[k]
                    : k.replace(/_/g, " ") + " " + factText(e.facts[k]));
          if (extra.length) b.append(el("i", null, " \u00b7 " + extra.join(" \u00b7 ")));
        }
        b.addEventListener("click", () => { hotEdge = on ? -1 : e._i; render(); });
        rs.append(b);
      });
      code.append(rs);
    }

    if (showNodeAttrs && members.length) {
      const ms = el("div", "members");
      members.sort((a, b) => (a.scaffold ? 1 : 0) - (b.scaffold ? 1 : 0));
      members.forEach(k => {
          const b = el("button", "member" + (k.scaffold ? " quiet" : ""));
          b.append(el("span", "mk", k.kind));
          b.append(el("span", "ms", (k.facts && k.facts.signature) || k.label));
          const ret = k.facts && (k.facts.return_type || k.facts.datatype);
          if (ret) b.append(el("span", "mr", String(ret)));
          if (k.inModel === false) b.append(el("span", "mr", "pruned"));
          b.addEventListener("click", () => { selected = k.id; hotEdge = -1; render(); });
          ms.append(b);
        });
        code.append(ms);
    }

    code.append(codePane(G, node, inc, hotEdge));
  } else {
    host.append(el("pre", "src", inst.source || "(no source in the bundle)"));
  }

  const reading = host.querySelector(".split-l") || host;
  if (typeof code !== "undefined" && code) {
    const bar = el("div", "grip grip-x");
    bar.tabIndex = 0;
    bar.title = "Drag up or down to resize the graph";
    bar.setAttribute("role", "separator");
    bar.setAttribute("aria-label", "Resize graph height");
    bar.setAttribute("aria-orientation", "horizontal");
    reading.append(bar);
    bindGraphGrip(bar, "x");
    reading.append(code);
  }

  if (Array.isArray(inst.context) && inst.context.length) {
    inst.context.forEach(c => {
      const d = el("details", "ctx");
      d.append(el("summary", null, c.name || "supporting type"));
      d.append(el("pre", null, c.source || ""));
      reading.append(d);
    });
  }

  const v = el("div", "verdicts");
  const foot = el("div", "foot");
  const st = el("span", "status", canWrite === false ? "Read-only access — nothing is saved" : "");
  st.id = "save-status";
  foot.append(st);
  const locked = !!rec.submitted;
  if (locked) {
    const b = el("div", "lockbar");
    b.append(el("b", null, "Submitted"));
    b.append(document.createTextNode(
      rec.submitted_at
        ? " \u00b7 " + String(rec.submitted_at).slice(0, 16).replace("T", " ")
        : ""));
    b.append(el("span", "lk-note",
      "This judgment is final and can no longer be edited. If it is wrong, ask " +
      "the study owner to unlock it."));
    v.append(b);
  }
  const labels = labelsFor(inst.id);
  PATTERNS.forEach(([name, def]) => {
    const row = el("div", "vrow");
    const nm = el("div", "vname");
    nm.append(el("b", null, name));
    if (!inst.blind && Array.isArray(inst.proposed) && inst.proposed.indexOf(name) >= 0)
      nm.append(el("span", "chip", "proposed"));
    row.append(nm);

    const seg = el("div", "seg");
    VERDICTS.forEach(([val, label]) => {
      const b = el("button", null, label);
      b.dataset.v = val;
      b.setAttribute("aria-pressed", labels[name] === val ? "true" : "false");
      b.disabled = canWrite === false || locked;
      b.addEventListener("click", () => {
        const next = Object.assign({}, labelsFor(inst.id));
        if (next[name] === val) delete next[name]; else next[name] = val;
        draftLabels.set(inst.id, next);
        PATTERNS.forEach(([pat], i) => {
          const buttons = v.querySelectorAll(".vrow")[i].querySelectorAll(".seg button");
          buttons.forEach(btn => {
            btn.setAttribute("aria-pressed", next[pat] === btn.dataset.v ? "true" : "false");
          });
        });
        appendSubmitChrome(foot, inst);
      });
      seg.append(b);
    });
    row.append(seg);
    row.append(el("p", "vdef", def));
    v.append(row);
  });

  const ta = el("textarea", "note");
  ta.id = "note-" + inst.id;
  ta.placeholder = "Which example does it follow? Anything the definitions did not cover?";
  ta.value = noteFor(inst.id);
  ta.disabled = canWrite === false || locked;
  ta.addEventListener("input", () => { draftNotes.set(inst.id, ta.value); });
  v.append(ta);

  if (!locked) appendSubmitChrome(foot, inst);

  const side = host.querySelector(".split-r");
  (side || host).append(v);
  if (!locked) (side || host).append(foot);
  if (side && window.matchMedia("(min-width: 1100px)").matches) {
    const bar = el("div", "grip grip-y");
    bar.tabIndex = 0;
    bar.title = "Drag left or right to resize the graph";
    bar.setAttribute("role", "separator");
    bar.setAttribute("aria-label", "Resize graph width");
    bar.setAttribute("aria-orientation", "vertical");
    side.append(bar);
    bindGraphGrip(bar, "y");
  }
  applyGraphPanes(host.querySelector(".split"));
}

function applyGraphPanes(split) {
  if (!split) return;
  const left = split.querySelector(".split-l");
  const right = split.querySelector(".split-r");
  const gw = left && left.querySelector(".graph-wrap");
  if (gw && graphHeight != null && left) {
    const key = left.querySelector(".gkey");
    const keyH = key ? key.offsetHeight : 0;
    let h = graphHeight;
    if (left.clientHeight > 0) {
      const max = Math.max(100, left.clientHeight - keyH - 8 - 120);
      h = Math.max(100, Math.min(max, h));
      graphHeight = h;
    }
    gw.style.flex = "0 0 " + h + "px";
    gw.style.maxHeight = h + "px";
  }
  if (right && patternWidth != null && window.matchMedia("(min-width: 1100px)").matches) {
    let w = patternWidth;
    if (split.clientWidth > 0) {
      const max = Math.max(260, split.clientWidth - 280);
      w = Math.max(260, Math.min(max, w));
      patternWidth = w;
    }
    split.style.gridTemplateColumns = "minmax(0,1fr) " + w + "px";
  }
}

function bindGraphGrip(handle, axis) {
  const drag = (ev, startX, startY, startH, startW) => {
    const split = handle.closest(".split");
    if (!split) return;
    const left = split.querySelector(".split-l");
    const gw = left && left.querySelector(".graph-wrap");
    const right = split.querySelector(".split-r");
    if (axis === "x") {
      if (!gw || !left) return;
      const key = left.querySelector(".gkey");
      const keyH = key ? key.getBoundingClientRect().height : 0;
      let h = startH + (ev.clientY - startY);
      const max = left.getBoundingClientRect().height - keyH - 8 - 120;
      h = Math.max(100, Math.min(Math.max(100, max), h));
      graphHeight = h;
      gw.style.flex = "0 0 " + h + "px";
      gw.style.maxHeight = h + "px";
    } else if (right) {
      let w = startW - (ev.clientX - startX);
      const max = split.getBoundingClientRect().width - 280;
      w = Math.max(260, Math.min(Math.max(260, max), w));
      patternWidth = w;
      split.style.gridTemplateColumns = "minmax(0,1fr) " + w + "px";
    }
  };
  handle.addEventListener("pointerdown", (ev) => {
    if (ev.button != null && ev.button !== 0) return;
    ev.preventDefault();
    const split = handle.closest(".split");
    const gw = split && split.querySelector(".graph-wrap");
    const right = split && split.querySelector(".split-r");
    const startX = ev.clientX, startY = ev.clientY;
    const startH = gw ? gw.getBoundingClientRect().height : 0;
    const startW = right ? right.getBoundingClientRect().width : 0;
    let dragging = true;
    try { handle.setPointerCapture(ev.pointerId); } catch (err) {}
    const move = (e) => { if (dragging) drag(e, startX, startY, startH, startW); };
    const stop = () => { dragging = false; };
    const end = () => {
      stop();
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  });
  handle.addEventListener("keydown", (ev) => {
    const step = ev.shiftKey ? 48 : 20;
    const split = handle.closest(".split");
    const gw = split && split.querySelector(".graph-wrap");
    const right = split && split.querySelector(".split-r");
    if (axis === "x" && (ev.key === "ArrowUp" || ev.key === "ArrowDown") && gw) {
      ev.preventDefault();
      graphHeight = gw.getBoundingClientRect().height + (ev.key === "ArrowDown" ? step : -step);
      applyGraphPanes(split);
    }
    if (axis === "y" && (ev.key === "ArrowLeft" || ev.key === "ArrowRight") && right) {
      ev.preventDefault();
      patternWidth = right.getBoundingClientRect().width + (ev.key === "ArrowLeft" ? step : -step);
      applyGraphPanes(split);
    }
  });
}

const corpusDesk = document.querySelector("#view-ann .desk");
const hideCorpus = $("hide-corpus");
const showCorpus = $("show-corpus");
if (corpusDesk && hideCorpus && showCorpus) {
  hideCorpus.addEventListener("click", () => corpusDesk.classList.add("corpus-hidden"));
  showCorpus.addEventListener("click", () => corpusDesk.classList.remove("corpus-hidden"));
}

