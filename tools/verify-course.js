/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Plays every lesson of the course without a browser, with the code the page uses:
     node tools/verify-course.js            (all lessons on both grids)
     node tools/verify-course.js 2.3 3.4    (only these)
   For each: nothing is done at the start, the sample solution does the task, and the numbers the texts speak of are
   the ones that come out. Then the texts: both languages have the same parts, and the tests the right number of answers.
   The lessons in the 3D tunnel need a graphics card: verify-ui.js plays them (course7 to course12). Here only their
   sums are worked out again and their shapes are built, those of the projects in the way a visitor would build them. */
"use strict";
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads"), os = require("os"), path = require("path");
const ROOT = path.join(__dirname, ".."), { createSim } = require(path.join(ROOT, "sim.js")), LAB = require(path.join(ROOT, "lab.js")), C = require(path.join(ROOT, "course.js"));
const f = (v, d = 2) => +(+v).toFixed(d);

// The sums of the lessons in the 3D tunnel, worked out here from the numbers in their texts, not with the code of the page.
const sums = {
  "7.1": (say) => say(165 * (20 / 10) ** 2 === 660, "twice the wind, four times the force"),
  "7.2": (say) => say(Math.abs(250 / 60 * 2 - 8.3) < 0.05, "two minutes at 250 km/h"),
  "7.3": (say) => say(Math.abs(330 * 9.81 / 108 - 30) < 0.05, "weight through drag"),
  "7.4": (say) => say(Math.abs(6 * 8 * 0.05 - 2.4) < 1e-9, "five per cent of eight hours"),
  "8.1": (say, note) => {
    say(Math.abs((1650 - 900) * 40 / 10000 - 3) < 1e-9, "the climb of the other aeroplane");
    const at = (thrust, kmh) => C.flight({ thrust, kmh }), glide = []; for (let v = 90; v <= 220; v += 5) glide.push([v, at(0, v)]);
    const best = Math.max(...glide.map(([, o]) => o.lift / o.drag)), slow = glide.reduce((a, b) => (b[1].climb > a[1].climb ? b : a)); note.ld = f(best, 1); note.sinks = [slow[0], f(slow[1].climb, 1)];
    say(Math.abs(best - 11.6) < 0.15, "it glides 11.6 m for each metre of height, as a Skyhawk does"); say(slow[1].climb > -3.5 && slow[1].climb < -2, "there is a speed at which it sinks slowly enough");
    say(Math.abs(at(0, 130).weight - 10791) < 1, "the weight in the text"); const up = at(2000, 140); note.up = [f(up.lift), f(up.weight), f(up.climb, 1)]; say(up.lift < up.weight && up.lift > 0.98 * up.weight, "in a climb the lift is a little less than the weight");
    say([180, 200, 220].some((v) => { const d = at(Math.round(at(0, v).drag / 50) * 50, v); return Math.abs(Math.round(d.drag / 50) * 50 - d.drag) <= 35; }), "level flight can be set with steps of 50 N");
  },
  "8.2": (say) => say(160 * (53 - 38) === 2400, "the thrust of the propeller"),
  "8.3": (say, note) => { say(350 * (360 - 80) === 98000, "the thrust of the engine"); const j = C.jetOf(2.2); note.jet = [f(j.mass, 0), f(j.thrust / 1000, 1)]; say(Math.abs(j.mass - 1.2 * 1.3 * 176) < 1 && Math.abs(j.thrust - j.mass * 96) < 1, "thrust is mass a second times the gain of speed"); },
  "8.4": (say) => { say(Math.abs(500 * 9.81 / 50 - 98) < 0.2, "the drag of the glider"); say(60 * 9.81 / 16 > 36.05 && 60 * 9.81 / 17 < 36.05, "60 tonnes on 36 kN need an L/D of 17"); },
  "9.1": (say) => { say(Math.abs(0.5 * 1.2 * (130 / 3.6) ** 2 - 780) < 20, "the full push at 130 km/h"); say(780 * 0.4 * 2 === 624, "the roof"); },
  "9.2": (say) => { const L = C.lesson("9.2").parts[2].num; say(Math.abs(L.v - 13) < 0.01, "the van"); },
  "9.3": (say) => say(Math.abs(520 / 4 * 36.1 / 1000 - 4.7) < 0.05, "the power of the wheels"),
  "9.4": (say) => say(Math.abs(0.6 * 15 * 15 * 28 * 1.2 / 1000 - 4.5) < 0.05, "the push on the side of the truck"),
  "9.5": (say, note) => {
    const per = (v, cd) => 0.5 * 1.2 * (v / 3.6) ** 2 * cd * 2.2 / 36; note.per100 = [100, 130, 140].map((v) => f(C.carCost(v, 0.3).per100, 1));
    say([100, 130, 140].every((v) => Math.abs(C.carCost(v, 0.3).per100 / per(v, 0.3) - 1) < 0.03), "newtons through 36 are kWh on 100 km"); say(Math.abs(C.carCost(100, 0.3).per100 - 8.5) < 0.06 && Math.abs(C.carCost(130, 0.3).per100 - 14.3) < 0.06, "the numbers in the text");
    say(Math.abs(60 / 21.3 * 100 - 282) < 1, "how far the car goes"); say(Math.abs(C.carCost(140, 0.3).power / C.carCost(100, 0.3).power - 2.74) < 0.02, "the power grows almost 3 times");
  },
  "10.1": (say) => say(Math.abs(900 * 200 / 3.6 / 1000 - 50) < 1e-9, "the power of the rear wing"),
  "10.2": (say) => say(5000 * (300 / 150) ** 2 === 20000, "twice the speed, four times the downforce"),
  "10.3": (say, note) => {
    const top = (down) => C.corner({ down, radius: 100 }), by = (kmh, down) => { const v = kmh / 3.6, press = down * (kmh / 200) ** 2; return 800 * v * v / 100 - 1.5 * (800 * 9.81 + press); };      // what the bend needs, less what the tyres hold
    for (const down of [0, 2000, 5000, 8500, 9000]) say(Math.abs(by(top(down).kmh, down)) < 1, "at the highest speed the tyres hold exactly what the bend needs: " + down + " N"); note.kmh = [0, 8000, 8500, 9000, 16000].map((d) => f(top(d).kmh, 0));
    say(Math.abs(top(0).kmh - 138) < 1 && top(8000).kmh < 200 && top(9000).kmh > 200 && top(16000).flat, "200 km/h need about 8500 N"); say(Math.abs(Math.sqrt(1.5 * 16000 * 100 / 800) * 3.6 - 197) < 0.3 && Math.abs(Math.sqrt(1.5 * 8000 * 100 / 800) * 3.6 - 139) < 0.6, "the sum with round numbers");
  },
  "10.4": (say) => say(200 * 72 === 14400 && Math.abs(72 * 3.6 - 260) < 1, "the power saved by a flat flap"),
  "11.1": (say, note, b) => {
    say(Math.abs(1.45 + (1.45 - 1.48) / 3 - 1.44) < 1e-9 && Math.abs((1.6 - 1.48) / (1.48 - 1.45) - 4) < 1e-9, "the three grids come closer four times with each, and the formula for that is the one with 3");
    const cd = b.points.map((p) => p[1]); say(cd.length === 4 && cd[0] > cd[1] && cd[1] > cd[2] && cd[2] > cd[3], "the finer the grid, the lower the drag, and less and less so"); say(C.settled(b.points.slice(0, 3)) === null, "the coarse grids do not agree yet");
  },
  "11.2": (say, note, b) => { say(Math.abs(2.2 / 0.05 - 44) < 1e-9 && Math.abs(2.2 / 11 - 0.2) < 1e-9, "the tunnel for a car"); say(b.points.every(([, st]) => st > 0.15 && st < 0.24), "the Strouhal numbers are those of a cylinder"); },
  "11.3": (say) => { say(Math.abs(60 * 0.043 / 15e-6 - 172000) < 1, "the Reynolds number of a golf ball"); const car = 130 / 3.6 * 2 * Math.sqrt(2.2 / Math.PI) / 15e-6; say(car > 3e6 && car < 5e6, "several million for a car on a motorway"); },
  "11.4": (say, note) => {
    const at = (kmh, high) => C.sound({ kmh, high }); note.sound = [0, 5, 11, 18].map((h) => f(at(0, h).c, 1));
    say(Math.abs(at(0, 0).c - 340.3) < 0.1 && Math.abs(at(0, 11).c - 295) < 0.2 && at(0, 18).c === at(0, 11).c, "340.3 m/s at the ground and 295 m/s from 11 km on, as in the tables"); say(Math.abs(at(370, 0).mach - 0.3) < 0.005 && Math.abs(at(900, 11).mach - 0.85) < 0.005, "both tasks can be set with steps of 10 km/h");
    say(at(370, 0).dense > 0.04 && at(370, 0).dense < 0.05, "at Mach 0.3 the air gets denser by less than 5 per cent"); say(Math.abs(2160 / 3.6 / 295 - 2.03) < 0.005, "Concorde"); say(Math.abs(at(0, 0).c * 3 - 1000) < 25, "three seconds of thunder are about a kilometre");
  },
  "12.1": (say) => { say((900 - 360) / 36 === 15 && Math.abs(540 * 1e5 / 3.6e6 - 15) < 1e-9, "the energy saved on 100 km"); },
  "12.2": (say) => say(Math.abs(1200 * 40 / 1000 / 90 * 60 - 32) < 1e-9, "the time in the air"),
  "12.3": (say) => say(Math.abs(1.5 * 20000 / 800 / 9.81 - 3.8) < 0.03 && Math.abs(1.5 * 20000 / 800 / 9.81 - C.lesson("12.3").parts[1].num.v) < C.lesson("12.3").parts[1].num.by, "the load in the bend"),
};
function shapes(L, say, note) {
  const T = require(path.join(ROOT, "sim3d.js")), { shape } = require(path.join(ROOT, "lab3.js")), keys = new Set(), v0 = { ...L.v }; for (const k in L.knobs) v0[k] = L.knobs[k].v;
  const all = (ks, v) => { if (!ks.length) { const sc = { ...L.d3, ...(L.scene ? L.scene(v) : {}) }; keys.add(sc.shape || v.shape); return; } const o = L.knobs[ks[0]]; for (let x = o.from; x <= o.to + 1e-9; x += Math.max(o.step, (o.to - o.from) / 8)) all(ks.slice(1), { ...v, [ks[0]]: x }); };
  for (const s of L.shapes || [undefined]) all(Object.keys(L.knobs || {}), s ? { ...v0, shape: s } : v0);
  note.shapes = [...keys].length; const g = T.grid(48), bad = [...keys].filter((k) => { const s = /^c_/.test(k) ? shape(T, k) : T.SHAPES[k]; if (!s) return true; const o = T.voxelize(g, T.compile(s), T.pose(s, s.pitch || 0, 0)); return !o || !o.some((v) => v); });
  say(!bad.length, "every shape of the lesson exists and fills some cells: " + bad);
  if (L.own) {                                                // the sample of a project, made out of the start as in the workshop
    const K = require(path.join(ROOT, "clay3d.js")), l = K.fromShape(L.own.start), cut = K.seat(l), size = (l) => { const o = T.voxelize(g, T.compile(K.toShape(l)), T.pose(K.toShape(l), L.d3.pitch || 0, 0)); return o.reduce((n, v) => n + (v ? 1 : 0), 0); }, was = size(l);
    say(!cut, "the start fits into the workshop"); L.solve[0].clay(l); const code = K.encode(l), back = K.decode(code); say(!!back && back.parts.length === l.parts.length, "the sample can be written down"); say(back.floor === !!T.SHAPES[L.own.start].floor, "and stands where the start stands"); note.size = f(size(back) / was);
    if (L.id === "12.1") say(note.size >= 0.92, "the sample has room enough");
  }
  if (L.clay) { const K = require(path.join(ROOT, "clay3d.js")), lost = [...keys].filter((k) => { const l = K.fromShape(k); K.seat(l); return !K.decode(K.encode(l)); }); say(!lost.length, "every shape can be opened in the workshop and written down: " + lost); }
}

