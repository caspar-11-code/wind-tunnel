/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Plays every lesson of the course without a browser, with the code the page uses:
     node tools/verify-course.js            (all lessons on both grids)
     node tools/verify-course.js 2.3 3.4    (only these)
   For each: nothing is done at the start, the sample solution does the task, and the numbers the texts speak of are
   the ones that come out. Then the texts: both languages have the same parts, and the tests the right number of answers. */
"use strict";
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads"), os = require("os"), path = require("path");
const ROOT = path.join(__dirname, ".."), { createSim } = require(path.join(ROOT, "sim.js")), LAB = require(path.join(ROOT, "lab.js")), C = require(path.join(ROOT, "course.js"));
const f = (v, d = 2) => +(+v).toFixed(d);

function play(id, ny) {
  const L = C.lesson(id), out = [], note = {}, say = (ok, what) => out.push([ok, what]);
  const b = LAB.createBench((n) => createSim(2 * n, n), ny), run = (n) => { for (let k = 0; k < n; k += 10) b.step(10); };
  const start = () => { const v = { ...L.v }; for (const k in L.knobs) v[k] = L.knobs[k].v; b.load(L.scene, v); if (L.probe) b.look(L.probe.x, L.probe.y); };
  const see = L.parts.map((p, k) => [p, k]).filter(([p]) => p.see), nums = L.parts.map((p, k) => [p, k]).filter(([p]) => p.num);
  start(); if (see.length) run(5000);
  for (const [p, k] of see) say(!p.see(b), `part ${k + 1} is not done at the start`);
  if (L.measure) {
    for (const x of L.solve[0](b)) { b.set(Object.keys(L.knobs)[0], x); b.measure(L.measure); while (b.job) b.step(10); }
    note.points = b.points.map((p) => p.map((v) => f(v)));
    say(see.every(([p]) => p.see(b)), "the sample measurements are enough");
    if (id === "3.4") { const t = C.doubled(b.points), three = b.points[2][1] / b.points[0][1]; note.twice = f(t); note.thrice = f(three); say(Math.abs(t - 4) < 0.45, "twice the wind, about four times the force"); say(Math.abs(three - 9) < 1.4, "three times the wind, about nine times"); }
  } else for (const [p, k] of see) {
    const act = L.solve[k];
    const seek = act(b);                                      // some solutions have to look for the place again while the flow changes
    let t = 0, held = 0;
    while (t < 16000 && held < 600) { if (seek && held === 0 && t % 500 === 0) seek(b); b.step(10); t += 10; held = p.see(b) ? held + 10 : 0; }
    say(held >= 600, `part ${k + 1} is done by the sample solution`);
    note["part" + (k + 1)] = { steps: t, ...(b.spot ? { v: f(b.spot.v), p: f(b.spot.p), sum: f(b.spot.sum) } : {}), ...(b.sims.length > 1 ? { ratio: f(b.ratio()) } : {}), ...(p.keep ? { keep: f(p.keep(b), 3) } : {}), re: f(b.re(), 0) };
  }
  for (const [p, k] of nums) {
    const { v, by, traps } = p.num, mine = L.solve[k];
    say(Math.abs(mine - v) <= by, `part ${k + 1}: the sample answer is right`);
    say(traps.every(([w]) => Math.abs(w - v) > by), `part ${k + 1}: the known mistakes are not`);
  }
  // what the texts say
  if (id === "1.1") { let best = 0; for (let x = 0.2; x < 0.6; x += 0.01) for (let y = 0.05; y < 0.95; y += 0.01) { const r = LAB.probe(b.main, x, y); if (!r.solid) best = Math.max(best, r.v); } note.best = f(best); say(best > 1.4 && best < 1.65, "the air beside the cylinder is about 1.5 times as fast"); }
  if (id === "2.1") { const [a, c] = [note.part1.keep, note.part2.keep]; say(a / c > 1.6, "the thick fluid is slowed much further from the wall"); }
  if (id === "2.3") {
    const rhythm = (S) => { const box = S.bbox, at = box.maxx + Math.round(2 * S.charLength()) + Math.round(S.ny / 2) * S.nx; let c = 0, p = 0, q = 0, was = 0; for (let i = 0; i < 16000; i++) { S.step(); const v = S.uy[at]; if (i && was < 0 && v >= 0) { c++; p = p || i; q = i; } was = v; } return (c - 1) / (q - p) * S.charLength() / S.u0; };
    const [a, c] = b.sims.map(rhythm); note.strouhal = [f(a, 3), f(c, 3)]; say(Math.abs(a / c - 1) < 0.15, "both wakes keep the same rhythm");
  }
  if (id === "3.1") for (const s of ["circle", "airfoil"]) { b.set("shape", s); run(8000); note[s] = f(b.ratio()); }
  if (id === "3.1") say(note.circle > 0.3 && note.part1.ratio > 0.14 && note.part1.ratio < 0.24 && note.airfoil < 0.1, "cylinder, ellipse, airfoil: each better than the one before");
  if (id === "3.2") for (const s of ["circle", "ellipse", "airfoil", "strip"]) { b.set("shape", s); run(6000); const g = b.gauge(); note[s] = f(g.rub / g.whole); }
  if (id === "3.2") say(note.circle < 0.4 && note.ellipse < 0.63 && note.strip > 0.65, "friction: little on the cylinder, half on the ellipse, most on thin things");
  return { id, ny, out, note };
}

