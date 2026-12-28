/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Checks every "Guess the flow" case against the solver that the page itself uses:
     node tools/verify-quiz.js
   The cases are read straight from app.js. Each one runs on the desktop and on the phone
   grid, two-shape cases also in both orders. The answer has to hold twice: when the
   verdict appears (what the player sees) and later, once the flow has settled. */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const { createSim, EX, EY } = require("../sim.js");

const app = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
const cut = (from, to) => app.slice(app.indexOf(from), app.indexOf(to));
const { QUIZ_BANK, QTYPES } = new Function(cut("  const QUIZ_BANK = [", "  const QKEY =") + "return { QUIZ_BANK, QTYPES };")();
const u0Of = (s) => 0.03 + (s - 20) / 80 * 0.06, nuOf = (v) => 0.012 + (v / 100) * 0.14;
const GRIDS = { desktop: { ny: 116, spf: 10 }, phone: { ny: 82, spf: 7 } };

function run({ k, grid, flip }) {
  const sc = QUIZ_BANK[k], { ny, spf } = GRIDS[grid], nx = 2 * ny, S = createSim(nx, ny);
  const parts = sc.win ? (flip ? [sc.lose, sc.win] : [sc.win, sc.lose]).map((p, k) => ({ aoa: 0, scale: 0.82, ...p, cx: 0.34, cy: 0.5 + (k ? -1 : 1) * (p.off || 0.2) }))
    : sc.type === "tandem" ? [0.24, 0.50].map((cx) => ({ shape: sc.shape, aoa: 0, scale: 0.82, cx, cy: 0.5 })) : null;
  S.setParams(u0Of(sc.speed), nuOf(sc.visc));
  S.resetFlow();
  if (parts) S.stampTwo(parts[0], parts[1]); else S.stampPreset(sc.shape, sc.aoa);
  S.resetFlow(); S.kick();

  const ms = QTYPES[sc.type].ms + (sc.answer === "street" ? 2400 : 0);
  const verdict = Math.floor(ms * 0.055), late = 620, N = nx * ny;     // 55 frames a second, so a slower screen is covered too
  const box = S.bbox, u0 = S.u0, L = S.charLength(), out = {};
  const probe = (x, y) => Math.min(nx - 2, Math.round(x)) + Math.round(y) * nx;
  const radius = (p) => Math.max(5, Math.round(ny * 0.11 * p.scale));
  const probes = sc.type === "wake" ? [probe(box.maxx + 2 * L, (box.miny + box.maxy) / 2)]
    : sc.type === "size" ? parts.map((p) => probe(nx * p.cx + 5 * radius(p), ny * p.cy)) : [];
  const trace = probes.map(() => []);
  let acc = null;
  const start = () => { acc = { f: [[0, 0], [0, 0]], v: new Float32Array(N), p: new Float32Array(N), n: 0 }; };
  function sample() {
    for (const { i, d } of S.boundaryLinks) {
      const x = i % nx, y = i / nx, p = (S.rho[i] - 1) / 3;
      const side = !parts ? 0 : parts[0].cy === parts[1].cy ? +(x > nx * 0.37) : +(y < ny / 2);
      acc.f[side][0] += p * EX[d]; acc.f[side][1] += p * EY[d];
    }
    for (let i = 0; i < N; i++) { acc.v[i] += Math.hypot(S.ux[i], S.uy[i]); acc.p[i] += S.rho[i] - 1; }
    acc.n++;
  }
  function judge(at) {
    if (probes.length) {
      const w = trace.map((t) => { const s = t.slice(Math.max(60, at - 130), at); return (Math.max(...s) - Math.min(...s)) / u0; });
      const say = "wobble " + w.map((x) => x.toFixed(3)).join(" / ");
      if (sc.type === "wake") return { ok: sc.answer === "street" ? w[0] > 0.2 : w[0] < 0.06, say };
      const [win, lose] = flip ? [w[1], w[0]] : w;
      return { ok: win > 0.2 && lose < 0.5 * win && (at < late || lose < 0.12), say };
    }
    const f = acc.f.map((g) => g.map((x) => x / acc.n)), q = 0.5 * u0 * u0 * L;
    if (sc.type === "lift") {
      const cl = f[0][1] / q, got = cl > 1.2 ? "up" : cl < -1.2 ? "down" : Math.abs(cl) < 0.4 ? "zero" : "unclear";
      return { ok: got === sc.answer, say: "lift " + cl.toFixed(2) };
    }
    if (parts) {
      const lift = sc.type === "lift2", v = f.map((g) => g[lift ? 1 : 0]);
      const [win, lose] = sc.type === "tandem" ? [v[1], v[0]] : flip ? [v[1], v[0]] : v;
      return { ok: lift ? win > 0 && win > 1.3 * lose : lose > 0 && win < 0.8 * lose, say: (lift ? "lift " : "drag ") + win.toFixed(3) + " vs " + lose.toFixed(3) };
    }
    const R = 14, pressure = sc.type === "press" || sc.type === "low", sign = sc.type === "low" ? -1 : 1, F = pressure ? acc.p : acc.v;
    const top = (x0, x1, y0, y1) => {
      let m = -Infinity;
      for (let y = Math.max(2, y0); y <= Math.min(ny - 3, y1); y++) for (let x = Math.max(2, x0); x <= Math.min(nx - 3, x1); x++) if (!S.barrier[x + y * nx]) m = Math.max(m, sign * F[x + y * nx] / acc.n);
      return m;
    };
    const above = top(box.minx, box.maxx, box.maxy + 1, box.maxy + R), below = top(box.minx, box.maxx, box.miny - R, box.miny - 1);
    const zones = sc.type === "fast2" ? { above, below }
      : { front: top(box.minx - R, box.minx - 1, box.miny, box.maxy), side: Math.max(above, below), back: top(box.maxx + 1, box.maxx + R, box.miny, box.maxy) };
    const [best, next] = Object.entries(zones).sort((a, b) => b[1] - a[1]), unit = pressure ? 1.5 * u0 * u0 : u0;
    return { ok: best[0] === sc.answer && (best[1] - next[1]) / unit > 0.08, say: Object.entries(zones).map(([z, v]) => z + " " + (sign * v / unit).toFixed(2)).join(", ") };
  }
  for (let f = 1; f <= late; f++) {
    if (f === verdict - 30 || f === late - 30) start();
    for (let s = 0; s < spf; s++) S.step();
    probes.forEach((p, j) => trace[j].push(S.uy[p]));
    if (acc) sample();
    if (f === verdict) { out.seen = judge(f); acc = null; }
  }
  out.settled = judge(late);
  return { k, grid, flip, ok: out.seen.ok && out.settled.ok && !S.unstable(), ...out };
}

