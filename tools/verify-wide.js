/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Checks the 2D solver far outside the ordinary sliders, where only expert mode goes:
     node tools/verify-wide.js            (add "show" for every number)
   Every shape, tilted by any angle, from honey to a wind of 1000 km/h in water, on the desktop and on the phone grid,
   through setAir(), the way the page does it. `vast` is such a wind in real air around something as large as the page allows. It also checks that the ordinary sliders are left exactly as they were.
   Nothing may blow up, the drag has to stay sensible, and the change to the small-eddy model may not show.
   The 3D solver is checked the same way by tools/verify-3d.html#limits. */
"use strict";
const os = require("os"), { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const { createSim, FINE, lattice } = require("../sim.js");
const GRIDS = { desktop: 116, phone: 82 };
// real units, m/s and mm²/s, turned into the units of the grid as in app.js (WIND, VISC)
const MS = 1 / 0.09, CELL_MM = 100 / 116, wind = (r) => r / MS, nuOf = (r) => r / MS / CELL_MM / 1000, EDGE = 0.012 * MS * CELL_MM * 1000;
const AIR = { crawl: [0.1, 10000], honey: [0.34, 10000], thick: [1, 3000], above: [1, EDGE], below: [1, EDGE * 0.998], air: [1, 15], gale: [20, 15], storm: [278, 15], water: [278, 1], vast: [278, 0.005] };

function run({ shape, aoa, grid, air }) {
  const ny = GRIDS[grid], nx = 2 * ny, S = createSim(nx, ny), [w, mm] = AIR[air], N = nx * ny;
  S.setAir(wind(w), nuOf(mm)); S.resetFlow();
  const { u0, nu } = S;
  if (shape === "scribble") {                                  // what a hand draws: thin lines, corners and holes one cell wide
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 9; k++) { let x = nx * (0.25 + 0.3 * rnd()), y = ny * (0.25 + 0.5 * rnd()); const a = 6.3 * rnd(); for (let i = 0; i < ny * 0.3; i++) { x += Math.cos(a); y += Math.sin(a); if (x > 3 && x < nx - 4 && y > 3 && y < ny - 4) S.setCell(Math.round(x) + nx * Math.round(y), true); } }
    S.rebuildBarrierMeta();
  } else if (shape === "gap") {                                // a wall right across the tunnel with a narrow hole
    for (let y = 1; y < ny - 1; y++) if (Math.abs(y - ny / 2) > ny * 0.06) for (let x = 0; x < 4; x++) S.setCell(Math.round(nx * 0.34) + x + nx * y, true);
    S.rebuildBarrierMeta();
  } else S.stampPreset(shape, aoa);
  S.resetFlow(); S.kick();
  const steps = Math.round(nu > 0.2 ? 0.35 * ny * ny / nu : 1.7 * nx / u0), q = 0.5 * u0 * u0 * S.charLength(), cd = [];
  let top = 0, bad = false;
  for (let k = 1; k <= steps && !bad; k++) {
    S.step();
    if (k % 10 === 0) S.computeForces();
    if (k % 200 === 0) {
      bad = S.unstable();
      for (let i = 0; i < N; i++) if (!S.barrier[i]) { const v = Math.hypot(S.ux[i], S.uy[i]) / u0; if (!(v < 1e3)) bad = true; if (v > top) top = v; }
      if (k > steps / 2) cd.push(S.Fx / q);
    }
  }
  return { bad, top, quick: top * u0, cd: cd.reduce((a, b) => a + b, 0) / cd.length };
}

