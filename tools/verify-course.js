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
    while (t < (L.scene(b.v).swift ? 45000 : 16000) && held < 600) { if (seek && held === 0 && t % 500 === 0) seek(b); b.step(10); t += 10; held = p.see(b) ? held + 10 : 0; }
    say(held >= 600, `part ${k + 1} is done by the sample solution`);
    const kept = p.keep && p.keep(b); note["part" + (k + 1)] = { steps: t, ...(b.spot ? { v: f(b.spot.v), p: f(b.spot.p), sum: f(b.spot.sum) } : {}), ...(b.sims.length > 1 ? { ratio: f(b.ratio()) } : {}), ...(p.keep ? { keep: typeof kept === "number" ? f(kept, 3) : kept } : {}), re: f(b.re(), 0) };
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
  // chapters 4 to 6
  const now = (o) => { for (const k in o) b.set(k, o[k]); run(b.need * 10 + 500); return b.gauge(); };
  if (id === "4.2") { const [[, a], , [, c]] = b.points; note.strouhal = b.points.map(([v, hz]) => f(hz * 0.005 / v, 3)); say(c / a > 2.6 && c / a < 3.6, "three times the wind, about three times the tone"); say(note.strouhal.every((s) => s > 0.17 && s < 0.24), "the Strouhal number is about 0.2"); }
  if (id === "4.3") { const b2 = LAB.createBench((n) => createSim(2 * n, n), ny); const swing = (add) => { b2.load(L.scene, {}); add(b2); for (let k = 0; k < 9000; k += 10) b2.step(10); return f(C.calmer(b2)); }; note.short = swing((q) => C.fin(q, 0.57, 0.14)); note.nose = swing((q) => C.fin(q, 0.3, 0.14)); say(note.short > 0.5 && note.nose > 0.5, "a short fin and a nose do not calm it"); }
  if (id === "4.4") { const s = b.main.lab.spring; run(12000); note.swing = f(s.swing, 1); note.rate = f(s.rate); say(s.swing > 35 && s.swing < 55, "the deck swings to about 45 degrees, as the real one"); say(Math.abs(s.rate - 0.2) < 0.035, "in its own rhythm, not in that of the vortices");
    const S = createSim(2 * ny, ny); LAB.putMask(S, LAB.maskOf(S, "deck", {})); S.setParams(0.06, 0.06 * ny / 2460); S.resetFlow(); S.kick(); const g = LAB.createSwing(S); for (let k = 0; k < 22000; k++) { S.step(); if (k % 10 === 0) g.sample(); } const sec = (68 / 3.6) / (12 / (0.44 * ny)) / 0.06; note.vortices = f(sec / g.period()); say(note.vortices > 0.75 && note.vortices < 1.2, "a deck that stands still sheds about one pair a second");
    b.load(L.scene, { kmh: 40 }); run(30000); note.slow = f(b.main.lab.spring.swing, 1); say(note.slow < 6, "at 40 km/h it only trembles"); }
  if (id === "4.5") { now({ gap: 6, side: 0 }); note.far = [f(b.ratio()), f(b.pull(1, "front") / b.pull(0))]; now({ gap: 2, side: 1 }); note.aside = f(b.ratio()); now({ gap: 2, side: 0 }); note.near = [f(b.ratio()), f(b.pull(1, "front") / b.pull(0))]; say(note.far[0] > 0.55 && note.near[0] < 0.1 && note.near[1] < 0.9 && note.aside > 0.6, "close behind almost no drag, far or aside most of it, and the front one gains too"); }
  if (id === "5.1") { note.lift = [-5, 0, 6, 12].map((a) => f(now({ angle: a }).lift)); say(note.lift[0] < -0.1 && Math.abs(note.lift[1]) < 0.12 && note.lift[2] > 0.35 && note.lift[3] > 0.75, "the lift follows the angle"); }
  if (id === "5.3") { note.race = [0, 4, 8, 12].map((a) => { now({ angle: a }); b.go(); while (!b.race.done && b.race.t < 6000) b.step(10); return f(b.race.lead); }); say(note.race[0] < 0.05 && note.race[1] > 0.02 && note.race[2] > 0.1 && note.race[3] > note.race[2], "the more lift, the more the upper puff wins"); }
  if (id === "5.4") { const at = (x) => b.points.find((p) => p[0] === x)[1]; note.times = f(at(16) / at(8)); say(Math.abs(note.times - 2) < 0.4 && Math.abs(at(0)) < 0.1, "twice the angle, about twice the lift"); }
  if (id === "5.6") { now({ shape: "wing", angle: -10 }); note.plain = f(-b.ratio("lift")); say(note.plain < 0.9, "the wing that is not turned over does not press enough at 10 degrees"); }
  if (id === "6.1") { const top = C.peak(b.points); note.top = top.map((v) => f(v)); say(top[0] >= 8 && top[0] <= 16, "the best angle is in the middle"); }
  if (id === "6.2") { now({ angle: 20 }); note.twenty = [f(b.ratio("lift")), f(b.ratio())]; say(note.twenty[1] > note.twenty[0] + 0.3 && note.twenty[1] > 2.5, "from 10 to 20 degrees the drag grows more than the lift"); }
  if (id === "6.3") { note.apart = [4, 8, 12, 16, 20].map((a) => f(now({ angle: a }).apart)); say(note.apart[0] > 0.9 && note.apart[2] < note.apart[0] && note.apart[4] < 0.35, "the steeper, the nearer to the nose the air leaves"); }
  if (id === "6.4") { now({ thick: 14, bend: 2 }); note.thick = [8, 12, 16].map((a) => { const g = now({ angle: a }); return [f(g.lift), f(g.lift / g.whole, 1)]; }); say(note.thick.every(([l, q]) => l < 0.9 || q < 3.4), "the angle alone is not enough"); }
  return { id, ny, out, note };
}

if (!isMainThread) parentPort.postMessage(play(...workerData));
else {
  const only = process.argv.slice(2), ids = C.LESSONS.map((l) => l.id).filter((id) => !only.length || only.includes(id)), t = Date.now();
  const small = (id) => { const L = C.lesson(id), v = { ...L.v }; for (const k in L.knobs) v[k] = L.knobs[k].v; const s = L.scene(v); return s.light ?? s.tunnels.length > 1; };       // these stand on the small grid everywhere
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
  for (let k = 0; k < Math.min(+process.env.THREADS || 8, Math.max(2, os.cpus().length - 2)); k++) next();
}

function texts(check) {
  // a chart says everything the page needs to draw it
  for (const l of C.LESSONS) if (l.chart) { const o = l.chart; check(!!(o.x && o.y && o.max && o.ticks && o.ticks.length > 2 && o.ticks.every((x) => x >= (o.min || 0) && x <= o.max) && l.measure), l.id + ": the chart is not complete"); }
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
