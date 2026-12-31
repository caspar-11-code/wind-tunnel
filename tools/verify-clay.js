/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Checks the clay (clay3d.js) without a page: opening ready-made shapes, moving and stretching, the mirror, the text of a
   link, undo, and the skin that is made again only where something has changed.
   Run: node tools/verify-clay.js      (needs Node, no packages; the long series run side by side)
        node tools/verify-clay.js 7    (other random series) */
"use strict";
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const T = require("../sim3d.js"), K = require("../clay3d.js");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), near = (a, b, tol) => Math.abs(a - b) <= tol;
const READY = ["ball", "cube", "wing", "car", "racer", "truck", "geese", "plane", "jet", "cow"];
const dice = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const compiled = (lump) => T.compile(K.toShape(lump), true);

// what must be true of every lump, whatever was done to it
function sound(lump, was) {
  const R = K.room(lump.floor), bad = [];
  lump.parts.forEach((p, i) => {
    const r = K.reach(p);
    if (![...p.at, ...p.size, ...p.turn].every(Number.isFinite)) bad.push(i + " not a number");
    if (r.some((v, a) => p.at[a] - v < R.lo[a] - 1e-4 || p.at[a] + v > R.hi[a] + 1e-4)) bad.push(i + " outside " + p.at.map((v) => v.toFixed(3)) + " r " + r.map((v) => v.toFixed(3)));
    if (p.size.some((v) => v < was - 1e-9 || v > K.MAX + 1e-9)) bad.push(i + " size " + p.size);
    if (p.pair && p.at[2] < 0) bad.push(i + " a twin on the wrong side");
    if ((p.k === "disc" && !near(p.size[0], p.size[1], 1e-9)) || (p.k === "spin" && !near(p.size[1], p.size[2], 1e-9))) bad.push(i + " an oval " + p.k);
    if (["cut", "spin", "hull"].includes(p.k) !== !!p.draw) bad.push(i + " " + p.k + " and its drawing");
  });
  for (const h of [...lump.air, ...lump.marks, ...lump.loose]) if (!lump.parts[h.hold] || !h.at.every(Number.isFinite)) bad.push("something hangs on nothing");
  return bad;
}
// two skins point by point: made in pieces, and made at once. A twentieth of a millimetre and a few degrees
// are allowed: the pull of a soft joint fades out and never quite ends.
function apart(a, b) {
  const map = (s) => { const m = new Map(); for (let k = 0; k < s.top; k++) if (s.cell[k] >= 0) m.set(s.cell[k], k); return m; }, A = map(a), B = map(b);
  let far = 0, bend = 0, tint = 0, lone = 0, who = 0;
  for (const [c, k] of A) {
    if (!B.has(c)) { lone++; continue; }
    const j = B.get(c);
    for (let q = 3; q < 6; q++) bend = Math.max(bend, Math.abs(a.data[9 * k + q] - b.data[9 * j + q]));
    for (let q = 0; q < 3; q++) far = Math.max(far, Math.abs(a.data[9 * k + q] - b.data[9 * j + q]));
    for (let q = 6; q < 9; q++) tint = Math.max(tint, Math.abs(a.data[9 * k + q] - b.data[9 * j + q]));
    if (a.who[k] !== b.who[j]) who++;
  }
  return { points: A.size, lone: lone + B.size - A.size + lone, tris: a.used - b.used, far, bend, tint, who };
}
// closed, with its outside out: every edge belongs to two triangles that run along it in opposite directions
function mesh(s) {
  const edges = new Map(), { data, index, used } = s; let vol = 0;
  for (let i = 0; i < used; i += 3) {
    const P = [0, 1, 2].map((k) => { const v = 9 * index[i + k]; return [data[v], data[v + 1], data[v + 2]]; }), [A, B, D] = P;
    vol += (A[0] * (B[1] * D[2] - B[2] * D[1]) + A[1] * (B[2] * D[0] - B[0] * D[2]) + A[2] * (B[0] * D[1] - B[1] * D[0])) / 6;
    for (let k = 0; k < 3; k++) { const p = index[i + k], q = index[i + (k + 1) % 3], key = p < q ? p * 1e6 + q : q * 1e6 + p; edges.set(key, (edges.get(key) || 0) + (p < q ? 1 : -1)); }
  }
  return { open: [...edges.values()].filter(Boolean).length, vol };
}

