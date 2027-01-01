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
  // The force on a flat body in units of the strongest wind of the sliders, so that different winds can be compared.
  const FULL = 0.09;
  const force = (sim, wind) => sim.Fx / 3 / (0.5 * sim.u0 * sim.u0) * (wind / FULL) ** 2 / sim.ny;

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

  const api = { MASKS, maskOf, putMask, probe, drag, force, still, createSwing, FULL };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelLab = api;
})(typeof window !== "undefined" ? window : this);
