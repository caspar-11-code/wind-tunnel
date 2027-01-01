/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: the ready-made shapes.

   Only descriptions, no sums: what a part is and how the parts melt
   into each other is in sim3d.js, which reads this file first.

   The nose points into the wind (towards -x). `floor`: it stands on
   the road, y = 0 is the ground. One height of the tunnel is 1.
     flow: true   a part only the air sees, a stand-in for something
                  thinner than a cell of the grid (wings, plates)
     skin: true   a part only the picture shows
     engines      what pushes the air: { k: "prop", at, r, hub, way } or
                  { k: "jet", at, twin, r, in, out, front, back }: the barrel, the
                  half widths of its two ends and where they are; see move3d.js
     fine         the step of the picture's mesh
   Every shape also opens in the clay workshop, so it has to keep to
   the limits of a lump (clay3d.js): 48 parts, 16 more for the air,
   64 spots of paint, 16 colours, 96 points in one drawing and 500
   in all, half sizes from 0.004.
   ============================================================ */
"use strict";

(function (root) {
  /* ---------------- drawing tools ---------------- */
  // The box around a drawing, and the drawing in the measure of that box.
  function framed(loops) {
    const all = loops.flat(), lo = [0, 1].map((a) => Math.min(...all.map((p) => p[a]))), hi = [0, 1].map((a) => Math.max(...all.map((p) => p[a])));
    const at = lo.map((v, a) => (v + hi[a]) / 2), size = lo.map((v, a) => (hi[a] - v) / 2);
    return { at, size, draw: loops.map((l) => l.map((p) => p.map((v, a) => (v - at[a]) / size[a]))) };
  }
  // A flat drawing pulled out. From the side: points [x, y], `z` and `deep` say where it is and half of how thick.
  // from: "top" points [x, z] and `y`, "front" points [z, y] and `x`. tip: nose down, in degrees; roll: the +z end down.
  function cut(loops, { from = "side", x = 0, y = 0, z = 0, deep = 0.01, tip = 0, roll = 0, ...more }) {
    const top = from === "top", f = framed((Array.isArray(loops[0][0]) ? loops : [loops]).map((l) => l.map(([a, b]) => [a, top ? -b : b]))), [u, v] = f.at;
    return {
      k: "cut", draw: f.draw, size: [f.size[0], f.size[1], deep], at: top ? [u, y, -v] : from === "front" ? [x, v, u] : [u, v, z],
      ...(from !== "side" || tip || roll ? { turn: [(top ? -90 : 0) + roll, from === "front" ? -90 : 0, tip] } : {}), ...more,
    };
  }
  // A body from two drawings. up, low: the lines [x, y] from the nose to the tail; wide: half of the width [x, w] around z,
  // or `sides`: [x, inner z, outer z].
  function hull({ up, low, wide, sides, z = 0, ...more }) {
    const s = framed([[...up, ...low.slice().reverse()]]), at = sides ? sides : wide.map(([x, w]) => [x, z - w, z + w]);
    const t = framed([[...at.map(([x, , b]) => [x, b]), ...at.map(([x, a]) => [x, a]).reverse()]]);
    return { k: "hull", draw: [s.draw[0], t.draw[0]], at: [s.at[0], s.at[1], t.at[1]], size: [s.size[0], s.size[1], t.size[1]], ...more };
  }
  // A line [x, radius] turned around an axis along the wind; with `hollow` it is a closed outline, so there may be a hole.
  function spin(line, { x = 0, y = 0, z = 0, hollow = false, ...more } = {}) {
    const r = Math.max(...line.map((p) => p[1])), a = Math.min(...line.map((p) => p[0])), b = Math.max(...line.map((p) => p[0])), mid = (a + b) / 2, half = (b - a) / 2;
    const upper = line.map(([u, v]) => [(u - mid) / half, v / r]);
    return { k: "spin", draw: [hollow ? upper : [...upper, ...upper.slice().reverse().filter((p) => p[1] > 0).map(([u, v]) => [u, -v])]], at: [mid + x, y, z], size: [half, r, r], ...more };
  }
  // A bent plate, seen from the side: a band of this half thickness along a line.
  function plate(line, half, more) {
    const side = (s) => line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - s * half * (b[1] - a[1]) / l, p[1] + s * half * (b[0] - a[0]) / l]; });
    return cut([...side(1), ...side(-1).reverse()], more);
  }
  const box = (at, size, more) => ({ k: "box", at, size, ...more });
  const ball = (at, size, more) => ({ k: "ball", at, size, ...more });
  const disc = (at, size, more) => ({ k: "disc", at, size, ...more });
  // Points on an arc around (x, y) from one angle to another, in degrees, counted from the tail upwards.
  const arc = (x, y, r, from, to, n) => Array.from({ length: n }, (_, i) => { const a = (from + (to - from) * i / (n - 1)) * Math.PI / 180; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
  const ring = (x, y, r, n = 20) => arc(x, y, r, 0, 360 - 360 / n, n);
  // the gaps between the spokes of a wheel
  const gaps = (x, y, r0, r1, n, open = 0.62) => Array.from({ length: n }, (_, i) => { const a = 90 + 360 * i / n, w = 180 / n * open; return [...arc(x, y, r1, a - w, a + w, 5), ...arc(x, y, r0, a + 0.8 * w, a - 0.8 * w, 3)]; });

  // The rim of a wheel, seen from the side at z: a plate with holes between its spokes, and the dark bottom behind them.
  const rim = (x, y, z, r, holes, more) => cut([ring(x, y, r, 24), ...holes], { z, deep: 0.004, edge: 0.0012, twin: true, color: CHROME, skin: true, ...more });

  // a ribbon along a wavy line: from x0 to x1, around the height y
  function wave(x0, x1, y, high, wide, turns, n = 22) {
    const at = (i) => { const f = i / (n - 1); return [x0 + (x1 - x0) * f, y + high * Math.sin(2 * Math.PI * turns * f), wide * Math.sin(Math.PI * Math.min(1, 0.12 + f * 0.95))]; }, line = Array.from({ length: n }, (_, i) => at(i));
    return [...line.map(([x, v, w]) => [x, v + w]), ...line.reverse().map(([x, v, w]) => [x, v - w])];
  }

  const TYRE = "#23272f", GLASS = "#2f3d55", CHROME = "#c9d0db", DARK = "#1b1f27", LAMP = "#fff3cf", RED = "#d92f37";

  /* ---------------- the car ---------------- */
  function car() {
    const F = -0.2025, B = 0.2, Y = 0.0475, R = 0.0475, PAINT = "#3f7fe8", LINE = "#2a56a6";
    const arch = (x, low = 24) => arc(x, Y, R + 0.009, 180 + low, -low, 11);
    const body = (low, more) => hull({
      up: [[-0.33, 0.062], [-0.3295, 0.086], [-0.322, 0.102], [-0.3, 0.1125], [-0.24, 0.125], [-0.17, 0.1345], [-0.11, 0.14], [0, 0.1445], [0.12, 0.149], [0.2, 0.152], [0.28, 0.1525], [0.316, 0.15], [0.327, 0.14], [0.33, 0.12]], low,
      wide: [[-0.33, 0.072], [-0.324, 0.092], [-0.305, 0.111], [-0.265, 0.124], [-0.19, 0.1305], [0, 0.132], [0.18, 0.1315], [0.27, 0.126], [0.308, 0.115], [0.325, 0.1], [0.33, 0.086]],
      edge: 0.021, keel: 0.005, ...more,
    });
    return {
      color: PAINT, floor: true, fine: 0.0065,
      parts: [
        // The air sees the same body with its floor a little higher. Under the real floor there is one cell of the coarsest grid, the air
        // would stand still there and lift the car three times as much as it should.
        body([[-0.33, 0.036], [-0.318, 0.026], ...arch(F), [-0.13, 0.024], [0.12, 0.024], ...arch(B), [0.3, 0.034], [0.33, 0.052]], { skin: true }),
        body([[-0.33, 0.046], [-0.318, 0.0425], ...arch(F, 5), [-0.13, 0.0425], [0.12, 0.0425], ...arch(B, 5), [0.3, 0.046], [0.33, 0.056]], { flow: true }),
        hull({
          up: [[-0.135, 0.13], [-0.09, 0.162], [-0.045, 0.192], [-0.01, 0.208], [0.03, 0.2155], [0.075, 0.2165], [0.12, 0.211], [0.16, 0.199], [0.205, 0.177], [0.25, 0.15], [0.262, 0.14]],
          low: [[-0.135, 0.12], [0.262, 0.12]],
          wide: [[-0.135, 0.092], [-0.09, 0.105], [0, 0.1115], [0.1, 0.1115], [0.19, 0.105], [0.262, 0.09]],
          edge: 0.05, soft: 0.012,
        }),
        box([0, 0.0655, 0], [0.3, 0.0415, 0.09], { edge: 0.012, color: DARK, skin: true }),
        box([0, 0.0748, 0], [0.3, 0.0322, 0.09], { edge: 0.012, flow: true }),
        disc([F, Y, 0.1075], [R, R, 0.0195], { edge: 0.007, twin: true, color: TYRE }),
        disc([B, Y, 0.1075], [R, R, 0.0195], { edge: 0.007, twin: true, color: TYRE }),
        rim(F, Y, 0.1262, 0.0325, gaps(F, Y, 0.0098, 0.0278, 5, 0.66)),
        rim(B, Y, 0.1262, 0.0325, gaps(B, Y, 0.0098, 0.0278, 5, 0.66)),
        ball([-0.088, 0.1575, 0.124], [0.0115, 0.0092, 0.0165], { twin: true }),
        box([-0.0885, 0.1495, 0.107], [0.006, 0.004, 0.014], { edge: 0.0035, turn: [-22, 0, 0], twin: true, skin: true }),
        ball([0.135, 0.2125, 0], [0.018, 0.009, 0.0042], { soft: 0.006, skin: true }),
      ],
      paint: [
        ...[F, B].map((x) => ball([x, Y, 0.1295], [0.0048, 0.0048, 0.004], { twin: true, color: "#6b7482" })),                       // the caps of the hubs
        ...[F, B].map((x) => cut([ring(x, Y, R + 0.013)], { z: 0.08, deep: 0.0465, twin: true, color: DARK })),        // inside the arches
        ...[F, B].map((x) => cut([ring(x, Y, R + 0.0135), ring(x, Y, R + 0.003)], { z: 0.128, deep: 0.012, twin: true, color: DARK })),      // and a dark lip around them
        // glass: two windows on each side, the windscreen and the rear window
        cut([[-0.093, 0.149], [-0.052, 0.1775], [-0.02, 0.193], [0.018, 0.199], [0.044, 0.1995], [0.044, 0.1525]], { z: 0.1, deep: 0.05, twin: true, color: GLASS }),
        cut([[0.056, 0.153], [0.056, 0.1992], [0.105, 0.195], [0.142, 0.184], [0.174, 0.167], [0.19, 0.156]], { z: 0.1, deep: 0.05, twin: true, color: GLASS }),
        cut([[-0.121, -0.08], [-0.128, 0], [-0.121, 0.08], [-0.04, 0.066], [-0.0335, 0], [-0.04, -0.066]], { from: "top", y: 0.175, deep: 0.04, color: GLASS }),
        cut([[0.241, -0.074], [0.247, 0], [0.241, 0.074], [0.152, 0.062], [0.146, 0], [0.152, -0.062]], { from: "top", y: 0.18, deep: 0.035, color: GLASS }),
        // lamps, the grille and the plates
        cut([[0.05, 0.0935], [0.063, 0.104], [0.1, 0.1085], [0.125, 0.109], [0.125, 0.0965], [0.09, 0.0915]], { from: "front", x: -0.305, deep: 0.045, twin: true, color: LAMP }),
        cut([[0.034, 0.1235], [0.034, 0.1365], [0.09, 0.1395], [0.13, 0.1385], [0.13, 0.1205], [0.095, 0.1185]], { from: "front", x: 0.315, deep: 0.035, twin: true, color: RED }),
        box([-0.33, 0.0485, 0], [0.03, 0.0065, 0.026], { color: "#f3f5f8" }),
        cut([[-0.075, 0.066], [-0.062, 0.036], [0.062, 0.036], [0.075, 0.066]], { from: "front", x: -0.325, deep: 0.02, color: DARK }),
        cut([[-0.045, 0.0885], [-0.038, 0.1005], [0.038, 0.1005], [0.045, 0.0885]], { from: "front", x: -0.325, deep: 0.02, color: DARK }),
        box([0.33, 0.094, 0], [0.02, 0.009, 0.033], { color: "#f3f5f8" }),
        // doors, handles, the dark sill
        cut([[[-0.098, 0.146], [-0.1, 0.06], [-0.085, 0.038], [0.05, 0.038], [0.05, 0.1505]], [[0.05, 0.1505], [0.05, 0.038], [0.115, 0.038], [0.152, 0.075], [0.18, 0.112], [0.188, 0.152]]], { z: 0.125, deep: 0.02, line: 0.0011, twin: true, color: LINE }),
        box([0.026, 0.1315, 0.13], [0.0125, 0.0024, 0.02], { twin: true, color: LINE }),
        box([0.142, 0.1335, 0.13], [0.0125, 0.0024, 0.02], { twin: true, color: LINE }),
        // in three pieces: in one it would also cover the lowest spoke of every wheel
        ...[[-0.3, 0.0425], [-0.00125, 0.14625], [0.2975, 0.0425]].map(([x, half]) => box([x, 0.022, 0], [half, 0.0105, 0.2], { color: TYRE })),
      ],
    };
  }

  /* ---------------- the racing car ---------------- */
  function racer() {
    const sink = (p) => ({ ...p, at: [p.at[0], p.at[1] - 0.013, p.at[2]] });
    const F = -0.24, B = 0.24, R = 0.055, PAINT = "#e2363d", WHITE = "#f4f6fa", CARBON = "#262b34", BAND = "#f4c430";
    const seven = (x, y, s) => [[x - 0.5 * s, y + s], [x + 0.55 * s, y + s], [x + 0.55 * s, y + 0.62 * s], [x + 0.06 * s, y - s], [x - 0.36 * s, y - s], [x + 0.13 * s, y + 0.6 * s], [x - 0.5 * s, y + 0.62 * s]];
    return {
      color: PAINT, floor: true, fine: 0.0065,
      parts: [
        // the nose and the tub in one, then the engine cover with its fin, and the pods at the sides
        hull({
          up: [[-0.385, 0.05], [-0.375, 0.056], [-0.32, 0.066], [-0.25, 0.079], [-0.18, 0.093], [-0.12, 0.103], [-0.07, 0.108], [0, 0.11], [0.08, 0.108], [0.2, 0.094], [0.3, 0.074], [0.345, 0.062]],
          low: [[-0.385, 0.038], [-0.32, 0.038], [-0.24, 0.04], [-0.17, 0.036], [-0.1, 0.028], [0.1, 0.028], [0.2, 0.046], [0.3, 0.058], [0.345, 0.0595]],
          wide: [[-0.385, 0.014], [-0.34, 0.019], [-0.26, 0.026], [-0.18, 0.037], [-0.1, 0.047], [-0.03, 0.051], [0.08, 0.05], [0.2, 0.038], [0.3, 0.02], [0.345, 0.012]],
          edge: 0.024,
        }),
        hull({
          up: [[0.018, 0.158], [0.03, 0.168], [0.06, 0.1665], [0.12, 0.152], [0.19, 0.133], [0.26, 0.117], [0.325, 0.106], [0.335, 0.1]],
          low: [[0.018, 0.1], [0.12, 0.09], [0.335, 0.06]],
          wide: [[0.018, 0.017], [0.04, 0.023], [0.1, 0.027], [0.18, 0.02], [0.25, 0.009], [0.335, 0.005]],
          edge: 0.03, soft: 0.022,
        }),
        hull({
          up: [[-0.055, 0.092], [-0.045, 0.099], [0, 0.1005], [0.07, 0.093], [0.14, 0.077], [0.2, 0.063], [0.25, 0.056]],
          low: [[-0.055, 0.056], [-0.02, 0.043], [0.03, 0.03], [0.1, 0.028], [0.18, 0.042], [0.25, 0.05]],
          sides: [[-0.055, 0.04, 0.1], [-0.02, 0.03, 0.109], [0.05, 0.02, 0.111], [0.12, 0.02, 0.1], [0.19, 0.02, 0.077], [0.25, 0.02, 0.058]],
          edge: 0.02, soft: 0.012, twin: true,
        }),
        // the floor, and behind it the diffuser. Both are thinner than a cell, and the bodies above rise in the same way, so the air sees only those:
        // a plate one cell above the road would only stop the air under the car, and then the car would lift
        cut([[-0.13, -0.05], [-0.13, 0.05], [-0.07, 0.112], [0.12, 0.116], [0.18, 0.085], [0.18, -0.085], [0.12, -0.116], [-0.07, -0.112]], { from: "top", y: 0.0285, deep: 0.0045, edge: 0.004, color: CARBON, skin: true }),
        box([0.23, 0.0330, 0], [0.066, 0.0050, 0.074], { edge: 0.0045, turn: [0, 0, 4], color: CARBON, skin: true }),
        // the driver, the halo, the mirrors
        ball([-0.012, 0.125, 0], [0.0225, 0.0215, 0.0195], { color: BAND }),
        cut([[[-0.075, -0.0085], [-0.082, 0], [-0.075, 0.0085], [-0.05, 0.025], [-0.02, 0.0345], [0.035, 0.0365], [0.035, -0.0365], [-0.02, -0.0345], [-0.05, -0.025]], [[-0.066, -0.006], [-0.066, 0.006], [-0.045, 0.0185], [-0.018, 0.0265], [0.026, 0.028], [0.026, -0.028], [-0.018, -0.0265], [-0.045, -0.0185]]], { from: "top", y: 0.139, deep: 0.0045, tip: 2, edge: 0.004, color: CARBON, skin: true }),
        box([-0.071, 0.1225, 0], [0.0045, 0.0175, 0.004], { edge: 0.003, turn: [0, 0, 14], color: CARBON, skin: true }),
        box([-0.078, 0.1085, 0.06], [0.0062, 0.0052, 0.0185], { edge: 0.004, turn: [-14, 0, 0], twin: true, skin: true }),
        // The wings push the car down, so their tails point up. They are as large as they are because a wing shorter than five cells has no
        // angle on the coarsest grid. The air sees one thicker plate in place of three planes, bent as they are.
        plate([[-0.416, 0.04], [-0.376, 0.042], [-0.342, 0.056], [-0.318, 0.078]], 0.011, { deep: 0.137, edge: 0.004, flow: true }),
        cut([[-0.416, -0.03], [-0.416, 0.03], [-0.404, 0.137], [-0.362, 0.137], [-0.372, 0.03], [-0.372, -0.03], [-0.362, -0.137], [-0.404, -0.137]], { from: "top", y: 0.0345, deep: 0.0045, tip: 6, edge: 0.004, color: WHITE, skin: true }),
        cut([[-0.378, 0.024], [-0.37, 0.137], [-0.338, 0.137], [-0.348, 0.024]], { from: "top", y: 0.0475, deep: 0.0042, tip: 20, edge: 0.004, twin: true, skin: true }),
        cut([[-0.352, 0.026], [-0.344, 0.137], [-0.318, 0.137], [-0.327, 0.026]], { from: "top", y: 0.0625, deep: 0.0042, tip: 34, edge: 0.004, color: WHITE, twin: true, skin: true }),
        cut([[-0.418, 0.024], [-0.418, 0.044], [-0.392, 0.062], [-0.322, 0.082], [-0.316, 0.076], [-0.32, 0.024]], { z: 0.139, deep: 0.0045, edge: 0.004, twin: true, skin: true }),
        box([-0.367, 0.052, 0.139], [0.051, 0.029, 0.0085], { edge: 0.006, twin: true, flow: true }),
        // the rear wing, as low as the cover of the engine lets the air under it: a real one ends about a metre above the road
        ...[
          plate([[0.272, 0.164], [0.318, 0.169], [0.348, 0.19], [0.372, 0.2225]], 0.011, { deep: 0.127, edge: 0.004, flow: true }),
          box([0.297, 0.167, 0], [0.0275, 0.0052, 0.127], { edge: 0.005, turn: [0, 0, 9], color: WHITE, skin: true }),
          box([0.336, 0.18, 0], [0.0175, 0.0043, 0.127], { edge: 0.004, turn: [0, 0, 32], skin: true }),
          box([0.3605, 0.2035, 0], [0.0175, 0.0042, 0.127], { edge: 0.004, turn: [0, 0, 50], color: WHITE, skin: true }),
          cut([[0.265, 0.086], [0.265, 0.186], [0.279, 0.201], [0.366, 0.2295], [0.385, 0.229], [0.385, 0.156], [0.364, 0.122], [0.36, 0.086]], { z: 0.1295, deep: 0.0045, edge: 0.004, color: WHITE, twin: true, skin: true }),
          box([0.327, 0.153, 0.1295], [0.06, 0.066, 0.0085], { edge: 0.006, twin: true, flow: true }),
          box([0.309, 0.121, 0.015], [0.0135, 0.045, 0.0042], { edge: 0.004, turn: [0, 0, 8], color: CARBON, twin: true, skin: true }),
          box([0.327, 0.094, 0], [0.022, 0.0045, 0.127], { edge: 0.004, turn: [0, 0, 12], color: CARBON, skin: true }),
        ].map(sink),
        // wheels and the arms that hold them
        disc([F, R, 0.1215], [R, R, 0.0215], { edge: 0.011, twin: true, color: TYRE }),
        disc([B, R, 0.116], [R, R, 0.0275], { edge: 0.011, twin: true, color: TYRE }),
        disc([F, R, 0.123], [0.034, 0.034, 0.0215], { edge: 0.005, twin: true, color: "#454c5a" }),
        disc([B, R, 0.1175], [0.034, 0.034, 0.0275], { edge: 0.005, twin: true, color: "#454c5a" }),
        box([-0.222, 0.069, 0.066], [0.0055, 0.004, 0.047], { edge: 0.0035, turn: [6, 22, 0], color: CARBON, twin: true, skin: true }),
        box([-0.258, 0.067, 0.066], [0.0055, 0.004, 0.047], { edge: 0.0035, turn: [6, -22, 0], color: CARBON, twin: true, skin: true }),
        box([-0.24, 0.043, 0.066], [0.0085, 0.004, 0.047], { edge: 0.0035, color: CARBON, twin: true, skin: true }),
        box([0.222, 0.068, 0.056], [0.0055, 0.004, 0.048], { edge: 0.0035, turn: [0, 20, 0], color: CARBON, twin: true, skin: true }),
        box([0.26, 0.066, 0.056], [0.0055, 0.004, 0.048], { edge: 0.0035, turn: [0, -20, 0], color: CARBON, twin: true, skin: true }),
      ],
      paint: [
        cut([ring(F, R, 0.0455)], { z: 0.143, deep: 0.006, line: 0.0021, twin: true, color: BAND }),
        cut([ring(B, R, 0.0455)], { z: 0.1435, deep: 0.006, line: 0.0021, twin: true, color: BAND }),
        cut(gaps(F, R, 0.01, 0.03, 7, 0.55), { z: 0.1445, deep: 0.006, twin: true, color: DARK }),
        cut(gaps(B, R, 0.01, 0.03, 7, 0.55), { z: 0.145, deep: 0.006, twin: true, color: DARK }),
        cut([[-0.036, 0.121], [-0.036, 0.133], [-0.008, 0.134], [-0.002, 0.121]], { z: 0, deep: 0.03, color: DARK }),            // the visor
        ball([0.017, 0.146, 0], [0.012, 0.0125, 0.0155], { color: DARK }),                                                        // the mouth of the airbox
        cut([[0.044, 0.062], [0.05, 0.091], [0.092, 0.092], [0.098, 0.062]], { from: "front", x: -0.056, deep: 0.007, twin: true, color: DARK }),
        cut([[-0.062, -0.008], [-0.069, 0], [-0.062, 0.008], [-0.03, 0.03], [0.012, 0.032], [0.02, 0], [0.012, -0.032], [-0.03, -0.03]], { from: "top", y: 0.112, deep: 0.012, color: DARK }),      // the cockpit
        cut(seven(0.125, 0.123, 0.0215), { z: 0.02, deep: 0.02, color: WHITE }),                                                 // written anew for the other side, a mirror would turn the number around
        cut(seven(-0.125, 0.123, 0.0215).map(([x, y]) => [-x, y]), { z: -0.02, deep: 0.02, color: WHITE }),
        sink(cut([[0.255, 0.076], [0.255, 0.107], [0.395, 0.171], [0.395, 0.156], [0.255, 0.0955], [0.39, 0.142], [0.39, 0.076]], { z: 0.134, deep: 0.0052, twin: true, color: PAINT })),
        cut([[-0.04, 0.0625], [0.06, 0.066], [0.17, 0.0405], [0.2, 0.029], [0.13, 0.036], [0.04, 0.0535], [-0.035, 0.0535]], { z: 0.1, deep: 0.035, twin: true, color: WHITE }),
        cut([[-0.39, -0.02], [-0.39, 0.02], [-0.345, 0.02], [-0.345, -0.02]], { from: "top", y: 0.05, deep: 0.03, color: WHITE }),
        cut([[-0.345, -0.0045], [-0.345, 0.0045], [-0.11, 0.0105], [-0.11, -0.0105]], { from: "top", y: 0.09, deep: 0.03, color: WHITE }),
        box([0.35, 0.054, 0], [0.012, 0.0065, 0.006], { color: RED }),
      ],
    };
  }

  /* ---------------- the truck ---------------- */
  function truck() {
    const F = -0.247, B = 0.215, Y = 0.05, R = 0.05, PAINT = "#1f9d74", CARGO = "#f1f3f6", SEAM = "#c3cad4", FRAME = "#30363f";
    return {
      color: PAINT, floor: true, fine: 0.0068,
      parts: [
        hull({
          up: [[-0.33, 0.115], [-0.3285, 0.15], [-0.322, 0.19], [-0.31, 0.224], [-0.295, 0.239], [-0.27, 0.2445], [-0.17, 0.2455]],
          low: [[-0.33, 0.05], [-0.324, 0.038], ...arc(F, Y, R + 0.009, 193, -13, 11), [-0.17, 0.0365]],
          wide: [[-0.33, 0.074], [-0.3275, 0.086], [-0.321, 0.0955], [-0.31, 0.1025], [-0.292, 0.105], [-0.17, 0.105]],
          edge: 0.018, keel: 0.005,
        }),
        hull({                                                    // the shield on the roof that leads the air over the box
          up: [[-0.297, 0.242], [-0.27, 0.262], [-0.235, 0.281], [-0.2, 0.293], [-0.168, 0.298]], low: [[-0.297, 0.225], [-0.168, 0.225]],
          wide: [[-0.297, 0.074], [-0.27, 0.085], [-0.22, 0.095], [-0.168, 0.099]], edge: 0.014, soft: 0.004,
        }),
        box([0.094, 0.196, 0], [0.236, 0.11, 0.108], { edge: 0.006, color: CARGO }),
        box([0.05, 0.071, 0], [0.272, 0.0155, 0.052], { edge: 0.005, color: FRAME }),
        box([-0.247, 0.0785, 0], [0.07, 0.0385, 0.0715], { edge: 0.008, color: DARK }),
        disc([F, Y, 0.0865], [R, R, 0.0175], { edge: 0.006, twin: true, color: TYRE }),
        disc([B, Y, 0.0795], [R, R, 0.0265], { edge: 0.006, twin: true, color: TYRE }),
        rim(F, Y, 0.1032, 0.031, gaps(F, Y, 0.0125, 0.0255, 6, 0.5)),
        rim(B, Y, 0.1052, 0.031, gaps(B, Y, 0.0125, 0.0255, 6, 0.5)),
        // the tank, the guard along the side, the bumper behind
        { ...spin([[-0.05, 0], [-0.05, 0.017], [-0.046, 0.0195], [0.046, 0.0195], [0.05, 0.017], [0.05, 0]]), at: [-0.105, 0.0615, 0.082], twin: true, color: CHROME },
        box([0.055, 0.058, 0.1], [0.09, 0.0145, 0.0045], { edge: 0.004, twin: true, color: CARGO, skin: true }),
        box([0.055, 0.058, 0.096], [0.09, 0.0145, 0.0105], { edge: 0.004, twin: true, flow: true }),
        box([0.3245, 0.057, 0], [0.0065, 0.0085, 0.096], { edge: 0.004, color: FRAME }),
        box([0.3, 0.068, 0.04], [0.02, 0.006, 0.006], { edge: 0.004, twin: true, color: FRAME }),
        // the mirrors
        box([-0.302, 0.188, 0.1215], [0.0055, 0.022, 0.0075], { edge: 0.005, twin: true, color: DARK }),
        box([-0.299, 0.214, 0.112], [0.0042, 0.0042, 0.013], { edge: 0.0035, twin: true, color: DARK, skin: true }),
        box([-0.299, 0.163, 0.112], [0.0042, 0.0042, 0.013], { edge: 0.0035, twin: true, color: DARK, skin: true }),
      ],
      paint: [
        ...[[F, 0.1065], [B, 0.1085]].map(([x, z]) => cut([ring(x, Y, 0.0068, 12)], { z, deep: 0.004, twin: true, color: FRAME })),
        cut([ring(F, Y, R + 0.0125)], { z: 0.05, deep: 0.0515, twin: true, color: DARK }),
        // glass
        cut([[-0.0805, 0.155], [-0.0765, 0.222], [0.0765, 0.222], [0.0805, 0.155], [0, 0.151]], { from: "front", x: -0.315, deep: 0.03, color: GLASS }),
        cut([[-0.307, 0.16], [-0.3, 0.199], [-0.291, 0.22], [-0.232, 0.2225], [-0.232, 0.157]], { z: 0.1, deep: 0.012, twin: true, color: GLASS }),
        // the front: grille, lamps, plate, bumper
        ...[0.1355, 0.1235, 0.1115].map((y) => box([-0.33, y, 0], [0.012, 0.0036, 0.058], { color: DARK })),
        cut([[0.056, 0.0785], [0.056, 0.0925], [0.088, 0.0965], [0.112, 0.0945], [0.112, 0.0815]], { from: "front", x: -0.315, deep: 0.03, twin: true, color: LAMP }),
        box([-0.33, 0.057, 0], [0.012, 0.0072, 0.026], { color: "#ffffff" }),
        box([-0.33, 0.045, 0], [0.0235, 0.0235, 0.115], { color: FRAME }),
        cut([[[-0.311, 0.1155], [-0.311, 0.229], [-0.192, 0.231], [-0.192, 0.1155]]], { z: 0.1, deep: 0.012, line: 0.0011, twin: true, color: "#137354" }),
        box([-0.236, 0.1455, 0.105], [0.01, 0.0028, 0.012], { twin: true, color: DARK }),
        // the box: waves of air on its sides, the seams, the doors and the lamps behind
        cut([wave(-0.115, 0.3, 0.243, 0.021, 0.0072, 1.5)], { z: 0.106, deep: 0.01, twin: true, color: "#2f7de0" }),
        cut([wave(-0.115, 0.3, 0.205, 0.021, 0.0072, 1.5)], { z: 0.106, deep: 0.01, twin: true, color: "#22b8c9" }),
        cut([wave(-0.115, 0.3, 0.167, 0.021, 0.0072, 1.5)], { z: 0.106, deep: 0.01, twin: true, color: "#f0962e" }),
        cut([[[-0.133, 0.097], [-0.133, 0.295], [0.321, 0.295], [0.321, 0.097]]], { z: 0.106, deep: 0.008, line: 0.0013, twin: true, color: SEAM }),
        cut([[[0.002, 0.097], [0.002, 0.295], [0.0975, 0.295], [0.0975, 0.097]]], { from: "front", x: 0.33, deep: 0.008, line: 0.0013, twin: true, color: "#9aa3b0" }),
        ...[0.03, 0.068].map((z) => box([0.33, 0.196, z], [0.006, 0.085, 0.0024], { twin: true, color: "#9aa3b0" })),
        box([0.331, 0.057, 0.082], [0.012, 0.0065, 0.0125], { twin: true, color: RED }),
        box([0.33, 0.302, 0.095], [0.012, 0.005, 0.008], { twin: true, color: RED }),
      ],
    };
  }

  /* ---------------- the light plane ---------------- */
  function plane() {
    const WHITE = "#f2f4f8", STRIPE = "#d8343c", NAVY = "#24427c", GREY = "#525b69";
    const blade = (a) => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); return [[0.005, 0.0052], [0.02, 0.0068], [0.042, 0.0085], [0.062, 0.0074], [0.072, 0.0042], [0.072, -0.0042], [0.062, -0.0058], [0.042, -0.006], [0.02, -0.0052], [0.005, -0.0052]].map(([r, w]) => [r * c - w * s, r * s + w * c]); };
    const panes = [[[-0.106, 0.046], [-0.082, 0.0685], [-0.05, 0.0705], [-0.05, 0.046]], [[-0.043, 0.046], [-0.043, 0.0705], [0.001, 0.07], [0.012, 0.0465]], [[0.02, 0.0465], [0.0105, 0.069], [0.03, 0.0665], [0.05, 0.053], [0.046, 0.0465]]];
    return {
      color: WHITE, fine: 0.0055, pitch: 10, view: { yaw: -34, pitch: 24, zoom: 1.05 },
      engines: [{ k: "prop", at: [-0.2475, 0, 0], r: 0.074, hub: 0.2, way: -1 }],              // seen by the pilot it turns to the right
      parts: [
        hull({
          up: [[-0.236, 0.018], [-0.23, 0.0265], [-0.205, 0.033], [-0.16, 0.038], [-0.125, 0.0425], [-0.1, 0.0615], [-0.078, 0.0755], [-0.05, 0.0795], [0, 0.0795], [0.035, 0.0745], [0.07, 0.057], [0.105, 0.0445], [0.16, 0.036], [0.225, 0.029], [0.284, 0.024]],
          low: [[-0.236, -0.02], [-0.228, -0.031], [-0.2, -0.0395], [-0.14, -0.0435], [-0.04, -0.045], [0.03, -0.0425], [0.08, -0.031], [0.15, -0.0125], [0.22, 0.002], [0.284, 0.0095]],
          wide: [[-0.236, 0.024], [-0.226, 0.0315], [-0.19, 0.037], [-0.13, 0.0415], [-0.07, 0.0445], [0.01, 0.0445], [0.06, 0.0385], [0.12, 0.026], [0.2, 0.0135], [0.284, 0.0045]],
          edge: 0.02, keel: 0.026,
        }),
        // the wing on top: straight in the middle, narrower outside; the air sees one thick enough for the coarsest grid
        { k: "wing", at: [-0.028, 0.083, 0], size: [0.0585, 0.0115, 0.365], turn: [0, 0, -2], flow: true },
        { k: "wing", at: [-0.028, 0.083, 0], size: [0.0585, 0.0088, 0.205], turn: [0, 0, -2], soft: 0.006, skin: true },
        cut([[-0.0855, 0.2], [-0.074, 0.352], [-0.066, 0.3645], [-0.05, 0.3715], [-0.01, 0.3715], [0.006, 0.366], [0.0095, 0.352], [0.0285, 0.2]], { from: "top", y: 0.0835, deep: 0.0072, tip: -2, roll: -1, edge: 0.0068, soft: 0.004, twin: true, skin: true }),
        box([-0.036, 0.0215, 0.1225], [0.0085, 0.0042, 0.0965], { edge: 0.004, turn: [-33.5, 0, 0], twin: true, skin: true }),
        // the tail
        cut([[0.15, 0.03], [0.205, 0.045], [0.226, 0.068], [0.25, 0.112], [0.259, 0.118], [0.288, 0.118], [0.292, 0.112], [0.287, 0.02]], { z: 0, deep: 0.0052, edge: 0.005, soft: 0.006, skin: true }),
        cut([[0.21, 0.02], [0.25, 0.112], [0.29, 0.112], [0.287, 0.02]], { z: 0, deep: 0.0108, edge: 0.004, flow: true }),
        cut([[0.225, 0], [0.229, 0.095], [0.237, 0.116], [0.247, 0.1215], [0.273, 0.1215], [0.28, 0.114], [0.285, 0.02], [0.285, -0.02], [0.28, -0.114], [0.273, -0.1215], [0.247, -0.1215], [0.237, -0.116], [0.229, -0.095]], { from: "top", y: 0.0185, deep: 0.0052, edge: 0.005, soft: 0.004, skin: true }),
        box([0.256, 0.0185, 0], [0.029, 0.0108, 0.12], { edge: 0.008, flow: true }),
        // the propeller
        { ...spin([[-0.02, 0.0015], [-0.017, 0.007], [-0.01, 0.0115], [0, 0.0142], [0.012, 0.015], [0.012, 0]]), at: [-0.2495, 0, 0], color: STRIPE },
        cut([blade(62)], { from: "front", x: -0.2475, deep: 0.0042, edge: 0.004, color: GREY, skin: true, on: 0 }),
        cut([blade(242)], { from: "front", x: -0.2475, deep: 0.0042, edge: 0.004, color: GREY, skin: true, on: 0 }),
        // the wheels in their spats
        box([-0.004, -0.0655, 0.062], [0.008, 0.0042, 0.0345], { edge: 0.004, turn: [50, 0, 0], twin: true, skin: true }),
        ball([0.002, -0.0945, 0.086], [0.0385, 0.0175, 0.0118], { twin: true }),
        disc([-0.004, -0.1005, 0.086], [0.0205, 0.0205, 0.0075], { edge: 0.004, twin: true, color: TYRE }),
        box([-0.187, -0.0625, 0], [0.0055, 0.026, 0.0045], { edge: 0.004, turn: [0, 0, -10], skin: true }),
        ball([-0.184, -0.0925, 0], [0.031, 0.0155, 0.0105]),
        disc([-0.189, -0.099, 0], [0.0175, 0.0175, 0.0068], { edge: 0.004, color: TYRE }),
      ],
      paint: [
        cut([[-0.1185, -0.029], [-0.1235, 0], [-0.1185, 0.029], [-0.085, 0.0255], [-0.0825, 0], [-0.085, -0.0255]], { from: "top", y: 0.06, deep: 0.022, color: GLASS }),
        ...panes.map((l) => cut([l], { z: 0.04, deep: 0.0125, twin: true, color: GLASS })),
        cut([[[-0.11, -0.03], [-0.114, 0.03], [-0.1075, 0.0425], [-0.0465, 0.0425], [-0.0465, -0.022], [-0.052, -0.03]]], { z: 0.045, deep: 0.012, line: 0.001, twin: true, color: "#b9c1cd" }),
        // the air intakes and the exhaust side of the nose
        cut([[0.0085, -0.006], [0.0085, 0.0075], [0.013, 0.0115], [0.02, 0.0095], [0.0215, 0.001], [0.0175, -0.0055]], { from: "front", x: -0.236, deep: 0.006, twin: true, color: DARK }),
        // stripes: a red one with a dark blue one under it, then the fin and the tips
        cut([[-0.232, 0.0125], [-0.12, 0.011], [0.03, 0.0105], [0.15, 0.0185], [0.2225, 0.0265], [0.2225, 0.0155], [0.15, 0.0065], [0.03, -0.004], [-0.12, -0.0055], [-0.232, -0.005]], { z: 0.03, deep: 0.029, twin: true, color: STRIPE }),
        cut([[-0.23, -0.0085], [-0.12, -0.009], [0.03, -0.0075], [0.15, 0.003], [0.15, -0.0005], [0.03, -0.0145], [-0.12, -0.0165], [-0.226, -0.0155]], { z: 0.03, deep: 0.029, twin: true, color: NAVY }),
        cut([[0.216, 0.0725], [0.3, 0.0605], [0.3, 0.125], [0.216, 0.125]], { z: 0, deep: 0.02, color: STRIPE }),
        cut([[0.216, 0.0665], [0.3, 0.0545], [0.3, 0.0505], [0.216, 0.0625]], { z: 0, deep: 0.02, color: NAVY }),
        ball([-0.052, 0.09, 0.373], [0.011, 0.01, 0.0055], { color: "#ff4b3e" }),
        ball([-0.052, 0.09, -0.373], [0.011, 0.01, 0.0055], { color: "#35d07f" }),
        box([-0.04, 0.09, 0.355], [0.08, 0.03, 0.0225], { color: STRIPE, twin: true }),
        box([-0.04, 0.09, 0.3245], [0.08, 0.03, 0.0035], { color: NAVY, twin: true }),
        cut([[[0.0085, 0.05], [0.0085, 0.19], [0.05, 0.19], [0.05, 0.05]], [[0.001, 0.205], [-0.005, 0.32], [0.03, 0.32], [0.045, 0.205]]], { from: "top", y: 0.095, deep: 0.03, line: 0.001, twin: true, color: "#c4ccd8" }),
        ...[90 - 28, 270 - 28].map((a) => { const r = a * Math.PI / 180; return ball([-0.2475, 0.0705 * Math.sin(r), 0.0705 * Math.cos(r)], [0.01, 0.0085, 0.0085], { color: "#f4c430", on: 0 }); }),
        cut([[-0.05, -0.0985], [0.06, -0.0985], [0.06, -0.0935], [-0.05, -0.0915]], { z: 0.086, deep: 0.02, twin: true, color: STRIPE }),
      ],
    };
  }

  /* ---------------- the airliner ---------------- */
  function jet() {
    const WHITE = "#f4f6fa", BLUE = "#1f4fa8", SKY = "#25b4cf", WING = "#ccd3dd", STEEL = "#aeb7c4", E = [-0.068, -0.0475, 0.128];
    const inner = [[-0.102, 0.02], [-0.043, 0.13], [0.0635, 0.13], [0.07, 0.02]], outer = [[-0.047, 0.1225], [0.0855, 0.352], [0.098, 0.3635], [0.1165, 0.3635], [0.118, 0.352], [0.0635, 0.1225]];
    const root = { from: "top", y: -0.0175, roll: -6, tip: -2, twin: true }, tip = { from: "top", y: 0.0005, roll: -6, tip: -2, twin: true };
    const tail = [[0.302, 0.01], [0.3535, 0.133], [0.3595, 0.1395], [0.377, 0.1395], [0.38, 0.133], [0.3725, 0.01]], fin = [[0.235, 0.0375], [0.283, 0.0465], [0.3515, 0.1405], [0.359, 0.147], [0.388, 0.147], [0.391, 0.1405], [0.383, 0.028]];
    return {
      color: WHITE, fine: 0.0055, pitch: 12, view: { yaw: -34, pitch: 24, zoom: 1 },
      engines: [{ k: "jet", at: E, twin: true, r: 0.0285, in: 0.0262, out: 0.0215, front: E[0] - 0.0505, back: E[0] + 0.036 }],
      parts: [
        hull({
          up: [[-0.4, -0.0075], [-0.396, 0.0015], [-0.385, 0.011], [-0.37, 0.0185], [-0.352, 0.0285], [-0.333, 0.0365], [-0.305, 0.0415], [-0.26, 0.0425], [0.2, 0.0425], [0.3, 0.0405], [0.36, 0.0365], [0.4, 0.0305]],
          low: [[-0.4, -0.0135], [-0.396, -0.0205], [-0.383, -0.029], [-0.36, -0.0365], [-0.325, -0.0415], [-0.28, -0.0425], [0.14, -0.0425], [0.2, -0.0365], [0.27, -0.0165], [0.34, 0.0065], [0.4, 0.0225]],
          wide: [[-0.4, 0.0045], [-0.395, 0.0125], [-0.38, 0.0215], [-0.355, 0.031], [-0.32, 0.039], [-0.275, 0.0425], [0.18, 0.0425], [0.26, 0.036], [0.33, 0.0225], [0.4, 0.0045]],
          edge: 0.05,
        }),
        ball([-0.012, -0.034, 0], [0.118, 0.0175, 0.036], { soft: 0.02 }),
        // the air sees thicker wings, and two degrees steeper: steps of the coarsest grid take that much of the angle away
        cut([inner], { ...root, tip: -4, deep: 0.0115, edge: 0.008, flow: true }), cut([outer], { ...tip, tip: -4, deep: 0.0108, edge: 0.008, flow: true }),
        cut([inner], { ...root, deep: 0.0084, edge: 0.0078, soft: 0.012, color: WING, skin: true }),
        cut([outer], { ...tip, deep: 0.0056, edge: 0.0054, soft: 0.004, color: WING, skin: true }),
        cut([[0.089, 0.012], [0.112, 0.047], [0.119, 0.0535], [0.1295, 0.0535], [0.1305, 0.047], [0.1185, 0.012]], { z: 0.3635, deep: 0.0042, roll: 12, edge: 0.004, soft: 0.004, twin: true, color: BLUE, skin: true }),
        cut([tail], { from: "top", y: 0.0245, roll: -6, deep: 0.0108, edge: 0.007, twin: true, flow: true }),
        cut([tail], { from: "top", y: 0.0245, roll: -6, deep: 0.005, edge: 0.0048, soft: 0.005, twin: true, color: WING, skin: true }),
        cut([fin], { z: 0, deep: 0.0108, edge: 0.007, flow: true }),
        cut([fin], { z: 0, deep: 0.0058, edge: 0.0055, soft: 0.006, skin: true }),
        // the engines under the wing: a ring with the fan inside, the hot core behind
        { ...spin([[-0.0505, 0.0205], [-0.049, 0.0238], [-0.043, 0.0265], [-0.022, 0.0282], [0.008, 0.0272], [0.036, 0.0215], [0.036, 0], [-0.03, 0], [-0.03, 0.0165], [-0.044, 0.0168], [-0.049, 0.018]], { hollow: true }), at: [E[0], E[1], E[2]], twin: true, color: BLUE, skin: true },
        { ...spin([[-0.012, 0.0004], [-0.007, 0.004], [0.004, 0.0068], [0.004, 0]]), at: [E[0] - 0.0345, E[1], E[2]], twin: true, color: "#39414f", skin: true, on: 0 },
        { ...spin([[-0.004, 0], [-0.004, 0.0166], [0.004, 0.0166], [0.004, 0]]), at: [E[0] - 0.0315, E[1], E[2]], edge: 0.001, twin: true, color: "#242b37", skin: true, on: 0 },
        { ...spin([[-0.025, 0.0165], [0, 0.0142], [0.012, 0.0095], [0.027, 0.0005]]), at: [E[0] + 0.043, E[1], E[2]], twin: true, color: "#6d7684", skin: true },
        // for the air an engine is a barrel with flat ends: the front one swallows the air, the back one blows it out (`engines`)
        { ...spin([[-0.0505, 0], [-0.0505, 0.0272], [-0.02, 0.0282], [0.008, 0.0272], [0.036, 0.0215], [0.036, 0]]), at: [E[0], E[1], E[2]], twin: true, flow: true },
        cut([[-0.088, -0.03], [-0.052, -0.009], [0.012, -0.009], [-0.008, -0.03]], { z: E[2], deep: 0.0046, edge: 0.004, twin: true, color: WING }),
      ],
      paint: [
        cut([[-0.3725, 0.0165], [-0.3535, 0.0285], [-0.3375, 0.0325], [-0.3395, 0.021], [-0.3525, 0.0165]], { z: 0, deep: 0.05, color: DARK }),
        ...Array.from({ length: 28 }, (_, i) => box([-0.286 + 0.0186 * i, 0.0125, 0.04], [0.0036, 0.0056, 0.012], { twin: true, color: "#2a3a57" })),
        cut([[[-0.319, -0.012], [-0.319, 0.0225], [-0.3055, 0.0225], [-0.3055, -0.012]], [[0.2365, -0.006], [0.2365, 0.0245], [0.249, 0.0245], [0.249, -0.006]]], { z: 0.04, deep: 0.02, line: 0.0011, twin: true, color: "#93a0b3" }),
        // the engines: a white curl on the turning nose, a steel lip, the dark mouth
        cut([[...arc(E[2], E[1], 0.0048, 0, 200, 8), ...arc(E[2] - 0.0006, E[1], 0.0031, 200, 20, 7)]], { from: "front", x: E[0] - 0.0435, deep: 0.0055, twin: true, color: "#ffffff", on: 0 }),
        cut(gaps(E[2], E[1], 0.0068, 0.0157, 8, 0.5).map((l) => l.map(([z, y], i) => { const a = i > 4 ? 0.28 : 0, c = Math.cos(a), q = Math.sin(a); return [E[2] + (z - E[2]) * c - (y - E[1]) * q, E[1] + (z - E[2]) * q + (y - E[1]) * c]; })), { from: "front", x: E[0] - 0.0355, deep: 0.004, twin: true, color: STEEL, on: 0 }),       // the blades of the fan
        cut([ring(E[2], E[1], 0.0182, 18)], { from: "front", x: E[0] - 0.038, deep: 0.0135, twin: true, color: "#222a37" }),
        cut([ring(E[2], E[1], 0.03, 18)], { from: "front", x: E[0] - 0.048, deep: 0.0055, twin: true, color: STEEL }),
        // the tail: a wave of air in white on blue, a lighter band in front of it
        cut([wave(0.318, 0.379, 0.105, 0.0062, 0.0034, 1.1, 16), wave(0.302, 0.381, 0.086, 0.0068, 0.0036, 1.2, 16)], { z: 0, deep: 0.02, color: WHITE }),
        cut([[0.235, -0.05], [0.268, 0], [0.3, 0.045], [0.33, 0.09], [0.42, 0.2], [0.42, -0.05]], { z: 0, deep: 0.043, color: BLUE }),
        cut([[0.216, -0.05], [0.25, 0], [0.281, 0.045], [0.313, 0.09], [0.4, 0.2], [0.42, 0.2], [0.42, -0.05]], { z: 0, deep: 0.043, color: SKY }),
        ball([0.094, 0.022, 0.362], [0.0095, 0.007, 0.007], { color: "#ff4b3e" }),
        ball([0.094, 0.022, -0.362], [0.0095, 0.007, 0.007], { color: "#35d07f" }),
        // flaps, spoilers and ailerons
        cut([[[0.0375, 0.052], [0.0395, 0.13], [0.08, 0.13], [0.08, 0.052]], [[0.0395, 0.14], [0.0715, 0.235], [0.1, 0.235], [0.08, 0.14]], [[0.0755, 0.247], [0.1015, 0.33], [0.13, 0.33], [0.1, 0.247]]], { from: "top", y: 0, deep: 0.05, line: 0.001, twin: true, color: "#95a0b0" }),
      ],
    };
  }

  /* ---------------- the cow ---------------- */
  // A leg stands up, so it is drawn lying down and turned: [height, front, back, half of the width].
  function leg(x, z, line, more) {
    const h = hull({ up: line.map(([t, a]) => [t, -a]), low: line.map(([t, , b]) => [t, -b]), wide: line.map(([t, , , w]) => [t, w]), edge: 0.05, ...more });
    return { ...h, at: [x - h.at[1], h.at[0], z + h.at[2]], turn: [0, 0, 90] };
  }
  function cow() {
    const COAT = "#f3f1ec", PATCH = "#3b302a", PINK = "#eeb0a8", HOOF = "#4a3d35", HORN = "#d8c9a4";
    // a patch: a round one with its edge pushed in and out, three points for each number
    const blob = (x, y, a, b, r, z, deep) => cut([Array.from({ length: 3 * r.length }, (_, i) => {
      const w = 2 * Math.PI * i / (3 * r.length), k = Math.floor(i / 3), f = (1 - Math.cos(Math.PI * (i % 3) / 3)) / 2, s = r[k] * (1 - f) + r[(k + 1) % r.length] * f;
      return [x + a * s * Math.cos(w), y + b * s * Math.sin(w)];
    })], { z, deep, color: PATCH });
    return {
      color: COAT, floor: true, fine: 0.006,
      parts: [
        hull({
          up: [[-0.155, 0.295], [-0.14, 0.317], [-0.1, 0.326], [-0.04, 0.322], [0.03, 0.317], [0.1, 0.323], [0.16, 0.334], [0.196, 0.327], [0.22, 0.306], [0.232, 0.283], [0.2355, 0.265]],
          low: [[-0.155, 0.215], [-0.14, 0.178], [-0.1, 0.16], [-0.04, 0.15], [0.03, 0.141], [0.09, 0.146], [0.15, 0.166], [0.2, 0.2], [0.226, 0.228], [0.2355, 0.255]],
          wide: [[-0.155, 0.034], [-0.12, 0.058], [-0.06, 0.077], [0.02, 0.088], [0.1, 0.0875], [0.16, 0.079], [0.205, 0.058], [0.225, 0.037], [0.2355, 0.01]],
          edge: 0.1,
        }),
        ball([-0.112, 0.232, 0.042], [0.05, 0.078, 0.032], { soft: 0.03, twin: true }),
        ball([0.165, 0.232, 0.044], [0.056, 0.084, 0.036], { soft: 0.03, twin: true }),
        ball([0.158, 0.318, 0.036], [0.03, 0.016, 0.022], { soft: 0.03, twin: true }),
        // the neck, the head with its muzzle
        hull({
          up: [[-0.262, 0.373], [-0.23, 0.374], [-0.19, 0.353], [-0.15, 0.331], [-0.1, 0.32]],
          low: [[-0.262, 0.325], [-0.232, 0.298], [-0.2, 0.263], [-0.16, 0.213], [-0.1, 0.18]],
          wide: [[-0.262, 0.03], [-0.23, 0.033], [-0.19, 0.038], [-0.15, 0.048], [-0.1, 0.06]],
          edge: 0.06, soft: 0.03,
        }),
        hull({
          up: [[-0.347, 0.309], [-0.342, 0.318], [-0.325, 0.327], [-0.3, 0.343], [-0.272, 0.366], [-0.25, 0.379], [-0.232, 0.38], [-0.216, 0.366]],
          low: [[-0.347, 0.297], [-0.337, 0.286], [-0.318, 0.281], [-0.295, 0.287], [-0.262, 0.303], [-0.216, 0.335]],
          wide: [[-0.347, 0.019], [-0.337, 0.028], [-0.32, 0.031], [-0.3, 0.0275], [-0.283, 0.0305], [-0.262, 0.0395], [-0.24, 0.0385], [-0.216, 0.026]],
          edge: 0.03, soft: 0.02,
        }),
        ball([-0.226, 0.3585, 0.066], [0.0095, 0.0165, 0.034], { soft: 0.008, turn: [14, 14, 0], twin: true, color: PATCH }),
        { ...spin([[-0.034, 0.0095], [-0.01, 0.0088], [0.012, 0.0066], [0.028, 0.0036], [0.034, 0.0012]]), at: [-0.236, 0.398, 0.039], turn: [0, -34, 96], twin: true, soft: 0.006, color: HORN },
        // the legs: the air sees plain ones, thick enough for the coarsest grid
        box([-0.115, 0.095, 0.045], [0.022, 0.095, 0.021], { edge: 0.02, soft: 0.03, twin: true, flow: true }),
        box([0.165, 0.095, 0.047], [0.023, 0.095, 0.022], { edge: 0.02, soft: 0.03, twin: true, flow: true }),
        leg(-0.115, 0.045, [[0, -0.023, 0.016, 0.0175], [0.012, -0.0205, 0.0165, 0.017], [0.021, -0.016, 0.0145, 0.0145], [0.033, -0.0105, 0.012, 0.0115], [0.046, -0.0125, 0.016, 0.0138], [0.062, -0.0105, 0.0112, 0.0108], [0.09, -0.0108, 0.0112, 0.0108], [0.11, -0.017, 0.0125, 0.0148], [0.13, -0.0155, 0.014, 0.0158], [0.165, -0.022, 0.023, 0.021], [0.215, -0.034, 0.038, 0.026]], { soft: 0.02, twin: true, skin: true }),
        leg(0.165, 0.047, [[0, -0.022, 0.017, 0.0175], [0.012, -0.0195, 0.0175, 0.017], [0.021, -0.015, 0.0155, 0.0145], [0.033, -0.0095, 0.013, 0.0115], [0.046, -0.011, 0.0172, 0.0138], [0.062, -0.0085, 0.0135, 0.0108], [0.095, -0.0055, 0.0175, 0.0115], [0.118, -0.0085, 0.0305, 0.0145], [0.137, -0.0165, 0.0265, 0.0162], [0.17, -0.034, 0.0245, 0.024], [0.215, -0.048, 0.03, 0.032]], { soft: 0.02, twin: true, skin: true }),
        // the bell
        { ...spin([[-0.0165, 0.0135], [-0.0145, 0.0148], [-0.01, 0.0125], [0.002, 0.0105], [0.01, 0.0082], [0.0165, 0.0035]]), at: [-0.207, 0.247, 0], turn: [0, 0, 90], color: "#e9b93a", skin: true },
        // the udder and the tail as the air sees them; in the picture they dangle, see `loose` and loose3d.js
        ball([0.085, 0.146, 0], [0.052, 0.04, 0.046], { soft: 0.02, flow: true }),
        ball([0.232, 0.215, 0], [0.0105, 0.075, 0.0105], { soft: 0.012, turn: [0, 0, 8], flow: true }),
        ball([0.243, 0.135, 0], [0.017, 0.028, 0.017], { soft: 0.01, flow: true }),
      ],
      loose: [
        { k: "rope", at: [0.214, 0.296, 0], dir: [0.9, 0.35, 0], length: 0.185, points: 9, wide: [0.0125, 0.0075], tuft: [0.018, 0.3], stiff: 0.008, wind: 3.4, gust: 1.5, color: COAT, tip: "#40352f" },
        { k: "bag", at: [0.085, 0.146, 0], size: [0.052, 0.04, 0.046], color: PINK, tip: "#e08d88" },
        { k: "rope", at: [-0.322, 0.29, 0.016], dir: [-0.7, -0.25, 0.66], length: 0.112, points: 8, wide: [0.0165, 0.0145], flat: 0.24, thin: [-0.45, 0.6, 0.66], stiff: 0.03, wind: 4.6, gust: 1.7, color: "#e4607a", tip: "#ee7d92" },
        // from 60 km/h on she puts on a pilot's goggles. Everything here is counted from `at`, so it moves with the head in the clay workshop
        { k: "goggles", at: [-0.283, 0.352, 0], from: 60, eye: [0.0072, -0.0015, 0.0292], look: [-0.74, 0.34, 0.58], glass: 0.0205, strap: [[0.025, -0.012, 0.04], [0.041, -0.018, 0.041], [0.057, -0.022, 0.038], [0.073, -0.012, 0.039], [0.083, 0.002, 0.026], [0.086, 0.01, 0]] },
      ],
      paint: [
        // the eyes, from the glint down to the white; the nose
        ball([-0.2875, 0.3575, 0.0335], [0.0032, 0.0032, 0.007], { color: "#ffffff", twin: true }),
        ball([-0.2835, 0.353, 0.0345], [0.0098, 0.0104, 0.014], { color: "#1d1a18", twin: true }),
        ball([-0.283, 0.354, 0.0345], [0.0165, 0.0142, 0.014], { color: "#ffffff", twin: true }),
        ball([-0.342, 0.3125, 0.0125], [0.0075, 0.0048, 0.0052], { color: "#9c5552", twin: true }),
        cut([[-0.35, 0.2945], [-0.33, 0.2955], [-0.31, 0.3005]], { z: 0, deep: 0.05, line: 0.0011, color: "#b8716c" }),
        cut([[-0.36, 0.27], [-0.36, 0.33], [-0.326, 0.336], [-0.314, 0.318], [-0.309, 0.295], [-0.31, 0.27]], { z: 0, deep: 0.05, color: PINK }),
        ball([-0.2345, 0.357, 0.0665], [0.008, 0.0105, 0.0245], { turn: [14, 14, 0], color: "#d99a92", twin: true }),
        // the collar, the hooves, the patches
        cut([[-0.2235, 0.38], [-0.2115, 0.374], [-0.184, 0.24], [-0.198, 0.232]], { z: 0, deep: 0.0415, color: "#c8372d" }),
        box([-0.115, 0.004, 0.045], [0.04, 0.0145, 0.03], { color: HOOF, twin: true }),
        box([0.165, 0.004, 0.047], [0.04, 0.0145, 0.03], { color: HOOF, twin: true }),
        blob(0.045, 0.283, 0.07, 0.05, [1, 0.86, 1.08, 0.94, 0.8, 1.02, 1.12, 0.9, 0.98, 1.1, 0.88, 1.04], 0.07, 0.05),
        blob(0.168, 0.224, 0.044, 0.05, [1, 1.1, 0.9, 0.96, 1.12, 0.92, 1, 1.14, 0.86, 1.05], 0.07, 0.045),
        blob(-0.112, 0.222, 0.047, 0.042, [0.95, 1.12, 0.9, 1.04, 0.92, 1.1, 1, 0.86, 1.1, 0.94], 0.07, 0.045),
        blob(-0.045, 0.29, 0.07, 0.048, [1.05, 0.9, 1.1, 0.95, 1.08, 0.86, 1, 1.12, 0.9, 1, 0.94], -0.07, 0.05),
        blob(0.14, 0.262, 0.058, 0.055, [1, 0.9, 1.12, 1, 0.88, 1.06, 0.95, 1.12, 0.9, 1.05], -0.07, 0.05),
        blob(-0.135, 0.215, 0.036, 0.034, [1, 1.12, 0.92, 1.05, 0.9, 1.08, 0.95, 1.1], -0.07, 0.045),
        ball([-0.243, 0.362, 0.04], [0.034, 0.0235, 0.026], { color: PATCH, twin: true }),
      ],
    };
  }

  /* ---------------- the geese ---------------- */
  // A skein: the leader and pairs behind it, each a little to the side, as they fly in autumn. The birds are greylags, their
  // wings long and narrow: thick in front, where the bones are, and thin behind, where there are only feathers. A real one
  // spans about twice its length; here it is one and a half times, or five of them would not fit side by side.
  // What the air sees is plainer and its wings are thicker, because thin ones would fall between the cells.
  function skein(rows) {
    const COAT = "#8d8074", NECK = "#857869", WING = "#877b70", PALE = "#bdb6ab", QUILL = "#3d3630", WHITE = "#f1eee8", BEAK = "#f0862c", S = 0.78;
    const twice = (p) => [p, { ...p, at: [p.at[0], p.at[1], -p.at[2]], turn: [-p.turn[0], -p.turn[1], p.turn[2]] }];
    const small = (p) => ({ ...p, at: p.at.map((v) => v * S), size: p.size.map((v) => v * S), ...(p.edge ? { edge: p.edge * S } : {}), ...(p.soft ? { soft: p.soft * S } : {}) });       // the body was drawn larger
    const arm = { from: "top", y: 0.0125, roll: -9, tip: -3 }, hand = { from: "top", y: 0.0205, roll: -5, tip: -2 };
    const parts = [
      // for the air; its wings are steeper than the ones in the picture, because here a wing is less than four cells long
      ball([0.004, 0, 0], [0.054, 0.0195, 0.0195], { flow: true }),
      ball([-0.0585, 0.0055, 0], [0.035, 0.0092, 0.0092], { soft: 0.014, flow: true }),
      ball([-0.0915, 0.0095, 0], [0.0145, 0.0105, 0.0098], { soft: 0.006, flow: true }),
      box([0.058, 0.003, 0], [0.018, 0.0045, 0.014], { edge: 0.004, soft: 0.012, flow: true }),
      ...twice(box([-0.006, 0.013, 0.07], [0.0275, 0.0108, 0.057], { edge: 0.009, turn: [-7, -9, -18], flow: true })),
      // for the picture
      ...[
        hull({
          up: [[-0.062, 0.006], [-0.052, 0.0135], [-0.03, 0.02], [0, 0.0228], [0.03, 0.0195], [0.058, 0.0125], [0.084, 0.0075]],
          low: [[-0.062, -0.003], [-0.052, -0.0115], [-0.03, -0.02], [0, -0.0245], [0.03, -0.0195], [0.058, -0.008], [0.084, 0.001]],
          wide: [[-0.062, 0.005], [-0.05, 0.0135], [-0.025, 0.021], [0.005, 0.0235], [0.035, 0.019], [0.062, 0.0115], [0.084, 0.008]],
          edge: 0.03, color: COAT, skin: true,
        }),
        hull({
          up: [[-0.122, 0.0195], [-0.1, 0.0175], [-0.075, 0.0145], [-0.05, 0.0145], [-0.03, 0.017]],
          low: [[-0.122, 0.0065], [-0.1, 0.0035], [-0.075, -0.0015], [-0.05, -0.009], [-0.03, -0.016]],
          wide: [[-0.122, 0.0062], [-0.1, 0.0066], [-0.075, 0.0078], [-0.05, 0.0112], [-0.03, 0.016]],
          edge: 0.03, soft: 0.012, color: NECK, skin: true,
        }),
        ball([-0.1215, 0.0135, 0], [0.0145, 0.0105, 0.0092], { soft: 0.006, color: NECK, skin: true }),
        hull({ up: [[-0.153, 0.0095], [-0.147, 0.0125], [-0.138, 0.0155], [-0.128, 0.0185]], low: [[-0.153, 0.0065], [-0.128, 0.0065]], wide: [[-0.153, 0.0036], [-0.146, 0.005], [-0.128, 0.0066]], edge: 0.01, color: BEAK, skin: true }),
        cut([[0.066, -0.009], [0.066, 0.009], [0.098, 0.0195], [0.1035, 0.013], [0.1055, 0], [0.1035, -0.013], [0.098, -0.0195]], { from: "top", y: 0.005, deep: 0.0038, edge: 0.0036, soft: 0.008, color: WHITE, skin: true }),
        ...twice({ ...ball([0.064, -0.0068, 0.0064], [0.0155, 0.0042, 0.0042], { color: BEAK, skin: true }), turn: [0, 0, 8] }),
      ].map(small),
      // a wing: the arm with a real profile, the feathers behind it, and the hand with its spread quills
      ...twice({ k: "wing", at: [-0.0165, 0.0155, 0.04], size: [0.0185, 0.0052, 0.033], turn: [-9, -8, -5], soft: 0.007, color: WING, skin: true }),
      ...twice(cut([[-0.03, 0.006], [-0.0355, 0.03], [-0.038, 0.055], [-0.036, 0.072], [0.0105, 0.072], [0.0145, 0.05], [0.021, 0.028], [0.026, 0.006]], { ...arm, deep: 0.0028, edge: 0.0027, soft: 0.008, color: WING, skin: true })),
      ...twice(cut([[-0.0365, 0.062], [-0.034, 0.081], [-0.0265, 0.1], [-0.0145, 0.119], [0.0015, 0.1365], [0.0125, 0.1455], [0.014, 0.1405], [0.0105, 0.1335], [0.02, 0.137], [0.021, 0.1315], [0.0155, 0.1235], [0.0235, 0.1255], [0.0235, 0.12], [0.0165, 0.1115], [0.023, 0.112], [0.0215, 0.1065], [0.0145, 0.099], [0.0125, 0.08], [0.011, 0.062]], { ...hand, deep: 0.0026, edge: 0.0025, soft: 0.009, color: WING, skin: true })),
    ];
    const paint = [
      ...[
        ...twice({ ...ball([-0.1265, 0.0172, 0.0085], [0.0028, 0.0028, 0.004], { color: "#1d1a18" }), turn: [0, 0, 0] }),
        ...twice({ ...ball([-0.1265, 0.0172, 0.0085], [0.0042, 0.0042, 0.004], { color: BEAK }), turn: [0, 0, 0] }),
      ].map(small),
      // dark quills behind and at the tips, a thin white line, the pale front of the wing
      ...twice(cut([[0.0005, 0.017], [-0.0035, 0.05], [-0.0045, 0.075], [-0.009, 0.098], [-0.017, 0.114], [-0.03, 0.15], [0.05, 0.15], [0.05, 0.017]], { from: "top", y: 0.02, deep: 0.03, color: QUILL })),
      ...twice(cut([[-0.0017, 0.015], [-0.0057, 0.05], [-0.0067, 0.076], [-0.0112, 0.098], [-0.0193, 0.113], [-0.0325, 0.15], [0.05, 0.15], [0.05, 0.015]], { from: "top", y: 0.02, deep: 0.03, color: "#e4dfd6" })),
      ...twice(cut([[-0.05, 0.016], [-0.05, 0.106], [-0.019, 0.106], [-0.0215, 0.082], [-0.0235, 0.05], [-0.0195, 0.016]], { from: "top", y: 0.02, deep: 0.03, color: PALE })),
      small(ball([0.056, -0.012, 0], [0.036, 0.0125, 0.026], { color: WHITE })),
      small(box([0.0935, 0.005, 0], [0.0045, 0.012, 0.026], { color: "#6d6156" })),
    ];
    const all = (list) => rows.flatMap(([x, off]) => (off ? [off, -off] : [0]).map((z) => [x, z])).flatMap(([x, z], bird) => list.map((p) => ({ ...p, bird, at: [p.at[0] + x, p.at[1], p.at[2] + z] })));
    return { color: COAT, fine: 0.0035, parts: all(parts), paint: all(paint), flock: true, apart: rows.flatMap(([x, off]) => (off ? [[x, off], [x, -off]] : [[x, 0]])) };
  }

  const SHAPES = {
    ball: { color: "#e8edf5", parts: [{ k: "ball", at: [0, 0, 0], size: [0.13, 0.13, 0.13] }] },
    cube: { color: "#e8edf5", parts: [{ k: "box", at: [0, 0, 0], size: [0.11, 0.11, 0.11], edge: 0.006 }] },
    wing: { color: "#e8edf5", pitch: 10, parts: [{ k: "wing", at: [0, 0, 0], size: [0.23, 0.04, 0.33] }] },
    car: car(),
    racer: racer(),
    truck: truck(),
    plane: plane(),
    jet: jet(),
    cow: cow(),
    geese: { ...skein([[-0.265, 0], [-0.045, 0.153], [0.175, 0.293]]), arrow: 0.12, view: { yaw: -34, pitch: 42, zoom: 1.35, to: [0.75, 0.47, 0.5] } },   // view: from above, or the birds hide behind each other
  };
  const api = { SHAPES, cut, hull, spin, box, ball, disc, plate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelShapes = api;
})(typeof window !== "undefined" ? window : this);