// A long series of random work on one shape.
function series(name, seed, steps) {
  const r = dice(seed), pick = (n) => Math.floor(r() * n), some = (v) => (r() - 0.5) * 2 * v, notes = [];
  let lump = name ? K.fromShape(name) : K.fresh();
  const least = Math.min(K.MIN, ...lump.parts.flatMap((p) => p.size)), log = K.history(K.encode(lump)), codes = [K.encode(lump)], skin = K.skin(), stale = { lone: 0, tris: 0, far: 0, bend: 0, tint: 0, who: 0 };
  skin.update(compiled(lump), lump.floor);
  const times = [], done = {};
  for (let s = 0; s < steps; s++) {
    const what = ["move", "move", "stretch", "stretch", "resize", "add", "add", "remove", "mirror", "become", "turn", "turn", "finish", "sketch", "stand", "rim", "rim"][pick(17)], i = pick(lump.parts.length);
    let box = null, whole = false;
    done[what] = (done[what] || 0) + 1;
    if (what === "add") {
      const a = some(3.1), b = some(1.2), eye = [2 * Math.cos(a) * Math.cos(b), 2 * Math.sin(b) + 0.2, 2 * Math.sin(a) * Math.cos(b)], goal = lump.parts[i].at, d = goal.map((v, k) => v - eye[k]), l = Math.hypot(...d), hit = skin.hit(eye, d.map((v) => v / l));
      if (!hit) { if (!lump.parts[i].draw || compiled(lump).dist(...goal) < -0.004) notes.push("no clay where part " + i + " is"); continue; }       // the middle of a drawing may be a hole
      if (Math.abs(skin.clay.dist(...hit.at)) > 0.007)               // a ray that only brushes the clay stops within one cell of it
        notes.push("the ray stopped " + skin.clay.dist(...hit.at) + " from the skin");
      const k = K.add(lump, hit.at, hit.normal, hit.id, Object.keys(K.BODIES)[pick(6)]);
      if (k < 0) continue;
      box = K.around(lump, k);
    } else if (what === "remove") { if (K.remove(lump, i)) whole = true; else if (lump.parts.length > 1) notes.push("a part would not go"); }
    else if (what === "mirror") { K.mirror(lump, i, !lump.parts[i].pair, r() < 0.5 ? 1 : -1); whole = true; }
    else if (what === "sketch") {
      const c = [some(0.25), lump.floor ? 0.3 + some(0.2) : some(0.2)], n = 3 + pick(30), w = 0.03 + 0.2 * r(), loop = (k) => Array.from({ length: n }, (v, j) => { const a = j / n * 2 * Math.PI, q = k * w * (0.6 + 0.4 * r()); return [c[0] + q * Math.cos(a), c[1] + q * Math.sin(a)]; });
      const k = K.sketch(lump, r() < 0.3 ? [loop(1), loop(0.4)] : [loop(1)], r() < 0.4, r() < 0.2 && lump.parts[i].draw ? i : -1, ["side", "top", "front"][pick(3)]);
      if (k < 0) continue;
      whole = true;
    } else if (what === "stand") {
      const from = lump.parts.map((p) => p.at.slice()), on = !lump.floor, span = skin.span(); if (!K.stand(lump, on, span) || lump.floor !== on) notes.push("it would not change its ground");
      const up = lump.parts.map((p, k) => p.at[1] - from[k][1]), want = on ? -span[0] : -(span[0] + span[1]) / 2;
      if (lump.parts.some((p, k) => p.at[0] !== from[k][0] || p.at[2] !== from[k][2]) || up.some((v) => Math.abs(v - up[0]) > 0.0045) || Math.abs(up[0] - want) > 0.12) notes.push("the shape came apart on the way " + up.map((v) => v.toFixed(3)) + " instead of " + want.toFixed(3));
      whole = true;
    } else if (what === "rim") {
      const before = K.around(lump, i), p = lump.parts[i], ids = K.rimIds(p);
      if (!ids.length) continue;
      const id = ids[pick(ids.length)], other = K.partner(p, id), v = K.rim(lump, i, id, r() < 0.2 ? 1 : r() * 0.08), o = K.rimOf(p, id);
      if (!near(o.r, v, 1e-6) || v > o.most + 1e-9 || !ids.includes(other) || K.partner(p, other) !== id) notes.push("edge " + id + " of a " + p.k + ": " + JSON.stringify([v, o, other]));
      if (r() < 0.7) K.rim(lump, i, other, v);
      box = K.join(before, K.around(lump, i));
    } else if (what === "become" || what === "turn" || what === "finish") {
      const before = K.around(lump, i), p = lump.parts[i];
      if (what === "become") K.become(lump, i, Object.keys(K.BODIES)[pick(6)]); else if (what === "turn") K.turn(lump, i, pick(3), Math.round(some(180))); else K.finish(lump, i, r() < 0.5 ? { edge: r() * 0.05 } : { soft: r() * K.SOFT });
      if (p.size.some((v) => v < 0.004)) notes.push("too thin after " + what);
      box = K.join(before, K.around(lump, i));
    } else {
      const before = K.around(lump, i), p = lump.parts[i], side = K.twinned(p) && r() < 0.5 ? -1 : 1;
      if (what === "move") { const far = r() < 0.2 ? 1 : 0.08; K.move(lump, i, side, [p.at[0] + some(far), p.at[1] + some(far), side * p.at[2] + some(far)]); }
      else if (what === "stretch") {
        const a = pick(3), end = r() < 0.5 ? 1 : -1, was = K.copy(p), far = K.axisOf(p, a).map((v, c) => p.at[c] - v * end * p.size[a]), way = K.stretch(lump, i, a, end, some(r() < 0.2 ? 1 : 0.1));
        const now = K.axisOf(p, a).map((v, c) => p.at[c] - v * end * p.size[a]);
        if (!K.even(was, a) && was.at[2] !== 0 && p.at[2] > 0 && !now.every((v, c) => near(v, far[c], 1e-6))) notes.push("the other end moved by " + Math.hypot(...now.map((v, c) => v - far[c])) + " " + p.k + " axis " + a + " way " + way);
      } else K.resize(lump, i, pick(3), r() * 0.4);
      box = K.join(before, K.around(lump, i));
    }
    const c = compiled(lump), t0 = performance.now();
    skin.update(c, lump.floor, whole ? null : box);
    if (!whole) times.push(performance.now() - t0);
    const bad = sound(lump, least); if (bad.length) notes.push("step " + s + " " + what + ": " + bad.join("; "));
    const code = K.encode(lump), back = K.decode(code);
    if (!back) notes.push("step " + s + " " + what + ": its own text is refused " + code);
    else if (K.encode(back) !== code) notes.push("step " + s + " " + what + ": other text after reading it back");
    if (log.push(code)) codes.push(code);
    if (s % 6 === 0 || s === steps - 1) {
      const fresh = K.skin(); fresh.update(c, lump.floor);
      const d = apart(skin, fresh); for (const k in stale) stale[k] = Math.max(stale[k], Math.abs(d[k]));
    }
  }
  const m = mesh(skin);
  let back = true; for (let k = codes.length - 2; k >= Math.max(0, codes.length - 99); k--) back = back && log.undo() === codes[k];
  for (let k = Math.max(1, codes.length - 98); k < codes.length; k++) back = back && log.redo() === codes[k];
  times.sort((a, b) => a - b);
  return { name: name || "new", notes: notes.slice(0, 6), count: notes.length, stale, open: m.open, vol: m.vol, back: back && !log.forth, steps: done, parts: lump.parts.length, ms: times[times.length >> 1], slowest: times[times.length - 1] };
}

