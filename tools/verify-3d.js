/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Checks the core of the 3D tunnel (sim3d.js) on the processor: lattice, shapes, balance of mass, drag and lift,
   real sizes (scale.js), and what turns and blows (move3d.js).
   Run: node tools/verify-3d.js      (needs Node, no packages; the heavy cases run side by side)
   The graphics card is compared with these sums by tools/verify-3d.html in a browser. */
"use strict";
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const T = require("../sim3d.js"), Move = require("../move3d.js"), Scale = require("../scale.js"), Clay = require("../clay3d.js");
const { C, OPP, W, Q, SHAPES } = T;

const near = (a, b, tol) => Math.abs(a - b) <= tol;
const clays = {};
const clayOf = (k) => clays[k] || (clays[k] = T.compile(SHAPES[k]));
function setup(name, n, pitch, yaw) {
  const g = T.grid(n), shape = SHAPES[name], pose = T.pose(shape, pitch, yaw), solid = T.voxelize(g, clayOf(name), pose);
  return { g, built: T.buildMask(g, solid, !!shape.floor, T.middles(shape, pose)), solid };
}
// drag and lift coefficients per frontal area, averaged over the last part of the run
function coefficients(name, n, Re, heights, pitch) {
  const { g, built } = setup(name, n, pitch || 0, 0), u0 = 0.08, nu = u0 * built.size * n / Re;
  const S = T.createCpu(g, built, { u0, nu }), steps = Math.round(heights * n / u0), q = 0.5 * u0 * u0 * built.area * n * n;
  let k = 0; const F = [0, 0, 0];
  for (let s = 0; s < steps; s++) { S.step(); if (s > steps * 0.75 && s % 5 === 0) { const f = S.force(); k++; for (let a = 0; a < 3; a++) F[a] += f[a]; } }
  return { name, n, Re, cd: F[0] / k / q, cl: F[1] / k / q, cz: F[2] / k / q, cells: built.size * n };
}

// Small grids, so the numbers are rough: about 8 cells across the ball read a third too much drag. How the error
// shrinks on finer grids is checked on the graphics card (verify-3d-gpu.js).
// What wheels, propeller and engines add to the air: no air of their own, nothing at rest, and as much push as they say.
function stirs(name) {
  const bad = [], seen = {}; for (const n of [48, 64, 96]) for (const [pitch, yaw] of [[0, 0], [SHAPES[name].pitch || 0, 0], [SHAPES[name].floor ? 0 : 14, 30]]) {
    const s = SHAPES[name], g = T.grid(n), ps = T.pose(s, pitch, yaw), make = (works) => Move.drive(g, T.buildMask(g, T.voxelize(g, T.compile(s), ps), !!s.floor, T.middles(s, ps)), s, ps, works), on = make(true), off = make(false), mv = on.moves, thick = (b) => b.mask.reduce((k, m) => k + (m & T.THICK ? 1 : 0), 0);
    const F = [0, 0, 0], cell = new Map(); let wall = 0, push = 0, stir = 0;
    mv.at.forEach((v, k) => { const d = Math.floor(v / g.N), i = v % g.N; wall += mv.wall[k]; push += mv.push[k]; stir += Math.abs(mv.wall[k]); cell.set(i, (cell.get(i) || 0) + mv.wall[k]); for (let a = 0; a < 3; a++) F[a] += C[d][a] * mv.push[k]; if (on.mask[i] & T.SOLID || !Number.isFinite(mv.wall[k] + mv.push[k])) bad.push([name, n, "inside a wall"]); });
    const at = [name, n, pitch, yaw];
    if (off.moves.at.length || off.thrust || thick(off)) bad.push([...at, "something moves at rest"]);
    if (!mv.at.length) bad.push([...at, "nothing moves"]);
    if (Math.abs(wall) > 1e-3 * stir + 1e-6 || Math.abs(push) > 1e-6) bad.push([...at, "air is made", wall, push]);       // as much in as out
    if (s.floor && [...cell.values()].some((v) => Math.abs(v) > 1e-6)) bad.push([...at, "a wheel makes air in one cell"]);
    if (name === "plane") { const pull = Math.hypot(...F) / (0.5 * on.area * n * n); if (Math.abs(pull / on.thrust - 1) > 1e-3) bad.push([...at, "the push of the propeller is not its thrust", pull, on.thrust]); }
    if (name === "jet" ? !thick(on) || thick(on) > 0.002 * g.N || !(on.jet[1] > 1.2 && on.jet[1] <= 2.001) : thick(on)) bad.push([...at, "stickier air", thick(on), on.jet]);
    if (!pitch && !yaw) seen[name + n] = mv.at.length;
  }
  return [!bad.length, { bad: bad.slice(0, 6), numbers: seen }];
}
const HEAVY = {
  "ball, Re 100: drag of a coarse ball (textbook 1.09)": () => { const r = coefficients("ball", 24, 100, 2); return [r.cd > 1.1 && r.cd < 1.9 && Math.abs(r.cl) < 0.03 && Math.abs(r.cz) < 0.03, r]; },
  "ball: thicker air drags more": () => { const a = coefficients("ball", 20, 20, 1.5), b = coefficients("ball", 20, 100, 1.5); return [a.cd > 1.6 * b.cd, { Re20: a.cd, Re100: b.cd }]; },
  "cube drags more than the ball": () => { const a = coefficients("cube", 20, 100, 1.5), b = coefficients("ball", 20, 100, 1.5); return [a.cd > b.cd * 1.05, { cube: a.cd, ball: b.cd }]; },
  "wing, nose up: lifts": () => { const r = coefficients("wing", 24, 200, 1.6, 12); return [r.cl > 0.2, r]; },
  "wing, nose down: pushes down": () => { const r = coefficients("wing", 24, 200, 1.6, -14); return [r.cl < -0.1, r]; },
  "car on the road stays calm in thin air": () => { const r = coefficients("car", 24, 2000, 2); return [r.cd > 0.5 && r.cd < 2 && Math.abs(r.cz) < 0.1, r]; },
  "the wheels of the car make no air of their own, stand when told to, and push as much as they say": () => stirs("car"),
  "the wheels of the racer make no air of their own, stand when told to, and push as much as they say": () => stirs("racer"),
  "the wheels of the truck make no air of their own, stand when told to, and push as much as they say": () => stirs("truck"),
  "the propeller makes no air of its own, stands when told to, and pushes as much as it says": () => stirs("plane"),
  "the jet engines make no air of their own, stand when told to, and push as much as they say": () => stirs("jet"),
};

