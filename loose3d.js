/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: things that dangle and flutter (the cow's tail,
   udder and tongue). Only for the picture and for the fun of it:
   the solver sees them standing still.

   Verlet points: gravity pulls, the wind pushes with gusts, sticks
   keep their length, and the body of the shape is solid, read from
   the same clay that made it. About forty points, so a frame costs
   a small part of a millisecond on the processor.

   Works in tunnel coordinates (x with the wind, y up), so turning
   the shape swings everything. Used by view3d.js and by the tests.
   ============================================================ */
"use strict";

(function (root) {
  const STEP = 1 / 120, GRAVITY = 3.2;          // heights of the tunnel a second squared, chosen for the eye
  const RING = 9, BAG = { rings: 9, sides: 14 };
  const COS = Array.from({ length: RING }, (_, j) => Math.cos(2 * Math.PI * j / RING)), SIN = Array.from({ length: RING }, (_, j) => Math.sin(2 * Math.PI * j / RING));
  const rgb = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
  const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // `spec`: the list `loose` of a shape. `clay`: the compiled body it hangs on.
  function create(spec, clay) {
    let m = [1, 0, 0, 0, 1, 0, 0, 0, 1], at = [0, 0, 0], time = 0, rest = 0, fresh = true;
    const out = (p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + at[0], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + at[1], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + at[2]];
    const turned = (p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
    const into = (p) => { const x = p[0] - at[0], y = p[1] - at[1], z = p[2] - at[2]; return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z]; };

    const ropes = [], bags = [];
    const rope = (o) => { const n = o.points, r = { ...o, n, seg: o.length / (n - 1), p: [], q: [], seed: 1.7 * ropes.length, c0: rgb(o.color), c1: rgb(o.tip) }; ropes.push(r); return r; };
    for (const o of spec) {
      if (o.k === "rope") { rope(o); continue; }
      const bag = { ...o, d: [0, 0, 0], v: [0, 0, 0], c0: rgb(o.color), teats: [] };      // d: how far it has swung out
      for (const x of [-0.4, 0.38]) for (const z of [-0.42, 0.42]) {
        const root_ = [x * o.size[0], -0.74 * o.size[1], z * o.size[2]];
        bag.teats.push(Object.assign(rope({ at: root_, dir: [0, -1, 0], length: 0.027, points: 4, wide: [0.0088, 0.0066], stiff: 0.25, wind: 2.2, gust: 1.3, color: o.color, tip: o.tip, free: true }), { bag }));
      }
      bags.push(bag);
    }
    // where the top of a rope is held (in the tunnel) and which way it starts
    const held = (r) => out(r.bag ? r.at.map((v, i) => v + r.bag.at[i] + r.bag.d[i]) : r.at);
    function settle() {
      for (const r of ropes) {
        const a = held(r), d = turned(norm(r.dir));
        r.p = Array.from({ length: r.n }, (_, i) => a.map((v, k) => v + d[k] * r.seg * i)); r.q = r.p.map((p) => p.slice());
      }
      for (const b of bags) { b.d = [0, 0, 0]; b.v = [0, 0, 0]; }
      fresh = false;
    }
    // gusts: a few waves that never repeat together and travel down the rope
    function gust(r, i) {
      const a = time, s = r.seed, lag = 0.55 * i;
      return [0.5 * Math.sin(9.1 * a + s - lag) + 0.3 * Math.sin(23.3 * a + 2 * s - lag),
        0.6 * Math.sin(12.7 * a + 1.3 + s - lag) + 0.4 * Math.sin(19.9 * a + 0.4 - 1.4 * lag),
        0.7 * Math.sin(10.9 * a + 2.1 * s - lag) + 0.45 * Math.sin(17.3 * a + 0.9 + s - 1.3 * lag)];
    }
    function step(wind) {
      time += STEP;
      const strength = 0.45 + 0.55 * wind;                       // it never hangs still, even in a light wind
      for (const b of bags) {                                   // the udder: one heavy drop on springs
        const g = [0.8 * Math.sin(13.1 * time) + 0.6 * Math.sin(8.3 * time + 1), 1.0 * Math.sin(14.9 * time + 0.7), 1.0 * Math.sin(11.9 * time + 2) + 0.5 * Math.sin(16.1 * time)];
        for (let k = 0; k < 3; k++) { b.v[k] += (-190 * b.d[k] - 4.2 * b.v[k] + 1.15 * strength * g[k]) * STEP; b.d[k] += b.v[k] * STEP; }
      }
      for (const r of ropes) {
        const first = held(r), d = turned(norm(r.dir)), { p, q, seg, n } = r;
        p[0] = first; q[0] = first.slice();
        for (let i = 1; i < n; i++) {
          const g = gust(r, i), u = [wind * (1 + 0.6 * g[0]) , r.gust * strength * 0.5 * g[1], r.gust * strength * 0.5 * g[2]];
          for (let k = 0; k < 3; k++) {
            const v = (p[i][k] - q[i][k]) * 0.995, a = r.wind * (u[k] - v / STEP) - (k === 1 ? GRAVITY : 0);
            q[i][k] = p[i][k]; p[i][k] += v + a * STEP * STEP;
          }
        }
        for (let pass = 0; pass < 6; pass++) {
          for (let i = 1; i < n; i++) {                         // bending: each piece would like to go on where the last one pointed
            const a = p[i - 1], b = i > 1 ? p[i - 2] : null, l = b ? 1 : seg, dir = b ? [a[0] - b[0], a[1] - b[1], a[2] - b[2]] : d;
            const hold = i === 1 ? 0.12 : r.stiff * 0.3;
            for (let k = 0; k < 3; k++) p[i][k] += (a[k] + dir[k] * l - p[i][k]) * hold;
          }
          for (let i = 1; i < n; i++) {
            const a = p[i - 1], b = p[i], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = Math.hypot(x, y, z) || 1e-6, e = (l - seg) / l, w = i > 1 ? 0.5 : 0;
            b[0] -= x * e * (1 - w); b[1] -= y * e * (1 - w); b[2] -= z * e * (1 - w);
            a[0] += x * e * w; a[1] += y * e * w; a[2] += z * e * w;
          }
        }
        if (!r.free) for (let i = 2; i < n; i++) {               // the body is solid
          const b = into(p[i]), thick = 0.9 * r.wide[1] * (r.flat || 1), some = clay.pick(b[0], b[1], b[2], 0.03);
          if (!some.length || clay.dist(b[0], b[1], b[2], some) > thick) continue;
          const h = 0.002, f = (x, y, z) => clay.dist(b[0] + x, b[1] + y, b[2] + z, some), here = f(0, 0, 0);
          const g = norm([f(h, 0, 0) - f(-h, 0, 0), f(0, h, 0) - f(0, -h, 0), f(0, 0, h) - f(0, 0, -h)]);
          p[i] = out(b.map((v, k) => v + g[k] * (thick - here)));
          for (let k = 0; k < 3; k++) q[i][k] += (p[i][k] - q[i][k]) * 0.35;                 // sliding along the skin costs speed
        }
        // from the held end down, so nothing is ever longer than it is
        for (let i = 1; i < n; i++) {
          const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1e-6;
          if (l > seg * 1.02) for (let k = 0; k < 3; k++) b[k] = a[k] + (b[k] - a[k]) * seg * 1.02 / l;
        }
      }
    }

    /* ---------------- the skin around the points, in the coordinates of the shape ---------------- */
    const rows = (r) => 2 * (r.n - 1) + 1;                       // two rings for each piece, so the bends look round
    const count = ropes.reduce((s, r) => s + rows(r) * RING + 2, 0) + bags.length * (BAG.rings * BAG.sides + 2);
    const data = new Float32Array(count * 9), index = [];
    function lace(from, rings, sides) {                         // rings of `sides` points, closed by a point at each end
      const a = from + rings * sides, b = a + 1;
      for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides, p = from + i * sides + j, q = from + i * sides + k;
        if (i === 0) index.push(a, q, p);
        if (i === rings - 1) index.push(b, p, q); else index.push(p, q, p + sides, q, q + sides, p + sides);
      }
      return b + 1;
    }
    { let from = 0; for (const r of ropes) from = lace(from, rows(r), RING); for (let k = 0; k < bags.length; k++) from = lace(from, BAG.rings, BAG.sides); }
    let at_ = 0;
    const put = (p, n, c) => { data.set(p, at_); data.set(n, at_ + 3); data.set(c, at_ + 6); at_ += 9; };

    function skin() {
      at_ = 0;
      for (const r of ropes) {
        const b = r.p.map(into), R = rows(r), line = new Float64Array(3 * R);
        for (let i = 0; i < R; i++) {                            // Catmull-Rom through the points
          const k = Math.min(r.n - 2, i >> 1), t = i / 2 - k, A = b[Math.max(0, k - 1)], B = b[k], C = b[k + 1], D = b[Math.min(r.n - 1, k + 2)];
          for (let a = 0; a < 3; a++) line[3 * i + a] = 0.5 * (2 * B[a] + (C[a] - A[a]) * t + (2 * A[a] - 5 * B[a] + 4 * C[a] - D[a]) * t * t + (3 * B[a] - A[a] - 3 * C[a] + D[a]) * t * t * t);
        }
        let [tx, ty, tz] = r.thin || [0, 0, 1], last = null;                 // the thin side; carried along the rope, so the skin never twists
        const cap = at_ + 9 * R * RING;
        for (let i = 0; i < R; i++) {
          const t = i / (R - 1), n = 3 * Math.min(R - 1, i + 1), o = 3 * Math.max(0, i - 1), c = 3 * i;
          const [ax, ay, az] = norm([line[n] - line[o], line[n + 1] - line[o + 1], line[n + 2] - line[o + 2]]), lean = tx * ax + ty * ay + tz * az;
          tx -= lean * ax; ty -= lean * ay; tz -= lean * az;
          const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
          const sx = ty * az - tz * ay, sy = tz * ax - tx * az, sz = tx * ay - ty * ax;
          let w = r.wide[0] + (r.wide[1] - r.wide[0]) * t, k = smooth(0.25, 1, t);
          if (r.tuft) { const u = smooth(1 - r.tuft[1], 1 - 0.6 * r.tuft[1], t); w += (r.tuft[0] - w) * u; k = u > 0.35 ? 1 : 0; }
          w *= Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.max(0, (t - 0.82) / 0.18), 2)));       // a round end
          const h = w * (r.flat || 1), R0 = r.c0[0] + (r.c1[0] - r.c0[0]) * k, G0 = r.c0[1] + (r.c1[1] - r.c0[1]) * k, B0 = r.c0[2] + (r.c1[2] - r.c0[2]) * k;
          for (let j = 0; j < RING; j++) {
            const C = COS[j], S = SIN[j], nx = sx * C * h + tx * S * w, ny = sy * C * h + ty * S * w, nz = sz * C * h + tz * S * w, m1 = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
            data[at_++] = line[c] + sx * w * C + tx * h * S; data[at_++] = line[c + 1] + sy * w * C + ty * h * S; data[at_++] = line[c + 2] + sz * w * C + tz * h * S;
            data[at_++] = nx * m1; data[at_++] = ny * m1; data[at_++] = nz * m1; data[at_++] = R0; data[at_++] = G0; data[at_++] = B0;
          }
          last = [ax, ay, az];
          if (i === 0) { data.set([line[0], line[1], line[2], -ax, -ay, -az, ...r.c0], cap); }
        }
        const e = 3 * (R - 1), out_ = r.wide[1] * 0.25;
        data.set([line[e] + last[0] * out_, line[e + 1] + last[1] * out_, line[e + 2] + last[2] * out_, ...last, ...r.c1], cap + 9);
        at_ = cap + 18;
      }
      for (const b of bags) {
        // the lower the point, the further it swings; a drop that goes down gets thinner
        const s = [b.size[0] * (1 + 2.2 * b.d[1]), b.size[1] * (1 - 5 * b.d[1]), b.size[2] * (1 + 2.2 * b.d[1])];
        const spot = (x, y, z) => { const k = 0.35 + 0.65 * (0.5 - 0.5 * y); return [b.at[0] + x * s[0] + b.d[0] * k * 1.3, b.at[1] + y * s[1] + b.d[1] * k, b.at[2] + z * s[2] + b.d[2] * k * 1.3]; };
        for (let i = 0; i < BAG.rings; i++) {
          const e = Math.PI * (i + 1) / (BAG.rings + 1), y = Math.cos(e), w = Math.sin(e);
          for (let j = 0; j < BAG.sides; j++) { const a = 2 * Math.PI * j / BAG.sides, x = w * Math.cos(a), z = w * Math.sin(a); put(spot(x, y, z), norm([x / s[0], y / s[1], z / s[2]]), b.c0); }
        }
        put(spot(0, 1, 0), [0, 1, 0], b.c0); put(spot(0, -1, 0), [0, -1, 0], b.c0);
      }
      return data;
    }

    return {
      data, index: Uint32Array.from(index), count, ropes, bags, skin, into,
      place(pose, floor) { m = pose.m; at = [pose.at[0], pose.at[1] === null ? floor : pose.at[1], pose.at[2]]; if (fresh) settle(); },
      // dt in seconds, wind: 0 (light) to 1 (the strongest on the slider)
      move(dt, wind) { rest = Math.min(rest + dt, 0.05); let n = 0; while (rest >= STEP) { step(wind); rest -= STEP; n++; } return n; },
      reset() { fresh = true; },
    };
  }

  /* ---------------- geese take turns in front ----------------
     The leader has the hardest work, so now and then it sinks, falls back below the others and joins the end of one arm;
     the two birds of that arm move up. Once one arm, once the other, so every bird leads in the end.
     apart: the places [x, z] in the order leader, first pair, second pair (+z before -z). The birds keep their numbers. */
  const TURN = { every: 11, first: 7, lasts: 5 };              // seconds
  const ease = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  function flock(apart) {
    const by = new Float32Array(3 * apart.length);             // how far each bird is from the place it was made for
    let who, clock, arm;                                       // who[place] = bird
    const put = (bird, x, y, z) => { by[3 * bird] = x - apart[bird][0]; by[3 * bird + 1] = y; by[3 * bird + 2] = z - apart[bird][1]; };
    function reset() { who = apart.map((_, k) => k); clock = TURN.every - TURN.first; arm = 0; by.fill(0); }
    function lay(t) {
      const mid = 1 + arm, end = 3 + arm, [P, M, E] = [0, mid, end].map((k) => apart[k]), mix = (a, b, k) => a + (b - a) * k;
      const back = ease(0.12, 0.8, t), out = ease(0.55, 1, t), down = ease(0, 0.24, t) - ease(0.76, 1, t), up1 = ease(0.3, 0.8, t), up2 = ease(0.36, 0.86, t);
      put(who[0], mix(P[0], E[0], back), -0.1 * down, mix(P[1], E[1], out));
      put(who[mid], mix(M[0], P[0], up1), 0, mix(M[1], P[1], up1));
      put(who[end], mix(E[0], M[0], up2), 0, mix(E[1], M[1], up2));
      if (t >= 1) { who = who.slice(); [who[0], who[mid], who[end]] = [who[mid], who[end], who[0]]; arm = 1 - arm; }
    }
    reset();
    return {
      by, reset, get who() { return who; },
      // dt in seconds; true while the birds change places
      move(dt) {
        clock += dt;
        if (clock < TURN.every) return false;
        const t = Math.min(1, (clock - TURN.every) / TURN.lasts);
        lay(t); if (t >= 1) clock = 0;
        return true;
      },
    };
  }

  const api = { create, flock, STEP, TURN };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelLoose = api;
})(typeof window !== "undefined" ? window : this);
