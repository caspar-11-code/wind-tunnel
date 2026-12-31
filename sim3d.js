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
  //          "cut" (a drawing seen from the side, pulled out along z), "spin" (its upper half turned around the x axis)
  //   draw   for those two: closed outlines [[x, y], ...] within -1..1; one inside another is a hole
  //   at     centre; size: half sizes along x, y, z; turn: degrees about x, y, z
  //   edge   radius of the rounded edges (box, disc); soft: how far it melts into the parts before it
  //   twin   the same part once more, mirrored to the other side (z -> -z)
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
  function discDist(x, y, z, s, e) {
    const a = Math.sqrt(x * x + y * y) - s[0] + e, c = Math.abs(z) - s[2] + e;
    const p = Math.max(a, 0), r = Math.max(c, 0);
    return Math.sqrt(p * p + r * r) + Math.min(Math.max(a, c), 0) - e;
  }
  function wingDist(x, y, z, s) {                               // NACA-like, camber 3%, thickness from size
    const L = 2 * s[0], xc = Math.min(1, Math.max(0, (x + s[0]) / L)), q = 1 - xc;
    const half = 10 * s[1] * (0.2969 * Math.sqrt(xc) - 0.1260 * xc - 0.3516 * xc * xc + 0.2843 * xc * xc * xc - 0.1015 * xc * xc * xc * xc);
    const mid = L * 0.03 * (xc < 0.4 ? (0.8 * xc - xc * xc) / 0.16 : (0.2 + 0.8 * xc - xc * xc) / 0.36);
    const out = Math.max(Math.abs(x) - s[0], 0), dy = Math.abs(y - mid) - Math.max(half, 0.0045 * Math.min(1, 6 * q + 0.6));
    const flat = out > 0 ? Math.sqrt(out * out + (dy > 0 ? dy * dy : 0)) : dy * 0.92;
    return Math.max(flat, Math.abs(z) - s[2]);
  }
  // A drawing becomes a table of distances once, and then a body with sixty corners costs as much as a ball.
  const RIM = 0.08, CELL = 0.0065, tables = new WeakMap();    // how far around the drawing the table goes, and its step
  function table(draw, sx, sy, spin) {
    const made = tables.get(draw) || [], key = sx + " " + sy + " " + spin, old = made.find((t) => t.key === key);
    if (old) return old;
    const walls = [], x0 = -sx - RIM, y0 = spin ? 0 : -sy - RIM, nx = Math.ceil(2 * (sx + RIM) / CELL) + 2, ny = Math.ceil((spin ? sy + RIM : 2 * (sy + RIM)) / CELL) + 2;
    for (const loop of draw) {
      let pts = loop.map(([x, y]) => [x * sx, y * sy]);
      if (spin) {                                              // only what is above the axis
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
    const t = { key, val, nx, ny, x0, y0, sx, sy };
    tables.set(draw, [t, ...made.slice(0, 3)]);
    return t;
  }
  function flatDist(t, x, y) {
    const u = (x - t.x0) / CELL, v = (y - t.y0) / CELL;
    if (u >= 0 && v >= 0 && u < t.nx - 1 && v < t.ny - 1) {
      const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = i + t.nx * j, d = t.val;
      return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + t.nx] * (1 - a) + d[k + t.nx + 1] * a) * b;
    }
    const X = Math.max(0, Math.abs(x) - t.sx), Y = Math.max(0, Math.abs(y) - t.sy);       // far away the box around it will do
    return Math.sqrt(X * X + Y * Y);
  }
  function cutDist(x, y, z, p) {
    const e = p.e, a = flatDist(p.t, x, y) + e, c = Math.abs(z) - p.s[2] + e, u = Math.max(a, 0), v = Math.max(c, 0);
    return Math.sqrt(u * u + v * v) + Math.min(Math.max(a, c), 0) - e;
  }
  const drawnDist = (x, y, z, p) => (p.kind === 4 ? cutDist(x, y, z, p) : flatDist(p.t, x, Math.sqrt(y * y + z * z)));
  const KIND = { ball: 0, box: 1, disc: 2, wing: 3, cut: 4, spin: 5 };
  // The distance from one part, in its own axes. One plain function instead of a table of them: twice as fast.
  function local(p, x, y, z) {
    const at = p.at, m = p.m, X = x - at[0], Y = y - at[1], Z = z - at[2];
    if (p.even) return p.kind === 0 ? ballDist(X, Y, Z, p.s) : p.kind === 3 ? wingDist(X, Y, Z, p.s) : p.kind === 1 ? boxDist(X, Y, Z, p.s, p.e) : p.kind === 2 ? discDist(X, Y, Z, p.s, p.e) : drawnDist(X, Y, Z, p);
    const a = m[0] * X + m[3] * Y + m[6] * Z, b = m[1] * X + m[4] * Y + m[7] * Z, c = m[2] * X + m[5] * Y + m[8] * Z;
    return p.kind === 0 ? ballDist(a, b, c, p.s) : p.kind === 1 ? boxDist(a, b, c, p.s, p.e) : p.kind === 2 ? discDist(a, b, c, p.s, p.e) : p.kind === 3 ? wingDist(a, b, c, p.s) : drawnDist(a, b, c, p);
  }

  // `skin`: the shape for the picture. Parts marked `flow` are only in the air (a thick stand-in for something thin or
  // something that moves), parts marked `skin` only in the picture.
  function compile(shape, skin) {
    const parts = [], tint = {}, shade = (hex) => tint[hex] || (tint[hex] = rgb(hex));      // one object for one colour, compared in color()
    for (const [id, p] of shape.parts.entries()) {
      if (skin ? p.flow : p.skin) continue;
      for (const side of p.twin ? [1, -1] : [1]) {
        const turn = (p.turn || [0, 0, 0]).slice(), at = p.at.slice();
        if (side < 0) { at[2] = -at[2]; turn[0] = -turn[0]; turn[1] = -turn[1]; }
        const m = rotation(turn), soft = p.soft || 0;
        const reach = [0, 1, 2].map((r) => Math.abs(m[3 * r]) * p.size[0] + Math.abs(m[3 * r + 1]) * p.size[1] + Math.abs(m[3 * r + 2]) * p.size[2]
          + (p.k === "wing" ? 0.08 * p.size[0] : 0) + soft * 0.5);
        parts.push({ id, side, even: !turn[0] && !turn[1] && !turn[2], bird: p.bird || 0, home: at.slice(), kind: KIND[p.k], s: Float64Array.from(p.size), e: p.edge || 0, t: p.draw ? table(p.draw, p.size[0], p.size[1], p.k === "spin") : null, soft, at: Float64Array.from(at), m: Float64Array.from(m), reach, color: shade(p.color || shape.color) });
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
        const p = list[i], v = local(p, x, y, z), h = p.soft - Math.abs(d - v);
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
        } else { v = local(p, x, y, z); if (p.kind > 3) v = v > 0 ? Math.max(0, v - CELL) : Math.min(0, v + CELL); }       // between the points of its table a drawing is that exact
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
    const paint = (shape.paint || []).flatMap((p) => (p.twin ? [1, -1] : [1]).map((s) => ({ at: [p.at[0], p.at[1], p.at[2] * s], s: p.size, color: shade(p.color) })));
    // Edges of the paint are a few thousandths wide, about one triangle, so they do not look like a saw.
    const blend = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
    let who = null;
    function color(x, y, z, some) {
      let best = 1e3, next = 1e3, c = parts[0].color, d = c;
      who = parts[0];
      for (const p of some || parts) {
        const v = local(p, x, y, z);
        if (v < best) { if (p.color !== c) { next = best; d = c; } best = v; c = p.color; who = p; } else if (v < next && p.color !== c) { next = v; d = p.color; }
      }
      c = blend(c, d, 0.5 - (next - best) / 0.007);
      for (let i = paint.length - 1; i >= 0; i--) { const p = paint[i]; c = blend(c, p.color, 0.5 - ballDist(x - p.at[0], y - p.at[1], z - p.at[2], p.s) / 0.007); }
      return c;
    }
    // `painted`: the part color() has just found, the same one that near() gives
    return { shape, dist, safe, pick, near, color, get painted() { return who; }, lo, hi, shift };
  }
  function rgb(hex) { const v = parseInt(hex.slice(1), 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; }

  /* ---------------- ready-made shapes ---------------- */
  // The nose points into the wind (towards -x). `floor`: it stands on the road, y = 0 is the ground.
  const TYRE = "#2b303a", GLASS = "#34435c";
  const SHAPES = {
    ball: { color: "#e8edf5", parts: [{ k: "ball", at: [0, 0, 0], size: [0.13, 0.13, 0.13] }] },
    cube: { color: "#e8edf5", parts: [{ k: "box", at: [0, 0, 0], size: [0.11, 0.11, 0.11], edge: 0.006 }] },
    wing: { color: "#e8edf5", pitch: 10, parts: [{ k: "wing", at: [0, 0, 0], size: [0.23, 0.04, 0.33] }] },
    car: {
      color: "#4f8cf0", floor: true,
      parts: [
        { k: "box", at: [0, 0.092, 0], size: [0.33, 0.052, 0.128], edge: 0.04 },
        { k: "ball", at: [-0.2, 0.098, 0], size: [0.135, 0.042, 0.112], soft: 0.03 },
        { k: "box", at: [0.045, 0.158, 0], size: [0.165, 0.058, 0.102], edge: 0.055, soft: 0.05, color: GLASS },
        { k: "box", at: [0.05, 0.207, 0], size: [0.1, 0.012, 0.085], edge: 0.011, soft: 0.02 },
        { k: "disc", at: [-0.205, 0.05, 0.112], size: [0.052, 0.052, 0.021], edge: 0.008, twin: true, color: TYRE },
        { k: "disc", at: [0.205, 0.05, 0.112], size: [0.052, 0.052, 0.021], edge: 0.008, twin: true, color: TYRE },
      ],
      paint: [
        { at: [-0.325, 0.108, 0.085], size: [0.028, 0.014, 0.03], color: "#fff3c4", twin: true },
        { at: [0.33, 0.11, 0.09], size: [0.022, 0.014, 0.03], color: "#e2413f", twin: true },
      ],
    },
    racer: {
      color: "#e5484d", floor: true,
      parts: [
        { k: "box", at: [0.02, 0.058, 0], size: [0.24, 0.026, 0.085], edge: 0.022 },
        { k: "ball", at: [0.11, 0.09, 0], size: [0.24, 0.052, 0.062], soft: 0.03 },
        { k: "ball", at: [-0.21, 0.066, 0], size: [0.185, 0.026, 0.034], soft: 0.03, turn: [0, 0, 3] },
        { k: "ball", at: [0.03, 0.15, 0], size: [0.075, 0.034, 0.026], soft: 0.03 },
        { k: "ball", at: [-0.05, 0.128, 0], size: [0.03, 0.027, 0.024], color: "#f4f6fa" },
        { k: "box", at: [-0.365, 0.034, 0], size: [0.034, 0.011, 0.15], edge: 0.009, color: "#f4f6fa" },
        { k: "box", at: [-0.362, 0.046, 0.147], size: [0.04, 0.024, 0.009], edge: 0.007, twin: true },
        { k: "box", at: [0.335, 0.182, 0], size: [0.036, 0.011, 0.104], edge: 0.009, turn: [0, 0, 14], color: "#f4f6fa" },
        { k: "box", at: [0.33, 0.152, 0.1], size: [0.046, 0.046, 0.009], edge: 0.007, twin: true },
        { k: "box", at: [0.315, 0.12, 0], size: [0.018, 0.06, 0.011], edge: 0.009 },
        { k: "disc", at: [-0.225, 0.055, 0.122], size: [0.056, 0.056, 0.028], edge: 0.012, twin: true, color: TYRE },
        { k: "disc", at: [0.235, 0.06, 0.12], size: [0.061, 0.061, 0.033], edge: 0.012, twin: true, color: TYRE },
        { k: "box", at: [-0.225, 0.058, 0.07], size: [0.01, 0.008, 0.045], edge: 0.007, twin: true, color: TYRE },
        { k: "box", at: [0.235, 0.062, 0.07], size: [0.01, 0.008, 0.045], edge: 0.007, twin: true, color: TYRE },
      ],
    },
    cow: {
      color: "#f3f1ec", floor: true, fine: 0.006,
      parts: [
        { k: "ball", at: [0.03, 0.235, 0], size: [0.195, 0.092, 0.088] },
        { k: "ball", at: [0.14, 0.25, 0], size: [0.092, 0.084, 0.084], soft: 0.04 },
        { k: "ball", at: [-0.1, 0.245, 0], size: [0.092, 0.088, 0.078], soft: 0.04 },
        { k: "ball", at: [-0.185, 0.295, 0], size: [0.078, 0.05, 0.043], soft: 0.05, turn: [0, 0, -38] },
        { k: "ball", at: [-0.255, 0.335, 0], size: [0.062, 0.048, 0.044], soft: 0.03, turn: [0, 0, 28] },
        { k: "ball", at: [-0.305, 0.305, 0], size: [0.034, 0.03, 0.035], soft: 0.025, color: "#eeb0a8" },
        { k: "ball", at: [-0.222, 0.362, 0.062], size: [0.014, 0.017, 0.034], soft: 0.01, turn: [18, 0, 0], twin: true, color: "#40352f" },
        { k: "ball", at: [-0.232, 0.392, 0.03], size: [0.0095, 0.026, 0.0095], soft: 0.008, turn: [14, 0, 0], twin: true, color: "#d8c9a4" },
        { k: "box", at: [-0.115, 0.095, 0.045], size: [0.022, 0.095, 0.021], edge: 0.02, soft: 0.03, twin: true },
        { k: "box", at: [0.16, 0.095, 0.047], size: [0.023, 0.095, 0.022], edge: 0.02, soft: 0.03, twin: true },
        // the udder and the tail as the air sees them; in the picture they dangle, see `loose` and loose3d.js
        { k: "ball", at: [0.085, 0.146, 0], size: [0.052, 0.04, 0.046], soft: 0.02, flow: true },
        { k: "ball", at: [0.232, 0.215, 0], size: [0.0105, 0.075, 0.0105], soft: 0.012, turn: [0, 0, 8], flow: true },
        { k: "ball", at: [0.243, 0.135, 0], size: [0.017, 0.028, 0.017], soft: 0.01, flow: true },
      ],
      loose: [
        { k: "rope", at: [0.214, 0.296, 0], dir: [0.9, 0.35, 0], length: 0.185, points: 9, wide: [0.0125, 0.0075], tuft: [0.018, 0.3], stiff: 0.008, wind: 3.4, gust: 1.5, color: "#f3f1ec", tip: "#40352f" },
        { k: "bag", at: [0.085, 0.146, 0], size: [0.052, 0.04, 0.046], color: "#eeb0a8", tip: "#e08d88" },
        { k: "rope", at: [-0.322, 0.29, 0.016], dir: [-0.7, -0.25, 0.66], length: 0.112, points: 8, wide: [0.0165, 0.0145], flat: 0.24, thin: [-0.45, 0.6, 0.66], stiff: 0.03, wind: 4.6, gust: 1.7, color: "#e4607a", tip: "#ee7d92" },
      ],
      paint: [
        { at: [-0.294, 0.352, 0.039], size: [0.0115, 0.012, 0.014], color: "#1d1a18", twin: true },
        { at: [-0.289, 0.354, 0.036], size: [0.02, 0.02, 0.016], color: "#ffffff", twin: true },
        { at: [-0.336, 0.318, 0.014], size: [0.008, 0.0055, 0.0055], color: "#a55f5c", twin: true },
        { at: [0.05, 0.285, 0.075], size: [0.07, 0.058, 0.05], color: "#40352f" },
        { at: [0.17, 0.22, 0.08], size: [0.045, 0.045, 0.05], color: "#40352f" },
        { at: [-0.1, 0.2, 0.07], size: [0.045, 0.036, 0.05], color: "#40352f" },
        { at: [-0.04, 0.29, -0.075], size: [0.075, 0.05, 0.05], color: "#40352f" },
        { at: [0.15, 0.26, -0.08], size: [0.06, 0.055, 0.05], color: "#40352f" },
        { at: [-0.13, 0.3, -0.05], size: [0.03, 0.03, 0.04], color: "#40352f" },
        { at: [0.16, 0.012, 0.047], size: [0.04, 0.024, 0.04], color: "#40352f", twin: true },
        { at: [-0.115, 0.012, 0.045], size: [0.04, 0.024, 0.04], color: "#40352f", twin: true },
        { at: [-0.245, 0.37, 0.034], size: [0.036, 0.03, 0.024], color: "#40352f" },
      ],
    },
    geese: { ...skein([[-0.27, 0], [-0.05, 0.155], [0.17, 0.31]]), color: "#8d8074", fine: 0.006, arrow: 0.12, view: { yaw: -34, pitch: 42, zoom: 1.35, to: [0.75, 0.47, 0.5] } },   // view: from above, or the birds hide behind each other
  };
  // Shapes for the questions and tasks only: a drop, and pairs side by side in one tunnel.
  SHAPES.drop = { hidden: true, color: "#e8edf5", parts: [{ k: "ball", at: [-0.1, 0, 0], size: [0.13, 0.13, 0.13] }, { k: "ball", at: [0.04, 0, 0], size: [0.2, 0.1, 0.1], soft: 0.06 }, { k: "ball", at: [0.14, 0, 0], size: [0.22, 0.05, 0.05], soft: 0.09 }] };
  // a thin round plate across the wind, just as wide as the drop
  SHAPES.disc = { hidden: true, color: "#e8edf5", parts: [{ k: "disc", at: [0, 0, 0], size: [0.13, 0.13, 0.03], turn: [0, 90, 0], edge: 0.012 }] };
  // big: how many times larger than alone. On the coarsest grid a small ball and a small cube look alike to the air.
  function pair(left, right, gap, big = 1) {
    const two = [[SHAPES[left], -gap], [SHAPES[right], gap]];
    const all = (what) => two.flatMap(([s, z]) => (s[what] || []).flatMap((p) => {
      const color = p.color || s.color, sides = p.twin ? [1, -1] : [1];
      const more = {}; for (const w of ["soft", "edge"]) if (p[w]) more[w] = p[w] * big;
      return sides.map((k) => ({ ...p, ...(p.size ? { size: p.size.map((x) => x * big) } : {}), ...more, color, twin: false, at: [p.at[0] * big, p.at[1] * big, p.at[2] * big * k + z], ...(p.turn ? { turn: [p.turn[0] * k, p.turn[1] * k, p.turn[2]] } : {}) }));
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
  // A skein of geese: the leader and pairs behind it, each a little to the side, as they fly in autumn.
  // The wings are thicker for the air than in the picture, because a thin one would fall between the cells.
  function skein(rows) {
    const parts = [], paint = [];
    let bird = -1;
    for (const [x, off] of rows) for (const z of off ? [off, -off] : [0]) {
      bird++;
      const add = (list, p) => list.push({ ...p, bird, at: [p.at[0] + x, p.at[1], p.at[2] + z] });
      const both = (p) => { add(parts, p); add(parts, { ...p, at: [p.at[0], p.at[1], -p.at[2]], turn: [-p.turn[0], -p.turn[1], p.turn[2]] }); };
      add(parts, { k: "ball", at: [0.005, 0, 0], size: [0.066, 0.0215, 0.0225] });
      add(parts, { k: "ball", at: [-0.075, 0.007, 0], size: [0.042, 0.0098, 0.0098], soft: 0.016, color: "#75685c" });
      add(parts, { k: "ball", at: [-0.115, 0.012, 0], size: [0.0155, 0.0115, 0.0105], soft: 0.006, color: "#75685c" });
      add(parts, { k: "ball", at: [-0.134, 0.0095, 0], size: [0.012, 0.005, 0.006], soft: 0.003, color: "#f0862c" });
      add(parts, { k: "box", at: [0.074, 0.004, 0], size: [0.022, 0.0045, 0.017], edge: 0.004, soft: 0.012, color: "#f1eee8" });
      both({ k: "box", at: [-0.006, 0.013, 0.063], size: [0.029, 0.0108, 0.05], edge: 0.009, turn: [-7, -10, -9], flow: true });
      both({ k: "box", at: [-0.008, 0.011, 0.042], size: [0.032, 0.0052, 0.034], edge: 0.005, soft: 0.014, turn: [-7, -4, -9], skin: true, color: "#6d6156" });
      both({ k: "box", at: [0.004, 0.019, 0.089], size: [0.022, 0.0042, 0.025], edge: 0.004, soft: 0.014, turn: [-7, -26, -9], skin: true, color: "#4a4139" });
      for (const s of [1, -1]) add(paint, { at: [-0.121, 0.0165, 0.0085 * s], size: [0.0032, 0.0032, 0.004], color: "#1d1a18" });
      add(paint, { at: [0.045, -0.016, 0], size: [0.04, 0.012, 0.03], color: "#f1eee8" });
    }
    return { parts, paint, flock: true, apart: rows.flatMap(([x, off]) => (off ? [[x, off], [x, -off]] : [[x, 0]])) };
  }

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
    for (let zb = z0; zb <= z1; zb += B) for (let yb = y0; yb <= y1; yb += B) for (let xb = x0; xb <= x1; xb += B) {
      const c = inv((xb + B / 2) * h, (yb + B / 2) * h, (zb + B / 2) * h);
      const some = clay.pick(c[0], c[1], c[2], r * (quick ? 1.05 : 1.8));
      if (!some.length || (quick && clay.dist(c[0], c[1], c[2], some) > 1.4 * r)) continue;
      for (let z = zb; z < zb + B && z <= z1; z++) for (let y = yb; y < yb + B && y <= y1; y++) for (let x = xb; x < xb + B && x <= x1; x++) {
        const q = inv((x + 0.5) * h, (y + 0.5) * h, (z + 0.5) * h);
        if (clay.dist(q[0], q[1], q[2], some) < 0) solid[x + nx * (y + ny * z)] = 1;
      }
    }
    solid.within = [x0, x1, y0, y1, z0, z1];
    return solid;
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
    const S = { u0: o.u0, tau: 3 * o.nu + 0.5, steps: 0 };
    function equil(out, r, x, y, z) {
      const u2 = 1.5 * (x * x + y * y + z * z);
      for (let d = 0; d < Q; d++) { const cu = cx[d] * x + cy[d] * y + cz[d] * z; out[d] = w[d] * (r + (1 + r) * (3 * cu + 4.5 * cu * cu - u2)); }
    }
    equil(wind, 0, S.u0, 0, 0);
    for (let i = 0; i < N; i++) if (!(mask[i] & SOLID)) { live.push(i); for (let d = 0; d < Q; d++) a[d * N + i] = b[d * N + i] = wind[d]; }
    const list = Int32Array.from(live);
    S.step = function () {
      const tau = S.tau;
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
        const om = 2 / (tau + Math.sqrt(tau * tau + LES * s / rho));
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
  let om = 2.0 / (p.tau + sqrt(p.tau * p.tau + ${lit(LES)} * s / rho));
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
    return { step, fill, macro, force, groups: [Math.ceil(nx / 32), Math.ceil(ny / 2), nz] };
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
    const [pStep, pFresh, pPatch, pMacro, pForce] = await Promise.all([pipe(code.step), pipe(code.fill, { FRESH: 1 }), pipe(code.fill, { FRESH: 0 }), pipe(code.macro), pipe(code.force)]);
    const bind = (p, list) => dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries: list.map((r, binding) => ({ binding, resource: r })) });
    const b = (buffer, size) => ({ buffer, size });
    const gStep = [[0, 1], [1, 0]].map(([x, y]) => bind(pStep, [b(pops[x]), b(pops[y]), b(mask), b(par)]));
    const gFill = [pFresh, pPatch].map((p) => bind(p, [b(pops[0]), b(pops[1]), b(mask), b(par), b(old)]));
    const gMacro = pops.map((x) => bind(pMacro, [b(x), b(mask), b(par), air.createView()]));
    let now = 0, cells = null, sums = null, gForce = null, groups = 0, spare = [], built = null;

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
      gForce = pops.map((x) => bind(pForce, [b(x), b(mask), b(cells), b(sums)]));
      enc = dev.createCommandEncoder();
      run(enc, fresh || !built ? pFresh : pPatch, gFill[fresh || !built ? 0 : 1], code.groups);
      dev.queue.submit([enc.finish()]);
      if (fresh || !built) S.steps = 0;
      built = next;
    };
    S.restart = function () { const enc = dev.createCommandEncoder(); run(enc, pFresh, gFill[0], code.groups); dev.queue.submit([enc.finish()]); S.steps = 0; };
    S.advance = function (enc, count) {
      const c = enc.beginComputePass();
      c.setPipeline(pStep);
      for (let k = 0; k < count; k++) { c.setBindGroup(0, gStep[now]); c.dispatchWorkgroups(...code.groups); now ^= 1; }
      c.end();
      S.steps += count;
    };
    S.picture = (enc) => run(enc, pMacro, gMacro[now], code.groups);
    // Adds the measurement to `enc`; call the returned function after submit() to get [Fx, Fy, Fz] in coefficient form
    // (and, for several bodies, the drag and the lift of each, in the same measure).
    // In thin air the bouncing swings from step to step: on the coarsest grid an even step read up to 44% more than an
    // odd one. So the last two steps are measured, both are still in memory, and the mean of the two is the force.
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
    S.destroy = () => { [...pops, mask, old, par, cells, sums, air, ...spare].forEach((x) => x && x.destroy()); };
    S.setFlow(S.u0, S.nu);
    return S;
  }

  /* ---------------- the surface for the picture ---------------- */
  // Naive surface nets, then every point is pulled onto the exact surface.
  function surface(clay, h) {
    const pad = 2, lo = clay.lo.map((v) => v - pad * h), dim = clay.hi.map((v, a) => Math.ceil((v - lo[a]) / h) + pad + 1);
    const [X, Y, Z] = dim, val = new Float32Array(X * Y * Z).fill(1), id = (x, y, z) => x + X * (y + Y * z), B = 4;
    for (let zb = 0; zb < Z; zb += B) for (let yb = 0; yb < Y; yb += B) for (let xb = 0; xb < X; xb += B) {
      const some = clay.pick(lo[0] + (xb + 1.5) * h, lo[1] + (yb + 1.5) * h, lo[2] + (zb + 1.5) * h, 5 * h);
      if (!some.length) continue;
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
    const count = pos.length / 3, data = new Float32Array(count * 9), e = h * 0.35;
    for (let i = 0; i < count; i++) {
      let x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2], gx, gy, gz, l;
      const some = clay.pick(x, y, z, 3 * h);
      for (let pass = 0; pass < 3; pass++) {
        gx = clay.dist(x + e, y, z, some) - clay.dist(x - e, y, z, some); gy = clay.dist(x, y + e, z, some) - clay.dist(x, y - e, z, some); gz = clay.dist(x, y, z + e, some) - clay.dist(x, y, z - e, some);
        l = Math.hypot(gx, gy, gz) || 1;
        if (pass === 2) break;
        const d = Math.max(-h, Math.min(h, clay.dist(x, y, z, some) * 2 * e / l)) * 0.9;
        x -= d * gx / l; y -= d * gy / l; z -= d * gz / l;
      }
      data.set([x, y, z, gx / l, gy / l, gz / l, ...clay.color(x, y, z, some)], 9 * i);
    }
    return { data, index: Uint32Array.from(idx), count };
  }

  const api = { C, OPP, W, Q, SOLID, EDGE, OUT, FLOOR, WALLS, SLIT, grid, rotation, compile, SHAPES, pose, middles, groundOf, voxelize, buildMask, createCpu, createGpu, wgsl, surface, SCALE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnel3D = api;
})(typeof window !== "undefined" ? window : this);
