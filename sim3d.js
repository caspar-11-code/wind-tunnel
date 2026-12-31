/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: shapes, grid and solver (no DOM, no drawing).

   Solver: Lattice Boltzmann D3Q19, BGK with a Smagorinsky model
   for the eddies smaller than a cell. The code for the graphics
   card (WGSL) is generated here, and createCpu() does exactly the
   same sums on the processor, so the two can be compared.

   Shapes: a list of soft parts that melt into each other ("clay").
   One description gives the solid cells for the solver and the
   smooth surface for the picture.

   Units: the tunnel is 2 long (x, along the wind), 1 high (y, up)
   and 1 wide (z). n = cells per height. The stored populations are
   deviations from rest (f - w), which keeps small numbers exact.

   Loaded only when the 3D tab is opened. Also runs in Node
   (tools/verify-3d.js).
   ============================================================ */
"use strict";

(function (root) {
  /* ---------------- lattice ---------------- */
  const C = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    [1, 1, 0], [-1, -1, 0], [1, -1, 0], [-1, 1, 0], [1, 0, 1], [-1, 0, -1], [1, 0, -1], [-1, 0, 1],
    [0, 1, 1], [0, -1, -1], [0, 1, -1], [0, -1, 1]];
  const OPP = [0, 2, 1, 4, 3, 6, 5, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15, 18, 17];
  const W = C.map((c, d) => (d === 0 ? 1 / 3 : d < 7 ? 1 / 18 : 1 / 36));
  const Q = 19;
  const SMAGORINSKY = 0.14;
  const LES = 18 * Math.SQRT2 * SMAGORINSKY * SMAGORINSKY;
  const VMAX = 0.3;                       // cells per step; far above any healthy flow, stops a blow-up

  // The road (`floor`) is frictionless: seen from a moving car the road runs along with the air, so no slow layer builds up.
  // One number per cell. Bits 1..18: the air coming along direction d would come out of a wall.
  const SOLID = 1 << 19, EDGE = 1 << 20, OUT = 1 << 21, FLOOR = 1 << 22, WALLS = 0x7fffe;
  // A gap one cell wide between two walls. What moves across it bounces there and back for ever with the speed it had at the
  // start, and the drag would count it, so across such a gap the air stands still. One flag for each direction x, y, z.
  const SLIT = [1 << 23, 1 << 24, 1 << 25], ACROSS = [0, 1, 2].map((k) => C.reduce((m, c, d) => (c[k] ? m | 1 << d : m), 0));
  // Air that is stickier than the rest, right in front of a jet engine (move3d.js). The engine swallows it quicker than it comes,
  // and thin air answers to that with a chequerboard of quick and slow cells which real air does not have. SYRUP: how much more, for one unit of the wind.
  const THICK = 1 << 26, SYRUP = 1.5;
  // Two cells that touch only along an edge, with walls on both sides of it: there is no gap there, so no air passes aslant.
  // If it did, what moves across would again bounce there and back for ever, turning round at every step.
  const ASLANT = C.map((c, d) => [d, [0, 1, 2].reduce((m, k) => (c[k] ? m | 1 << C.findIndex((e) => e[k] === c[k] && !e[(k + 1) % 3] && !e[(k + 2) % 3]) : m), 0)]).slice(7);

  // Air that comes up from the road along d is the air that went down on the other side of the road's mirror:
  // population `from` of the cell `shift` back, unless a wall (bit `wall`) stands there.
  const find = (x, y, z) => C.findIndex((c) => c[0] === x && c[1] === y && c[2] === z);
  function slide(d, off) {
    const [x, , z] = C[d], flat = find(x, 0, z);
    return { from: find(x, -1, z), shift: off[flat], wall: flat ? 1 << flat : 0 };
  }

  function grid(n) { const nx = 2 * n; return { n, nx, ny: n, nz: n, N: nx * n * n }; }

  /* ---------------- clay ---------------- */
  // part: { k, at, size, turn, edge, soft, twin, color }
  //   k      "ball" (ellipsoid), "box", "disc" (a wheel, axis along z), "wing" (a cambered profile),
  //          "cut" (a drawing seen from the side, pulled out along z), "spin" (its upper half turned around the x axis),
  //          "hull" (two drawings, from the side and from above: a body as high as the one and as wide as the other)
  //   draw   for those three: closed outlines [[x, y], ...] within -1..1; one inside another is a hole. A hull has just two.
  //   at     centre; size: half sizes along x, y, z; turn: degrees about x, y, z
  //   keel   the same for the lower edges of a hull, when they are to differ from the upper ones
  //   edge   radius of the rounded edges (box, disc, wing tips, cut, hull); soft: how far it melts into the parts before it
  //   rims   single edges with a radius of their own, { number: radius }. A box: 4 * a + (1 on the far side along the next axis) + (2 on the
  //          far side along the one after it) for the edges along axis a. The others: 0 and 1 are the rims of the flat sides at -z and +z,
  //          from 2 on the points of the drawing, where its corners are.
  //   twin   the same part once more, mirrored to the other side (z -> -z)
  // paint: { k, at, size, turn, draw, line, twin, color }: everything inside gets the colour, the first in the list lies on top.
  //   k      "ball" when it is left out, "box" or "cut"; line: only the outline, this far to both sides
  const RAD = Math.PI / 180;
  function rotation(turn) {
    const [a, b, c] = (turn || [0, 0, 0]).map((v) => v * RAD);
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
    return [                                                    // rows of Rz * Ry * Rx
      cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa,
      sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa,
      -sb, cb * sa, cb * ca];
  }
  function ballDist(x, y, z, s) {
    const a = x / s[0], b = y / s[1], c = z / s[2], k0 = Math.sqrt(a * a + b * b + c * c);
    if (k0 < 1e-6) return -Math.min(s[0], s[1], s[2]);
    const p = a / s[0], q = b / s[1], r = c / s[2], d = k0 * (k0 - 1) / Math.sqrt(p * p + q * q + r * r);
    if (k0 < 1) return d;
    // Beyond the rim of a thin one that is far too little, and it would melt into things a long way off. The box around it is nearer than the skin.
    const X = Math.max(0, Math.abs(x) - s[0]), Y = Math.max(0, Math.abs(y) - s[1]), Z = Math.max(0, Math.abs(z) - s[2]);
    return Math.max(d, Math.sqrt(X * X + Y * Y + Z * Z));
  }
  function boxDist(x, y, z, s, e) {
    const a = Math.abs(x) - s[0] + e, b = Math.abs(y) - s[1] + e, c = Math.abs(z) - s[2] + e;
    const p = Math.max(a, 0), q = Math.max(b, 0), r = Math.max(c, 0);
    return Math.sqrt(p * p + q * q + r * r) + Math.min(Math.max(a, b, c), 0) - e;
  }
  // A box whose twelve edges are rounded each in its own way: what is common to three beams with rounded corners.
  const corner2 = (a, b, r) => (a > -r && b > -r ? Math.sqrt((a + r) * (a + r) + (b + r) * (b + r)) - r : Math.max(a, b));
  function brickDist(x, y, z, s, r) {
    const rx = r[(y > 0 ? 1 : 0) + (z > 0 ? 2 : 0)], ry = r[4 + (z > 0 ? 1 : 0) + (x > 0 ? 2 : 0)], rz = r[8 + (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0)];
    const a = Math.abs(x) - s[0], b = Math.abs(y) - s[1], c = Math.abs(z) - s[2];
    return Math.max(corner2(b, c, rx), corner2(c, a, ry), corner2(a, b, rz), boxDist(x, y, z, s, Math.min(rx, ry, rz)));       // the last one rounds the tip where three round edges meet
  }
  function discDist(x, y, z, s, e) {
    const a = Math.sqrt(x * x + y * y) - s[0] + e, c = Math.abs(z) - s[2] + e;
    const p = Math.max(a, 0), r = Math.max(c, 0);
    return Math.sqrt(p * p + r * r) + Math.min(Math.max(a, c), 0) - e;
  }
  function wingDist(x, y, z, s, e) {                            // NACA-like, camber 3%, thickness from size; e: how round its two ends are
    const L = 2 * s[0], xc = Math.min(1, Math.max(0, (x + s[0]) / L)), q = 1 - xc;
    const half = 10 * s[1] * (0.2969 * Math.sqrt(xc) - 0.1260 * xc - 0.3516 * xc * xc + 0.2843 * xc * xc * xc - 0.1015 * xc * xc * xc * xc);
    const mid = L * 0.03 * (xc < 0.4 ? (0.8 * xc - xc * xc) / 0.16 : (0.2 + 0.8 * xc - xc * xc) / 0.36);
    const out = Math.max(Math.abs(x) - s[0], 0), dy = Math.abs(y - mid) - Math.max(half, 0.0045 * Math.min(1, 6 * q + 0.6));
    const flat = out > 0 ? Math.sqrt(out * out + (dy > 0 ? dy * dy : 0)) : dy * 0.92;
    if (!e) return Math.max(flat, Math.abs(z) - s[2]);
    const a = flat + e, c = Math.abs(z) - s[2] + e, u = Math.max(a, 0), v = Math.max(c, 0);
    return Math.sqrt(u * u + v * v) + Math.min(Math.max(a, c), 0) - e;
  }

  // the middle and the half thickness of that wing at this part of its length, for the line along its end
  const foil = (xc, s) => { const L = 2 * s[0]; return [L * 0.03 * (xc < 0.4 ? (0.8 * xc - xc * xc) / 0.16 : (0.2 + 0.8 * xc - xc * xc) / 0.36), Math.max(0.0045, 10 * s[1] * (0.2969 * Math.sqrt(xc) - 0.1260 * xc - 0.3516 * xc * xc + 0.2843 * xc * xc * xc - 0.1015 * xc * xc * xc * xc))]; };

  /* ---------------- round corners in a drawing ---------------- */
  // A corner of a drawing is an edge of the body made of it. Rounded it becomes a curve that leaves both lines without a kink, also where
  // they are bent. `rims`: how round the points are, by their number (NOOK + how many points come before). Measured in the tunnel, not in the
  // drawing. spin: only the half above the axis counts, and a point on the axis is the tip of the body.
  // loops: the outlines with these curves. spots: the corners there are: { id, at, a, b: outwards from the two lines that meet, r, most }.
  const NOOK = 2, SHARP = 35 * RAD, BLUNT = 20 * RAD, BEND = 60 * RAD, NEAR = 0.012;
  function corners(draw, sx, sy, spin, rims) {
    const loops = [], spots = [], own = rims || {}, all = draw.map((l) => l.map(([x, y]) => [x * sx, y * sy]));
    const inside = (p, l) => l.reduce((odd, a, i) => { const b = l[(i + 1) % l.length]; return (a[1] <= p[1]) !== (b[1] <= p[1]) && a[0] + (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) > p[0] ? !odd : odd; }, false);
    let number = NOOK;
    all.forEach((loop, which) => {
      const first = number, raw = [];
      number += loop.length;
      loop.forEach((p, i) => {
        const q = loop[(i + 1) % loop.length];
        if (!spin || p[1] >= 0) raw.push({ p, id: first + i });
        if (spin && (p[1] < 0) !== (q[1] < 0) && p[1] !== 0 && q[1] !== 0) raw.push({ p: [p[0] + (q[0] - p[0]) * p[1] / (p[1] - q[1]), 0], id: -1 });
      });
      const pts = raw.filter((o, i) => { const q = raw[(i + 1) % raw.length].p; return Math.hypot(q[0] - o.p[0], q[1] - o.p[1]) > 1e-7; }), n = pts.length;
      if (n < 3) { if (raw.length > 2) loops.push(raw.map((o) => o.p)); return; }
      const s = [0], dir = pts.map((o, i) => { const q = pts[(i + 1) % n].p, dx = q[0] - o.p[0], dy = q[1] - o.p[1], l = Math.hypot(dx, dy); s.push(s[i] + l); return [dx / l, dy / l]; }), L = s[n];
      const angle = (a, b) => Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]), turn = [], tip = [];
      for (let i = 0; i < n; i++) {
        const a = dir[(i + n - 1) % n], b = dir[i], flatA = Math.abs(a[1]) < 1e-9, flatB = Math.abs(b[1]) < 1e-9, axis = spin && Math.abs(pts[i].p[1]) < 1e-9;
        tip[i] = !axis || flatA === flatB ? 0 : flatA ? 1 : -1;        // 1: the skin begins here, -1: it ends here
        turn[i] = tip[i] > 0 ? angle([-b[0], b[1]], b) : tip[i] < 0 ? angle(a, [-a[0], a[1]]) : axis ? 0 : angle(a, b);
      }
      const gap = (i, j) => { const d = Math.abs(s[i] - s[j]); return Math.min(d, L - d); }, sharp = (i) => {
        const v = Math.abs(turn[i]);
        if (v >= SHARP) return true;
        if (v < BLUNT || tip[i]) return false;
        let sum = 0;
        for (let j = 0; j < n; j++) if (!tip[j] && gap(i, j) < NEAR) { sum += turn[j]; if (Math.abs(turn[j]) > v + 1e-9 || (j < i && Math.abs(Math.abs(turn[j]) - v) < 1e-9)) return false; }
        return Math.abs(sum) >= BEND;                          // drawn by hand a corner is often two or three points
      };
      const list = pts.map((o, i) => i).filter((i) => pts[i].id >= 0 && (own[pts[i].id] > 0 || sharp(i))), ends = pts.map((o, i) => i).filter((i) => tip[i] || list.includes(i));
      const area = pts.reduce((v, o, i) => { const q = pts[(i + 1) % n].p; return v + o.p[0] * q[1] - q[0] * o.p[1]; }, 0), way = (area > 0 ? 1 : -1) * (all.filter((l, k) => k !== which && inside(loop[0], l)).length % 2 ? -1 : 1), out = (d) => [way * d[1], -way * d[0]];
      // The place at this distance along the outline, and which way it goes there. after: just behind a point, not before it.
      const at = (v, after) => { const u = ((v % L) + L) % L; let k = 0; while (k < n - 1 && (after ? s[k + 1] <= u + 1e-12 : s[k + 1] < u - 1e-12)) k++; return { p: [pts[k].p[0] + dir[k][0] * (u - s[k]), pts[k].p[1] + dir[k][1] * (u - s[k])], d: dir[k] }; };
      const cuts = [];
      for (const i of list) {
        const room = (to) => { if (tip[i] === -to) return 9; let best = 0.9 * L; for (const j of ends) { if (j === i) continue; const d = ((to * (s[j] - s[i])) % L + L) % L; best = Math.min(best, d * (own[pts[j].id] > 0 ? 0.5 : 0.98)); } return best; };       // half of the way to a corner that is round too
        const far = Math.min(room(-1), room(1)), id = pts[i].id, want = own[id] || 0;
        const legs = (t) => { const B = tip[i] < 0 ? null : at(s[i] + t, false), A = tip[i] > 0 ? null : at(s[i] - t, true), over = (o) => ({ p: [o.p[0], -o.p[1]], d: [-o.d[0], o.d[1]] }), a = A || over(B), b = B || over(A); return { a, b, phi: Math.min(170 * RAD, Math.max(1 * RAD, Math.abs(angle(a.d, b.d)))) }; };
        const full = legs(far), most = far / Math.tan(full.phi / 2);
        let t = 0, now = null;
        if (want > 0) { t = Math.min(far, want * Math.tan(Math.min(170 * RAD, Math.abs(turn[i])) / 2)); for (let k = 0; k < 5; k++) { now = legs(t); t = Math.min(far, want * Math.tan(now.phi / 2)); } now = legs(t); }
        const before = tip[i] > 0 ? [-dir[i][0], dir[i][1]] : dir[(i + n - 1) % n], next = tip[i] < 0 ? [-before[0], before[1]] : dir[i];
        const spot = { id, at: pts[i].p.slice(), a: out(before), b: out(next), r: 0, most };
        spots.push(spot);
        if (!(t > 1e-6)) continue;
        const { a, b, phi } = now, R = t / Math.tan(phi / 2), h = 4 / 3 * Math.tan(phi / 4) * R, half = Math.max(2, Math.min(9, Math.ceil(phi / (18 * RAD)))), line = [];
        const P = a.p, Q = [P[0] + h * a.d[0], P[1] + h * a.d[1]], U = b.p, T3 = [U[0] - h * b.d[0], U[1] - h * b.d[1]];
        for (let k = 0; k <= 2 * half; k++) { const f = k / half / 2, g = 1 - f, w = [g * g * g, 3 * g * g * f, 3 * g * f * f, f * f * f]; line.push([0, 1].map((c) => w[0] * P[c] + w[1] * Q[c] + w[2] * T3[c] + w[3] * U[c])); }
        if (tip[i]) line[half][1] = 0;
        Object.assign(spot, { at: line[half].slice(), a: out(a.d), b: out(b.d), r: R });
        cuts.push({ from: tip[i] > 0 ? s[i] : s[i] - t, to: tip[i] < 0 ? s[i] : s[i] + t, line: tip[i] > 0 ? line.slice(half) : tip[i] < 0 ? line.slice(0, half + 1) : line });
      }
      if (!cuts.length) { loops.push(pts.map((o) => o.p)); return; }
      const gone = (v) => cuts.some((c) => [v - L, v, v + L].some((u) => u >= c.from - 1e-9 && u <= c.to + 1e-9));
      loops.push([...pts.map((o, i) => ({ s: s[i], line: [o.p] })).filter((o) => !gone(o.s)), ...cuts.map((c) => ({ s: ((c.from % L) + L) % L, line: c.line }))].sort((a, b) => a.s - b.s).flatMap((o) => o.line));
    });
    return { loops, spots };
  }
  const nooks = (rims) => !!rims && Object.keys(rims).some((id) => id >= NOOK && rims[id] > 0);
  // A drawing becomes a table of distances once, and then a body with sixty corners costs as much as a ball.
  const RIM = 0.08, STEP = 0.0065, tables = new WeakMap();    // how far around the drawing the table goes, and its step; a small drawing gets a finer one
  function table(draw, sx, sy, spin, paint, rims) {
    const round = nooks(rims), made = tables.get(draw) || [], key = sx + " " + sy + " " + spin + (paint ? " paint" : "") + (round ? " " + JSON.stringify(rims) : ""), old = made.find((t) => t.key === key);
    if (old) return old;
    const rim = paint ? 0.02 : RIM, CELL = Math.min(paint ? 0.003 : STEP, Math.max(0.0022, Math.max(sx, sy) / 18)), walls = [], x0 = -sx - rim, y0 = spin ? 0 : -sy - rim, nx = Math.ceil(2 * (sx + rim) / CELL) + 2, ny = Math.ceil((spin ? sy + rim : 2 * (sy + rim)) / CELL) + 2;
    for (const loop of round ? corners(draw, sx, sy, spin, rims).loops : draw) {
      let pts = round ? loop : loop.map(([x, y]) => [x * sx, y * sy]);
      if (spin && !round) {                                              // only what is above the axis
        const cut = [];
        pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if (a[1] >= 0) cut.push(a); if ((a[1] < 0) !== (b[1] < 0) && a[1] !== 0 && b[1] !== 0) cut.push([a[0] + (b[0] - a[0]) * a[1] / (a[1] - b[1]), 0]); });
        pts = cut;
      }
      pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if (a[0] !== b[0] || a[1] !== b[1]) walls.push([a[0], a[1], b[0], b[1]]); });
    }
    const skin = spin ? walls.filter((w) => w[1] > 0 || w[3] > 0) : walls;       // a line along the axis is inside the body, not on its skin
    const val = new Float32Array(nx * ny), B = 8, half = B / 2 * CELL * Math.SQRT2;
    const far = (w, x, y) => { const dx = w[2] - w[0], dy = w[3] - w[1], k = Math.max(0, Math.min(1, ((x - w[0]) * dx + (y - w[1]) * dy) / (dx * dx + dy * dy))), a = x - w[0] - k * dx, b = y - w[1] - k * dy; return Math.sqrt(a * a + b * b); };
    for (let yb = 0; yb < ny; yb += B) for (let xb = 0; xb < nx; xb += B) {
      const cx = x0 + (xb + B / 2) * CELL, cy = y0 + (yb + B / 2) * CELL, d = skin.map((w) => far(w, cx, cy)), least = Math.min(...d) + 2 * half, close = skin.filter((w, i) => d[i] <= least);
      for (let y = yb; y < Math.min(ny, yb + B); y++) for (let x = xb; x < Math.min(nx, xb + B); x++) { let m = 9; for (const w of close) m = Math.min(m, far(w, x0 + x * CELL, y0 + y * CELL)); val[x + nx * y] = m; }
    }
    for (let y = 0; y < ny; y++) {                             // inside after an odd number of lines
      const py = y0 + y * CELL, xs = walls.filter((w) => (w[1] <= py) !== (w[3] <= py)).map((w) => w[0] + (w[2] - w[0]) * (py - w[1]) / (w[3] - w[1])).sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil((xs[k] - x0) / CELL)); x < nx && x0 + x * CELL < xs[k + 1]; x++) val[x + nx * y] *= -1;
    }
    const t = { key, val, nx, ny, x0, y0, sx, sy, cell: CELL };
    tables.set(draw, [t, ...made.slice(0, 3)]);
    return t;
  }
  function flatDist(t, x, y) {
    const u = (x - t.x0) / t.cell, v = (y - t.y0) / t.cell;
    if (u >= 0 && v >= 0 && u < t.nx - 1 && v < t.ny - 1) {
      const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = i + t.nx * j, d = t.val;
      return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + t.nx] * (1 - a) + d[k + t.nx + 1] * a) * b;
    }
    const X = Math.max(0, Math.abs(x) - t.sx), Y = Math.max(0, Math.abs(y) - t.sy);       // far away the box around it will do
    return Math.sqrt(X * X + Y * Y);
  }
  function cutDist(x, y, z, p) {
    const e = p.r ? p.r[z > 0 ? 1 : 0] : p.e, a = flatDist(p.t, x, y) + e, c = Math.abs(z) - p.s[2] + e, u = Math.max(a, 0), v = Math.max(c, 0);
    return Math.sqrt(u * u + v * v) + Math.min(Math.max(a, c), 0) - e;
  }
  // A smooth line through the points [x, y], sorted by x. It never swings beyond them, and where the drawing turns by more
  // than CORNER there stays a corner.
  const CORNER = Math.cos(38 * RAD);
  function smooth(pts, x, at) {
    const last = pts.length - 1, leg = (k) => [pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]], slope = (k) => { const [u, v] = leg(k); return v / u; };
    while (at.k < last - 1 && x > pts[at.k + 1][0]) at.k++;
    const k = at.k, [w, rise] = leg(k), f = Math.max(0, Math.min(1, (x - pts[k][0]) / w)), own = rise / w;
    const bend = (i) => {                                     // the slope of the line at point i
      if (i === 0 || i === last) return own;
      const p = leg(i - 1), q = leg(i), a = slope(i - 1), b = slope(i);
      if ((p[0] * q[0] + p[1] * q[1]) / Math.hypot(...p) / Math.hypot(...q) < CORNER) return own;
      return a * b <= 0 ? 0 : 3 * (p[0] + q[0]) / ((2 * q[0] + p[0]) / a + (q[0] + 2 * p[0]) / b);
    };
    const m0 = bend(k) * w, m1 = bend(k + 1) * w, g = f * f, c = g * f;
    return (2 * c - 3 * g + 1) * pts[k][1] + (c - 2 * g + f) * m0 + (3 * g - 2 * c) * pts[k + 1][1] + (c - g) * m1;
  }
  // A hull: at every place along it the middle and the half of its height and of its width.
  const RIB = 0.0025, BAYS = 24, ROW = 7;
  function ribs(draw, sx, sy, sz) {
    const made = tables.get(draw) || [], key = sx + " " + sy + " " + sz, old = made.find((t) => t.key === key);
    if (old) return old;
    const n = Math.max(9, Math.ceil(2 * sx / RIB) + 1), dx = 2 * sx / (n - 1), val = new Float32Array(ROW * n);
    const spans = [[draw[0], sy], [draw[1], sz]].map(([loop, s]) => {
      const span = (x) => { let a = 9, b = -9; loop.forEach((p, k) => { const q = loop[(k + 1) % loop.length]; if ((p[0] <= x) !== (q[0] <= x)) { const y = p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); a = Math.min(a, y); b = Math.max(b, y); } }); return a > b ? [0, 0] : [a, b]; };
      const edge = Math.min(...loop.map((p) => p[0])), tail = Math.max(...loop.map((p) => p[0])), hair = 1e-4;
      const inner = [...new Set(loop.map((p) => p[0]))].filter((x) => x > edge + hair && x < tail - hair).sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > hair);
      return [0, 1].map((side) => {
        // the points of the drawing that this side of the body goes through, then the line through them
        const on = (x) => loop.find((p) => Math.abs(p[0] - x) <= hair && [-hair / 2, hair / 2].some((d) => Math.abs(p[1] - span(p[0] + d)[side]) < 0.01));
        const ends = [edge + hair, tail - hair].map((x) => [x, span(x)[side]]), pts = [ends[0], ...inner.map(on).filter(Boolean), ends[1]].map(([x, y]) => [x * sx, y * s]), v = new Float32Array(n), at = { k: 0 };
        for (let i = 0; i < n; i++) v[i] = smooth(pts, -sx + i * dx, at);
        const m = Math.max(1, Math.round(0.004 / dx));         // the corners a little rounded
        for (let pass = 0; pass < 2; pass++) { const was = v.slice(); for (let i = 0; i < n; i++) { const w = Math.min(m, i, n - 1 - i); let sum = 0; for (let k = i - w; k <= i + w; k++) sum += was[k]; v[i] = sum / (2 * w + 1); } }
        return v;
      });
    });
    // how steeply the top, the bottom and the sides run along the hull
    const [[y0, y1], [z0, z1]] = spans, steep = (...lines) => {
      const all = Array.from({ length: n }, (_, i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); return Math.max(...lines.map((v) => Math.abs(v[b] - v[a]))) / ((b - a) * dx); });
      return all.map((v, i) => Math.max(all[Math.max(0, i - 1)], v, all[Math.min(n - 1, i + 1)]));
    };
    const over = steep(y1), under = steep(y0), beside = steep(z0, z1);
    for (let i = 0; i < n; i++) val.set([(y0[i] + y1[i]) / 2, (y1[i] - y0[i]) / 2, (z0[i] + z1[i]) / 2, (z1[i] - z0[i]) / 2, over[i], under[i], beside[i]], ROW * i);
    // For safe(): the hull in pieces, for each of them the box around it and the box that fits inside.
    const bays = [];
    for (let k = 0; k < BAYS; k++) {
      const a = Math.floor(k * (n - 1) / BAYS), b = Math.ceil((k + 1) * (n - 1) / BAYS), all = (v, f) => f(...v.subarray(a, b + 1));
      bays.push({ x0: -sx + a * dx, x1: -sx + b * dx, out: [all(y0, Math.min), all(y1, Math.max), all(z0, Math.min), all(z1, Math.max)], in: [all(y0, Math.max), all(y1, Math.min), all(z0, Math.max), all(z1, Math.min)] });
    }
    const t = { key, val, n, dx, sx, bays };
    tables.set(draw, [t, ...made.slice(0, 3)]);
    return t;
  }
  function hullDist(x, y, z, p) {
    const t = p.t, v = t.val, u = Math.max(0, Math.min(t.n - 1.001, (x + t.sx) / t.dx)), i = Math.floor(u), a = u - i, b = 1 - a, k = ROW * i, l = k + ROW;
    const hy = v[k + 1] * b + v[l + 1] * a, hz = v[k + 3] * b + v[l + 3] * a, up = y - v[k] * b - v[l] * a;
    // The upper edges are rounded by `edge`, the lower ones by `keel`; together they fit into the height.
    const low = Math.min(p.keel, hy), high = Math.min(p.e, 2 * hy - low), top = up > (low - high) / 2, w = top ? 4 : 5;
    const Y = (top ? up : -up) - hy, Z = Math.abs(z - v[k + 2] * b - v[l + 2] * a) - hz, sy = v[k + w] * b + v[l + w] * a, sz = v[k + 6] * b + v[l + 6] * a;
    const ry = top ? high : low, rz = Math.min(top ? p.e : p.keel, hz), qy = Y + ry, qz = Z + rz;
    let d = Math.max(Y, Z), lean = Y > Z ? sy : sz;
    if (qy > 0 && qz > 0 && ry > 1e-6 && rz > 1e-6) {            // the rounded corner, a quarter of an ellipse where the hull is thinner than its edge
      const A = qy / ry, B = qz / rz, k0 = Math.sqrt(A * A + B * B), P = A / ry, R = B / rz, g = Math.sqrt(P * P + R * R);
      d = k0 * (k0 - 1) / g; lean = (P * sy + R * sz) / g;
      if (d > 0) { const m = Math.max(0, Y), w = Math.max(0, Z); d = Math.max(d, Math.sqrt(m * m + w * w)); }
    } else if (Y > 0 && Z > 0) { d = Math.sqrt(Y * Y + Z * Z); lean = Math.max(sy, sz); }
    d /= Math.sqrt(1 + lean * lean);                            // where a side runs steeply, the way to it is shorter than straight across
    const X = Math.abs(x) - t.sx;
    return X > 0 ? (d > 0 ? Math.sqrt(d * d + X * X) : X) : Math.max(d, X);
  }
  function hullSafe(x, y, z, p) {
    const { bays, sx } = p.t, e = 0.3 * Math.max(p.e, p.keel);
    let out = 81, deep = sx - Math.abs(x);
    // from the bay beside the point both ways, until the way to the next one is longer than what was found
    const mid = Math.max(0, Math.min(BAYS - 1, Math.floor((x + sx) / (2 * sx) * BAYS)));
    for (let way = -1; way < 2; way += 2) for (let k = way < 0 ? mid : mid + 1; k >= 0 && k < BAYS; k += way) {
      const c = bays[k], X = Math.max(0, c.x0 - x, x - c.x1);
      if (X * X >= out && X >= deep) break;
      const Y = Math.max(0, c.out[0] - y, y - c.out[1]), Z = Math.max(0, c.out[2] - z, z - c.out[3]);
      out = Math.min(out, X * X + Y * Y + Z * Z);
      const D = Math.max(0, Math.min(y - c.in[0], c.in[1] - y, z - c.in[2], c.in[3] - z) - e);
      deep = Math.min(deep, Math.sqrt(X * X + D * D));
    }
    return out > 0 ? Math.sqrt(out) : -Math.max(0, deep);
  }
  // The twin of a hull is its mirror image, so there its drawing from above is read the other way round.
  const drawnDist = (x, y, z, p) => (p.kind === 4 ? cutDist(x, y, z, p) : p.kind === 5 ? flatDist(p.t, x, Math.sqrt(y * y + z * z)) : hullDist(x, y, p.side < 0 ? -z : z, p));
  const KIND = { ball: 0, box: 1, disc: 2, wing: 3, cut: 4, spin: 5, hull: 6 };
  const tableOf = (p, paint) => (!p.draw ? null : p.k === "hull" ? ribs(p.draw, ...p.size) : table(p.draw, p.size[0], p.size[1], p.k === "spin", paint, p.rims));
  // The edges that are rounded in their own way: twelve numbers for a box, two for the flat sides of the others.
  function rimsOf(p) {
    if (!p.rims) return null;
    if (p.k === "box") { const r = new Float64Array(12).fill(p.edge || 0); for (const id in p.rims) r[id] = Math.min(p.rims[id], 0.98 * Math.min(p.size[((id >> 2) + 1) % 3], p.size[((id >> 2) + 2) % 3])); return r; }
    if (!"disc wing cut".includes(p.k) || (p.rims[0] === undefined && p.rims[1] === undefined)) return null;
    return Float64Array.from([0, 1], (id) => (p.rims[id] === undefined ? p.edge || 0 : Math.min(p.rims[id], 0.98 * Math.min(...p.size))));
  }
  // The distance from one part, in its own axes. One plain function instead of a table of them: twice as fast.
  function local(p, x, y, z) {
    const at = p.at, m = p.m, X = x - at[0], Y = y - at[1], Z = z - at[2];
    if (p.r) {                                                  // single edges: the twin is a mirror image, so there they change places
      const c = p.side * (p.even ? Z : m[2] * X + m[5] * Y + m[8] * Z), a = p.even ? X : m[0] * X + m[3] * Y + m[6] * Z, b = p.even ? Y : m[1] * X + m[4] * Y + m[7] * Z;
      return p.kind === 1 ? brickDist(a, b, c, p.s, p.r) : p.kind === 2 ? discDist(a, b, c, p.s, p.r[c > 0 ? 1 : 0]) : p.kind === 3 ? wingDist(a, b, c, p.s, p.r[c > 0 ? 1 : 0]) : cutDist(a, b, c, p);
    }
    if (p.even) return p.kind === 0 ? ballDist(X, Y, Z, p.s) : p.kind === 3 ? wingDist(X, Y, Z, p.s, p.e) : p.kind === 1 ? boxDist(X, Y, Z, p.s, p.e) : p.kind === 2 ? discDist(X, Y, Z, p.s, p.e) : drawnDist(X, Y, Z, p);
    const a = m[0] * X + m[3] * Y + m[6] * Z, b = m[1] * X + m[4] * Y + m[7] * Z, c = m[2] * X + m[5] * Y + m[8] * Z;
    return p.kind === 0 ? ballDist(a, b, c, p.s) : p.kind === 1 ? boxDist(a, b, c, p.s, p.e) : p.kind === 2 ? discDist(a, b, c, p.s, p.e) : p.kind === 3 ? wingDist(a, b, c, p.s, p.e) : drawnDist(a, b, c, p);
  }

  // `skin`: the shape for the picture. Parts marked `flow` are only in the air (a thick stand-in for something thin or
  // something that moves), parts marked `skin` only in the picture.
  // `rim`: how wide the border between two colours is; at least one triangle, or it would look like a saw.
  function compile(shape, skin, rim = 0.007) {
    if (shape.model) return shape.model.compile();              // out of a file: model3d.js
    const parts = [], tint = {}, shade = (hex) => tint[hex] || (tint[hex] = rgb(hex));      // one object for one colour, compared in color()
    for (const [id, p] of shape.parts.entries()) {
      if (skin ? p.flow : p.skin) continue;
      for (const side of p.twin ? [1, -1] : [1]) {
        const turn = (p.turn || [0, 0, 0]).slice(), at = p.at.slice();
        if (side < 0) { at[2] = -at[2]; turn[0] = -turn[0]; turn[1] = -turn[1]; }
        const m = rotation(turn), soft = p.soft || 0;
        const reach = [0, 1, 2].map((r) => Math.abs(m[3 * r]) * p.size[0] + Math.abs(m[3 * r + 1]) * p.size[1] + Math.abs(m[3 * r + 2]) * p.size[2]
          + (p.k === "wing" ? 0.08 * p.size[0] : 0) + soft * 0.5);
        parts.push({ id, side, even: !turn[0] && !turn[1] && !turn[2], bird: p.bird || 0, home: at.slice(), kind: KIND[p.k], s: Float64Array.from(p.size), e: p.edge || 0, r: rimsOf(p), keel: p.keel === undefined ? p.edge || 0 : p.keel, t: tableOf(p), soft, at: Float64Array.from(at), m: Float64Array.from(m), reach, color: shade(p.color || shape.color) });
      }
    }
    const lo = [0, 0, 0], hi = [0, 0, 0];
    // Moves the birds of a skein: by[3 * bird + axis] from where they were made. Only for the air, the picture moves its own points.
    function shift(by) {
      for (const p of parts) for (let a = 0; a < 3; a++) p.at[a] = p.home[a] + (by ? by[3 * p.bird + a] : 0);
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(...parts.map((p) => p.at[a] - p.reach[a])); hi[a] = Math.max(...parts.map((p) => p.at[a] + p.reach[a])); }
    }
    shift();
    // `some`: only these parts, see pick()
    function dist(x, y, z, some) {
      const list = some || parts;
      let d = 1e3;
      for (let i = 0; i < list.length; i++) {
        const p = list[i], a = p.at, r = p.reach, gap = d + p.soft;       // a part whose box is further away than that changes nothing
        if (Math.abs(x - a[0]) - r[0] > gap || Math.abs(y - a[1]) - r[1] > gap || Math.abs(z - a[2]) - r[2] > gap) continue;
        const v = local(p, x, y, z), h = p.soft - Math.abs(d - v);
        d = Math.min(d, v) - (h > 0 ? h * h / (4 * p.soft) : 0);
      }
      return d;
    }
    // dist() may promise too much beside a long thin ellipsoid or before the nose of a thick wing. This never does: the
    // skin is at least this far away, outside (above zero) and inside (below).
    function safe(x, y, z, some) {
      const list = some || parts;
      let out = 1e3, deep = 0, melt = 0;
      for (const p of list) {
        let v = 0;
        if (p.kind === 0 || p.kind === 3) {
          const X = x - p.at[0], Y = y - p.at[1], Z = z - p.at[2], m = p.m, s = p.s, a = m[0] * X + m[3] * Y + m[6] * Z, b = m[1] * X + m[4] * Y + m[7] * Z, c = m[2] * X + m[5] * Y + m[8] * Z;
          if (p.kind === 0) { const A = a / s[0], B = b / s[1], C = c / s[2]; v = (Math.sqrt(A * A + B * B + C * C) - 1) * Math.min(s[0], s[1], s[2]); }
          else { const A = Math.max(0, Math.abs(a) - s[0]), B = Math.max(0, Math.abs(b) - 1.02 * s[1] - 0.06 * s[0] - 0.0045), C = Math.max(0, Math.abs(c) - s[2]); v = Math.sqrt(A * A + B * B + C * C); }       // the box around the wing; inside it anything is possible
        } else if (p.kind === 6) {
          const X = x - p.at[0], Y = y - p.at[1], Z = z - p.at[2], m = p.m;
          v = hullSafe(m[0] * X + m[3] * Y + m[6] * Z, m[1] * X + m[4] * Y + m[7] * Z, p.side * (m[2] * X + m[5] * Y + m[8] * Z), p);
        } else { v = local(p, x, y, z); if (p.kind > 3) v = v > 0 ? Math.max(0, v - p.t.cell) : Math.min(0, v + p.t.cell); }       // between the points of its table a drawing is that exact
        out = Math.min(out, v); deep = Math.min(deep, v); melt = Math.max(melt, p.soft);
      }
      return deep < 0 ? deep : Math.max(0, list.length > 1 ? out - melt / 2 : out);
    }
    // the parts that matter within the distance r of this point
    function pick(x, y, z, r) {
      const out = [];
      for (const p of parts) {
        const q = r + p.soft;
        if (Math.abs(x - p.at[0]) < p.reach[0] + q && Math.abs(y - p.at[1]) < p.reach[1] + q && Math.abs(z - p.at[2]) < p.reach[2] + q) out.push(p);
      }
      return out;
    }
    // the part whose own surface is nearest to this point
    function near(x, y, z, some) {
      let best = 1e3, who = parts[0];
      for (const p of some || parts) { const v = local(p, x, y, z); if (v < best) { best = v; who = p; } }
      return who;
    }
    // A spot of paint is measured just like a part. `far`: further than this from its middle, along each axis, it is of no interest.
    const paint = (shape.paint || []).flatMap((p) => (p.twin ? [1, -1] : [1]).map((side) => {
      const turn = (p.turn || [0, 0, 0]).slice(), k = p.k || "ball";
      if (side < 0) { turn[0] = -turn[0]; turn[1] = -turn[1]; }
      const m = rotation(turn), far = [0, 1, 2].map((r) => Math.abs(m[3 * r]) * p.size[0] + Math.abs(m[3 * r + 1]) * p.size[1] + Math.abs(m[3 * r + 2]) * p.size[2] + 0.012);
      return { at: [p.at[0], p.at[1], p.at[2] * side], m, even: !turn[0] && !turn[1] && !turn[2], kind: KIND[k], s: p.size, e: k === "box" ? 0.5 * Math.min(...p.size) : 0, t: tableOf({ ...p, k }, true), r: null, side: 1, line: p.line || 0, far, color: shade(p.color) };
    }));
    const blend = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
    let who = null, brink = 9;
    function color(x, y, z, some) {
      let best = 1e3, next = 1e3, c = parts[0].color, d = c;
      who = parts[0];
      for (const p of some || parts) {
        const v = local(p, x, y, z);
        if (v < best) { if (p.color !== c) { next = best; d = c; } best = v; c = p.color; who = p; } else if (v < next && p.color !== c) { next = v; d = p.color; }
      }
      c = blend(c, d, 0.5 - (next - best) / rim);
      brink = next < 9 ? 0.7 * (next - best) : 9;
      for (let i = paint.length - 1; i >= 0; i--) {
        const p = paint[i], f = p.far;
        if (Math.abs(x - p.at[0]) > f[0] || Math.abs(y - p.at[1]) > f[1] || Math.abs(z - p.at[2]) > f[2]) continue;
        let v = local(p, x, y, z);
        if (p.line) v = Math.abs(v) - p.line;
        if (v < -rim) brink = 9;                                  // what lies under it does not show
        brink = Math.min(brink, Math.abs(v));
        c = blend(c, p.color, 0.5 - v / rim);
      }
      return c;
    }
    // What color() has just found out. `painted`: the part, the same one that near() gives; `brink`: how far it is to another colour, about.
    return { shape, dist, safe, pick, near, color, get painted() { return who; }, get brink() { return brink; }, rim, lo, hi, shift };
  }
  function rgb(hex) { const v = parseInt(hex.slice(1), 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; }

  /* ---------------- ready-made shapes ---------------- */
  // The nose points into the wind (towards -x). `floor`: it stands on the road, y = 0 is the ground.
  const Ready = typeof module !== "undefined" && module.exports ? require("./shapes3d.js") : root.WindTunnelShapes;
  const SHAPES = { ...Ready.SHAPES };
  // Shapes for the questions and tasks only: a drop, and pairs side by side in one tunnel.
  SHAPES.drop = { hidden: true, color: "#e8edf5", parts: [{ k: "ball", at: [-0.1, 0, 0], size: [0.13, 0.13, 0.13] }, { k: "ball", at: [0.04, 0, 0], size: [0.2, 0.1, 0.1], soft: 0.06 }, { k: "ball", at: [0.14, 0, 0], size: [0.22, 0.05, 0.05], soft: 0.09 }] };
  // a thin round plate across the wind, just as wide as the drop
  SHAPES.disc = { hidden: true, color: "#e8edf5", parts: [{ k: "disc", at: [0, 0, 0], size: [0.13, 0.13, 0.03], turn: [0, 90, 0], edge: 0.012 }] };
  const mirrored = ([side, top]) => [side, top.map(([x, y]) => [x, -y])];       // the two drawings of a hull in a mirror
  // big: how many times larger than alone. On the coarsest grid a small ball and a small cube look alike to the air.
  function pair(left, right, gap, big = 1) {
    const two = [[SHAPES[left], -gap], [SHAPES[right], gap]];
    const all = (what) => two.flatMap(([s, z]) => (s[what] || []).flatMap((p) => {
      const color = p.color || s.color, sides = p.twin ? [1, -1] : [1];
      const more = {}; for (const w of ["soft", "edge", "keel", "line"]) if (p[w]) more[w] = p[w] * big;
      return sides.map((k) => ({ ...p, ...(k < 0 && p.k === "hull" ? { draw: mirrored(p.draw) } : {}), ...(p.size ? { size: p.size.map((x) => x * big) } : {}), ...more, color, twin: false, at: [p.at[0] * big, p.at[1] * big, p.at[2] * big * k + z], ...(p.turn ? { turn: [p.turn[0] * k, p.turn[1] * k, p.turn[2]] } : {}) }));
    }));
    const loose = all("loose");
    return { hidden: true, color: SHAPES[left].color, floor: SHAPES[left].floor, fine: 0.007, pair: [left, right], parts: all("parts"), paint: all("paint"), ...(loose.length ? { loose } : {}), apart: [[0, -gap], [0, gap]] };
  }
  // Which of a shape's bodies stands where in the tunnel: the middles for buildMask().
  // by: how far each of them has moved from there (see flock() in loose3d.js); then the height comes third.
  const middles = (shape, p, by) => shape.apart && shape.apart.map(([x, z], k) => {
    const v = by ? [x + by[3 * k], by[3 * k + 1], z + by[3 * k + 2]] : [x, 0, z], to = (r) => p.m[r] * v[0] + p.m[r + 1] * v[1] + p.m[r + 2] * v[2];
    return by ? [to(0) + p.at[0], to(6) + p.at[2], to(3) + p.at[1]] : [to(0) + p.at[0], to(6) + p.at[2]];
  });
  SHAPES.ball_cube = pair("ball", "cube", 0.25, 1.24);
  SHAPES.drop_disc = pair("drop", "disc", 0.24);
  SHAPES.car_cow = pair("car", "cow", 0.24);
  /* ---------------- placing a shape in the tunnel ---------------- */
  // pitch: angle of attack, nose up is positive. yaw: turned about the vertical axis.
  function pose(shape, pitch, yaw) {
    const p = (shape.floor ? 0 : pitch || 0) * RAD, w = (yaw || 0) * RAD;
    const cp = Math.cos(p), sp = Math.sin(p), cy = Math.cos(w), sy = Math.sin(w);
    // body -> tunnel: first the pitch (about z), then the yaw (about y)
    const m = [cy * cp, cy * sp, sy, -sp, cp, 0, -sy * cp, -sy * sp, cy];
    // On the road the ground is the top of the lowest row of cells; the wheels sink in by a hair.
    return { m, at: [0.62, shape.floor ? null : 0.5, 0.5] };
  }
  const groundOf = (g) => 1 / g.n;

  // Marks the solid cells. `clay` is a compiled shape. quick: looks at fewer parts for each cell. The geese come out the same
  // (tools/verify-3d.js compares them), a car would not, because its soft joints reach further.
  function voxelize(g, clay, ps, quick) {
    const { n, nx, ny, nz } = g, h = 1 / n, solid = new Uint8Array(g.N), m = ps.m;
    if (clay.tune) clay.tune(n);
    const at = [ps.at[0], ps.at[1] === null ? groundOf(g) : ps.at[1], ps.at[2]];
    const B = 4, r = B * h * 0.87;                              // blocks of 4 x 4 x 4 cells far from the clay are skipped
    const reach = [0, 1, 2].map((a) => {                        // bounding box in the tunnel
      let lo = 1e9, hi = -1e9;
      for (let c = 0; c < 8; c++) {
        const v = [0, 1, 2].reduce((s, b) => s + m[3 * a + b] * (c >> b & 1 ? clay.hi[b] : clay.lo[b]), at[a]);
        lo = Math.min(lo, v); hi = Math.max(hi, v);
      }
      return [lo, hi];
    });
    const from = (a) => Math.max(1, Math.floor(reach[a][0] * n) - 1), to = (a, len) => Math.min(len - 2, Math.ceil(reach[a][1] * n) + 1);
    const [x0, y0, z0] = [0, 1, 2].map(from), x1 = to(0, nx), y1 = to(1, ny), z1 = to(2, nz);
    const inv = (x, y, z) => { const X = x - at[0], Y = y - at[1], Z = z - at[2]; return [m[0] * X + m[3] * Y + m[6] * Z, m[1] * X + m[4] * Y + m[7] * Z, m[2] * X + m[5] * Y + m[8] * Z]; };
    if (clay.cells) clay.cells(solid, g, ps, at, [x0, x1, y0, y1, z0, z1]);
    else for (let zb = z0; zb <= z1; zb += B) for (let yb = y0; yb <= y1; yb += B) for (let xb = x0; xb <= x1; xb += B) {
      const c = inv((xb + B / 2) * h, (yb + B / 2) * h, (zb + B / 2) * h);
      const some = clay.pick(c[0], c[1], c[2], r * (quick ? 1.05 : 1.8));
      if (!some.length || (quick && clay.dist(c[0], c[1], c[2], some) > 1.4 * r)) continue;
      for (let z = zb; z < zb + B && z <= z1; z++) for (let y = yb; y < yb + B && y <= y1; y++) for (let x = xb; x < xb + B && x <= x1; x++) {
        const q = inv((x + 0.5) * h, (y + 0.5) * h, (z + 0.5) * h);
        if (clay.dist(q[0], q[1], q[2], some) < 0) solid[x + nx * (y + ny * z)] = 1;
      }
    }
    solid.within = [x0, x1, y0, y1, z0, z1];
    if (clay.solid) stuff(g, solid, ps.at[1] === null);
    return solid;
  }
  // A model from a file may be hollow. Air that is shut in cannot blow, so whatever the wind cannot reach is made solid.
  function stuff(g, solid, floor) {
    const { nx, ny } = g, [x0, x1, y0, y1, z0, z1] = solid.within, way = [1, -1, nx, -nx, nx * ny, -nx * ny], free = new Uint8Array(g.N), todo = [];
    const go = (i) => { if (!solid[i] && !free[i]) { free[i] = 1; todo.push(i); } };
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || z === z0 || z === z1 || y === y1 || (y === y0 && !floor)) go(x + nx * (y + ny * z));
    while (todo.length) {
      const i = todo.pop(), x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      for (let d = 0; d < 6; d++) if (d === 0 ? x < x1 : d === 1 ? x > x0 : d === 2 ? y < y1 : d === 3 ? y > y0 : d === 4 ? z < z1 : z > z0) go(i + way[d]);
    }
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0, i = x + nx * (y + ny * z); x <= x1; x++, i++) if (!free[i]) solid[i] = 1;
  }

  // The solid cells turned into what the solver needs: the mask, the cells that touch the shape, the frontal area.
  let walls = { key: "", mask: null };
  function tunnelMask(g, floor) {
    const { nx, ny, nz, N } = g, key = nx + "," + ny + "," + nz + "," + floor;
    if (walls.key === key) return walls.mask;
    const mask = new Uint32Array(N);
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) {
      const row = nx * (y + ny * z), side = z === 0 || z === nz - 1 || y === ny - 1 || (y === 0 && !floor);
      if (y === 0 && floor) mask.fill(SOLID, row, row + nx);
      else if (side) mask.fill(EDGE, row, row + nx);
      else { mask[row] = EDGE; mask[row + nx - 1] = OUT; }
    }
    if (floor) {
      let up = FLOOR;
      for (let d = 1; d < Q; d++) if (C[d][1] === 1) up |= 1 << d;
      for (let z = 1; z < nz - 1; z++) for (let x = 1; x < nx - 1; x++) mask[x + nx * (1 + ny * z)] |= up;
    }
    walls = { key, mask };
    return mask;
  }
  // `apart`: the middles [x, z] of several bodies in one tunnel, when the force on each of them is wanted.
  function buildMask(g, solid, floor, apart) {
    const { n, nx, ny, nz, N } = g, off = C.map((c) => c[0] + nx * (c[1] + ny * c[2])), mask = tunnelMask(g, floor).slice();
    const [x0, x1, y0, y1, z0, z1] = solid.within || [1, nx - 2, 1, ny - 2, 1, nz - 2];
    const seen = new Uint8Array(ny * nz), touching = new Uint8Array(N), cells = [];
    let area = 0, count = 0, box = null;
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0, i = x0 + nx * (y + ny * z); x <= x1; x++, i++) {
      if (!solid[i]) continue;
      mask[i] = SOLID; count++;
      if (!seen[y + ny * z]) { seen[y + ny * z] = 1; area++; }
      if (!box) box = { x0: x, x1: x, y0: y, y1: y, z0: z, z1: z };
      box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y); box.z1 = z;
      box.z0 = Math.min(box.z0, z);
      for (let d = 1; d < Q; d++) {
        const j = i + off[d];
        if (solid[j] || mask[j] & (EDGE | OUT | SOLID)) continue;
        mask[j] |= 1 << d;
        if (!touching[j]) { touching[j] = 1; cells.push(j); }
      }
    }
    for (const j of cells) for (const [d, both] of ASLANT) if ((mask[j] & both) === both) mask[j] |= 1 << d;
    for (const j of cells) for (let k = 0; k < 3; k++) if ((mask[j] & ACROSS[k]) === ACROSS[k]) mask[j] |= SLIT[k];
    const ends = [];
    if (apart) {                                                // several bodies: the cells of each in groups of 64 of their own
      const lists = apart.map(() => []);
      for (const j of cells) {
        const x = j % nx / n, y = Math.floor(j / nx) % ny / n, z = Math.floor(j / (nx * ny)) / n;
        let best = 0, near = 1e9;
        apart.forEach((c, k) => { const d = (x - c[0]) ** 2 + (z - c[1]) ** 2 + (c.length > 2 ? 9 * (y - c[2]) ** 2 : 0); if (d < near) { near = d; best = k; } });
        lists[best].push(j);
      }
      cells.length = 0;
      for (const list of lists) {
        for (const j of list) cells.push(j);
        while (cells.length % 64) cells.push(0);                // cell 0 is a corner of the tunnel, it feels no force
        ends.push(cells.length / 64);
      }
    }
    return { mask, cells: Uint32Array.from(cells), count, area: area / (n * n), size: 2 * Math.sqrt(area / Math.PI) / n, box, ends };
  }

  /* ---------------- the solver on the processor (reference) ---------------- */
  // The same sums as the WGSL below, cell by cell. Slow, used by the tests only.
  function createCpu(g, built, o) {
    const { nx, ny, N } = g, { mask, cells } = built, live = [], off = C.map((c) => c[0] + nx * (c[1] + ny * c[2]));
    const glide = C.map((c, d) => (c[1] === 1 ? slide(d, off) : null));
    const cx = Float64Array.from(C, (c) => c[0]), cy = Float64Array.from(C, (c) => c[1]), cz = Float64Array.from(C, (c) => c[2]), w = Float64Array.from(W);
    const away = Int32Array.from(C, (c, d) => d * N - c[0] - nx * (c[1] + ny * c[2])), back = Int32Array.from(OPP, (d) => d * N);
    let a = new Float32Array(Q * N), b = new Float32Array(Q * N);
    const f = new Float64Array(Q), e = new Float64Array(Q), wind = new Float64Array(Q);
    const S = { u0: o.u0, tau: 3 * o.nu + 0.5, steps: 0 }, moves = built.moves || { at: [], wall: [], push: [] };       // moves: what turns and blows, see move3d.js
    function equil(out, r, x, y, z) {
      const u2 = 1.5 * (x * x + y * y + z * z);
      for (let d = 0; d < Q; d++) { const cu = cx[d] * x + cy[d] * y + cz[d] * z; out[d] = w[d] * (r + (1 + r) * (3 * cu + 4.5 * cu * cu - u2)); }
    }
    equil(wind, 0, S.u0, 0, 0);
    for (let i = 0; i < N; i++) if (!(mask[i] & SOLID)) { live.push(i); for (let d = 0; d < Q; d++) a[d * N + i] = b[d * N + i] = wind[d]; }
    const list = Int32Array.from(live);
    S.step = function () {
      const tau = S.tau;
      for (let k = 0; k < moves.at.length; k++) a[moves.at[k]] += moves.wall[k] * S.u0 + moves.push[k] * S.u0 * S.u0;
      for (let l = 0; l < list.length; l++) {
        const i = list[l], m = mask[i];
        if (m & EDGE) { for (let d = 0; d < Q; d++) b[d * N + i] = wind[d]; continue; }
        if (m & OUT) { for (let d = 0; d < Q; d++) b[d * N + i] = a[d * N + i - 1]; continue; }
        let r = 0, x = 0, y = 0, z = 0;
        for (let d = 0; d < Q; d++) {
          let q = m & (1 << d) && d ? a[back[d] + i] : a[away[d] + i];
          if (m & FLOOR && cy[d] === 1 && !(m & glide[d].wall)) q = a[glide[d].from * N + i - glide[d].shift];
          f[d] = q; r += q; x += q * cx[d]; y += q * cy[d]; z += q * cz[d];
        }
        const rho = 1 + r; x /= rho; y /= rho; z /= rho;
        if (m & SLIT[0]) x = 0; if (m & SLIT[1]) y = 0; if (m & SLIT[2]) z = 0;
        const v = Math.sqrt(x * x + y * y + z * z);
        if (v > VMAX) { x *= VMAX / v; y *= VMAX / v; z *= VMAX / v; }
        equil(e, r, x, y, z);
        let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0;
        for (let d = 1; d < Q; d++) { const q = f[d] - e[d], X = cx[d], Y = cy[d], Z = cz[d]; xx += q * X * X; yy += q * Y * Y; zz += q * Z * Z; xy += q * X * Y; xz += q * X * Z; yz += q * Y * Z; }
        const s = Math.sqrt(xx * xx + yy * yy + zz * zz + 2 * (xy * xy + xz * xz + yz * yz));
        const own = m & THICK ? tau + SYRUP * S.u0 : tau, om = 2 / (own + Math.sqrt(own * own + LES * s / rho));
        for (let d = 0; d < Q; d++) b[d * N + i] = f[d] - om * (f[d] - e[d]);
      }
      const t = a; a = b; b = t; S.steps++;
    };
    S.force = function () {                                       // momentum handed over to the shape in one step
      const F = [0, 0, 0];
      for (const i of cells) for (let d = 1; d < Q; d++) {
        if (!(mask[i] >> d & 1) || (mask[i] & FLOOR && cy[d] === 1)) continue;
        const q = 2 * a[back[d] + i];
        for (let k = 0; k < 3; k++) F[k] -= q * C[d][k];
      }
      for (let k = 0; k < moves.at.length; k++) { const c = C[Math.floor(moves.at[k] / N)]; for (let j = 0; j < 3; j++) F[j] += moves.wall[k] * S.u0 * c[j]; }       // a wall that moves gives the air that much more
      return F;
    };
    S.mass = () => { let s = 0; for (const i of list) for (let d = 0; d < Q; d++) s += a[d * N + i]; return s; };
    S.at = (i) => { let r = 0, x = 0, y = 0, z = 0; for (let d = 0; d < Q; d++) { const q = a[d * N + i]; r += q; x += q * cx[d]; y += q * cy[d]; z += q * cz[d]; } return [x / (1 + r), y / (1 + r), z / (1 + r), r]; };
    S.pops = () => a;
    return S;
  }

  /* ---------------- the solver on the graphics card (WGSL) ---------------- */
  // half: populations stored as 16-bit numbers (half the memory traffic); the sums stay 32-bit.
  const lit = (v) => { const s = String(+v.toPrecision(9)); return /[.e]/.test(s) ? s : s + ".0"; };
  const SCALE = 16384;                                            // keeps the small 16-bit numbers in their exact range
  function wgsl(g, half) {
    const { nx, ny, nz, N } = g, off = C.map((c) => c[0] + nx * (c[1] + ny * c[2]));
    const head = (half ? "enable f16;\n" : "") + `
struct P { u0: f32, tau: f32, amp: f32, time: f32 };
alias R = ${half ? "f16" : "f32"};
const N = ${N}; const NX = ${nx}u; const NY = ${ny}u; const NZ = ${nz}u;
const SOLID = ${SOLID}u; const EDGE = ${EDGE}u; const OUT = ${OUT}u; const FLOOR = ${FLOOR}u;
fn rd(v: R) -> f32 { return ${half ? `f32(v) * ${lit(1 / SCALE)}` : "v"}; }
fn wr(v: f32) -> R { return ${half ? `f16(v * ${lit(SCALE)})` : "v"}; }
`;
    const dot = (c, v) => c.map((k, a) => (k ? (k > 0 ? " + " : " - ") + v[a] : "")).join("").replace(/^ \+ /, "").trim();
    const sum = (axis) => C.map((c, d) => (c[axis] ? (c[axis] > 0 ? " + " : " - ") + "f" + d : "")).join("").replace(/^ \+ /, "");
    const pairs = [1, 3, 5, 7, 9, 11, 13, 15, 17];
    // equilibrium, opposite directions share their terms
    const equil = (r, rho) => `let us = 1.5 * (vx * vx + vy * vy + vz * vz);
  let e0 = ${lit(W[0])} * (${r} - ${rho} * us);
` + pairs.map((d) => `  let c${d} = ${dot(C[d], ["vx", "vy", "vz"])}; let s${d} = ${lit(W[d])} * (${r} + ${rho} * (4.5 * c${d} * c${d} - us)); let t${d} = ${lit(3 * W[d])} * ${rho} * c${d};
  let e${d} = s${d} + t${d}; let e${d + 1} = s${d} - t${d};`).join("\n");
    const pi = (a, b) => C.map((c, d) => (c[a] * c[b] ? (c[a] * c[b] > 0 ? " + " : " - ") + "q" + d : "")).join("").replace(/^ \+ /, "");
    const all = (fn) => C.map((c, d) => fn(d, c)).join("\n");
    // the last group of a row may reach past its end
    const cell = "if (g.x >= NX || g.y >= NY) { return; }\n  let i = i32(g.x + NX * (g.y + NY * g.z));";

    const step = head + `
@group(0) @binding(0) var<storage, read> a: array<R>;
@group(0) @binding(1) var<storage, read_write> b: array<R>;
@group(0) @binding(2) var<storage, read> m: array<u32>;
@group(0) @binding(3) var<uniform> p: P;
@compute @workgroup_size(32, 2, 1) fn main(@builtin(global_invocation_id) g: vec3u) {
  ${cell}
  let k = m[i];
  if ((k & SOLID) != 0u) { return; }
  if ((k & EDGE) != 0u) {
    let vx = p.u0; let vy = 0.0; let vz = 0.0;
    ${equil("0.0", "1.0")}
${all((d) => `    b[${d * N} + i] = wr(e${d});`)}
    return;
  }
  if ((k & OUT) != 0u) {
${all((d) => `    b[${d * N} + i] = a[${d * N} + i - 1];`)}
    return;
  }
${all((d) => {
    if (!d) return "  let f0 = rd(a[i]);";
    const pull = `rd(a[select(${d * N} + i - (${off[d]}), ${OPP[d] * N} + i, (k & ${1 << d}u) != 0u)])`;
    if (C[d][1] !== 1) return `  let f${d} = ${pull};`;
    const s = slide(d, off);
    return `  var f${d} = ${pull};
  if ((k & FLOOR) != 0u && (k & ${s.wall}u) == 0u) { f${d} = rd(a[${s.from * N} + i - (${s.shift})]); }`;
  })}
  let r = ${C.map((c, d) => "f" + d).join(" + ")};
  let rho = 1.0 + r;
  var v = vec3f(${sum(0)}, ${sum(1)}, ${sum(2)}) / rho;
  v = select(v, vec3f(0.0), (vec3u(k) & vec3u(${SLIT.map((x) => x + "u").join(", ")})) != vec3u(0u));
  let sp = length(v);
  if (sp > ${lit(VMAX)}) { v *= ${lit(VMAX)} / sp; }
  let vx = v.x; let vy = v.y; let vz = v.z;
  ${equil("r", "rho")}
${all((d) => `  let q${d} = f${d} - e${d};`)}
  let xx = ${pi(0, 0)}; let yy = ${pi(1, 1)}; let zz = ${pi(2, 2)};
  let xy = ${pi(0, 1)}; let xz = ${pi(0, 2)}; let yz = ${pi(1, 2)};
  let s = sqrt(xx * xx + yy * yy + zz * zz + 2.0 * (xy * xy + xz * xz + yz * yz));
  let own = p.tau + select(0.0, ${lit(SYRUP)} * p.u0, (k & ${THICK}u) != 0u);
  let om = 2.0 / (own + sqrt(own * own + ${lit(LES)} * s / rho));
${all((d) => `  b[${d * N} + i] = wr(f${d} - om * q${d});`)}
}`;

    // Fresh air everywhere (mode 0), or only in the cells the shape has just left (mode 1).
    const fill = head + `
@group(0) @binding(0) var<storage, read_write> a: array<R>;
@group(0) @binding(1) var<storage, read_write> b: array<R>;
@group(0) @binding(2) var<storage, read> m: array<u32>;
@group(0) @binding(3) var<uniform> p: P;
@group(0) @binding(4) var<storage, read> old: array<u32>;
override FRESH: bool = true;
@compute @workgroup_size(32, 2, 1) fn main(@builtin(global_invocation_id) g: vec3u) {
  ${cell}
  if (!FRESH && !((old[i] & SOLID) != 0u && (m[i] & SOLID) == 0u)) { return; }
  let w = vec3f(g) * ${lit(1 / g.n)};
  // a faint waviness: a perfectly even flow would stay even behind a symmetric shape for a very long time
  let wave = p.amp * p.u0;
  let vx = select(0.0, p.u0, FRESH);
  let vy = select(0.0, wave * sin(13.0 * w.x + 7.0 * w.z), FRESH);
  let vz = select(0.0, wave * sin(11.0 * w.x + 9.0 * w.y + 1.0), FRESH);
  ${equil("0.0", "1.0")}
${all((d) => `  a[${d * N} + i] = wr(e${d}); b[${d * N} + i] = wr(e${d});`)}
}`;

    // Speed (in units of the wind) and pressure (as a coefficient) for the picture.
    const macro = head + `
@group(0) @binding(0) var<storage, read> a: array<R>;
@group(0) @binding(1) var<storage, read> m: array<u32>;
@group(0) @binding(2) var<uniform> p: P;
@group(0) @binding(3) var air: texture_storage_3d<rgba16float, write>;
@compute @workgroup_size(32, 2, 1) fn main(@builtin(global_invocation_id) g: vec3u) {
  ${cell}
  if ((m[i] & SOLID) != 0u) { textureStore(air, g, vec4f(0.0)); return; }
${all((d) => `  let f${d} = rd(a[${d * N} + i]);`)}
  let r = ${C.map((c, d) => "f" + d).join(" + ")};
  let v = vec3f(${sum(0)}, ${sum(1)}, ${sum(2)}) / (1.0 + r);
  textureStore(air, g, vec4f(v / p.u0, r / (1.5 * p.u0 * p.u0)));
}`;

    // Force on the shape: the momentum of the air that bounces off it, summed in groups of 64 cells.
    const force = head + `
@group(0) @binding(0) var<storage, read> a: array<R>;
@group(0) @binding(1) var<storage, read> m: array<u32>;
@group(0) @binding(2) var<storage, read> cells: array<u32>;
@group(0) @binding(3) var<storage, read_write> sums: array<vec4f>;
var<workgroup> part: array<vec3f, 64>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) l: u32, @builtin(workgroup_id) w: vec3u) {
  var F = vec3f(0.0);
  if (g.x < arrayLength(&cells)) {
    let i = i32(cells[g.x]); let k = m[i]; let up = (k & FLOOR) != 0u;
${C.map((c, d) => (d ? `    if ((k & ${1 << d}u) != 0u${c[1] === 1 ? " && !up" : ""}) { F -= 2.0 * rd(a[${OPP[d] * N} + i]) * vec3f(${c.map(lit).join(", ")}); }` : "")).join("\n")}
  }
  part[l] = F;
  workgroupBarrier();
  if (l == 0u) { var s = vec3f(0.0); for (var j = 0; j < 64; j++) { s += part[j]; } sums[w.x] = vec4f(s, 0.0); }
}`;
    // What turns and what blows (move3d.js): numbers that are added to the air just before a step.
    const move = head + `
struct M { at: u32, wall: f32, push: f32 };
@group(0) @binding(0) var<storage, read_write> a: array<R>;
@group(0) @binding(1) var<storage, read> moves: array<M>;
@group(0) @binding(2) var<uniform> p: P;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= arrayLength(&moves)) { return; }
  let q = moves[g.x];
  a[q.at] = wr(rd(a[q.at]) + q.wall * p.u0 + q.push * p.u0 * p.u0);
}`;
    return { step, fill, macro, force, move, groups: [Math.ceil(nx / 32), Math.ceil(ny / 2), nz] };
  }

  // The solver itself: buffers, pipelines and the order of the passes. The caller owns the device and submits the work.
  async function createGpu(dev, g, half) {
    const U = root.GPUBufferUsage, T = root.GPUTextureUsage, code = wgsl(g, half), bytes = Q * g.N * (half ? 2 : 4);
    const buf = (size, usage) => dev.createBuffer({ size, usage });
    const pops = [0, 1].map(() => buf(bytes, U.STORAGE | U.COPY_SRC | U.COPY_DST));
    const mask = buf(4 * g.N, U.STORAGE | U.COPY_DST | U.COPY_SRC), old = buf(4 * g.N, U.STORAGE | U.COPY_DST);
    const par = buf(16, U.UNIFORM | U.COPY_DST);
    const air = dev.createTexture({ size: [g.nx, g.ny, g.nz], dimension: "3d", format: "rgba16float", usage: T.STORAGE_BINDING | T.TEXTURE_BINDING | T.COPY_SRC });
    const pipe = (src, constants) => dev.createComputePipelineAsync({ layout: "auto", compute: { module: dev.createShaderModule({ code: src }), entryPoint: "main", constants } });
    const [pStep, pFresh, pPatch, pMacro, pForce, pMove] = await Promise.all([pipe(code.step), pipe(code.fill, { FRESH: 1 }), pipe(code.fill, { FRESH: 0 }), pipe(code.macro), pipe(code.force), pipe(code.move)]);
    const bind = (p, list) => dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries: list.map((r, binding) => ({ binding, resource: r })) });
    const b = (buffer, size) => ({ buffer, size });
    const gStep = [[0, 1], [1, 0]].map(([x, y]) => bind(pStep, [b(pops[x]), b(pops[y]), b(mask), b(par)]));
    const gFill = [pFresh, pPatch].map((p) => bind(p, [b(pops[0]), b(pops[1]), b(mask), b(par), b(old)]));
    const gMacro = pops.map((x) => bind(pMacro, [b(x), b(mask), b(par), air.createView()]));
    let now = 0, cells = null, sums = null, gForce = null, turns = null, gMove = null, groups = 0, spare = [], built = null;

    const S = { g, half, air, mask, u0: 0.08, nu: 0.01, steps: 0, bytes: 2 * bytes + 8 * g.N + 8 * g.N };
    const run = (enc, p, group, size) => { const c = enc.beginComputePass(); c.setPipeline(p); c.setBindGroup(0, group); c.dispatchWorkgroups(...size); c.end(); };
    S.setFlow = function (u0, nu) { S.u0 = u0; S.nu = nu; dev.queue.writeBuffer(par, 0, new Float32Array([u0, 3 * nu + 0.5, 0.012, 0])); };
    // A new set of solid cells. fresh: start from an even wind; otherwise the air keeps flowing and only the cells the shape left are filled.
    S.setShape = function (next, fresh) {
      let enc = dev.createCommandEncoder();
      if (built) enc.copyBufferToBuffer(mask, 0, old, 0, 4 * g.N);
      dev.queue.submit([enc.finish()]);
      dev.queue.writeBuffer(mask, 0, next.mask);
      if (cells) { cells.destroy(); sums.destroy(); spare.forEach((r) => r.destroy()); }
      groups = Math.max(1, Math.ceil(next.cells.length / 64));
      cells = buf(Math.max(4, next.cells.byteLength), U.STORAGE | U.COPY_DST);
      dev.queue.writeBuffer(cells, 0, next.cells);
      sums = buf(16 * groups, U.STORAGE | U.COPY_SRC); spare = [];
      if (turns) turns.destroy();
      turns = gMove = null;
      const mv = next.moves;
      if (mv && mv.at.length) {
        const list = new ArrayBuffer(12 * mv.at.length), u = new Uint32Array(list), f = new Float32Array(list);
        for (let k = 0; k < mv.at.length; k++) { u[3 * k] = mv.at[k]; f[3 * k + 1] = mv.wall[k]; f[3 * k + 2] = mv.push[k]; }
        turns = buf(list.byteLength, U.STORAGE | U.COPY_DST); dev.queue.writeBuffer(turns, 0, list);
        gMove = pops.map((x) => bind(pMove, [b(x), b(turns), b(par)]));
      }
      gForce = pops.map((x) => bind(pForce, [b(x), b(mask), b(cells), b(sums)]));
      enc = dev.createCommandEncoder();
      run(enc, fresh || !built ? pFresh : pPatch, gFill[fresh || !built ? 0 : 1], code.groups);
      dev.queue.submit([enc.finish()]);
      if (fresh || !built) S.steps = 0;
      built = next;
    };
    S.restart = function () { const enc = dev.createCommandEncoder(); run(enc, pFresh, gFill[0], code.groups); dev.queue.submit([enc.finish()]); S.steps = 0; };
    S.advance = function (enc, count) {
      const c = enc.beginComputePass(), few = gMove ? Math.ceil(built.moves.at.length / 64) : 0;
      c.setPipeline(pStep);
      for (let k = 0; k < count; k++) {
        if (few) { c.setPipeline(pMove); c.setBindGroup(0, gMove[now]); c.dispatchWorkgroups(few); c.setPipeline(pStep); }
        c.setBindGroup(0, gStep[now]); c.dispatchWorkgroups(...code.groups); now ^= 1;
      }
      c.end();
      S.steps += count;
    };
    S.picture = (enc) => run(enc, pMacro, gMacro[now], code.groups);
    // Adds the measurement to `enc`; call the returned function after submit() to get [Fx, Fy, Fz] in coefficient form
    // (and, for several bodies, the drag and the lift of each, in the same measure).
    // In thin air the bouncing swings from step to step: on the coarsest grid an even step read up to 44% more than an
    // odd one. So the last two steps are measured, both are still in memory, and the mean of the two is the force.
    // What a turning wall adds (move3d.js) is already in the older of the two and not yet in the newer one: counted twice
    // in the one and not at all in the other, so in the mean it is there exactly once.
    S.measure = function (enc) {
      const size = 16 * groups, k = 0.5 * S.u0 * S.u0 * built.area * g.n * g.n, out = spare.pop() || buf(2 * size, U.MAP_READ | U.COPY_DST), home = spare, ends = built.ends;
      for (const last of [0, 1]) { run(enc, pForce, gForce[now ^ last], [groups, 1, 1]); enc.copyBufferToBuffer(sums, 0, out, last * size, size); }
      return async () => {
        await out.mapAsync(root.GPUMapMode.READ);
        const v = new Float32Array(out.getMappedRange()), F = [0, 0, 0, ...ends.flatMap(() => [0, 0])];
        for (let i = 0, k = 0, j = size / 4; i < size / 4; i += 4, j += 4) {
          const x = (v[i] + v[j]) / 2, y = (v[i + 1] + v[j + 1]) / 2;
          F[0] += x; F[1] += y; F[2] += (v[i + 2] + v[j + 2]) / 2;
          while (k < ends.length && i / 4 >= ends[k]) k++;
          if (k < ends.length) { F[3 + 2 * k] += x; F[4 + 2 * k] += y; }
        }
        out.unmap();
        if (home === spare) spare.push(out); else out.destroy();       // the shape has changed meanwhile
        return F.map((x) => x / k);
      };
    };
    S.pops = () => pops[now];
    S.destroy = () => { [...pops, mask, old, par, cells, sums, turns, air, ...spare].forEach((x) => x && x.destroy()); };
    S.setFlow(S.u0, S.nu);
    return S;
  }

  /* ---------------- the surface for the picture ---------------- */
  // Naive surface nets, then every point is pulled onto the exact surface. `sharp`: afterwards the triangles are halved this
  // many times where the skin bends or its colour changes, so windows, lamps and edges are crisp and the plain parts stay cheap.
  function surface(clay, h, sharp = 0) {
    const pad = 2, lo = clay.lo.map((v) => v - pad * h), dim = clay.hi.map((v, a) => Math.ceil((v - lo[a]) / h) + pad + 1);
    const [X, Y, Z] = dim, val = new Float32Array(X * Y * Z).fill(1), id = (x, y, z) => x + X * (y + Y * z), B = 4;
    for (let zb = 0; zb < Z; zb += B) for (let yb = 0; yb < Y; yb += B) for (let xb = 0; xb < X; xb += B) {
      const mid = [lo[0] + (xb + 1.5) * h, lo[1] + (yb + 1.5) * h, lo[2] + (zb + 1.5) * h], some = clay.pick(...mid, 5 * h);
      if (!some.length) continue;
      const far = clay.safe(...mid, some);
      if (Math.abs(far) > 4.5 * h) {                           // no skin near this block
        if (far < 0) for (let z = zb; z < Math.min(Z, zb + B); z++) for (let y = yb; y < Math.min(Y, yb + B); y++) val.fill(far, id(xb, y, z), id(Math.min(X, xb + B), y, z));
        continue;
      }
      for (let z = zb; z < Math.min(Z, zb + B); z++) for (let y = yb; y < Math.min(Y, yb + B); y++) for (let x = xb; x < Math.min(X, xb + B); x++) {
        val[id(x, y, z)] = clay.dist(lo[0] + x * h, lo[1] + y * h, lo[2] + z * h, some);
      }
    }
    const at = new Int32Array(X * Y * Z).fill(-1), pos = [], idx = [];
    const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const v = new Float32Array(8);
    for (let z = 0; z < Z - 1; z++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < X - 1; x++) {
      let inside = 0;
      for (let c = 0; c < 8; c++) { v[c] = val[id(x + (c & 1), y + (c >> 1 & 1), z + (c >> 2))]; if (v[c] < 0) inside++; }
      if (inside === 0 || inside === 8) continue;
      let px = 0, py = 0, pz = 0, k = 0;
      for (const [p, q] of EDGES) {
        if ((v[p] < 0) === (v[q] < 0)) continue;
        const s = v[p] / (v[p] - v[q]);
        px += (p & 1) + s * ((q & 1) - (p & 1)); py += (p >> 1 & 1) + s * ((q >> 1 & 1) - (p >> 1 & 1)); pz += (p >> 2) + s * ((q >> 2) - (p >> 2)); k++;
      }
      at[id(x, y, z)] = pos.length / 3;
      pos.push(lo[0] + (x + px / k) * h, lo[1] + (y + py / k) * h, lo[2] + (z + pz / k) * h);
    }
    const STEP = [1, X, X * Y];
    for (let z = 1; z < Z - 1; z++) for (let y = 1; y < Y - 1; y++) for (let x = 1; x < X - 1; x++) {
      const i = id(x, y, z), here = val[i] < 0;
      for (let a = 0; a < 3; a++) {
        if (here === (val[i + STEP[a]] < 0)) continue;
        const u = STEP[(a + 1) % 3], w = STEP[(a + 2) % 3], A = at[i - u - w], Bq = at[i - w], Cq = at[i], D = at[i - u];
        if (here) idx.push(A, Bq, Cq, A, Cq, D); else idx.push(A, Cq, Bq, A, D, Cq);
      }
    }
    let count = pos.length / 3, data = new Float32Array(count * 9), brink = new Float32Array(count), index = Uint32Array.from(idx);
    // The parts near a place, remembered for each block of 4 x 4 x 4 cells.
    const lists = new Map(), wide = 4 * h;
    function around(x, y, z) {
      const i = Math.floor((x - lo[0]) / wide), j = Math.floor((y - lo[1]) / wide), k = Math.floor((z - lo[2]) / wide), key = i + 4096 * (j + 4096 * k);
      let some = lists.get(key);
      if (!some) lists.set(key, some = clay.pick(lo[0] + (i + 0.5) * wide, lo[1] + (j + 0.5) * wide, lo[2] + (k + 0.5) * wide, 4 * h));
      return some;
    }
    // Puts point i at the place on the skin that is nearest to x, y, z. Four samples at the distance e give the slope and
    // the way to go at once; a point that is nearly there needs them only once more.
    function settle(i, x, y, z, e) {
      const some = around(x, y, z);
      let gx, gy, gz, l;
      for (let pass = 0; pass < 3; pass++) {
        const a = clay.dist(x + e, y - e, z - e, some), b = clay.dist(x - e, y - e, z + e, some), c = clay.dist(x - e, y + e, z - e, some), d = clay.dist(x + e, y + e, z + e, some);
        gx = a - b - c + d; gy = c + d - a - b; gz = b + d - a - c; l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        const go = Math.max(-h, Math.min(h, (a + b + c + d) * e / l)) * 0.95;
        if (pass === 2 || Math.abs(go) < 0.03 * e) break;
        x -= go * gx / l; y -= go * gy / l; z -= go * gz / l;
      }
      const c = clay.color(x, y, z, some), o = 9 * i;
      data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = gx / l; data[o + 4] = gy / l; data[o + 5] = gz / l; data[o + 6] = c[0]; data[o + 7] = c[1]; data[o + 8] = c[2];
      brink[i] = clay.brink;
    }
    for (let i = 0; i < count; i++) settle(i, pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], h * 0.35);
    for (let round = 0; round < sharp; round++) {
      const least = 0.62 * h / 2 ** round, half = new Map(), next = [], more = [], D = data;
      // the point in the middle of an edge, or -1 when the edge may stay as it is
      const middle = (a, b) => {
        const p = 9 * a, q = 9 * b, long = Math.hypot(D[p] - D[q], D[p + 1] - D[q + 1], D[p + 2] - D[q + 2]);
        if (long < least) return -1;
        if (Math.min(brink[a], brink[b]) > clay.rim / 2 && brink[a] + brink[b] > 1.15 * long && D[p + 3] * D[q + 3] + D[p + 4] * D[q + 4] + D[p + 5] * D[q + 5] > 0.93) return -1;
        const key = a < b ? a * 4194304 + b : b * 4194304 + a;
        let m = half.get(key);
        if (m === undefined) { m = count + more.length / 3; more.push((D[p] + D[q]) / 2, (D[p + 1] + D[q + 1]) / 2, (D[p + 2] + D[q + 2]) / 2); half.set(key, m); }
        return m;
      };
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i], b = index[i + 1], c = index[i + 2], ab = middle(a, b), bc = middle(b, c), ca = middle(c, a), n = (ab >= 0) + (bc >= 0) + (ca >= 0);
        if (n === 0) next.push(a, b, c);
        else if (n === 3) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
        else if (n === 1) { if (ab >= 0) next.push(a, ab, c, ab, b, c); else if (bc >= 0) next.push(b, bc, a, bc, c, a); else next.push(c, ca, b, ca, a, b); }
        else if (ab < 0) next.push(c, ca, bc, ca, a, bc, a, b, bc); else if (bc < 0) next.push(a, ab, ca, ab, b, ca, b, c, ca); else next.push(b, bc, ab, bc, c, ab, c, a, ab);
      }
      if (!more.length) break;
      const all = count + more.length / 3;
      data = new Float32Array(all * 9); data.set(D); const was = brink; brink = new Float32Array(all); brink.set(was);
      for (let i = count; i < all; i++) settle(i, more[3 * (i - count)], more[3 * (i - count) + 1], more[3 * (i - count) + 2], h * 0.18 / 2 ** round);
      count = all; index = Uint32Array.from(next);
    }
    return { data, index, count };
  }

  // The mesh a visitor sees. The birds of a skein are all alike, so only the first one is made and the others are copies of it;
  // `who` says which bird a point belongs to.
  const RIMS = 1.6 / 4;                                       // the border between two colours, in steps of the mesh after halving it twice
  // sharp: 0 for a plain and quick one, with colours that run into each other.
  function portrait(shape, h = shape.fine || 0.007, sharp = 2) {
    if (shape.model) return shape.model.picture;
    const rim = sharp ? RIMS * h : h, one = shape.flock ? { ...shape, parts: shape.parts.filter((p) => !p.bird), paint: (shape.paint || []).filter((p) => !p.bird) } : shape;
    const m = surface(compile(one, true, rim), h, sharp);
    if (!shape.flock) return m;
    const all = shape.apart.length, data = new Float32Array(m.data.length * all), index = new Uint32Array(m.index.length * all), who = new Uint8Array(m.count * all);
    shape.apart.forEach(([x, z], k) => {
      const o = k * m.data.length, dx = x - shape.apart[0][0], dz = z - shape.apart[0][1];
      data.set(m.data, o); for (let i = 0; i < m.data.length; i += 9) { data[o + i] += dx; data[o + i + 2] += dz; }
      for (let i = 0; i < m.index.length; i++) index[k * m.index.length + i] = m.index[i] + k * m.count;
      who.fill(k, k * m.count, (k + 1) * m.count);
    });
    return { data, index, count: m.count * all, who };
  }

  const api = { C, OPP, W, Q, SOLID, EDGE, OUT, FLOOR, WALLS, SLIT, THICK, grid, rotation, compile, SHAPES, pose, middles, groundOf, voxelize, buildMask, createCpu, createGpu, wgsl, surface, portrait, mirrored, corners, nooks, ribs, foil, NOOK, SCALE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnel3D = api;
})(typeof window !== "undefined" ? window : this);
