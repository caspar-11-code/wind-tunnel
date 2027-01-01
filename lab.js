/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel: the laboratory of the course (no DOM).
   What a lesson needs beside the solver: a probe, the drag split
   into pressure and friction, the swing of a wake, and scenes that
   are not ready-made shapes (a narrowed channel, a long plate,
   a car on the road, a box).

   Runs in the browser (window.WindTunnelLab) and in Node, so
   tools/verify-course.js checks every task with this very code.
   ============================================================ */
"use strict";

(function (root) {
  const { EX, EY } = root.WindTunnelSim || require("./sim.js");
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];
  const SHARE = [0, 2 / 3, 2 / 3, 2 / 3, 2 / 3, 1 / 6, 1 / 6, 1 / 6, 1 / 6];      // of the pressure on a wall cell, by link

  /* ---------------- scenes: which cells are solid ---------------- */
  // All lengths are fractions of the height of the tunnel, so a phone and a computer get the same picture.
  const MASKS = {
    // the channel narrows smoothly to `gap` of its height and widens again
    channel(x, y, { gap }) {
      const a = 0.45, b = 1.25, k = (x - a) / (b - a);
      if (k <= 0 || k >= 1) return false;
      const throat = clamp(Math.sin(Math.PI * k) * 1.25, 0, 1), wall = (1 - gap) / 2 * throat * throat * (3 - 2 * throat);
      return y < wall || y > 1 - wall;
    },
    // a thin plate along the wind
    plate: (x, y, { from = 0.4, long = 1.05, thick = 0.02 }) => x >= from && x <= from + long && Math.abs(y - 0.5) <= thick / 2,
    disc: (x, y, { cx = 0.6, cy = 0.5, d }) => Math.hypot(x - cx, y - cy) <= d / 2,
    box: (x, y, { cx = 0.72, cy = 0.5, w, h }) => Math.abs(x - cx) <= w / 2 && Math.abs(y - cy) <= h / 2,
    // a car from the side, standing low over the road: the floor of the tunnel runs with the wind, as a road does under a car
    car(x, y) {
      const L = 0.92, u = (x - 0.46) / L, v = (y - 0.045) / L;
      if (u < 0 || u > 1) return false;
      for (const w of [0.19, 0.8]) if (Math.hypot(u - w, v - 0.055) < 0.072) return true;
      const at = (list) => { for (let k = 1; k < list.length; k++) if (u <= list[k][0]) { const [x0, y0] = list[k - 1], [x1, y1] = list[k], q = (u - x0) / (x1 - x0); return y0 + (y1 - y0) * q * q * (3 - 2 * q); } return 0; };
      return v >= 0.035 && v <= at([[0, 0.085], [0.05, 0.15], [0.27, 0.185], [0.43, 0.3], [0.62, 0.305], [0.86, 0.205], [0.97, 0.19], [1, 0.1]]);
    },
  };
  function maskOf(sim, name, o) {
    const { nx, ny } = sim, out = new Uint8Array(nx * ny), h = ny, test = MASKS[name];
    for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) if (test((x + 0.5) / h, (y + 0.5) / h, o)) out[x + y * nx] = 1;
    return out;
  }
  function putMask(sim, mask) {
    for (let i = 0; i < mask.length; i++) if (mask[i] !== sim.barrier[i]) sim.setCell(i, !!mask[i]);
    sim.rebuildBarrierMeta();
  }

  /* ---------------- measuring ---------------- */
  // The pressure is counted from the undisturbed wind ahead of everything: there speed² + pressure is exactly 1. Without that the
  // body would seem to stand in a higher pressure, because the walls of the tunnel hold the air back a little.
  function still(sim) {
    const { nx, ny, rho, ux, uy } = sim, x = Math.round(0.12 * ny), q = sim.u0 * sim.u0, from = Math.round(0.3 * ny), to = Math.round(0.7 * ny);
    let s = 0;
    for (let y = from; y <= to; y++) { const i = x + y * nx; s += (ux[i] * ux[i] + uy[i] * uy[i]) / q + (rho[i] - 1) * 2 / 3 / q; }
    return s / (to - from + 1) - 1;
  }
  // x, y: fractions of the width and the height. v: the speed in winds, p: the pressure, 1 = the full pressure of the wind.
  function probe(sim, x, y) {
    const { nx, ny, rho, ux, uy, barrier } = sim, gx = clamp(x * nx - 0.5, 1, nx - 2.001), gy = clamp(y * ny - 0.5, 1, ny - 2.001);
    const X = Math.floor(gx), Y = Math.floor(gy), fx = gx - X, fy = gy - Y, q = sim.u0 * sim.u0;
    if (barrier[Math.round(gx) + Math.round(gy) * nx]) return { solid: true, v: 0, p: NaN, sum: NaN, x, y };
    let vx = 0, vy = 0, r = 0, n = 0;
    for (const [a, b, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
      const i = X + a + (Y + b) * nx;
      vx += ux[i] * w; vy += uy[i] * w;                       // the air right at the wall stands still, so solid cells count as 0
      if (!barrier[i]) { r += rho[i] * w; n += w; }
    }
    const v2 = (vx * vx + vy * vy) / q, p = (r / n - 1) * 2 / 3 / q - still(sim);
    return { solid: false, v: Math.sqrt(v2), vx: vx / sim.u0, p, sum: v2 + p, x, y };
  }
  // The whole force on the body, split: what presses on it and what rubs along it. Both as coefficients per frontal height.
  // whole: the momentum the air hands over at the wall; press: the pressure alone; the rest is friction.
  function drag(sim) {
    let whole = 0, press = 0;
    for (const { i, d } of sim.boundaryLinks) { whole += 2 * sim.f[OPP[d]][i] * EX[d]; press += (sim.rho[i] - 1) / 3 * SHARE[d] * EX[d]; }
    const q = 0.5 * sim.u0 * sim.u0 * sim.charLength();
    return q > 0 ? { whole: whole / q, press: press / q, rub: (whole - press) / q } : { whole: 0, press: 0, rub: 0 };
  }
  // A gauge that follows the wake: how far the air swings from side to side behind the body, in winds.
  function createSwing(sim) {
    let list = [], at = -1;
    return {
      clear() { list = []; at = -1; },
      sample() {
        const b = sim.bbox;
        if (!b) return;
        if (at < 0) at = Math.min(sim.nx - 3, b.maxx + Math.round(2 * sim.charLength())) + Math.round((b.miny + b.maxy) / 2) * sim.nx;
        if (!sim.barrier[at]) list.push(sim.uy[at] / sim.u0);
      },
      get count() { return list.length; },
      // over the last part of the samples
      size(part = 0.4) { const l = list.slice(Math.floor(list.length * (1 - part))); return l.length ? Math.max(...l) - Math.min(...l) : 0; },
    };
  }

  /* ---------------- the bench: one tunnel, or two to compare ---------------- */
  // A lesson describes its scene with a function of the values its controls have:
  //   scene(v) -> { tunnels: [{ body, wind, nu, half }], pace }
  // body: null, ["preset", { shape, aoa }] or ["disc", { d }] and the like; own: true = the visitor draws here, around the body.
  // wind, nu: in units of the grid; re instead of nu: the viscosity that gives this Reynolds number; nu may ask the other tunnels; half: a tunnel half as large, with everything in it; pace: how fast the film runs; light: a lighter grid, so that a measurement does not take long (two tunnels have it unless it says false).
  // make(ny) gives a solver. The last tunnel is the visitor's own, `main`.
  // EVERY: steps between two samples. READY: samples until the numbers can be trusted, for one tunnel and for two: a
  // comparison of whole wakes needs the air to pass the body many times. So two tunnels stand on a lighter grid of PAIR
  // rows, where that takes a third of the work (on 116 rows the cylinder of 3.1 read 83% after the time it takes here to read 48%; it ends at 42 to 46%).
  const EVERY = 10, READY = [350, 500], PAIR = 82;
  function createBench(make, ny) {
    const shelf = new Map();
    const B = {
      sims: [], v: {}, pace: 1, scene: null, rush: 0, get main() { return B.sims[B.sims.length - 1]; },
      spot: null,                                             // the probe: { x, y, v, p, sum, solid }
      points: [], job: null, rows: ny, need: READY[0],          // what has been measured with the button, and the measurement going on
    };
    const tunnel = (k, rows) => { const key = k + "/" + rows; if (!shelf.has(key)) shelf.set(key, make(rows)); return shelf.get(key); };
    const again = (S) => { S.lab.n = 0; S.lab.k = 0; S.lab.swing.clear(); };

    function stamp(S, body, own) {
      S.parts = null; S.lab.keep = null;
      S.round = body && body[0] === "disc" ? { x: (body[1].cx || 0.6) * S.ny, y: (body[1].cy || 0.5) * S.ny, r: body[1].d / 2 * S.ny } : null;       // its exact outline, for the picture
      if (!body) putMask(S, new Uint8Array(S.N));
      else if (body[0] === "preset") {
        const { shape, aoa = 0 } = body[1], cx = Math.round(S.nx * 0.34), cy = Math.round(S.ny * 0.5);
        S.parts = [{ shape, aoa, cx: cx / S.nx, cy: cy / S.ny, scale: 1 }];
        S.stampPreset(shape, aoa, cx, cy);
      } else { const mask = maskOf(S, body[0], body[1]); putMask(S, mask); if (own) S.lab.keep = mask; }
      S.dirty = true;
    }
    function apply(fresh) {
      const s = B.scene(B.v);
      B.pace = s.pace || 1;
      B.rows = (s.light ?? s.tunnels.length > 1) ? Math.min(ny, PAIR) : ny; B.need = READY[s.tunnels.length - 1];
      B.sims = s.tunnels.map((t, k) => tunnel(k, t.half ? B.rows / 2 : B.rows));
      s.tunnels.forEach((t, k) => {
        const S = B.sims[k], was = S.lab || (S.lab = { swing: createSwing(S), n: 0, k: 0 }), body = JSON.stringify(t.body), other = fresh || was.body !== body;
        if (other) stamp(S, t.body, t.own);
        const nu = t.re ? t.wind * S.charLength() / t.re : typeof t.nu === "function" ? t.nu(B.sims) : t.nu, air = t.wind + "," + nu, wind = fresh || was.air !== air;
        if (!other && !wind) return;
        const jump = t.wind / S.u0;
        S.setParams(t.wind, nu);
        if (!fresh && jump !== 1) S.scaleFlow(jump);                // all the air takes the new wind at once
        was.body = body; was.air = air;
        if (fresh || !t.body) S.resetFlow();                  // without a body the new wind is there at once
        S.kick();
        again(S);
        if (!fresh) B.rush = B.need * EVERY;
      });
      if (B.spot) B.spot.n = 0;
    }
    B.load = (scene, v) => { B.scene = scene; B.v = { ...v }; B.points = []; B.job = null; B.rush = 0; B.spot = null; apply(true); };
    B.set = (key, x) => { B.v[key] = x; apply(false); };
    B.restart = () => { for (const S of B.sims) { S.resetFlow(); S.kick(); again(S); } };
    B.touched = (S) => { S.dirty = true; S.rebuildBarrierMeta(); again(S); B.rush = B.need * EVERY; };      // after drawing
    // cells of the body that has to stay, whatever the visitor draws or erases around it
    B.guard = (S) => { const m = S.lab.keep; if (m) for (let i = 0; i < m.length; i++) if (m[i] && !S.barrier[i]) S.setCell(i, true); };
    B.drawn = (S) => { const m = S.lab.keep; let n = 0; if (m) for (let i = 0; i < m.length; i++) if (S.barrier[i] && !m[i]) n++; return n; };
    B.wipe = (S) => { if (S.lab.keep) { putMask(S, S.lab.keep); B.touched(S); } };

    B.look = (x, y) => { B.spot = { ...(B.spot || {}), x, y, n: 0 }; see(); };
    function see() {
      const o = B.spot, r = probe(B.main, o.x, o.y);
      if (r.solid || !(o.n > 0) || o.solid) Object.assign(o, r, { n: r.solid ? 0 : 1 });
      else { o.n = Math.min(o.n + 1, 24); for (const k of ["v", "p", "sum"]) o[k] += (r[k] - o[k]) / o.n; }
    }
    function sample(S) {
      const g = S.lab;
      S.computeForces(); g.swing.sample();
      g.k++;
      if (!S.hasShape) return;
      if (g.k === Math.round(B.need * 0.35) || g.k === Math.round(B.need * 0.7)) g.n = 0;              // the start of the flow should not weigh on the mean
      g.n = Math.min(g.n + 1, 300);
      const d = drag(S);
      for (const k in d) g[k] = g.n === 1 ? d[k] : g[k] + (d[k] - g[k]) / g.n;
      const j = B.job;
      if (j && S === B.main && j.done >= (j.skip || 0)) { j.n++; for (const k in d) j.sum[k] += d[k]; }
    }
    // One measurement takes its time: `steps` of them, the first `skip` left out of the mean; clean = from still air.
    // take(bench, mean) gives the point of the chart. Measured again at the same place, it replaces the old one.
    B.measure = (o) => { if (o.clean) { B.main.resetFlow(); B.main.kick(); again(B.main); } B.job = { ...o, done: 0, n: 0, sum: { whole: 0, press: 0, rub: 0 } }; };
    function finish() {
      const j = B.job, mean = {};
      for (const k in j.sum) mean[k] = j.sum[k] / (j.n || 1);
      const point = j.take(B, mean), at = B.points.findIndex((p) => p[0] === point[0]);
      B.job = null;
      if (at >= 0) B.points[at] = point; else B.points.push(point);
      B.points.sort((a, b) => a[0] - b[0]);
    }
    // n steps in every tunnel
    B.step = (n) => {
      for (const S of B.sims) {
        for (let k = 0; k < n; k++) { S.step(); if ((S.lab.t = (S.lab.t || 0) + 1) % EVERY === 0) sample(S); }
        S.warmup += n;
        if (S.unstable()) { S.resetFlow(); S.kick(); again(S); }
      }
      if (B.spot) see();
      if (B.rush > 0) B.rush -= n;
      if (B.job && (B.job.done += n) >= B.job.steps) finish();
    };
    B.ready = () => B.sims.every((S) => S.lab.k >= B.need);
    B.re = (k = B.sims.length - 1) => { const S = B.sims[k]; return S.hasShape ? S.u0 * S.charLength() / S.nu : 0; };
    B.gauge = (k = B.sims.length - 1) => B.sims[k].lab;
    B.pull = (k) => { const S = B.sims[k]; return S.lab.whole * S.charLength() / S.ny * (S.u0 / 0.06) ** 2; };      // the force, in one unit for all tunnels
    B.ratio = () => B.pull(1) / B.pull(0);                    // the visitor's body against the one above
    return B;
  }

  const api = { MASKS, maskOf, putMask, probe, drag, still, createSwing, createBench, EVERY, READY };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelLab = api;
})(typeof window !== "undefined" ? window : this);