if (!isMainThread) parentPort.postMessage(play(...workerData));
else {
  const only = process.argv.slice(2), ids = C.LESSONS.map((l) => l.id).filter((id) => !only.length || only.includes(id)), t = Date.now();
  const small = (id) => { const L = C.lesson(id), v = { ...L.v }; for (const k in L.knobs) v[k] = L.knobs[k].v; const s = L.scene(v); return s.light || s.tunnels.length > 1; };       // these stand on the small grid everywhere
  const queue = ids.flatMap((id) => (small(id) ? [[id, 82]] : [[id, 116], [id, 82]])), done = []; let left = queue.length, failed = 0;
  const check = (ok, what) => { if (!ok) { failed++; console.log("FAIL  " + what); } };
  const finish = () => {
    done.sort((a, b) => a.id.localeCompare(b.id) || b.ny - a.ny);
    for (const r of done) { for (const [ok, what] of r.out) check(ok, `${r.id} on ${r.ny} rows: ${what}`); console.log(`${r.out.every(([ok]) => ok) ? "PASS" : "FAIL"}  ${r.id} (${r.ny})  ${JSON.stringify(r.note)}`); }
    texts(check);
    console.log(failed ? failed + " FAILED" : "All checks passed", ((Date.now() - t) / 1000).toFixed(0) + " s");
    process.exitCode = failed ? 1 : 0;
  };
  const next = () => { const job = queue.shift(); if (!job) return; const w = new Worker(__filename, { workerData: job }); w.on("message", (r) => { done.push(r); if (!--left) finish(); next(); }); w.on("error", (e) => { failed++; console.log("FAIL  " + job + " " + e.stack); if (!--left) finish(); next(); }); };
  for (let k = 0; k < Math.min(8, Math.max(2, os.cpus().length - 2)); k++) next();
}

function texts(check) {
  let T; try { T = require(path.join(ROOT, "lessons.js")); } catch (e) { if (e.code === "MODULE_NOT_FOUND") { console.log("(no texts yet)"); return; } throw e; }
  const keys = (o, at = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, at + k + ".") : [at + k])).sort();
  const pl = keys(T.pl), en = keys(T.en), odd = [...pl.filter((k) => !en.includes(k)), ...en.filter((k) => !pl.includes(k))];
  check(!odd.length, "the two languages differ in " + odd.slice(0, 8).join(", "));
  for (const lang of ["pl", "en"]) {
    for (const L of C.LESSONS) {
      check(L.parts.every((p) => p.num || p.now), L.id + ": a number beside every condition");
      const x = T[lang].lessons[L.id], at = `${lang} ${L.id}: `;
      if (!x) { check(false, at + "no text"); continue; }
      check(x.answers.length === L.guess[0] && L.guess[1] < L.guess[0], at + "answers of the guess"); check(x.parts.length === L.parts.length, at + "parts of the task");
      for (const p of L.parts) if (p.num) for (const [, k] of p.num.traps) check(!!x[k], at + "hint " + k);
      for (const k of ["title", "guess", "look", "why", "use", "keep"]) check(!!x[k], at + k);
    }
    for (const n in C.TESTS) { const q = T[lang].tests[n]; check(q && q.length === C.TESTS[n].length && q.every((o, k) => o.a.length === 3 && C.TESTS[n][k] < 3 && o.why && C.lesson(o.from)), `${lang}: test ${n}`); }
    const all = JSON.stringify(T[lang]); check(!/[–—]/.test(all), lang + ": long dashes"); check(!/[\u{1F300}-\u{1FAFF}]/u.test(all), lang + ": emoji");
  }
}
