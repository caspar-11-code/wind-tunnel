/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: what turns and what blows (no DOM, no drawing).

   wheels      A disc that stands on the road rolls: its tread moves
               as fast as the road, and it drags the air along. Found
               by itself, so a wheel made of clay rolls as well.
   propeller   Pushes the air inside its circle back and turns it.
               The two blades are smeared into a whole disc, the way
               engineers count it when the single blade is of no
               interest.
   jet engine  Swallows the air in front and blows it out behind,
               quicker, because the way out is narrower. As much air
               leaves as came in.

   The solver learns of all this as a short list of numbers that are
   added to the air just before a step (drive()). The list is made
   for one set of cells and holds for any wind.

   Runs in the page and in Node (tools/verify-3d.js).
   ============================================================ */
"use strict";

(function (root) {
  const T = typeof module !== "undefined" && module.exports ? require("./sim3d.js") : root.WindTunnel3D;
  const { C, OPP, W, Q, SOLID, THICK } = T;

  /* ---------------- what turns ---------------- */
  // Wheels: upright discs that touch the road. `parts`: the numbers of the parts that turn with it, so its rim and its tyre.
  const TOUCH = 0.012;
  function wheels(shape) {
    if (!shape.floor || shape.model) return [];
    const upright = (p) => p.k === "disc" && !(p.turn || []).some((v) => v % 360) && Math.abs(p.size[0] / p.size[1] - 1) < 0.15, found = [];
    shape.parts.forEach((p, i) => { if (upright(p) && !p.skin && Math.abs(p.at[1] - p.size[1]) < TOUCH) found.push({ at: p.at, r: (p.size[0] + p.size[1]) / 2, half: p.size[2], sides: p.twin ? [1, -1] : [1], parts: [i] }); });
    shape.parts.forEach((p, i) => {                             // what sits inside a wheel goes round with it: a rim, a hub
      const w = found.find((o) => o.parts[0] !== i && !(p.turn || []).some((v) => v % 360) && Math.hypot(p.at[0] - o.at[0], p.at[1] - o.at[1]) < 0.2 * o.r && Math.max(p.size[0], p.size[1]) < o.r && Math.abs(p.at[2] - o.at[2]) < o.half + 0.012 && p.size[2] < o.half + 0.004 && !!p.twin === (o.sides.length > 1));
      if (w) w.parts.push(i);
    });
    return found;
  }
  // Propellers and jet engines are written down in the shape itself (`engines` in shapes3d.js), one for each side.
  const engines = (shape) => (shape.engines || []).flatMap((e) => (e.twin ? [1, -1] : [1]).map((side) => ({ ...e, at: [e.at[0], e.at[1], e.at[2] * side], side })));
  const moves = (shape) => wheels(shape).length > 0 || engines(shape).length > 0;

  // The shape cut into what stands and what goes round, for the picture: the first piece is the body (null when the whole
  // shape is one wheel), each of the others has its hub, its axis and its radius. Parts and spots of paint that belong to an engine are marked `on` in the
  // shape: the number of the engine.
  const BITS = 15;
  function pieces(shape) {
    if (shape.model || shape.flock) return [{ shape }];
    const taken = new Set(), list = [], plain = (shape.paint || []).filter((p) => p.on === undefined), cut = (parts, paint, fine) => ({ ...shape, parts, paint, loose: undefined, fine: Math.min(shape.fine || 0.007, fine) });
    for (const w of wheels(shape)) {
      if (list.length >= BITS) break;
      w.parts.forEach((i) => taken.add(i));
      const own = plain.filter((p) => Math.hypot(p.at[0] - w.at[0], p.at[1] - w.at[1]) < w.r);       // paint of the body that reaches a wheel may not go round with it
      list.push({ shape: cut(w.parts.map((i) => shape.parts[i]), own, 0.0048), spin: { k: "wheel", at: [w.at[0], w.at[1], 0], axis: [0, 0, 1], r: w.r } });
    }
    (shape.engines || []).forEach((e, id) => {
      const mine = (p) => p.on === id, one = (side) => (p) => ({ ...p, twin: false, at: [p.at[0], p.at[1], p.at[2] * side], turn: (p.turn || [0, 0, 0]).map((v, a) => (side < 0 && a < 2 ? -v : v)) });
      shape.parts.forEach((p, i) => { if (mine(p)) taken.add(i); });
      if (shape.parts.some(mine)) for (const side of e.twin ? [1, -1] : [1]) list.push({ shape: cut(shape.parts.filter(mine).map(one(side)), (shape.paint || []).filter(mine).map(one(side)), 0.0026), spin: { k: e.k, at: [e.at[0], e.at[1], e.at[2] * side], axis: [1, 0, 0], r: e.r, way: (e.way || 1) * side } });
    });
    const rest = shape.parts.filter((p, i) => !taken.has(i));
    return [rest.some((p) => !p.flow) ? { shape: list.length ? { ...shape, parts: rest, paint: plain } : shape } : null, ...list];
  }

  /* ---------------- how it moves the air ---------------- */
  // A propeller in a climb: thrust and torque in parts of 1/2 rho v2 times its circle (and, for the torque, its radius). The
  // numbers are those of a light plane with 160 horsepower at its best climbing speed, see docs/analizy/2026-12-31-skala-i-ruch.md.
  const PROP = { thrust: 0.95, torque: 0.19 };
  // A jet engine in a climb blows its air out twice as fast as it flies. How fast the mouth has to swallow follows from that.
  // MOST and GULP: the quickest a cell of the way out may blow and one of the mouth may swallow, in winds.
  const JET = 2, MOST = 2.6, GULP = 1.6;

  // What the solver has to add before every step: at, the number of a population; wall, for one unit of the wind; push, for
  // the wind squared. For a wall that moves with the speed v the air bounces off with 6 w (c . v) more. A wheel is round but
  // its cells are steps, and the front of a step would blow or suck. In a pocket under a wheel arch that piles up without
  // end, so in every cell the sum is brought to nothing: a wheel drags the air along itself and makes none. Between two
  // walls, the wheel and the arch or the wheel and the road, a push would be thrown there and back for ever and grow, so
  // in a gap narrower than two cells the wheel does not push at all.
  // Also sorts the cells that touch the shape so that those at the wheels can be summed on their own (built.wheels).
  function drive(g, built, shape, ps, works) {
    const { n, nx, ny, nz, N } = g, { mask } = built, off = C.map((c) => c[0] + nx * (c[1] + ny * c[2]));
    const m = ps.m, at = [ps.at[0], ps.at[1] === null ? T.groundOf(g) : ps.at[1], ps.at[2]], floor = ps.at[1] === null;
    const inside = (x, y, z) => { const X = (x + 0.5) / n - at[0], Y = (y + 0.5) / n - at[1], Z = (z + 0.5) / n - at[2]; return [m[0] * X + m[3] * Y + m[6] * Z, m[1] * X + m[4] * Y + m[7] * Z, m[2] * X + m[5] * Y + m[8] * Z]; };       // a cell in the measure of the shape
    const out = (v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
    const rolls = wheels(shape).flatMap((w) => w.sides.map((side) => ({ ...w, z: w.at[2] * side, links: [] })));
    const jets = engines(shape).filter((e) => e.k === "jet").map((e) => ({ ...e, links: [[], []] })), props = engines(shape).filter((e) => e.k === "prop");
    const close = [...rolls.map((w) => [w.at[0], w.at[1], w.z, w.r + 2 / n, w.half + 2 / n]), ...jets.map((e) => { const r = Math.max(e.at[0] - e.front, e.back - e.at[0], e.r) + 2 / n; return [...e.at, r, e.r + 2 / n]; })];
    const ahead = m[0], sum = new Map(), round = [], rest = [];               // ahead: how much of the road's way goes along a car that stands aslant
    const total = (list) => list.reduce((s, l) => s + l[2], 0);
    const across = [1, 2, 3, 4, 5, 6].filter((d) => d < OPP[d]).map((d) => off[d]), tight = (j) => across.some((o) => mask[j - o] & SOLID && mask[j + o] & SOLID);       // a wall on both sides
    const add = (i, wall, push) => { const o = sum.get(i) || [0, 0]; o[0] += wall; o[1] += push; sum.set(i, o); };
    for (const j of built.cells) {
      if (!j) continue;
      const x = j % nx, y = Math.floor(j / nx) % ny, z = Math.floor(j / (nx * ny)), here = [], q0 = inside(x, y, z); let mine = 0, other = 0, own = null, gap = null;
      if (!close.some((o) => Math.abs(q0[0] - o[0]) < o[3] && Math.abs(q0[1] - o[1]) < o[3] && Math.abs(q0[2] - o[2]) < o[4])) { rest.push(j); continue; }       // nothing that moves is near
      for (let d = 1; d < Q; d++) {
        const i = j - off[d], c = C[d];
        if (!(mask[j] >> d & 1) || !(mask[i] & SOLID) || (floor && y - c[1] === 0)) continue;
        const p = inside(x - c[0], y - c[1], z - c[2]), w = rolls.find((o) => Math.hypot(p[0] - o.at[0], p[1] - o.at[1]) <= o.r && Math.abs(p[2] - o.z) <= o.half + 1e-4);
        if (w) {
          const q = inside(x - c[0] / 2, y - c[1] / 2, z - c[2] / 2), v = out([-(q[1] - w.at[1]) / w.r * ahead, (q[0] - w.at[0]) / w.r * ahead, 0]);
          own = w; mine++;
          if (!(mask[j] >> OPP[d] & 1)) here.push([d, j, 6 * W[d] * (c[0] * v[0] + c[1] * v[1] + c[2] * v[2])]);
          continue;
        }
        other++;
        const e = jets.find((o) => Math.hypot(p[1] - o.at[1], p[2] - o.at[2]) <= o.r + 0.5 / n && p[0] > o.front - 1.1 / n && p[0] < o.back + 1.1 / n);
        if (!e) continue;
        // only what goes through its flat ends, the mouth and the way out: the air right in front of them or right behind them
        const way = out([1, 0, 0]), s = c[0] * way[0] + c[1] * way[1] + c[2] * way[2], end = s < 0 ? 0 : 1;
        if (Math.abs(s) < 1e-6 || (end ? q0[0] < e.back - 0.6 / n : q0[0] > e.front + 0.6 / n) || Math.hypot(q0[1] - e.at[1], q0[2] - e.at[2]) > (end ? e.out : e.in) + 0.3 / n) continue;
        // and only where the way is free: air blown into a gap, under the wing or beside the body, would gather there for ever
        if (gap === null) gap = tight(j);
        if (!gap && [1, 2, 3].every((k) => !(mask[j + k * off[d]] & SOLID))) e.links[end].push([d, j, 6 * W[d] * s]);
      }
      if (here.length && !other) { const over = total(here) / here.reduce((s, l) => s + W[l[0]], 0); for (const l of here) { l[2] -= W[l[0]] * over; own.links.push(l); } }
      (mine > other ? round : rest).push(j);
    }
    let thrust = 0;                                               // in cells squared times 1/2 rho v2
    if (works) {
      for (const w of rolls) for (const [d, j, k] of w.links) add(OPP[d] * N + j, k, 0);
      for (const e of jets) {
        const [mouth, end] = e.links.map(total), hole = Math.PI * (e.out * n) ** 2;       // hole: the real way out, in cells squared
        if (!(mouth < 0 && end > 0)) continue;
        // As much in as out, and on every grid as much as goes through the real way out. The steps of a coarse grid may be smaller than that.
        const flow = Math.min((e.blow || JET) * hole, MOST * end, -GULP * mouth), quick = flow / end, gulp = -flow / mouth;
        for (const [d, j, k] of e.links[0]) add(OPP[d] * N + j, k * gulp, 0);
        for (const [d, j, k] of e.links[1]) add(OPP[d] * N + j, k * quick, 0);
        // stickier air in front of the mouth, four cells deep, so that no chequerboard grows there (sim3d.js)
        const hub = out([e.front, e.at[1], e.at[2]]).map((v, a) => v + at[a]), wide = e.in + 1.2 / n, lo = hub.map((v) => Math.floor(v * n - wide * n - 5)), size = Math.ceil(2 * wide * n + 11);
        for (let k = 0; k < size ** 3; k++) {
          const x = lo[0] + k % size, y = lo[1] + Math.floor(k / size) % size, z = lo[2] + Math.floor(k / size / size);
          if (x < 2 || y < 1 || z < 1 || x > nx - 3 || y > ny - 2 || z > nz - 2) continue;
          const q = inside(x, y, z), j = x + nx * (y + ny * z);
          if (!(mask[j] & SOLID) && q[0] < e.front + 0.6 / n && q[0] > e.front - 4 / n && Math.hypot(q[1] - e.at[1], q[2] - e.at[2]) < wide) mask[j] |= THICK;
        }
        thrust += 2 * flow * (flow / hole - 1); e.quick = flow / hole; e.gulp = flow / (Math.PI * (e.in * n) ** 2);
      }
      for (const e of props) {
        const hub = out(e.at).map((v, a) => v + at[a]), R = e.r, reach = R + 2 / n, near = (a, len) => [Math.max(2, Math.floor((hub[a] - reach) * n)), Math.min(len - 3, Math.ceil((hub[a] + reach) * n))];
        const [X, Y, Z] = [near(0, nx), near(1, ny), near(2, nz)], cells = []; let sumT = 0, sumQ = 0;
        for (let z = Z[0]; z <= Z[1]; z++) for (let y = Y[0]; y <= Y[1]; y++) for (let x = X[0]; x <= X[1]; x++) {
          const j = x + nx * (y + ny * z);
          if (mask[j]) continue;                                  // only free air
          const q = inside(x, y, z), dy = q[1] - e.at[1], dz = q[2] - e.at[2], r = Math.hypot(dy, dz), thin = 1 - Math.abs(q[0] - e.at[0]) * n / 1.5, s = (r / R - e.hub) / (1 - e.hub);
          if (thin <= 0 || s <= 0 || s >= 1) continue;
          // most of the pull comes from the outer half of a blade and nothing from its very tip
          const pull = thin * s * Math.sqrt(1 - s), turn = pull / (r / R);
          cells.push([j, pull, turn, -dz / r, dy / r]); sumT += pull; sumQ += turn * r / R;
        }
        if (!sumT) continue;
        const area = Math.PI * R * R * n * n, load = e.pull === undefined ? 1 : e.pull / PROP.thrust, kT = 0.5 * PROP.thrust * load * area / sumT, kQ = 0.5 * PROP.torque * load * area / sumQ * (e.way || 1);
        for (const [j, pull, turn, ty, tz] of cells) {
          const F = out([pull * kT, turn * kQ * ty, turn * kQ * tz]);
          for (let d = 1; d < Q; d++) add(d * N + j, 0, 3 * W[d] * (C[d][0] * F[0] + C[d][1] * F[1] + C[d][2] * F[2]));
        }
        thrust += PROP.thrust * load * area;
      }
    }
    built.moves = { at: Uint32Array.from(sum.keys()), wall: Float32Array.from(sum.values(), (o) => o[0]), push: Float32Array.from(sum.values(), (o) => o[1]) };
    built.thrust = thrust / (built.area * n * n);                 // as a coefficient, in the measure of the drag
    built.jet = jets.length && works ? [jets[0].gulp, jets[0].quick] : null;
    built.wheels = false;
    if (round.length && rest.length && !built.ends.length) {      // two groups for the measurement: the wheels, and all the rest
      const cells = [];
      for (const list of [round, rest]) { for (const j of list) cells.push(j); while (cells.length % 64) cells.push(0); built.ends.push(cells.length / 64); }
      built.cells = Uint32Array.from(cells); built.wheels = true;
    }
    return built;
  }

  const api = { wheels, engines, moves, pieces, drive, PROP, JET };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelMove = api;
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this);
