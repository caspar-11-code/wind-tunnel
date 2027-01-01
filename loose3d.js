/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: things that dangle and flutter (the cow's tail,
   udder and tongue), and the goggles she puts on in a strong wind.
   Only for the picture and for the fun of it: the solver sees the
   dangling parts standing still and the goggles not at all.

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
  const RING = 9, BAG = { rings: 9, sides: 14 }, WEAR = 0.6;       // WEAR: seconds to put the goggles on
  const COS = Array.from({ length: RING }, (_, j) => Math.cos(2 * Math.PI * j / RING)), SIN = Array.from({ length: RING }, (_, j) => Math.sin(2 * Math.PI * j / RING));
  const rgb = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
  const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // `spec`: the list `loose` of a shape. `clay`: the compiled body it hangs on.
  function create(spec, clay) {
    let m = [1, 0, 0, 0, 1, 0, 0, 0, 1], at = [0, 0, 0], time = 0, beat = 0, rest = 0, fresh = true;
    const out = (p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + at[0], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + at[1], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + at[2]];
    const turned = (p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
    const into = (p) => { const x = p[0] - at[0], y = p[1] - at[1], z = p[2] - at[2]; return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z]; };

    const ropes = [], bags = [], worn = [];
    const rope = (o) => { const n = o.points, r = { ...o, n, seg: o.length / (n - 1), p: [], q: [], seed: 1.7 * ropes.length, c0: rgb(o.color), c1: rgb(o.tip) }; ropes.push(r); return r; };
    for (const o of spec) {
      if (o.k === "rope") { rope(o); continue; }
      if (o.k === "goggles") { worn.push({ o, home: o.at.slice(), t: 0, said: "", ...goggles(o, clay) }); continue; }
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
    // gusts: a few waves that never repeat together and travel down the rope. They run on their own clock (beat), which goes
    // faster in a stronger wind: a calm swing becomes a flutter
    function gust(r, i) {
      const a = beat, s = r.seed, lag = 0.55 * i;
      return [0.5 * Math.sin(9.1 * a + s - lag) + 0.3 * Math.sin(23.3 * a + 2 * s - lag),
        0.6 * Math.sin(12.7 * a + 1.3 + s - lag) + 0.4 * Math.sin(19.9 * a + 0.4 - 1.4 * lag),
        0.7 * Math.sin(10.9 * a + 2.1 * s - lag) + 0.45 * Math.sin(17.3 * a + 0.9 + s - 1.3 * lag)];
    }
    function step(wind) {
      const quick = 0.72 + 1.5 * wind, lash = 0.5 * quick * quick * (0.5 + 0.5 * wind), blow = wind * (0.75 + 1.25 * wind);      // how fast it beats, how hard it is thrown aside, how hard the wind carries it along
      time += STEP; beat += STEP * quick;
      const strength = 0.45 + 0.55 * Math.min(1, wind);                       // it never hangs still, even in a light wind
      for (const b of bags) {                                   // the udder: one heavy drop on springs
        const g = [0.8 * Math.sin(13.1 * time) + 0.6 * Math.sin(8.3 * time + 1), 1.0 * Math.sin(14.9 * time + 0.7), 1.0 * Math.sin(11.9 * time + 2) + 0.5 * Math.sin(16.1 * time)];
        for (let k = 0; k < 3; k++) { b.v[k] += (-190 * b.d[k] - 4.2 * b.v[k] + 1.15 * strength * g[k]) * STEP; b.d[k] += b.v[k] * STEP; }
      }
      for (const r of ropes) {
        const first = held(r), d = turned(norm(r.dir)), { p, q, seg, n } = r;
        p[0] = first; q[0] = first.slice();
        for (let i = 1; i < n; i++) {
          const g = gust(r, i), far = lash * r.gust * (0.3 + 0.9 * i / n), u = [blow * (1 + 0.5 * g[0]), far * g[1], far * g[2]];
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
    const count = ropes.reduce((s, r) => s + rows(r) * RING + 2, 0) + bags.length * (BAG.rings * BAG.sides + 2) + worn.reduce((s, w) => s + w.pos.length / 3, 0);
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
    { let from = 0; for (const r of ropes) from = lace(from, rows(r), RING); for (let k = 0; k < bags.length; k++) from = lace(from, BAG.rings, BAG.sides);
      for (const w of worn) { w.first = from; for (const i of w.tri) index.push(from + i); from += w.pos.length / 3; } }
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
      for (const w of worn) {                                   // they drop onto the nose from above, growing out of nothing; still ones are not written again
        const { o, home, t, pos, nor, col } = w, key = t + "," + o.at.join(); if (key === w.said) continue;
        w.said = key;
        const u = t - 1, high = 0.17 * (1 - (1 + 1.5 * u * u * u + 0.5 * u * u)), big = smooth(0, 0.3, t), to = [o.at[0], o.at[1] + high, o.at[2]];
        for (let i = 0, k = 9 * w.first; i < pos.length; i += 3, k += 9) for (let a = 0; a < 3; a++) { data[k + a] = to[a] + (pos[i + a] - home[a]) * big; data[k + 3 + a] = nor[i + a]; data[k + 6 + a] = col[i + a]; }
      }
      return data;
    }

    return {
      data, index: Uint32Array.from(index), count, ropes, bags, worn, skin, into,
      place(pose, floor) { m = pose.m; at = [pose.at[0], pose.at[1] === null ? floor : pose.at[1], pose.at[2]]; if (fresh) settle(); },
      // dt in seconds, wind: 0 (light) to 1 (the strongest on the slider) and up to 1.8 in expert mode, kmh: the same wind as the page says it
      move(dt, wind, kmh = 0) { for (const w of worn) w.t = Math.min(1, Math.max(0, w.t + (kmh >= w.o.from - 0.05 ? dt : -dt) / WEAR)); rest = Math.min(rest + dt, 0.05); let n = 0; while (rest >= STEP) { step(wind); rest -= STEP; n++; } return n; },
      reset() { fresh = true; for (const w of worn) w.t = 0; },
    };
  }

  /* ---------------- a pilot's goggles ----------------
     Two cups with brass rims, the eyes huge behind the glass, a bridge over the nose and a strap around the head. The cups
     and the strap are laid on the clay, so they also fit a head that somebody has changed a little. */
  const LEATHER = "#6b4223", STRAP = "#4b2d18", BRASS = "#dca53a", GLASS = "#d3edf7", PUPIL = "#1d1a18", GLINT = "#ffffff";
  function goggles(o, clay) {
    const pos = [], nor = [], col = [], tri = [], R = o.glass;
    const add = (p, n, c) => { pos.push(...p); nor.push(...n); col.push(...c); return pos.length / 3 - 1; };
    const face = (a, b, c) => {                                 // a triangle that looks where its points look
      const p = (i, k) => pos[3 * i + k], u = [0, 1, 2].map((k) => p(b, k) - p(a, k)), w = [0, 1, 2].map((k) => p(c, k) - p(a, k)), n = cross(u, w);
      if (Math.hypot(...n) < 1e-12) return;
      tri.push(a, ...(n.reduce((s, v, k) => s + v * (nor[3 * a + k] + nor[3 * b + k] + nor[3 * c + k]), 0) < 0 ? [c, b] : [b, c]));
    };
    const plus = (p, ...more) => p.map((v, k) => more.reduce((s, [d, l]) => s + d[k] * l, v));
    const dist = (p) => { const some = clay.pick(p[0], p[1], p[2], 0.06); return some.length ? clay.dist(p[0], p[1], p[2], some) : 1; };
    const slope = (p) => { const h = 0.0015; return norm([0, 1, 2].map((k) => { const a = p.slice(), b = p.slice(); a[k] += h; b[k] -= h; return dist(a) - dist(b); })); };
    // turned on a lathe: rows of [radius, height, colour]; a row that comes twice makes a sharp edge
    function lathe(c, n, rows, sides) {
      const u = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(u, n);
      const side = rows.slice(1).map(([r, h], k) => { const a = r - rows[k][0], b = h - rows[k][1], l = Math.hypot(a, b); return l > 1e-9 ? [b / l, -a / l] : null; });
      const first = rows.map(([r, h, hex], k) => {
        const s = [side[k - 1], side[k]].filter(Boolean).reduce((x, y) => [x[0] + y[0], x[1] + y[1]], [0, 0]), from = pos.length / 3, paint = rgb(hex);
        for (let j = 0; j < sides; j++) { const a = 2 * Math.PI * j / sides, d = plus([0, 0, 0], [u, Math.cos(a)], [v, Math.sin(a)]); add(plus(c, [d, r], [n, h]), norm(plus([0, 0, 0], [d, s[0]], [n, s[1]])), paint); }
        return from;
      });
      for (let k = 0; k < side.length; k++) if (side[k]) for (let j = 0; j < sides; j++) { const i = (j + 1) % sides, a = first[k] + j, b = first[k] + i, d = first[k + 1] + j, e = first[k + 1] + i; face(a, b, d); face(b, e, d); }
    }
    // a band along a line: `up` is the thin way at each point, wide and thin are halves
    function band(line, up, wide, thin, hex) {
      const sides = 10, paint = rgb(hex), from = pos.length / 3;
      line.forEach((p, i) => {
        const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], t = norm(b.map((v, k) => v - a[k])), s = norm(cross(up[i], t)), q = cross(t, s);
        for (let j = 0; j < sides; j++) { const C = Math.cos(2 * Math.PI * j / sides), S = Math.sin(2 * Math.PI * j / sides); add(plus(p, [s, wide * C], [q, thin * S]), norm(plus([0, 0, 0], [s, C * thin], [q, S * wide])), paint); }
      });
      for (let i = 1; i < line.length; i++) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides, a = from + (i - 1) * sides; face(a + j, a + k, a + sides + j); face(a + k, a + sides + k, a + sides + j); }
    }
    const cup = (s) => {
      const n = norm([o.look[0], o.look[1], s * o.look[2]]); let c = [o.at[0] + o.eye[0], o.at[1] + o.eye[1], o.at[2] + s * o.eye[2]];
      const d = dist(c); if (Math.abs(d) < 0.03) c = plus(c, [n, -d]);
      const out = [0, 0, s], flat = norm(plus(out, [n, -out[2] * n[2]]));          // in the plane of the glass, away from the nose
      return { c, n, flat };
    };
    const two = [cup(1), cup(-1)];
    for (const { c, n, flat } of two) {
      lathe(c, n, [[0.9 * R, -0.014, LEATHER], [1.05 * R, 0.002, LEATHER], [1.05 * R, 0.002, BRASS], [1.14 * R, 0.003, BRASS], [1.18 * R, 0.0055, BRASS], [1.12 * R, 0.008, BRASS], [1.0 * R, 0.0085, BRASS], [0.91 * R, 0.007, BRASS],
        [0.91 * R, 0.007, GLASS], [0.75 * R, 0.0088, GLASS], [0.57 * R, 0.0101, GLASS], [0.57 * R, 0.0101, PUPIL], [0.3 * R, 0.0112, PUPIL], [0, 0.0116, PUPIL]], 32);
      const up = norm(plus([0, 1, 0], [n, -n[1]]));
      lathe(plus(c, [up, 0.24 * R], [flat, 0.2 * R * Math.sign(flat[2])], [n, 0.0098]), n, [[0.17 * R, 0, GLINT], [0.14 * R, 0.0018, GLINT], [0, 0.0024, GLINT]], 14);       // the glint stands on the same side in both
    }
    const [a, b] = two.map(({ c, n, flat }) => plus(c, [n, 0.004], [flat, -1.1 * R])), over = norm([-0.55, 0.84, 0]);
    let mid = a.map((v, k) => (v + b[k]) / 2); for (let i = 0; i < 12 && dist(mid) < 0.005; i++) mid = plus(mid, [over, 0.0015]);
    const arch = Array.from({ length: 11 }, (_, i) => { const t = i / 10, q = 4 * t * (1 - t); return a.map((v, k) => v + (b[k] - v) * t + (mid[k] - (a[k] + b[k]) / 2) * q); });
    band(arch, arch.map(() => over), 0.0036, 0.0028, BRASS);
    // the strap: from cup to cup behind the ears, laid on the clay
    const ends = two.map(({ c, n, flat }) => plus(c, [n, -0.003], [flat, R])), half = o.strap.map((p) => p.map((v, k) => v + o.at[k]));
    const knots = [ends[0], ...half, ...half.slice(0, -1).reverse().map((p) => [p[0], p[1], 2 * o.at[2] - p[2]]), ends[1]], line = [], up = [];
    for (let i = 0; i + 1 < knots.length; i++) for (let j = 0; j < 6; j++) {
      const t = j / 6, A = knots[Math.max(0, i - 1)], B = knots[i], C = knots[i + 1], D = knots[Math.min(knots.length - 1, i + 2)];
      line.push(B.map((_, k) => 0.5 * (2 * B[k] + (C[k] - A[k]) * t + (2 * A[k] - 5 * B[k] + 4 * C[k] - D[k]) * t * t + (3 * B[k] - A[k] - 3 * C[k] + D[k]) * t * t * t)));
    }
    line.push(knots[knots.length - 1]);
    line.forEach((p, i) => { let n = slope(p); if (i > 2 && i < line.length - 3) for (let k = 0; k < 3; k++) { const d = dist(p); if (Math.abs(d) < 0.03) p = plus(p, [n, 0.0012 - d]); n = slope(p); } line[i] = p; up.push(n); });
    for (let k = 0; k < 2; k++) up.forEach((n, i) => { up[i] = norm(plus(n, [up[Math.max(0, i - 1)], 0.5], [up[Math.min(up.length - 1, i + 1)], 0.5])); });
    band(line, up, 0.0066, 0.0017, STRAP);
    return { pos, nor, col, tri };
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