if (!isMainThread) {
  const [ok, info] = HEAVY[workerData]();
  parentPort.postMessage({ ok, info });
} else {
  let failed = 0;
  const say = (ok, name, info) => { if (!ok) failed++; console.log((ok ? "PASS  " : "FAIL  ") + name + (info ? "   " + JSON.stringify(info, (k, v) => (typeof v === "number" ? +v.toPrecision(4) : v)) : "")); };
  const t0 = Date.now();

  // ---- lattice
  let ok = near(W.reduce((s, w) => s + w, 0), 1, 1e-12) && C.every((c, d) => c.every((v, a) => v === -C[OPP[d]][a] || (v === 0 && C[OPP[d]][a] === 0)));
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) ok = ok && near(C.reduce((s, c, d) => s + W[d] * c[a] * c[b], 0), a === b ? 1 / 3 : 0, 1e-12);
  say(ok, "lattice: weights, opposite directions, isotropy");

  // ---- every ready-made shape
  const measureSkin = (mesh, most = 0.02) => {       // most: the share of triangles at sharp edges whose normals may point past them
    const { data, index } = mesh, edges = new Map();
    let vol = 0, out = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index[i + k]), P = (v) => [0, 1, 2].map((k) => data[9 * v + k]), A = P(a), B = P(b), D = P(c);
      vol += (A[0] * (B[1] * D[2] - B[2] * D[1]) + A[1] * (B[2] * D[0] - B[0] * D[2]) + A[2] * (B[0] * D[1] - B[1] * D[0])) / 6;
      for (const [p, q] of [[a, b], [b, c], [c, a]]) { const key = p < q ? p + "," + q : q + "," + p; edges.set(key, (edges.get(key) || 0) + (p < q ? 1 : -1)); }
      const n = [0, 1, 2].map((k) => data[9 * a + 3 + k]), u = B.map((v, k) => v - A[k]), w = D.map((v, k) => v - A[k]);
      if (n[0] * (u[1] * w[2] - u[2] * w[1]) + n[1] * (u[2] * w[0] - u[0] * w[2]) + n[2] * (u[0] * w[1] - u[1] * w[0]) < -1e-9) out++;
    }
    return { sound: [...edges.values()].every((v) => v === 0) && data.every(Number.isFinite) && vol > 0 && out / (index.length / 3) < most, vol, out, triangles: index.length / 3 };
  };
  for (const name of Object.keys(SHAPES)) {
    const { sound, vol, out, triangles } = measureSkin(T.surface(clayOf(name), 0.009));
    const { g, built } = setup(name, 64, SHAPES[name].pitch || 0, 0), cells = built.count / g.n ** 3, b = built.box;
    const inside = b.x0 > 8 && b.x1 < g.nx * 0.55 && b.z0 > 4 && b.z1 < g.nz - 5 && b.y1 < g.ny - 8 && (SHAPES[name].floor ? b.y0 <= 2 : b.y0 > 4);
    // a body that fills more of the tunnel squeezes the wind and reads too much drag; a pair is only compared with itself
    const most = SHAPES[name].pair ? 0.17 : 0.11;
    say(sound && near(cells / vol, 1, 0.12) && inside && built.area < most, "shape " + name + ": closed surface, matches the cells, fits the tunnel",
      { triangles, volume: vol, cells, frontal: built.area, size: built.size, turnedNormals: out });
    // what is drawn: the plain mesh that is there at once, and the fine one with sharp colours that follows
    const plain = measureSkin(T.portrait(SHAPES[name], SHAPES[name].flock ? Math.min(0.0095, 1.5 * SHAPES[name].fine) : 0.0095, 0), 0.06), mesh = T.portrait(SHAPES[name]), fine = measureSkin(mesh), birds = SHAPES[name].flock ? new Set(mesh.who).size : 0;
    say(plain.sound && fine.sound && near(plain.vol / fine.vol, 1, 0.15) && fine.triangles < 260000 && (!SHAPES[name].flock || birds === SHAPES[name].apart.length), "shape " + name + ": closed surface in both pictures of it",
      { plain: plain.triangles, fine: fine.triangles, volume: fine.vol, turnedNormals: [plain.out, fine.out], ...(birds ? { birds } : {}) });
  }
  {
    // several bodies in one tunnel: the touching cells of each are kept apart, and none is lost
    const { g, built } = setup("ball_cube", 48, 0, 0), side = (i) => Math.floor(i / (g.nx * g.ny)) < g.nz / 2, first = [...built.cells.slice(0, built.ends[0] * 64)].filter(Boolean), second = [...built.cells.slice(built.ends[0] * 64)].filter(Boolean);
    const plain = T.buildMask(g, T.voxelize(g, clayOf("ball_cube"), T.pose(SHAPES.ball_cube, 0, 0)), false);
    say(built.ends.length === 2 && first.every(side) && !second.some(side) && first.length + second.length === plain.cells.length, "two shapes: each has its own cells for the force", { left: first.length, right: second.length });
    const birds = setup("geese", 64, 0, 0).built, count = birds.ends.map((e, k) => birds.cells.slice((k ? birds.ends[k - 1] : 0) * 64, e * 64).filter(Boolean).length);
    say(count.length === 5 && Math.max(...count) / Math.min(...count) < 1.35, "geese: five birds, each with its own cells", count);
    // the quick way of marking cells, used while the birds change places, finds the same cells as the careful one
    const flock = require("../loose3d.js").flock(SHAPES.geese.apart), moved = T.compile(SHAPES.geese);
    let differ = 0, shots = 0;
    for (let t = 0; t < 13; t += 0.25) {
      if (!flock.move(0.25)) continue;
      moved.shift(flock.by); shots++;
      for (const [n, yaw, pitch] of [[48, 0, 0], [64, 35, 12]]) { const g = T.grid(n), ps = T.pose(SHAPES.geese, pitch, yaw), a = T.voxelize(g, moved, ps), b = T.voxelize(g, moved, ps, true); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) differ++; }
    }
    say(shots > 15 && !differ, "geese changing places: the quick way marks the same cells", { shots, differ });
  }

  // ---- still air in a closed box keeps its mass; an empty tunnel keeps an even wind
  {
    const g = T.grid(12), solid = new Uint8Array(g.N), built = T.buildMask(g, solid, false), { nx, ny, nz } = g;
    const even = T.createCpu(g, built, { u0: 0.08, nu: 0.01 });
    for (let s = 0; s < 200; s++) even.step();
    let err = 0;
    for (let i = 0; i < g.N; i++) { const v = even.at(i); err = Math.max(err, Math.abs(v[0] - 0.08), Math.abs(v[1]), Math.abs(v[2]), Math.abs(v[3])); }
    say(err < 1e-5, "empty tunnel: the wind stays even", { err });
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = x + nx * (y + ny * z), wall = (a, b, c) => a === 0 || b === 0 || c === 0 || a === nx - 1 || b === ny - 1 || c === nz - 1;
      built.mask[i] = 0;
      if (wall(x, y, z)) built.mask[i] = T.SOLID;
      else for (let d = 1; d < Q; d++) if (wall(x - C[d][0], y - C[d][1], z - C[d][2])) built.mask[i] |= 1 << d;
    }
    const box = T.createCpu(g, built, { u0: 0.08, nu: 0.01 }), m0 = box.mass(), a = box.pops();
    a[7 * g.N + 6 + nx * (6 + ny * 6)] += 0.01;                       // a puff in the middle
    for (let s = 0; s < 300; s++) box.step();
    say(near(box.mass(), m0 + 0.01, 2e-4), "closed box: no air is lost", { before: m0 + 0.01, after: box.mass() });
  }

  // ---- two cells that touch only along an edge: nothing may bounce between them for ever, as it once did beside the wheels of the car
  {
    const g = T.grid(24), solid = new Uint8Array(g.N), at = (x, y, z) => x + g.nx * (y + g.ny * z), pocket = [8, 9, 10].flatMap((z) => [at(15, 12, z), at(16, 11, z)]);
    for (let z = 8; z < 16; z++) for (let y = 8; y < 16; y++) for (let x = 12; x < 20; x++) solid[at(x, y, z)] = 1;
    for (const i of pocket) solid[i] = 0;                             // open only towards the side of the tunnel, and three cells deep
    const S = T.createCpu(g, T.buildMask(g, solid, false), { u0: 0.08, nu: 0.4 });
    for (let s = 0; s < 400; s++) S.step();
    const left = pocket.map((i) => Math.hypot(...S.at(i).slice(0, 3)) / 0.08); say(Math.max(...left) < 0.1, "no air bounces for ever between two cells that touch along an edge", { left });
    const odd = [];
    for (const name of Object.keys(SHAPES)) for (const n of [48, 64]) {
      const s = SHAPES[name], g = T.grid(n), ps = T.pose(s, s.pitch || 0, 0), { mask, cells } = T.buildMask(g, T.voxelize(g, T.compile(s), ps), !!s.floor, T.middles(s, ps)), off = C.map((c) => c[0] + g.nx * (c[1] + g.ny * c[2])); let bad = 0;
      for (const j of cells) for (let d = 7; d < Q; d++) {              // both ends of a slanting way have to agree whether it is open
        const i = j - off[d], up = (m, e) => m & T.FLOOR && C[e][1] === 1;
        if (mask[j] & T.SOLID || mask[i] & (T.SOLID | T.EDGE | T.OUT) || up(mask[j], d) || up(mask[i], T.OPP[d])) continue;
        if ((mask[j] >> d & 1) !== (mask[i] >> T.OPP[d] & 1)) bad++;
      }
      if (bad) odd.push([name, n, bad]);
    }
    say(!odd.length, "what leaves one cell aslant arrives in the next, for every shape", { odd });
  }

  // ---- real sizes (scale.js): every ready shape is as long, wide and tall as such a thing really is
  {
    const { THINGS } = Scale, off = [], real = { car: [[4.2, 5], [1.7, 2], [1.4, 1.65]], racer: [[5, 5.7], [1.9, 2.1], [0.95, 1.55]], truck: [[7, 9], [2.4, 3.2], [3.2, 4]], plane: [[8, 8.6], [10.6, 11.4], null], jet: [[39, 40], [35.5, 37], [10.5, 13]], cow: [[2.2, 2.7], null, [1.4, 1.8]], ball: [[0.21, 0.23], [0.21, 0.23], [0.21, 0.23]], cube: [[0.98, 1.02], [0.98, 1.02], [0.98, 1.02]], wing: [[1.5, 1.7], null, null] };
    for (const [name, o] of Object.entries(THINGS).filter(([, o]) => !o.flat)) {
      const s = SHAPES[name], one = s.flock ? { ...s, flock: undefined, parts: s.parts.filter((p) => !p.bird), paint: undefined } : s, { data } = T.portrait(one, 0.008, 0), lo = [9, 9, 9], hi = [-9, -9, -9], h = Scale.of(name).h;
      for (let i = 0; i < data.length; i += 9) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], data[i + a]); hi[a] = Math.max(hi[a], data[i + a]); }
      const len = hi.map((v, a) => v - lo[a]), said = [o.len, o.wide, o.tall], m = [len[0], len[2], len[1]];
      said.forEach((v, k) => { if (v && name !== "geese" && Math.abs(m[k] / v - 1) > 0.02) off.push([name, "said " + v, "is " + m[k].toFixed(3)]); });
      (real[name] || []).forEach((r, k) => { if (r && !(m[k] * h >= r[0] && m[k] * h <= r[1])) off.push([name, ["long", "wide", "tall"][k], (m[k] * h).toFixed(2) + " m"]); });
    }
    say(!off.length, "real sizes: every ready shape has the proportions of the real thing", { off });
    const same = [["ball", "circle"], ["wing", "airfoil"], ["cube", "square"]].filter(([a, b]) => THINGS[a].long !== THINGS[b].long || THINGS[a].top !== THINGS[b].top);
    say(!same.length, "real sizes: the same thing is as large and as fast in 2D as in 3D", { same });
    const s = Scale.of("car"), near = (a, b) => Math.abs(a / b - 1) < 1e-9;
    say(near(Scale.speed(Scale.U0, s) * 3.6, 130) && near(Scale.back.speed(Scale.speed(0.05, s), s), 0.05) && near(Scale.back.viscosity(Scale.viscosity(0.002, s, 9.4), s, 9.4), 0.002), "real sizes: speeds and viscosities there and back");
    const re = (sc, u0, nu, n) => Scale.speed(u0, sc) * sc.h * 1000 * 1000 / Scale.viscosity(nu, sc, sc.h * 1000 / n) / 1000;       // m/s times mm over mm²/s, in thousands
    say(near(re(s, 0.08, 0.002, 64), re(Scale.MODEL, 0.08, 0.002, 64)), "real sizes: the Reynolds number does not depend on the scale the page shows");
  }

  // ---- what turns and what blows (move3d.js)
  {
    const count = (name) => Move.wheels(SHAPES[name]).reduce((s, w) => s + w.sides.length, 0), found = { car: count("car"), racer: count("racer"), truck: count("truck"), cow: count("cow"), ball: count("ball") };
    say(found.car === 4 && found.racer === 4 && found.truck === 4 && !found.cow && !found.ball, "wheels are found by themselves, and only wheels", found);
    const copy = Clay.toShape(Clay.decode(Clay.encode(Clay.fromShape("car")))), tipped = { floor: true, parts: [{ k: "disc", at: [0, 0.1, 0], size: [0.1, 0.1, 0.03], turn: [0, 0, 0] }, { k: "disc", at: [0.3, 0.1, 0], size: [0.1, 0.1, 0.03], turn: [90, 0, 0] }, { k: "disc", at: [0.6, 0.3, 0], size: [0.1, 0.1, 0.03] }] };
    say(Move.wheels(copy).reduce((s, w) => s + w.sides.length, 0) === 4 && Move.wheels(tipped).length === 1 && !Move.wheels({ ...tipped, floor: false }).length, "a wheel of clay rolls too; one that lies, hangs or flies does not");
    // Paint of the body once covered the lowest spoke of every wheel of the car, and the dark patch went round with it. Half way out every
    // spoke has to be as bright as the others: in the picture of a wheel, in the clay workshop (the whole shape at once) and in a copy of clay.
    const dull = [];
    for (const [name, spokes] of [["car", 5], ["truck", 6]]) {
      const rims = SHAPES[name].parts.filter((p) => p.k === "cut" && p.draw.length === spokes + 1), whole = T.compile(SHAPES[name], true, 0.002), clay = T.compile(Clay.toShape(Clay.decode(Clay.encode(Clay.fromShape(name)))), true, 0.002), turning = Move.pieces(SHAPES[name]).filter((p) => p && p.spin);
      if (rims.length !== 2) dull.push(name + " has " + rims.length + " rims");
      for (const p of rims) for (const side of [1, -1]) for (let i = 0; i < spokes; i++) {
        const a = (90 + 360 / spokes * (i + 0.5)) * Math.PI / 180, at = [p.at[0] + 0.58 * p.size[0] * Math.cos(a), p.at[1] + 0.58 * p.size[1] * Math.sin(a), side * (p.at[2] + p.size[2])], own = turning.find((w) => w.spin.at[0] === p.at[0]);
        for (const [where, body] of [["wheel", T.compile(own.shape, true, 0.002)], ["whole", whole], ["clay", clay]]) { const c = body.color(...at); if (!(Math.min(...c) > 0.5)) dull.push([name, where, "x " + p.at[0], "side " + side, "spoke " + i, c.map((v) => +v.toFixed(2)).join()].join(" ")); }
      }
    }
    say(!dull.length, "every spoke of every wheel of the car and the truck is bright", dull.slice(0, 6));
  }

  // ---- drag and lift
  Promise.all(Object.keys(HEAVY).map((name) => new Promise((done) => {
    const w = new Worker(__filename, { workerData: name });
    w.on("message", (r) => { say(r.ok, name, r.info); done(); });
    w.on("error", (e) => { say(false, name, { error: String(e) }); done(); });
  }))).then(() => { console.log((failed ? failed + " FAILED" : "All checks passed") + ", " + ((Date.now() - t0) / 1000).toFixed(0) + " s"); process.exit(failed ? 1 : 0); });
}