if (!isMainThread) parentPort.postMessage(series(workerData.name, workerData.seed, workerData.steps));
else (async () => {
  let failed = 0;
  const check = (name, ok, info) => { if (!ok) failed++; console.log((ok ? "PASS  " : "FAIL  ") + name + (info !== undefined && (!ok || typeof info === "string") ? "   " + (typeof info === "string" ? info : JSON.stringify(info)) : "")); };
  const t0 = Date.now(), jobs = [["car", 1], ["cow", 2], ["racer", 3], ["wing", 4], [null, 5], ["geese", 6], ["plane", 7], ["jet", 8], ["truck", 9]].map(([name, seed]) => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { name, seed: seed + 100 * (+process.argv[2] || 0), steps: 60 } }); w.once("message", ok); w.once("error", no); }));

  // ---- a ready-made shape opened for work is the same shape
  for (const name of READY.filter((n) => !K.single(n))) {
    let off = 0, all = 0;
    const text = K.encode(K.fromShape(name)), lump = K.decode(text);
    for (const [n, pitch, yaw] of [[48, 0, 0], [64, 0, 0], [64, 14, 40]]) {
      const g = T.grid(n), pose = T.pose(T.SHAPES[name], pitch, yaw), a = T.voxelize(g, T.compile(T.SHAPES[name]), pose), b = T.voxelize(g, T.compile(K.toShape(lump)), pose);
      for (let i = 0; i < a.length; i++) { all += a[i]; off += a[i] !== b[i]; }
    }
    check(name + ": opened as clay, sent as text and read back, it fills the same cells", off <= 2 + all / 1000, { off, all });
  }
  // ---- and it looks the same: the skin and its colours, on both sides of it
  for (const name of READY.filter((n) => !K.single(n))) {
    const a = T.compile(T.SHAPES[name], true), b = T.compile(K.toShape(K.decode(K.encode(K.fromShape(name)))), true), r = dice(3); let far = 0, tint = 0, n = 0, uneven = 0;
    for (let i = 0; i < 40000; i++) {
      const p = [0, 1, 2].map((k) => a.lo[k] + r() * (a.hi[k] - a.lo[k])), x = a.dist(...p);
      if (Math.abs(x) > 0.004) continue;
      n++; far = Math.max(far, Math.abs(x - b.dist(...p))); const u = a.color(...p), v = b.color(...p); if (Math.hypot(...u.map((q, k) => q - v[k])) > 0.3) tint++;
      if (!["plane", "cow"].includes(name) && Math.abs(x - a.dist(p[0], p[1], -p[2])) > 1e-3) uneven++;             // a propeller stands across, and so do a cow's teats
    }
    check(name + ": as clay it looks the same", far < 6e-4 && tint <= n / 400 && !uneven && n > 60, { n, far, tint, uneven });
  }
  const goose = K.fromShape("geese"), birds = T.SHAPES.geese;
  check("geese: one large goose, without the skein", goose.parts.length > 5 && goose.parts.length <= birds.parts.filter((p) => !p.bird && !p.flow).length && goose.air.length === 0 && !goose.parts.some((p) => p.skin) && !K.toShape(goose).flock, { parts: goose.parts.length });
  check("every shape opens inside the room, and no part of it jumps to the middle", READY.every((n) => { const l = K.fromShape(n), was = K.encode(l); l.parts.forEach((p, i) => K.move(l, i, 1, p.at.slice())); return K.encode(l) === was; }));
  check("the texts are short enough for a link", READY.every((n) => K.encode(K.fromShape(n)).length < 3000), READY.map((n) => n + " " + K.encode(K.fromShape(n)).length).join(", "));

  // ---- links that are out there must work for ever: these were written by version 2.6, the last three by 2.8
  const OLD = require("./clay-links.json");
  for (const { name, code, parts, sum, turns, air, marks, keel, rims } of OLD) {
    const l = K.decode(code), all = l ? l.parts.reduce((s, p) => s + p.at.reduce((a, v) => a + v, 0) + 3 * p.size.reduce((a, v) => a + v, 0) + p.soft + p.edge + p.turn[2] / 100, 0) : NaN;
    check("an old link still opens: " + name, !!l && l.parts.length === parts && near(all, sum, 1e-3) && (!turns || l.parts.every((p, i) => p.turn.join() === turns[i]))
      && (!rims || (JSON.stringify(l.parts.map((p) => p.rims || 0)) === rims && K.encode(l) === code)) && (!marks || (l.air.length === air && l.marks.map((m) => (m.k || "ball")[0] + (m.turn ? "t" : "") + (m.line ? "l" : "")).join() === marks && l.parts.map((p) => (p.keel === undefined ? "" : p.keel)).join() === keel && K.encode(l) === code)), { parts: l && l.parts.length, sum: all });
  }

  // ---- damaged links
  const r = dice(9), texts = ["cow", "jet", "car"].map((n) => K.encode(K.fromShape(n))), whole = texts[0], letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let opened = 0, wrong = [];
  for (let k = 0; k < 4000; k++) {
    let c = texts[k % 3].split("");
    for (let q = 0; q < 1 + Math.floor(r() * 4); q++) c[Math.floor(r() * c.length)] = letters[Math.floor(r() * 64)];
    if (r() < 0.2) c = c.slice(0, Math.floor(r() * c.length)); if (r() < 0.1) c = c.concat(c.slice(0, 40));
    const l = K.decode(c.join(""));
    if (!l) continue;
    opened++;
    const bad = sound(l, 0.004).filter((b) => !/outside|wrong side|oval/.test(b)); if (bad.length) wrong.push(bad[0]);
    if (k % 40 === 0) { const solid = T.voxelize(T.grid(32), T.compile(K.toShape(l)), T.pose(K.toShape(l), 0, 0)); if (!solid.length) wrong.push("no cells"); }
  }
  check("4000 damaged links: refused, or a sound shape, never an error", !wrong.length, wrong.length ? wrong.slice(0, 3) : opened + " still opened");
  check("nonsense is refused", ["", "x", "#", null, undefined, 5, "A".repeat(7000), "AQABAAAA", whole.slice(4), whole + "AA", " " + whole, "<script>alert(1)</script>"].every((c) => K.decode(c) === null));
  const paint = K.decode(whole); check("colours from a link are only colours", paint.parts.every((p) => /^#[0-9a-f]{6}$/.test(p.color)));

  // ---- bodies: the drawn ones against the same ones by formula
  { const g = T.grid(64), at0 = { at: [0, 0, 0], color: "#d9a27e" }, fills = (part) => { const s = { color: "#d9a27e", parts: [{ ...at0, ...part }] }; return T.voxelize(g, T.compile(s), T.pose(s, 0, 0)); };
    const differ = (a, b) => { let d = 0, all = 0; for (let i = 0; i < a.length; i++) { d += a[i] !== b[i]; all += b[i]; } return { d, all }; }, volume = (a) => a.reduce((n, v) => n + v, 0) / 64 ** 3;
    let d = differ(fills({ k: "cut", draw: [K.FLAT.square], size: [0.21, 0.13, 0.1], edge: 0.02, turn: [0, 0, 25] }), fills({ k: "box", size: [0.21, 0.13, 0.1], edge: 0.02, turn: [0, 0, 25] })); check("a square pulled out is a box", d.d <= d.all * 0.02, d);
    d = differ(fills({ k: "spin", draw: [K.FLAT.circle], size: [0.3, 0.12, 0.12] }), fills({ k: "ball", size: [0.3, 0.12, 0.12] })); check("a circle turned around is a ball", d.d <= d.all * 0.02, d);
    const cone = volume(fills({ k: "spin", draw: K.BODIES.cone.draw, size: [0.3, 0.2, 0.2] })), want = Math.PI * 0.04 * 0.6 / 3, ramp = volume(fills({ k: "cut", draw: K.BODIES.wedge.draw, size: [20 / 64, 12 / 64, 10 / 64] })), pipe = volume(fills({ k: "cut", draw: [K.FLAT.circle, K.FLAT.circle.map(([x, y]) => [x / 2, y / 2])], size: [0.2, 0.2, 0.2] }));
    check("a cone, a wedge and a pipe with a hole hold as much as they should", near(cone / want, 1, 0.03) && near(ramp / (4 * 20 * 12 * 10 / 64 ** 3), 1, 0.03) && near(pipe / (Math.PI * 0.03 * 0.4), 1, 0.03), { cone, want, ramp, pipe });
    // the table against the distance worked out line by line
    const draw = [K.FLAT.star, [[-0.2, -0.2], [0.2, -0.2], [0, 0.2]]], size = [0.33, 0.27, 0.9], c = T.compile({ color: "#d9a27e", parts: [{ k: "cut", at: [0, 0, 0], size, draw, color: "#d9a27e" }] }), rnd = dice(4); let worst = 0, signs = 0;
    for (let k = 0; k < 3000; k++) {
      const x = (rnd() - 0.5) * 0.8, y = (rnd() - 0.5) * 0.68; let m = 9, odd = false;
      for (const l of draw) l.forEach((a, i) => { const b = l[(i + 1) % l.length], A = [a[0] * size[0], a[1] * size[1]], B = [b[0] * size[0], b[1] * size[1]], ex = B[0] - A[0], ey = B[1] - A[1], f = Math.max(0, Math.min(1, ((x - A[0]) * ex + (y - A[1]) * ey) / (ex * ex + ey * ey))); m = Math.min(m, Math.hypot(x - A[0] - f * ex, y - A[1] - f * ey)); if ((A[1] > y) !== (B[1] > y) && x < A[0] + (y - A[1]) / (B[1] - A[1]) * ex) odd = !odd; });
      const v = c.dist(x, y, 0); worst = Math.max(worst, Math.abs(Math.abs(v) - m)); if ((v < 0) !== odd && m > 0.004) signs++;
    }
    check("a star with a hole: the distances are right to half a millimetre", worst < 0.005 && !signs, { worst, signs }); }
  // ---- drawings by hand
  { const l = K.fresh(), hand = Array.from({ length: 300 }, (v, i) => { const a = i / 300 * 2 * Math.PI; return [0.05 + (0.2 + 0.002 * Math.sin(40 * a)) * Math.cos(a), -0.02 + (0.12 + 0.002 * Math.sin(37 * a)) * Math.sin(a)]; }), i = K.sketch(l, [K.calm(hand)], false, -1), p = l.parts[i], dots = p.draw[0].length;
    check("a line with a tremble becomes a calm outline where it was drawn", i === 1 && near(p.at[0], 0.05, 0.004) && near(p.at[1], -0.02, 0.004) && near(p.size[0], 0.2, 0.006) && near(p.size[1], 0.12, 0.006) && dots >= 16 && dots <= K.DOTS, { at: p.at, size: p.size, dots });
    const back = K.lines(p)[0]; check("its lines come back to the same place", back.every(([x, y]) => near(Math.hypot((x - 0.05) / 0.2, (y + 0.02) / 0.12), 1, 0.05)));
    const j = K.sketch(l, [back.map(([x, y]) => [x, y + 0.05])], true, i); check("drawn again it stays the same part, now turned around", j === i && l.parts.length === 2 && p.k === "spin" && near(p.size[1], p.size[2], 1e-9) && near(p.at[1], 0.03, 0.005) && !sound(l, K.MIN).length, p);
    { const q = K.fresh(), a = K.sketch(q, [back], false, -1); K.turn(q, a, 2, 35); K.turn(q, a, 1, 20); const was = { ...K.copy(q.parts[a]) }, b = K.sketch(q, K.lines(q.parts[a]), false, a), now = q.parts[b]; check("a turned drawing opened and closed again stays where it was", b === a && now.at.every((v, i) => near(v, was.at[i], 1e-3)) && now.size.every((v, i) => near(v, was.size[i], 1e-3)) && now.turn[2] === was.turn[2], { was, now }); }
    check("a dot is no drawing, and neither is a line", K.sketch(l, [[[0, 0], [0.001, 0], [0, 0.001]]], false, -1) === -1 && K.sketch(l, [[[0, 0], [0.2, 0.0], [0.1, 0.0]]], false, -1) === -1 && K.sketch(l, [], false, -1) === -1);
    const wild = Array.from({ length: 400 }, (v, i) => [0.3 * Math.sin(i * 1.7), 0.3 * Math.cos(i * 2.9)]), w = K.sketch(l, [wild, wild.map(([x, y]) => [y, x])], false, -1); check("a scribble is cut down to what a link can carry", w > 0 && l.parts[w].draw.flat().length <= K.DOTS && K.encode(K.decode(K.encode(l))) === K.encode(l));
    let n = 0; while (K.sketch(l, [wild], false, -1) >= 0) n++; check("a lump takes drawings until its text would be too long, and it can still be read", n > 3 && K.encode(l).length < 8000 && !!K.decode(K.encode(l)), { n, text: K.encode(l).length }); }
  // ---- drawings from above and from the front: each lands where it was drawn
  for (const floor of [false, true]) for (const way of ["side", "top", "front"]) {
    const l = K.fresh(); if (floor) K.stand(l, true, [-0.09, 0.09]);
    const s = K.sheet(l, -1, way), mid = [0, 1].map((a) => (s.lo[a] + s.hi[a]) / 2), draw = [[-0.2, -0.1], [0.15, -0.1], [0.15, 0.05], [-0.05, 0.2]].map((q) => q.map((v, a) => v + mid[a])), i = K.sketch(l, [draw], false, -1, way), p = l.parts[i];
    const place = ([x, y], n = 0) => s.o.map((c, a) => c + s.u[a] * (x - s.c[0]) + s.v[a] * (y - s.c[1]) + n * s.n[a]), c = T.compile({ parts: [{ ...K.toShape(l).parts[i], soft: 0 }] }, true), inside = (q, n) => c.dist(...place(q.map((v, a) => v + mid[a]), n)) < 0;
    const back = K.lines(p)[0], at = place([0, 0]), eye = place([0, 0], 1).map((v, a) => v - at[a]);
    check(`a drawing ${floor ? "on the road" : "in the air"} seen from the ${way}: in its place, as thick on both sides, and its lines come back`, inside([0, 0], 0) && inside([-0.05, 0.15], 0) && inside([0.13, -0.08], 0) && !inside([0.12, 0.12], 0) && !inside([-0.19, 0.05], 0) && inside([0, 0], 0.9 * p.size[2]) && inside([0, 0], -0.9 * p.size[2]) && !inside([0, 0], 1.1 * p.size[2])
      && back.length === 4 && back.every((q) => draw.some((w) => near(q[0], w[0], 1e-4) && near(q[1], w[1], 1e-4))) && eye.map(Math.round).join() === { side: "0,0,1", top: "0,1,0", front: "-1,0,0" }[way] && !sound(l, K.MIN).length, { back, at: p.at, size: p.size, bad: sound(l, K.MIN) });
    const j = K.sketch(l, [draw.map(([x, y]) => [x, y + 0.02])], false, i); check(`drawn again from the ${way} it keeps its plane and its thickness`, j === i && l.parts.length === 2 && p.turn.join() === K.WAYS[way].join() && near(K.lines(p)[0][0][1], back[0][1] + 0.02, 1e-9), p.at);
    const k = K.sketch(l, [K.FLAT.square.map(([x, y]) => [mid[0] + 0.1 * x, mid[1] + 0.1 * y])], true, -1, way), w = T.compile({ parts: [{ ...K.toShape(l).parts[k], soft: 0 }] }, true), o = l.parts[k].at, ring = (a, b, r) => Array.from({ length: 12 }, (v, n) => { const q = o.slice(); q[a] += r * Math.cos(n * Math.PI / 6 + 0.2); q[b] += r * Math.sin(n * Math.PI / 6 + 0.2); return w.dist(...q) < 0; });
    check(`turned around, seen from the ${way}: round about the line that lay across the sheet`, ring(...(way === "front" ? [0, 1] : [1, 2]), 0.096).every(Boolean) && !ring(...(way === "front" ? [0, 1] : [1, 2]), 0.104).some(Boolean), l.parts[k].turn);
  }
  { const l = K.fresh(); K.sketch(l, [K.FLAT.square.map(([x, y]) => [0.3 * x, 0.1 * y])], false, -1, "top"); const p = l.parts[1], [a, b, c] = K.lies(p); check("a drawing made from above: its length, height and width under their own names", near(p.size[a], 0.3, 1e-6) && near(p.size[c], 0.1, 1e-6) && p.size[b] === p.size[2] && p.size[b] < 0.06, p.size);
    check("a leaning part keeps the names of its sides until it leans more than halfway", [[0, 0, 40], [30, 0, 0], [0, -44, 0]].every((t) => K.lies({ turn: t }).join() === "0,1,2") && K.lies({ turn: [0, 0, 50] }).join() === "1,0,2" && K.lies({ turn: [0, 90, 0] }).join() === "2,1,0"); }
  // ---- on the road or in the air (a wing is thicker above than below, so the box it lives in keeps it 0.8 mm off the road)
  for (const name of READY) {
    const l = K.fromShape(name), one = K.skin(), was = l.floor; one.update(compiled(l), was); const span = one.span(), first = l.parts.map((p) => p.at.slice()), hung = [...l.air, ...l.marks, ...l.loose], gap = hung.map((h) => h.at.map((v, a) => v - l.parts[h.hold].at[a]));
    const same = K.stand(l, was, span), went = K.stand(l, !was, span), two = K.skin(); two.update(compiled(l), l.floor); const then = two.span();
    check(`${name}: ${was ? "lifted into the air it hangs in the middle" : "put on the road it stands on it"}, all in one piece`, !same && went && l.floor === !was && (was ? near(then[0] + then[1], 0, 0.004) : then[0] > -0.004 && then[0] < (name === "wing" ? 0.009 : 0.002)) && near(then[1] - then[0], span[1] - span[0], 0.004) && hung.every((h, k) => h.at.every((v, a) => near(v - l.parts[h.hold].at[a], gap[k][a], 1e-9))) && !sound(l, 0.004).length, { span, then, bad: sound(l, 0.004) });
    K.stand(l, was, then); check(`${name}: and back again`, l.floor === was && l.parts.every((p, k) => near(p.at[0], first[k][0], 1e-9) && near(p.at[1] - first[k][1], l.parts[0].at[1] - first[0][1], 0.003)) && !sound(l, 0.004).length); }
  { const l = K.seed(), m = K.fresh(); check("the lump nobody has touched is known, on the road too", K.blank(l) && K.blank(m) && (K.stand(m, true, [-0.09, 0.09]), K.blank(m)) && (K.move(m, 0, 1, [0.05, 0.2, 0]), !K.blank(m)) && !K.blank(K.fromShape("ball"))); }
  // ---- names
  { const C = K.called; check("a name: spaces in order, nothing hidden, at most " + K.NAME + " signs", C("  Moja\n\t rakieta  ") === "Moja rakieta" && C("a\u202Eb\u200Bc\u0007d") === "abcd" && C("Lo\u0301dz\u0301") === "L\u00f3d\u017a" && Array.from(C("x".repeat(5000))).length === K.NAME && Array.from(C("\u{1F680}".repeat(40))).length === K.NAME && C("<b>\"&'") === "<b>\"&'", [C("  Moja\n\t rakieta  "), C("a\u202Eb\u200Bc\u0007d")]);
    check("what is no text is no name", [undefined, null, 5, {}, [], true, "", "   ", "\u200B"].every((v) => C(v) === "")); }
  // ---- turning and joints
  { const l = K.fresh(), p = l.parts[0]; K.become(l, 0, "box"); check("the lump becomes a box with sharp edges and stays as large", p.k === "box" && near(p.size[0], 0.14, 1e-9) && p.edge > 0 && p.edge < 0.01);
    K.turn(l, 0, 2, 30); check("turned by thirty degrees, seen from the side", near(p.turn[2], 30, 1e-9) && T.compile(K.toShape(l), true).dist(0.14 * Math.cos(Math.PI / 6), 0.14 * Math.sin(Math.PI / 6), 0) < 0.001);
    p.size = [0.4, 0.05, 0.05]; K.turn(l, 0, 2, 0); check("a long part does not turn into the ceiling", !K.turn(l, 0, 2, 90) && p.turn[2] === 0 && K.turn(l, 0, 1, 60) && !sound(l, K.MIN).length, p);
    check("every body can become every other", Object.keys(K.BODIES).every((a) => Object.keys(K.BODIES).every((b) => { const q = K.fresh(); K.become(q, 0, a); K.become(q, 0, b); return K.bodyOf(q.parts[0]) === b && !sound(q, K.MIN).length && K.encode(K.decode(K.encode(q))) === K.encode(q); }))); }

  // ---- a soft joint may swell out of the room, the skin stays closed
  { const l = K.fresh(), s = K.skin(); Object.assign(l.parts[0], { at: [-0.312, 0, 0.009], size: [0.012, 0.35, 0.39], soft: 0.042 }); s.update(compiled(l), false); const m = mesh(s); check("a huge thin plate against the wall has a closed skin", m.open === 0 && m.vol > 0, m); }

  // ---- the mirror and the limits
  let l = K.fresh(); const first = l.parts[0];
  K.move(l, 0, 1, [0, 0, 0.004]); check("near the middle a part jumps onto it and is alone", first.at[2] === 0 && !K.twinned(first));
  K.move(l, 0, 1, [0, 0, 0.2]); check("away from the middle it has a twin", K.twinned(first) && T.compile(K.toShape(l), true).dist(0, 0, -0.2) < 0);
  K.move(l, 0, -1, [0.05, 0, -0.25]); check("pulling the twin moves both", near(first.at[2], 0.25, 1e-9) && near(first.at[0], 0.05, 1e-9));
  K.mirror(l, 0, false, -1); check("mirror off: the twin that was held stays, the other goes", first.at[2] < 0 && T.compile(K.toShape(l), true).dist(0.05, 0, 0.25) > 0 && T.compile(K.toShape(l), true).dist(0.05, 0, -0.25) < 0);
  K.move(l, 0, 1, [9, -9, 9]); check("no part leaves the room", !sound(l, K.MIN).length, sound(l, K.MIN));
  l = K.fresh(); let n = 1; while (K.add(l, [0.14, 0, 0], [1, 0, 0], 0) >= 0) n++;
  check("a lump holds " + K.MOST + " parts and says no to the next", n === K.MOST && K.encode(l).length < 1200, { n, text: K.encode(l).length });
  while (K.remove(l, 0)) n--; check("the last part stays", n === 1 && l.parts.length === 1);
  l = K.fresh(); K.stretch(l, 0, 2, 1, 0.05); check("on the middle both sides grow", near(l.parts[0].size[2], 0.14, 1e-9) && l.parts[0].at[2] === 0);
  l = K.fresh(); const room = K.stretch(l, 0, 0, 1, 5); check("stretching stops at the wall, and the other end stays", near(l.parts[0].at[0] + l.parts[0].size[0], 0.42, 1e-3) && near(l.parts[0].at[0] - l.parts[0].size[0], -0.14, 1e-6) && room < 0.29, { room });

  // ---- what hangs on a part goes with it
  l = K.fromShape("cow"); const tongue = l.loose.find((h) => h.id === 2), tail = l.loose.find((h) => h.id === 0), at = tongue.at.slice(), mouth = tongue.hold, home = l.parts[mouth].at.slice(), still = tail.at.slice();
  K.move(l, mouth, 1, home.map((v, a) => v + [-0.02, 0.05, 0][a]));
  check("cow: the tongue goes with the mouth, the tail stays", tongue.at.every((v, a) => near(v - at[a], [-0.02, 0.05, 0][a], 1e-9)) && tail.at.every((v, a) => v === still[a]) && tongue.hold !== tail.hold, { from: at, to: tongue.at });
  const patch = l.marks.findIndex((m) => m.hold === tail.hold), wide = l.marks[patch].size[0]; K.stretch(l, tail.hold, 0, 1, 0.05);
  check("cow: the patches of the body stretch with it", patch >= 0 && l.marks[patch].size[0] > wide * 1.02);
  const count = l.marks.length + l.loose.length, on = [...l.marks, ...l.loose].filter((h) => h.hold === mouth).length; K.remove(l, mouth);
  check("cow: without the mouth there is no tongue", on > 0 && !l.loose.some((h) => h.id === 2) && l.marks.length + l.loose.length === count - on && !sound(l, 0.004).length);
  check("an outline for the list", READY.every((k) => { const o = K.outline(K.fromShape(k)); return o.list.length && o.box.every(Number.isFinite) && o.box[2] > 0.1 && o.box[3] > 0.01; }));

  // ---- what is too thin for the wind has a stand-in, and the two stay together
  { const side = (lump, k) => { const s = K.toShape(lump), one = { ...s, paint: [], parts: s.parts.filter((p) => (k === "air" ? p.flow : p.skin)) }; return T.compile(one, k !== "air"); };
    const thin = (name, i) => { const l = K.fromShape(name), n = i(l); return [l, n, l.parts[n]]; }, off = (l, n) => { const p = l.parts[n]; return (x, z) => { const m = T.rotation(p.turn); return [0, 1, 2].map((r) => m[3 * r] * x * p.size[0] + m[3 * r + 2] * z * p.size[2] + p.at[r]); }; };
    let [l, n, p] = thin("plane", (l) => l.parts.findIndex((p) => p.k === "wing"));
    const meets = () => { const at = off(l, n), a = side(l, "air"); return [[0, 0], [-0.5, 0.8], [0.4, -0.8]].every((q) => a.dist(...at(...q)) < 0); };
    check("plane: the air sees a wing where the picture has one", p.skin && meets());
    K.turn(l, n, 0, 20); K.turn(l, n, 2, 25); K.move(l, n, 1, [0.05, 0.12, 0]); const turned = meets();
    K.resize(l, n, 2, 0.1); check("plane: turned, moved and made shorter, it is still there", turned && meets() && side(l, "air").dist(p.at[0], p.at[1], 0.22) > 0, { turn: p.turn, air: l.air.map((h) => h.turn) });
    const back = K.decode(K.encode(l)); check("plane: and in a link too", back.parts[n].skin === true && back.air.length === l.air.length && back.air.every((h, i) => h.turn.every((v, a) => near(v, l.air[i].turn[a], 0.06)) && !!h.twin === !!l.air[i].twin));
    const all = l.air.length; K.become(l, n, "ball"); check("plane: a new body needs no stand-in", !p.skin && l.air.length === all - 1 && p.size.every((v) => v >= K.MIN));
    [l, n, p] = thin("jet", (l) => l.parts.findIndex((p) => p.skin && p.pair && p.at[2] > 0.2)); const z = p.at[2], both = [z, -z].map((v) => side(l, "air").dist(p.at[0], p.at[1], v) < 0);
    K.mirror(l, n, false, -1); const c = side(l, "air"), at = [p.at[0], p.at[1]]; check("jet: with the mirror off the stand-in stays with the wing that is left", both.every(Boolean) && p.at[2] < 0 && c.dist(...at, -z) < 0 && c.dist(...at, z) > 0.02, both);
    K.mirror(l, n, true, 1); const d = side(l, "air"); check("jet: and with the mirror on again both sides have one", p.at[2] > 0 && d.dist(...at, z) < 0 && d.dist(...at, -z) < 0);
    // paint turns and goes to the other side with its part
    l = K.fromShape("truck"); n = l.parts.findIndex((q) => q.k === "box" && q.size[1] > 0.1); const wave = l.marks.find((m) => m.hold === n && m.k === "cut" && m.draw[0].length > 30), was = wave.size.slice(), paint = () => { const s = T.compile(K.toShape(l), true), m = T.rotation(wave.turn), q = wave.draw[0][5], o = [0, 1, 2].map((r) => m[3 * r] * q[0] * wave.size[0] + m[3 * r + 1] * (q[1] - 0.05) * wave.size[1] + wave.at[r]); return s.color(o[0], o[1], o[2]).map((v) => Math.round(v * 255)); };
    const blue = paint().join(); K.turn(l, n, 2, 15); check("truck: the waves on the box lean with it", wave.turn && near(wave.turn[2], 15, 1e-6) && wave.size.every((v, a) => near(v, was[a], 1e-9)) && paint().join() === blue, { blue, now: paint(), turn: wave.turn });
    K.stretch(l, n, 0, 1, -0.05); check("truck: and get shorter with it", wave.size[0] < was[0] * 0.95 && near(wave.size[1], was[1], 1e-6)); }
  // ---- a body made of two drawings
  { const l = K.fromShape("car"), p = l.parts[0], c = T.compile(K.toShape(l), true); check("a hull is no drawing for the pad, and it can become any other body", p.k === "hull" && K.bodyOf(p) === "hull" && ["ball", "box", "tube", "wedge"].every((b) => { const m = K.fromShape("car"); return K.become(m, 0, b) && K.bodyOf(m.parts[0]) === b && m.parts[0].keel === undefined && !sound(m, 0.004).length; }));
    const top = K.outline(l).list.find((f) => f.k === "hull"); check("in the list it shows its side", top.path.length === 1 && c.dist(0, 0.09, 0) < 0);
    K.finish(l, 0, { edge: 0.01 }); check("its edges are rounded above and below at once", p.edge === 0.01 && p.keel === 0.01 && near(K.decode(K.encode(l)).parts[0].keel, 0.01, 1e-9)); }
  // ---- single edges
  { const bodies = ["box", "tube", "cone", "wedge", "wing"], one = (k) => { const l = K.fresh(); if (k !== "ball") K.become(l, 0, k); return l; }, vol = (l) => { const s = K.skin(); s.update(compiled(l), l.floor); return mesh(s); };
    check("a ball has no edges, a box twelve, the others as many as one sees", ["ball", ...bodies].map((k) => K.rimIds(one(k).parts[0]).length).join() === "0,12,2,2,5,2", ["ball", ...bodies].map((k) => K.rimIds(one(k).parts[0]).length).join());
    for (const k of bodies) {
      const l = one(k), p = l.parts[0], ids = K.rimIds(p), was = vol(l), plain = K.encode(l), less = ids.map((id) => { const c = K.decode(plain); K.rim(c, 0, id, 0.6 * K.rimOf(c.parts[0], id).most); const m = vol(c); return m.open ? NaN : was.vol - m.vol; });
      check(k + ": every edge made round takes clay away, and the skin stays closed", less.every((v) => v > 1e-6 && v < 0.3 * was.vol), less);
      // the lines a finger touches lie on the clay
      ids.forEach((id, n) => K.rim(l, 0, id, 0.01 + 0.006 * n)); const c = compiled(l); let far = 0;
      for (const { segs } of K.rimLines(p)) for (const [a, b, u, v] of segs) { far = Math.max(far, Math.abs(c.dist(...a)), Math.abs(c.dist(...b))); if (![...a, ...b, ...u, ...v].every(Number.isFinite) || !near(Math.hypot(...u), 1, 1e-6)) far = 9; }
      check(k + ": the lines of its edges lie on the skin, half a millimetre at the most", far < 0.006, far);
      const text = K.encode(l), back = K.decode(text); check(k + ": its edges come back from the text", !!back && K.encode(back) === text && ids.every((id) => near(K.rimOf(back.parts[0], id).r, K.rimOf(p, id).r, 1e-4)) && text.length > plain.length);
      K.finish(l, 0, { edge: 0.02 }); check(k + ": all edges at once are the same again", ids.every((id) => near(K.rimOf(p, id).r, k === "cone" && id < T.NOOK ? 0 : Math.min(0.02, K.rimOf(p, id).most), 1e-6)) && (!p.rims || k === "cone" || k === "wedge"), p.rims);
    }
    { const l = one("box"), p = l.parts[0], q = K.partner(p, 3); K.rim(l, 0, 3, 0.05); const c = compiled(l), m = [p.size[1] - 0.003, p.size[2] - 0.003];
      check("one edge of a box is round, its neighbours stay sharp", c.dist(0, m[0], m[1]) > 0.01 && c.dist(0, m[0], -m[1]) < 0 && c.dist(0, -m[0], m[1]) < 0 && q !== 3);
      K.rim(l, 0, q, 0.05); const d = compiled(l), r = dice(5); let uneven = 0; for (let i = 0; i < 4000; i++) { const w = [0, 1, 2].map((a) => (r() - 0.5) * 2.4 * p.size[a]); uneven = Math.max(uneven, Math.abs(d.dist(...w) - d.dist(w[0], w[1], -w[2]))); }
      check("with its partner the body is the same on both sides", uneven < 1e-9, uneven);
      check("no edge gets rounder than the body allows", K.rim(l, 0, 3, 9) <= 0.98 * Math.min(p.size[1], p.size[2]) + 1e-9); }
    { const l = one("box"), p = l.parts[0]; K.move(l, 0, 1, [0, 0, 0.2]); p.soft = 0; K.turn(l, 0, 0, 20); K.turn(l, 0, 1, 30); K.rim(l, 0, 7, 0.04); K.rim(l, 0, 0, 0.02); const both = compiled(l), r = dice(6); K.mirror(l, 0, false, -1); const lone = compiled(l); let off = 0;
      for (let i = 0; i < 4000; i++) { const w = [0, 1, 2].map((a) => l.parts[0].at[a] + (r() - 0.5) * 0.3); if (w[2] > -0.05) continue; const a = both.dist(...w), b = lone.dist(...w); if (Math.abs(b) < 0.02) off = Math.max(off, Math.abs(a - b)); }
      check("a turned part on the other side has its edges mirrored", off < 1e-6, off); }
    { const l = K.fresh(), sq = K.FLAT.square.map(([x, y]) => [0.2 * x, 0.1 * y]), i = K.sketch(l, [sq], false, -1), p = l.parts[i];
      check("a drawing pulled out has softened sides from the start", K.rimOf(p, 0).r > 0.004 && near(K.rimOf(p, 0).r, K.rimOf(p, 1).r, 1e-9), K.rimOf(p, 0));
      K.rim(l, i, 0, 0.03); K.rim(l, i, 1, 0.03); K.rim(l, i, T.NOOK, 0.05); K.sketch(l, [sq], false, i); const kept = K.rimOf(p, T.NOOK).r; K.sketch(l, [K.FLAT.circle.map(([x, y]) => [0.2 * x, 0.1 * y])], false, i);
      check("opened in the pad and not changed it keeps its edges, drawn anew it keeps only the sides", near(kept, 0.05, 1e-4) && near(K.rimOf(p, 0).r, 0.03, 1e-4) && !K.rimIds(p).some((id) => id >= T.NOOK && K.rimOf(p, id).r > 0), [kept, p.rims]); }
    { const l = K.fromShape("car"); K.rim(l, 0, 1, 0.04); K.rim(l, 0, 0, 0.02); const air = l.air.find((h) => h.k === "hull"); check("car: what the air sees gets the same edges", near(air.edge, 0.04, 1e-9) && near(air.keel, 0.02, 1e-9), air); }
    // texts with edges that cannot be
    { const l = one("box"); K.rim(l, 0, 5, 0.03); K.rim(l, 0, 9, 0.03); const raw = atob(K.encode(l).replace(/-/g, "+").replace(/_/g, "/")), put = (at, v) => btoa(raw.slice(0, raw.length + at) + String.fromCharCode(v) + (at === -1 ? "" : raw.slice(raw.length + at + 1))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
      check("an edge that is not there, twice the same edge or a negative rounding is refused", !!K.decode(put(-1, raw.charCodeAt(raw.length - 1))) && !K.decode(put(-3, 40)) && !K.decode(put(-3, 5)) && !K.decode(put(-2, 200)) && !K.decode(K.encode(l).slice(0, -3))); } }
  // ---- many colours
  { const l = K.fresh(); while (l.parts.length < 30) K.add(l, [0.14, 0, 0], [1, 0, 0], 0); l.parts.forEach((p, i) => { p.color = "#" + (0x102030 + i * 0x070503).toString(16).padStart(6, "0"); }); l.marks = Array.from({ length: 20 }, (v, i) => ({ hold: 0, side: 1, twin: i % 2 > 0, at: [0, 0, 0], size: [0.01, 0.01, 0.01], color: "#" + (0xf01020 - i * 0x010203).toString(16) }));
    const b = K.decode(K.encode(l)); check("fifty colours in one lump, all of them come back", !!b && b.parts.every((p, i) => p.color === l.parts[i].color) && b.marks.every((m, i) => m.color === l.marks[i].color && m.twin === l.marks[i].twin)); }

  // ---- the skin says what a finger touches
  l = K.fromShape("car"); const skin = K.skin(); skin.update(compiled(l), true);
  const wheel = l.parts.findIndex((p) => p.k === "disc"), w = l.parts[wheel].at, high = w[1] + 0.85 * l.parts[wheel].size[1], one = skin.hit([w[0], high, 2], [0, 0, -1]), other = skin.hit([w[0], high, -2], [0, 0, 1]);
  check("a finger on a wheel holds that wheel, on either side", one && other && one.id === wheel && other.id === wheel && one.side === 1 && other.side === -1 && near(one.normal[2], 1, 0.02) && near(one.at[2], w[2] + l.parts[wheel].size[2], 0.002), { one, other });
  check("beside the clay there is nothing", skin.hit([0, 0.6, 2], [0, 0, -1]) === null && skin.hit([0, 5, 2], [0, 1, 0]) === null);
  skin.choose(wheel); let lit = 0, off = 0; for (let k = 0; k < skin.top; k++) if (skin.cell[k] >= 0) { const long = Math.hypot(skin.data[9 * k + 3], skin.data[9 * k + 4], skin.data[9 * k + 5]); if (skin.who[k] === wheel ? near(long, 2, 0.01) : near(long, 1, 0.01)) lit++; else off++; }
  check("the chosen part glows, the rest does not", lit > 1000 && off === 0, { lit, off });

  // ---- long series of random work
  for (const s of await Promise.all(jobs)) {
    check(s.name + ": 60 random changes, everything stays sound", s.count === 0, s.notes);
    check(s.name + ": undo and redo go through all of them", s.back);
    check(s.name + ": the skin made in pieces is the skin made at once", s.stale.lone === 0 && s.stale.tris === 0 && s.stale.far < 5e-4 && s.stale.bend < 0.12 && s.stale.tint < 0.02, s.stale);
    check(s.name + ": it is closed and has its outside out", s.open === 0 && s.vol > 0, `${s.parts} parts, a change takes ${s.ms.toFixed(0)} ms, at most ${s.slowest.toFixed(0)}` + (s.open || s.vol <= 0 ? " OPEN " + s.open + " " + s.vol : ""));
  }
  console.log((failed ? failed + " FAILED" : "all passed") + ", " + ((Date.now() - t0) / 1000).toFixed(0) + " s");
  process.exit(failed ? 1 : 0);
})();