if (!isMainThread) { parentPort.on("message", (job) => parentPort.postMessage({ job, out: run(job) })); } else (async () => {
  const jobs = [], t0 = Date.now(), show = process.argv.includes("show");
  const add = (grid, airs, shapes) => { for (const air of airs) for (const [shape, aoa] of shapes) jobs.push({ grid, air, shape, aoa }); };
  // most shapes on the phone grid, which is three times quicker; on the desktop grid the ones that press the wind hardest
  const main = [["circle", 0], ["airfoil", 0], ["square", 0]], tight = [["airfoil", 90], ["ellipse", 90], ["gap", 0]];
  const rest = [["airfoil", 12], ["airfoil", 180], ["airfoil", -135], ["square", 60], ["square", 90], ["ellipse", 0], ["ellipse", 45], ["scribble", 0]];
  add("desktop", ["storm"], [...main, ...tight]); add("desktop", ["water"], [["circle", 0], ["scribble", 0]]); add("desktop", ["vast"], [["circle", 0], ["airfoil", 90]]); add("phone", ["vast"], [...main, ...tight, ["scribble", 0]]); add("desktop", ["above", "below"], main);
  add("phone", ["storm", "above", "below"], main); add("phone", ["water"], [...main, ...tight, ...rest]); add("phone", ["gale"], tight); add("phone", ["air"], main); add("phone", ["crawl", "honey", "thick"], [["circle", 0], ["airfoil", 90]]);
  const done = [], queue = jobs.slice(), threads = Math.max(2, Math.min(8, Math.floor(os.cpus().length / 2)));
  await Promise.all(Array.from({ length: threads }, () => new Promise((ok, no) => {
    const w = new Worker(__filename, { workerData }), next = () => { if (queue.length) w.postMessage(queue.shift()); else { w.terminate(); ok(); } };
    w.on("message", (m) => { done.push(m); next(); }); w.on("error", no); next();
  })));
  let failed = 0;
  const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? "PASS  " : "FAIL  ") + name + (note ? "  (" + note + ")" : "")); };
  const name = (j) => [j.grid, j.air, j.shape, j.aoa].join(" "), get = (grid, air, shape, aoa) => done.find(({ job: j }) => j.grid === grid && j.air === air && j.shape === shape && j.aoa === aoa).out;
  if (show) done.sort((a, b) => (name(a.job) < name(b.job) ? -1 : 1)).forEach(({ job, out }) => console.log("      " + name(job).padEnd(34) + " cd " + out.cd.toFixed(2) + "  top " + out.top.toFixed(2) + (out.bad ? "  BLOWN UP" : "")));
  const bad = done.filter((d) => d.out.bad).map((d) => name(d.job)); check(done.length + " runs, none blows up", !bad.length, bad.join(", "));
  const fast = done.filter((d) => !(d.out.quick < 0.42)).map((d) => name(d.job) + " " + d.out.quick.toFixed(2)); check("the air never quicker than 0.42 cells a step (sound: 0.58)", !fast.length, fast.join(", "));
  let same = true;
  for (let s = 20; s <= 100; s++) for (let v = 0; v <= 100; v++) { const u = 0.03 + (s - 20) / 80 * 0.06, n = 0.012 + (v / 100) * 0.14, S = createSim.probe || (createSim.probe = createSim(8, 8)); S.setAir(u, n); if (S.u0 !== u || S.nu !== n) same = false; }
  check("the ordinary sliders go to the solver untouched", same);
  let off = 0;
  for (const w of [0.1, 1, 7, 100, 278]) for (const m of [0.005, 1, 15, 400, 10000]) for (const most of [0.09, 0.06]) { const [u, n] = lattice(wind(w), nuOf(m), most); off = Math.max(off, Math.abs(u / n * nuOf(m) / wind(w) - 1), u > most * 1.0001 || n > 0.6001 ? 1 : 0); }
  check("a slower wind in thinner air keeps the Reynolds number", off < 1e-9, off);
  for (const grid in GRIDS) {
    const cd = (air, shape, aoa) => get(grid, air, shape, aoa).cd;
    for (const [shape, aoa] of [["circle", 0], ["square", 0], ["airfoil", 0]]) { const a = cd("above", shape, aoa), b = cd("below", shape, aoa); check(grid + ": " + shape + ", the small-eddy model takes over without a jump", Math.abs(a - b) < 0.15 * Math.abs(a) + 0.03, a.toFixed(2) + " and " + b.toFixed(2)); }
    check(grid + ": a plate across the wind drags more than a cylinder, a wing least, also in a storm", cd("storm", "square", 0) > cd("storm", "circle", 0) && cd("storm", "circle", 0) > 1.5 * cd("storm", "airfoil", 0), ["square", "circle", "airfoil"].map((s) => cd("storm", s, 0).toFixed(2)).join(" "));
    check(grid + ": beyond a storm hardly anything changes", Math.abs(cd("water", "circle", 0) / cd("storm", "circle", 0) - 1) < 0.25, cd("storm", "circle", 0).toFixed(2) + " and " + cd("water", "circle", 0).toFixed(2));
  }
  const thick = get("phone", "honey", "circle", 0).cd, crawl = get("phone", "crawl", "circle", 0).cd;
  check("honey: far more drag, and 3.4 times less wind means 3.4 times the coefficient (Stokes)", thick > 4 * get("phone", "above", "circle", 0).cd && Math.abs(crawl / thick / 3.4 - 1) < 0.05, thick.toFixed(1) + " and " + crawl.toFixed(1));
  console.log((failed ? failed + " checks failed" : "All checks passed") + ", " + Math.round((Date.now() - t0) / 1000) + " s");
  process.exit(failed ? 1 : 0);
})();