if (!isMainThread) {
  parentPort.on("message", (job) => parentPort.postMessage(run(job)));
} else {
  const jobs = [];
  QUIZ_BANK.forEach((sc, k) => Object.keys(GRIDS).forEach((grid) => (sc.win ? [false, true] : [false]).forEach((flip) => jobs.push({ k, grid, flip }))));
  const total = jobs.length, all = [], count = Math.min(total, Math.max(1, os.cpus().length - 2));
  const name = (sc) => [sc.type, sc.win ? (sc.win.name || sc.win.shape) + " > " + (sc.lose.name || sc.lose.shape) : sc.shape + (sc.aoa ? " " + sc.aoa + "°" : ""), sc.speed + "/" + sc.visc, sc.answer || ""].join("  ");
  for (let n = 0; n < count; n++) {
    const w = new Worker(__filename), next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else w.terminate(); };
    w.on("message", (r) => { all.push(r); if (all.length === total) report(); next(); });
    next();
  }
  function report() {
    all.sort((a, b) => a.k - b.k || a.grid.localeCompare(b.grid) || a.flip - b.flip);
    for (const r of all) if (!r.ok || process.argv.includes("-v")) console.log((r.ok ? "ok   " : "FAIL ") + "#" + r.k + " " + name(QUIZ_BANK[r.k]) + "  [" + r.grid + (r.flip ? ", swapped" : "") + "]  at the verdict: " + r.seen.say + "  settled: " + r.settled.say);
    const bad = new Set(all.filter((r) => !r.ok).map((r) => r.k));
    console.log(QUIZ_BANK.length + " cases, " + total + " runs: " + (bad.size ? bad.size + " cases FAILED" : "every answer holds"));
    process.exitCode = bad.size ? 1 : 0;
  }
}