function play(id, ny) {
  const L = C.lesson(id), out = [], note = {}, say = (ok, what) => out.push([ok, what]);
  if (L.d3) {
    L.parts.forEach((p, k) => { if (!p.num) return; const { v, by, traps } = p.num; say(Math.abs(L.solve[k] - v) <= by, `part ${k + 1}: the sample answer is right`); say(traps.every(([w]) => Math.abs(w - v) > by), `part ${k + 1}: the known mistakes are not`); });
    sums[id](say, note); shapes(L, say, note); return { id, ny, out, note };
  }
  const b = LAB.createBench((n) => createSim(2 * n, n), ny), run = (n) => { for (let k = 0; k < n; k += 10) b.step(10); };
  const start = () => { const v = { ...L.v }; for (const k in L.knobs) v[k] = L.knobs[k].v; b.load(L.scene, v); if (L.probe) b.look(L.probe.x, L.probe.y); };
  const see = L.parts.map((p, k) => [p, k]).filter(([p]) => p.see), nums = L.parts.map((p, k) => [p, k]).filter(([p]) => p.num);
  start(); if (see.length) run(5000);
  for (const [p, k] of see) say(!p.see(b), `part ${k + 1} is not done at the start`);
  if (L.measure) {
    for (const x of L.solve[0](b)) { b.set(Object.keys(L.knobs)[0], x); b.measure(typeof L.measure === "function" ? L.measure(b.v) : L.measure); while (b.job) b.step(10); }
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
  if (sums[id]) sums[id](say, note, b);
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
  const small = (id) => { const L = C.lesson(id); if (L.d3) return true; const v = { ...L.v }; for (const k in L.knobs) v[k] = L.knobs[k].v; const s = L.scene(v); return s.rows || (s.light ?? s.tunnels.length > 1); };       // these stand on the small grid everywhere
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
  for (const l of C.LESSONS) if (l.chart) { const o = l.chart; check(!!(o.x && o.y && o.max && o.ticks && o.ticks.length > 2 && o.ticks.every((x) => x >= (o.min || 0) && x <= o.max) && (l.measure || l.take)), l.id + ": the chart is not complete"); }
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
      for (const k of ["title", "guess", "look", "why", "use", "keep", ...(L.own ? ["tip"] : [])]) check(!!x[k], at + k);
      if (L.own) check(T[lang].ui.own_names[L.id], at + "a name for the copy in the workshop");
      check((L.sources || []).length > 0 && L.sources.every((o) => o && o[0] && /^https:/.test(o[1])), L.id + ": sources");
    }
    for (const n in C.TESTS) { const q = T[lang].tests[n]; check(q && q.length === C.TESTS[n].length && q.every((o, k) => o.a.length === 3 && C.TESTS[n][k] < 3 && o.why && C.lesson(o.from)), `${lang}: test ${n}`); }
    const E = T[lang].exam, from = E.map((q) => q.from.split(".")[0]);
    check(E.length === C.EXAM.keys.length && E.every((q, k) => q.q && q.a.length === 3 && new Set(q.a).size === 3 && C.EXAM.keys[k] < 3 && q.why && C.lesson(q.from)), lang + ": the questions of the exam");
    check(from.every((ch, k) => +ch === (k >> 1) + 1) && Object.keys(C.TESTS).every((ch) => from.includes(ch)), lang + ": two questions of the exam for every chapter with a test"); check(E.length / 2 <= C.EXAM.n && C.EXAM.pass < C.EXAM.n, "the exam has room for a question from every chapter");
    for (const n in C.TESTS) check(T[lang].tests[n].every((q) => q.from.split(".")[0] === n && new Set(q.a).size === 3), `${lang}: test ${n} asks about its own chapter`);
    check(!E.some((q) => Object.values(T[lang].tests).some((t) => t.some((o) => o.q === q.q))), lang + ": the exam has questions of its own");
    const all = JSON.stringify(T[lang]); check(!/[–—]/.test(all), lang + ": long dashes"); check(!/[\u{1F300}-\u{1FAFF}]/u.test(all), lang + ": emoji");
  }
}
