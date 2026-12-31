/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel: real sizes and speeds, one table for 2D and 3D
   (no DOM, no drawing).

   The solver knows only its own units. What they mean is a matter
   of agreement: the same picture is a model in a tunnel 10 cm high
   with a wind of up to 1 m/s, or a real car on a real road. Both
   agreements live here:

     { top, h }   top: the wind, in m/s, at the end of the slider
                  h:   the height of the tunnel in metres

   What does change with the size is the air: its viscosity comes
   out in these units too, and for a real car it is thousands of
   times that of real air. The page says so (note() in app.js).

   Where the sizes, speeds and drag coefficients come from:
   docs/analizy/2026-12-31-skala-i-ruch.md
   Runs in the page and in Node (tools/verify-3d.js).
   ============================================================ */
"use strict";

(function (root) {
  const U0 = 0.09;                                            // the wind at the end of the slider, in cells a step
  const AIR_NU = 15;                                          // mm²/s, air at 20 °C
  const MODEL = { top: 1, h: 0.1 };                           // a small tunnel, 10 cm high

  // long: the real length in metres (for the plate its height); len: the same length in the tunnel, in its heights (3D) or, where
  // `flat` says so, in the cells of sim.js; top: km/h at the end of the slider, a speed at which such a thing really moves;
  // cd: the drag coefficient measured in real air, where it is well known; say: which measures are worth saying.
  const THINGS = {
    ball: { long: 0.22, len: 0.26, top: 110, cd: [0.2, 0.5], say: ["dia"] },
    cube: { long: 1, len: 0.22, top: 100, cd: [1.05, 1.05], say: ["side"] },
    wing: { long: 1.6, len: 0.46, top: 200, say: ["chord"] },
    car: { long: 4.6, len: 0.66, wide: 0.279, tall: 0.22, top: 130, cd: [0.25, 0.35], say: ["long", "wide", "tall"] },
    racer: { long: 5.6, len: 0.801, wide: 0.29, tall: 0.216, top: 300, cd: [0.7, 1.1], say: ["long", "wide"] },
    truck: { long: 8, len: 0.661, wide: 0.257, tall: 0.306, top: 90, cd: [0.6, 1], say: ["long", "tall"] },
    geese: { long: 0.85, len: 0.189, top: 75, say: ["each"] },
    plane: { long: 8.3, len: 0.555, wide: 0.742, tall: 0.238, top: 140, say: ["long", "span"] },
    jet: { long: 39.5, len: 0.799, wide: 0.741, tall: 0.222, top: 290, say: ["long", "span"] },
    cow: { long: 2.4, len: 0.582, wide: 0.194, tall: 0.423, top: 100, say: ["long", "tall"] },
    circle: { flat: true, long: 0.22, top: 110, cd: [0.3, 1.2], say: ["dia"] },
    airfoil: { flat: true, long: 1.6, top: 200, say: ["chord"] },
    square: { flat: true, long: 1, top: 100, cd: [1.9, 2.1], say: ["tall"] },
    ellipse: { flat: true, long: 2, top: 100, say: ["long"] },
  };
  const OWN = { top: 100, h: 5 };                             // a shape of one's own, until its maker says how long it is
  const MOST = 100, LEAST = 0.05;                             // how long such a shape may be, in metres

  // The scale of a ready shape. cells and rows: of a flat one, its length and the height of its tunnel in cells.
  function of(name, cells, rows) {
    const o = THINGS[name];
    if (!o || (o.flat && !cells)) return null;
    return { top: o.top / 3.6, h: o.flat ? o.long / cells * rows : o.long / o.len, cd: o.cd || null };
  }
  // Its measures in metres, in the order in which they are said: [["long", 4.6], ["wide", 1.94], ...]
  function sizes(name) {
    const o = THINGS[name], k = o.long / (o.len || 1), of = { wide: o.wide * k, span: o.wide * k, tall: o.flat ? o.long : o.tall * k };
    return o.say.map((w) => [w, of[w] || o.long]);
  }
  // From the units of the solver. nu: the viscosity, counted with the length mm (a cell in 2D, the height of the tunnel in 3D).
  const speed = (u0, s) => u0 / U0 * s.top;                   // m/s
  const viscosity = (nu, s, mm) => nu / U0 * s.top * mm * 1000;       // mm²/s
  const back = { speed: (v, s) => v / s.top * U0, viscosity: (v, s, mm) => v * U0 / s.top / mm / 1000 };

  // One unit for all measures of a thing: metres, centimetres or millimetres, and how many digits of it say something.
  function unit(m) {
    const [name, k] = m >= 0.995 ? ["m", 1] : m >= 0.0995 ? ["cm", 100] : ["mm", 1000], v = m * k;
    return { name, k, digits: name === "m" ? 1 : name === "cm" ? (v < 9.95 ? 1 : 0) : v < 9.95 ? 1 : 0 };
  }

  const api = { THINGS, MODEL, OWN, U0, AIR_NU, MOST, LEAST, of, sizes, speed, viscosity, back, unit };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelScale = api;
})(typeof window !== "undefined" ? window : this);
