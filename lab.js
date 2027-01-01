/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel: the laboratory of the course (no DOM).
   What a lesson needs beside the solver: a probe, the drag split
   into pressure and friction, the swing and the rhythm of a wake,
   the spin of the air, lift, the place where the air leaves a wing,
   a race of two puffs of smoke, a bridge deck on a spring, and
   scenes that are not ready-made shapes (a narrowed channel, a
   long plate, a car on the road, a box, a wing with any bend).

   Runs in the browser (window.WindTunnelLab) and in Node, so
   tools/verify-course.js checks every task with this very code.
   ============================================================ */
"use strict";

(function (root) {
  const { EX, EY, nacaThickness } = root.WindTunnelSim || require("./sim.js");
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];
  const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36], RAD = Math.PI / 180;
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
  /* the wing of chapters 5 and 6: chord, thickness and bend are fractions (of the height, and of the chord); a: the angle, nose up.
     It turns about a quarter of its chord, as real wings do. flip: upside down. */
  const WING = { cx: 0.72, cy: 0.5, chord: 0.6, thick: 0.1, bend: 0.04, a: 0 };
  const bendOf = (q, m) => (q < 0.4 ? m / 0.16 * (0.8 * q - q * q) : m / 0.36 * (0.2 + 0.8 * q - q * q));
  const halfOf = (q, t) => Math.max(0, nacaThickness(q) * t / 0.14);
  // a place on the wing (q: along the chord from the nose, v: across it, in chords) in the tunnel, in heights
  function onWing(o, q, v) { const { cx, cy, chord, a, flip } = { ...WING, ...o }, X = (q - 0.25) * chord, Y = v * chord * (flip ? -1 : 1), c = Math.cos(a * RAD), s = Math.sin(a * RAD); return [cx + X * c + Y * s, cy - X * s + Y * c]; }
  MASKS.wing = (x, y, o) => {
    const { cx, cy, chord, thick, bend, a, flip } = { ...WING, ...o }, c = Math.cos(a * RAD), s = Math.sin(a * RAD), dx = x - cx, dy = y - cy, q = (dx * c - dy * s) / chord + 0.25;
    return q >= 0 && q <= 1 && Math.abs((dx * s + dy * c) * (flip ? -1 : 1) / chord - bendOf(q, bend)) <= halfOf(q, thick);
  };
  // two cylinders, one in the shadow of the other: gap (between them) and side (how far off the line), in diameters
  const PAIR2 = { d: 0.14, cx: 0.4, gap: 3, side: 0 }, rear = (o) => { const p = { ...PAIR2, ...o }; return { x: p.cx + (1 + p.gap) * p.d, y: 0.5 + p.side * p.d, r: p.d / 2, mid: p.cx + (1 + p.gap) * p.d / 2 }; };
  MASKS.pair = (x, y, o) => { const p = { ...PAIR2, ...o }, b = rear(o); return Math.hypot(x - p.cx, y - 0.5) <= p.d / 2 || Math.hypot(x - b.x, y - b.y) <= b.r; };
  // the deck of a bridge from the end: a flat road between two tall girders, in the proportions of the first Tacoma bridge (12 m wide, girders of 2.4 m)
  const DECK = { cx: 0.66, cy: 0.5, w: 0.44, h: 0.088, t: 0.026, a: 0 };
  MASKS.deck = (x, y, o) => { const p = { ...DECK, ...o }, c = Math.cos(p.a * RAD), s = Math.sin(p.a * RAD), dx = x - p.cx, dy = y - p.cy, X = Math.abs(dx * c - dy * s), Y = Math.abs(dx * s + dy * c); return X <= p.w / 2 && Y <= p.t / 2 || X <= p.w / 2 && X >= p.w / 2 - p.t && Y <= p.h / 2; };

  // the exact outlines of the bodies, for the picture: lists of points, in heights of the tunnel
  const LINES = {
    disc: ({ cx = 0.6, cy = 0.5, d }) => [ring(cx, cy, d / 2)],
    pair: (o) => { const p = { ...PAIR2, ...o }, b = rear(o); return [ring(p.cx, 0.5, p.d / 2), ring(b.x, b.y, b.r)]; },
    wing: (o) => { const { thick, bend } = { ...WING, ...o }, up = [], low = []; for (let k = 0; k <= 40; k++) { const q = (1 - Math.cos(Math.PI * k / 40)) / 2, b = bendOf(q, bend), h = halfOf(q, thick); up.push(onWing(o, q, b + h)); low.push(onWing(o, q, b - h)); } return [[...up, ...low.reverse()]]; },
    deck: (o) => { const p = { ...DECK, ...o }, c = Math.cos(p.a * RAD), s = Math.sin(p.a * RAD), W2 = p.w / 2, H = p.h / 2, T = p.t / 2, I = W2 - p.t, l = [[-W2, H], [-I, H], [-I, T], [I, T], [I, H], [W2, H], [W2, -H], [I, -H], [I, -T], [-I, -T], [-I, -H], [-W2, -H]]; return [l.map(([X, Y]) => [p.cx + X * c + Y * s, p.cy - X * s + Y * c])]; },
  };
  function ring(x, y, r) { const l = []; for (let k = 0; k < 64; k++) l.push([x + r * Math.cos(k * Math.PI / 32), y + r * Math.sin(k * Math.PI / 32)]); return l; }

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
    const gap = (i, j) => (barrier[i] ? 0 : uy[i]) - (barrier[j] ? 0 : uy[j]), slip = (i, j) => (barrier[i] ? 0 : ux[i]) - (barrier[j] ? 0 : ux[j]), at = Math.round(gx) + Math.round(gy) * nx;
    // spin: how fast the air turns, in winds per height of the tunnel; positive = to the left
    return { solid: false, spin: (gap(at + 1, at - 1) - slip(at + nx, at - nx)) / 2 * ny / sim.u0, v: Math.sqrt(v2), vx: vx / sim.u0, vy: vy / sim.u0, p, sum: v2 + p, x, y };
  }
  // The whole force on the body, split: what presses on it and what rubs along it; and the lift. All as coefficients per `size` cells
  // (the frontal height, unless the scene names something else, as the chord of a wing).
  // whole: the momentum the air hands over at the wall; press: the pressure alone; the rest is friction. from: only the cells of the body right of this column.
  function drag(sim, size = sim.charLength(), from = -1, to = 1e9) {
    let whole = 0, press = 0, lift = 0;
    for (const { i, d } of sim.boundaryLinks) {
      if (from > 0 || to < 1e9) { const x = i % sim.nx + EX[d]; if (x < from || x >= to) continue; }
      const w = 2 * sim.f[OPP[d]][i]; whole += w * EX[d]; lift += w * EY[d]; press += (sim.rho[i] - 1) / 3 * SHARE[d] * EX[d];
    }
    const q = 0.5 * sim.u0 * sim.u0 * size;
    return q > 0 ? { whole: whole / q, press: press / q, rub: (whole - press) / q, lift: lift / q } : { whole: 0, press: 0, rub: 0, lift: 0 };
  }
  // Where the air leaves the upper side of a wing: the first place along the chord (0 = nose, 1 = tail) above which it runs
  // against the wind. 1: it holds on to the very end.
  function apart(sim, o) {
    const { nx, ny, ux, barrier } = sim, { bend, thick } = { ...WING, ...o };
    for (let q = 0.05; q < 0.97; q += 0.02) {
      const [X, Y] = onWing(o, q, bendOf(q, bend) + halfOf(q, thick)), x = Math.round(X * ny - 0.5); let y = Math.round(Y * ny - 0.5), n = 0;
      while (barrier[x + y * nx] && n++ < 6) y++;
      for (let k = 0; k < 0.06 * ny; k++) { const i = x + (y + k) * nx; if (!barrier[i] && ux[i] < -0.02 * sim.u0) return q; }
    }
    return 1;
  }
  // A gauge that follows the wake: how far the air swings from side to side behind the body, in winds, and in what rhythm.
  // One swing there and back is one pair of vortices.
  function createSwing(sim) {
    let list = [], at = -1, t = 0, was = 0, marks = [];
    return {
      clear() { list = []; at = -1; t = 0; was = 0; marks = []; },
      sample() {
        const b = sim.bbox;
        if (!b) return;
        if (at < 0) at = Math.min(sim.nx - 3, b.maxx + Math.round(2 * Math.min(sim.charLength(), 0.16 * sim.ny))) + Math.round((b.miny + b.maxy) / 2) * sim.nx;
        t++;
        if (sim.barrier[at]) return;
        const v = sim.uy[at] / sim.u0; list.push(v);
        if (was < -0.01 && v >= 0 || was < 0 && v > 0.01) marks.push(t - v / (v - was));
        was = v;
      },
      get count() { return list.length; },
      get pairs() { return Math.max(0, marks.length - 1); },
      // steps from one pair of vortices to the next, over the last pairs (NaN: no rhythm yet)
      period(last = 6) { const m = marks.slice(-last - 1); return m.length > 2 ? (m[m.length - 1] - m[0]) / (m.length - 1) * EVERY : NaN; },
      // over the last part of the samples
      size(part = 0.4) { const l = list.slice(Math.floor(list.length * (1 - part))); return l.length ? Math.max(...l) - Math.min(...l) : 0; },
    };
  }

  /* ---------------- a deck on a spring: the wind may turn it ---------------- */
  // own: how many times a second it swings by itself; kmh: the wind; the deck of the lesson is 12 m wide, so a cell, a step and a
  // second have their real lengths. heavy: how hard it is to turn, as a multiple of the air it sweeps (the real one was about
  // three times as heavy, and took minutes instead of half a minute). Over 30° a brake holds it: the real one broke at about 45°.
  const SPRING = { own: 0.2, heavy: 2.4, loss: 0.004, from: 2 };
  function createSpring(S, body, o) {
    const p = { ...DECK, ...body }, g = { ...SPRING, ...o }, B = p.w * S.ny, X0 = p.cx * S.ny - 0.5, Y0 = p.cy * S.ny - 0.5, J = g.heavy * B ** 4;
    const second = () => (g.kmh / 3.6) / (12 / B) / S.u0;              // steps in one second
    const D = { a: g.from * RAD, turn: 0, wait: 1500, shown: g.from, peak: g.from, high: 0, marks: [], t: 0, get own() { return g.own; }, get kmh() { return g.kmh; }, set kmh(v) { g.kmh = v; D.marks = []; },
      // how far it swings now (degrees to each side), and how many times a second
      get swing() { return D.peak; }, get rate() { const m = D.marks.slice(-4); return m.length > 1 ? second() * (m.length - 1) / (m[m.length - 1] - m[0]) : NaN; },
      step() {
        let M = 0; const { f, rho, nx, barrier } = S;
        for (const { i, d } of S.boundaryLinks) {             // the wall moves, so it gives the air a push and takes one
          const x = i % nx + EX[d] / 2 - X0, y = (i / nx | 0) + EY[d] / 2 - Y0, c = 6 * W[d] * rho[i] * D.turn * (EX[d] * y - EY[d] * x), a = OPP[d];
          const w = 2 * f[a][i] - c; f[a][i] -= c; M += w * (EX[d] * y - EY[d] * x);
        }
        D.t++;
        if (D.wait > 0) { D.wait--; return; }
        const w0 = 2 * Math.PI * g.own / second(), over = Math.max(0, Math.abs(D.a) / RAD - 30) / 10, was = D.a;
        D.turn += M / J - w0 * w0 * D.a - 2 * w0 * (g.loss + 0.25 * over * over) * D.turn; D.a += D.turn;
        D.high = Math.max(D.high, Math.abs(D.a) / RAD);
        if (was < 0 && D.a >= 0 || was >= 0 && D.a < 0) { D.peak = D.high; D.high = 0; if (D.a >= 0) D.marks.push(D.t); }
        if (Math.abs(D.a / RAD - D.shown) < 0.25) return;
        D.shown = D.a / RAD;
        const mask = maskOf(S, "deck", { ...body, a: D.shown }), free = [];
        for (let i = 0; i < mask.length; i++) if (mask[i] !== barrier[i]) { S.setCell(i, !!mask[i]); if (!mask[i]) free.push(i); }
        for (const i of free) {                               // the air that comes in moves as its neighbours do
          let r = 0, x = 0, y = 0, n = 0;
          for (let d = 1; d < 9; d++) { const j = i + EX[d] + EY[d] * nx; if (!barrier[j] && !free.includes(j)) { r += S.rho[j]; x += S.ux[j]; y += S.uy[j]; n++; } }
          if (n) { S.rho[i] = r / n; S.ux[i] = x / n; S.uy[i] = y / n; S.setEquil(i, x / n, y / n, r / n); }
        }
        S.rebuildBarrierMeta();
        S.lines = LINES.deck({ ...body, a: D.shown }); S.path = null;
      },
    };
    return D;
  }

  /* ---------------- a race: two puffs of smoke that leave together, one over the wing and one under it ---------------- */
  // They start where the air parts, each a little to its own side, and go with the air. A puff is there when its middle is at the tail.
  const PUFF = { ahead: 0.14, off: 0.062, r: 0.019, dots: 26 };
  function createRace(S, o) {
    const w = { ...WING, ...o }, [nx0, ny0] = onWing(w, 0, 0), x0 = nx0 - PUFF.ahead, xe = onWing(w, 1, 0)[0], { ux, uy, nx, ny, barrier } = S;
    const go = (x, y) => {                                    // the speed of the air, in heights a step
      const gx = clamp(x * ny - 0.5, 1, nx - 2.001), gy = clamp(y * ny - 0.5, 1, ny - 2.001), X = Math.floor(gx), Y = Math.floor(gy), a = gx - X, b = gy - Y; let p = 0, q = 0;
      for (const [i, k] of [[X + Y * nx, (1 - a) * (1 - b)], [X + 1 + Y * nx, a * (1 - b)], [X + (Y + 1) * nx, (1 - a) * b], [X + 1 + (Y + 1) * nx, a * b]]) if (!barrier[i]) { p += ux[i] * k; q += uy[i] * k; }
      return [p / ny, q / ny];
    };
    // which side of the wing a grain of smoke from height y goes to
    const over = (y) => { let x = x0; for (let k = 0; k < 4000 && x < nx0 + 0.12 * w.chord; k++) { const [p, q] = go(x, y), n = 0.004 / Math.max(1e-9, Math.hypot(p, q)); x += p * n; y += q * n; const [, m] = onWing(w, clamp((x - nx0) / w.chord, 0, 0.12), 0); if (x > nx0 + 0.004 && Math.abs(y - m) < 0.004) break; } const [, m] = onWing(w, clamp((x - nx0) / w.chord, 0, 0.12), 0); return y > m; };
    let lo = 0.15, hi = 0.85; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (over(m)) hi = m; else lo = m; }
    const y0 = (lo + hi) / 2, puffs = [1, -1].map((side) => { const l = []; for (let k = 0; k < PUFF.dots; k++) { const r = PUFF.r * Math.sqrt((k + 0.5) / PUFF.dots), a = k * 2.39996; l.push([x0 + r * Math.cos(a), y0 + side * PUFF.off + r * Math.sin(a)]); } return { side, dots: l, at: 0 }; });
    const R = { puffs, t: 0, xe, over: false, lead: NaN, done: false,
      step(n) {
        for (const p of puffs) { let mid = 0; for (const d of p.dots) { const [a, b] = go(d[0], d[1]), [c, e] = go(d[0] + a * n / 2, d[1] + b * n / 2); d[0] += c * n; d[1] += e * n; mid += d[0]; } if (!p.at && mid / p.dots.length >= xe) p.at = R.t + n; }
        R.t += n;
        // lead: how much less time the way over the wing took
        if (!R.done && puffs[0].at && puffs[1].at) { R.done = true; R.lead = 1 - puffs[0].at / puffs[1].at; }
        if (R.t > 8000 || puffs.every((p) => p.dots.every((d) => d[0] > 1.96))) R.over = true;
      },
    };
    return R;
  }

  /* ---------------- the bench: one tunnel, or two to compare ---------------- */
  // A lesson describes its scene with a function of the values its controls have:
  //   scene(v) -> { tunnels: [{ body, wind, nu, half }], pace }
  // body: null, ["preset", { shape, aoa }] or ["disc", { d }] and the like; own: true = the visitor draws here, around the body (or on an empty tunnel).
  // wind, nu: in units of the grid; re instead of nu: the viscosity that gives this Reynolds number, or tall: the same, counted with the height of the tunnel (a wing keeps its air while it turns); spring: a deck that the wind may turn; nu may ask the other tunnels; half: a tunnel half as large, with everything in it; pace: how fast the film runs; rows: a grid of exactly so many rows; light: a lighter grid, so that a measurement does not take long (two tunnels have it unless it says false); need: other than READY; swift: the film always runs as fast as the device can; anew: every change starts from an even wind (two bodies in a row can hold on to the flow they had before).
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
      race: null,                                             // two puffs of smoke on their way
      points: [], job: null, rows: ny, need: READY[0],          // what has been measured with the button, and the measurement going on
    };
    const tunnel = (k, rows) => { const key = k + "/" + rows; if (!shelf.has(key)) shelf.set(key, make(rows)); return shelf.get(key); };
    const again = (S) => { S.lab.n = 0; S.lab.k = 0; S.lab.swing.clear(); };

    function stamp(S, body, own) {
      S.parts = null; S.lab.keep = own && !body ? new Uint8Array(S.N) : null;
      const [kind, o] = body || [];
      S.lines = LINES[kind] && !own ? LINES[kind](o) : null;      // its exact outline, for the picture
      // what the coefficients are counted with; of two bodies the one behind is measured
      S.lab.size = kind === "wing" ? (o.chord || WING.chord) * S.ny : kind === "pair" ? (o.d || PAIR2.d) * S.ny : kind === "disc" ? o.d * S.ny : 0;
      S.lab.part = kind === "pair" ? Math.round(rear(o).mid * S.ny) : -1; S.lab.wing = kind === "wing" ? o : null;
      if (!body) putMask(S, new Uint8Array(S.N));
      else if (body[0] === "preset") {
        const { shape, aoa = 0 } = body[1], cx = Math.round(S.nx * 0.34), cy = Math.round(S.ny * 0.5);
        S.parts = [{ shape, aoa, cx: cx / S.nx, cy: cy / S.ny, scale: 1 }];
        S.stampPreset(shape, aoa, cx, cy);
      } else { const mask = maskOf(S, body[0], body[1]); putMask(S, mask); if (own) S.lab.keep = mask; }
      S.dirty = true;
    }
    // a little push behind the body, and behind the front one of two, so that the wake does not take long to find its way
    const nudge = (S) => { S.kick(); if (S.lab.part > 0) S.kick(S.lab.part); };
    function apply(fresh) {
      const s = B.scene(B.v);
      B.pace = s.pace || 1;
      B.rows = s.rows || ((s.light ?? s.tunnels.length > 1) ? Math.min(ny, PAIR) : ny); B.need = s.need || READY[s.tunnels.length - 1];
      B.swift = !!s.swift; B.race = null;
      B.sims = s.tunnels.map((t, k) => tunnel(k, t.half ? B.rows / 2 : B.rows));
      s.tunnels.forEach((t, k) => {
        const S = B.sims[k], was = S.lab || (S.lab = { swing: createSwing(S), n: 0, k: 0 }), body = JSON.stringify(t.body), other = fresh || was.body !== body;
        if (other) stamp(S, t.body, t.own);
        const nu = t.tall ? t.wind * S.ny / t.tall : t.re ? t.wind * S.charLength() / t.re : typeof t.nu === "function" ? t.nu(B.sims) : t.nu, air = t.wind + "," + nu, wind = fresh || was.air !== air;
        if (t.spring && !fresh && !other && was.spring) { was.spring.kmh = t.spring.kmh; if (!wind) return; }
        if (!other && !wind) return;
        if (other) was.spring = t.spring ? createSpring(S, t.body[1], t.spring) : null;
        const jump = t.wind / S.u0;
        S.setParams(t.wind, nu);
        if (!fresh && jump !== 1) S.scaleFlow(jump);                // all the air takes the new wind at once
        was.body = body; was.air = air;
        if (fresh || !t.body || s.anew) S.resetFlow();        // without a body the new wind is there at once
        nudge(S);
        again(S);
        if (!fresh) B.rush = B.need * EVERY;
      });
      if (B.spot) B.spot.n = 0;
    }
    B.load = (scene, v) => { B.scene = scene; B.v = { ...v }; B.points = []; B.job = null; B.rush = 0; B.spot = null; apply(true); };
    B.set = (key, x) => { B.v[key] = x; apply(false); };
    const begin = (S) => { if (S.lab.spring) { const { kmh } = S.lab.spring, body = JSON.parse(S.lab.body); stamp(S, body); S.lab.spring = createSpring(S, body[1], { kmh }); } S.resetFlow(); nudge(S); again(S); };
    B.restart = () => { B.race = null; for (const S of B.sims) begin(S); };
    B.touched = (S) => { S.dirty = true; S.rebuildBarrierMeta(); S.kick(); again(S); B.rush = B.need * EVERY; };      // after drawing
    // cells of the body that has to stay, whatever the visitor draws or erases around it
    B.guard = (S) => { const m = S.lab.keep; if (m) for (let i = 0; i < m.length; i++) if (m[i] && !S.barrier[i]) S.setCell(i, true); };
    B.drawn = (S) => { const m = S.lab.keep; let n = 0; if (m) for (let i = 0; i < m.length; i++) if (S.barrier[i] && !m[i]) n++; return n; };
    B.wipe = (S) => { if (S.lab.keep) { putMask(S, S.lab.keep); B.touched(S); } };

    B.look = (x, y) => { B.spot = { ...(B.spot || {}), x, y, n: 0, spins: [] }; see(); };
    function see() {
      const o = B.spot, r = probe(B.main, o.x, o.y);
      if (r.solid || !(o.n > 0) || o.solid) Object.assign(o, r, { n: r.solid ? 0 : 1 });
      else { o.n = Math.min(o.n + 1, 24); for (const k of ["v", "p", "sum", "vx", "vy"]) o[k] += (r[k] - o[k]) / o.n; o.spin = r.spin; }
    }
    // which way the vortices that pass the probe turn: -1 all to the right, 1 all to the left, 0 both or none; counted over the last `n` samples
    B.turns = (n, least) => { const l = B.spot && B.spot.spins; if (!l || l.length < n) return 0; const part = l.slice(-n), a = Math.min(...part), b = Math.max(...part); return -a >= least && b < 0.2 * -a ? -1 : b >= least && -a < 0.2 * b ? 1 : 0; };
    function sample(S) {
      const g = S.lab;
      S.computeForces(); g.swing.sample();
      g.k++;
      if (S === B.main && B.spot && B.spot.spins) { B.spot.spins.push(B.spot.solid ? 0 : B.spot.spin); if (B.spot.spins.length > 400) B.spot.spins.shift(); }
      if (!S.hasShape) return;
      if (g.k === Math.round(B.need * 0.35) || g.k === Math.round(B.need * 0.7)) g.n = 0;              // the start of the flow should not weigh on the mean
      g.n = Math.min(g.n + 1, 300);
      const size = g.size || S.charLength(), d = drag(S, size, g.part);
      if (g.part > 0) d.front = drag(S, size, -1, g.part).whole;
      if (g.wing) { const a = apart(S, g.wing); g.apart = g.k === 1 ? a : g.apart + (a - g.apart) * 0.02; }
      for (const k in d) g[k] = g.n === 1 ? d[k] : g[k] + (d[k] - g[k]) / g.n;
      const j = B.job;
      if (j && S === B.main && j.done >= (j.skip || 0)) { j.n++; for (const k in d) j.sum[k] = (j.sum[k] || 0) + d[k]; }
    }
    // One measurement takes its time: `steps` of them, the first `skip` left out of the mean; clean = from still air.
    // take(bench, mean) gives the point of the chart. Measured again at the same place, it replaces the old one.
    B.measure = (o) => { if (o.clean) { B.main.resetFlow(); B.main.kick(); again(B.main); } B.job = { ...o, done: 0, n: 0, sum: {} }; };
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
        for (let k = 0; k < n; k++) { S.step(); if (S.lab.spring) S.lab.spring.step(); if ((S.lab.t = (S.lab.t || 0) + 1) % EVERY === 0) sample(S); }
        S.warmup += n;
        if (S.unstable()) { begin(S); B.race = null; }
      }
      if (B.race && !B.race.over) { for (let k = 0; k < n; k += 4) B.race.step(Math.min(4, n - k)); if (B.race.over) B.race.puffs = []; }
      if (B.spot) see();
      if (B.rush > 0) B.rush -= n;
      if (B.job && (B.job.done += n) >= B.job.steps) finish();
    };
    B.go = () => { B.race = createRace(B.main, B.main.lab.wing); };
    B.ready = () => B.sims.every((S) => S.lab.k >= B.need);
    B.re = (k = B.sims.length - 1) => { const S = B.sims[k]; return S.hasShape ? S.u0 * S.charLength() / S.nu : 0; };
    B.gauge = (k = B.sims.length - 1) => B.sims[k].lab;
    B.pull = (k, what = "whole") => { const S = B.sims[k]; return S.lab[what] * (S.lab.size || S.charLength()) / S.ny * (S.u0 / 0.06) ** 2; };      // the force, in one unit for all tunnels
    B.ratio = (what) => B.pull(1, what) / B.pull(0, what);    // the visitor's body against the one above
    return B;
  }

  const topOf = (o, q) => onWing(o, q, bendOf(q, { ...WING, ...o }.bend) + halfOf(q, { ...WING, ...o }.thick));      // a place on the upper surface, q = 0 at the nose, 1 at the tail
  const api = { topOf, MASKS, LINES, WING, DECK, onWing, maskOf, putMask, probe, drag, apart, still, createSwing, createSpring, createRace, createBench, EVERY, READY };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelLab = api;
})(typeof window !== "undefined" ? window : this);
