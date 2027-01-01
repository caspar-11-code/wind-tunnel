/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel: the lessons of the course, without their texts
   (those are in lessons.js) and without the page (academy.js).

   A lesson: its scene in the tunnel, its controls, what has to
   be done, and a sample solution. tools/verify-course.js plays
   every one of them on the grid of a computer and of a phone:
   nothing may be done at the start, the solution must do it.
   ============================================================ */
"use strict";

(function (root) {
  const { onWing } = root.WindTunnelLab || require("./lab.js");
  const NU = 15e-6, AIR = 1.2;                                // real air at 20 °C: m²/s and kg/m³
  const nuOf = (v) => 0.012 + (v / 100) * 0.14;               // as on the slider of the sandbox
  const disc = (d, o) => ["disc", { d, cx: 0.66, ...o }], shape = (name, aoa = 0) => ["preset", { shape: name, aoa }];
  const THIN = 0.0015;                                        // air so thin that the force follows the square of the wind
  const one = (body, wind, nu, pace) => ({ tunnels: [{ body, wind, nu }], pace });
  const two = (a, b, o) => ({ tunnels: [a, b], ...o });
  const near = (x, to, by) => Math.abs(x - to) <= by + 1e-9;
  const shown = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;       // as the page writes it: what reads "60%" has to count as 60%

  // A car on the road: what the air costs. v in km/h; a car with Cd 0.3 and a front of 2.2 m².
  const CAR = { cd: 0.3, area: 2.2 };
  function carCost(kmh) { const v = kmh / 3.6, force = 0.5 * AIR * v * v * CAR.cd * CAR.area; return { force, power: force * v, per100: force * 1e5 / 3.6e6 }; }
  const WIRE = 0.005;                                         // the wire of lesson 4.2: 5 mm
  const wing = (a, o) => ["wing", { a, ...o }], TALL = 1640;  // the air of chapters 5 and 6: for a wing of 0.6 of the height it is Re 1000, whatever its angle
  const fly = (a, o) => ({ body: wing(a, o), wind: 0.06, tall: TALL });
  const ld = (g) => g.lift / g.whole;
  // the plane of lesson 6.5: kg, m², and the largest lift coefficient with flaps and without
  const PLANE = { mass: 1100, area: 16, flaps: 1.6, clean: 1.2 }, needs = (kmh) => 2 * PLANE.mass * 9.81 / (AIR * PLANE.area * (kmh / 3.6) ** 2);
  const PLATE = 0.12;                                         // the plate of lesson 3.4 in heights of the tunnel; it stands for one metre

  /* knobs: what can be changed: { from, to, step, v: at the start, say: how to write it }.
     shapes: ready shapes to choose from; draw: a pencil; probe: { x, y, lock }, lock = where it may go: "x" up and down only, "xy" nowhere.
     look: the colour of the picture; wind: the real wind in m/s that the numbers in brackets stand for.
     guess: how many answers, and the right one. parts: what has to be done, in any order:
       see: hold a condition for a moment; num: type a number { v, by, unit, traps: [[wrong, hint], ...] }.
       now: which number to show beside the condition; keep: what to remember for the words after the task, and told: how to say it.
     live: numbers shown beside the controls (a fourth word: not while the task is being done). solve: for the test only. */
  const LESSONS = [
    /* ---------- 1. Air in motion ---------- */
    { id: "1.1", look: "speed", wind: 10, guess: [3, 1], probe: { x: 0.2, y: 0.8 }, show: ["v"], most: "v",
      scene: () => one(disc(0.24), 0.07, 0.02),
      parts: [{ see: (b) => shown(b.spot.v) >= 1.3, now: "v" }, { see: (b) => !b.spot.solid && shown(b.spot.v) <= 0.2, now: "v" }],
      solve: [(b) => b.look(0.35, 0.72), (b) => b.look(0.43, 0.5)] },
    { id: "1.2", look: "speed", guess: [3, 2], gate: true,
      knobs: { wind: { from: 1, to: 15, step: 0.5, v: 5, say: "ms" }, area: { from: 0.5, to: 3, step: 0.5, v: 2, say: "m2" } },
      scene: (v) => one(null, v.wind / 15 * 0.09, 0.02),
      live: (b) => [["volume", b.v.wind * b.v.area, "m3s"], ["mass", b.v.wind * b.v.area * AIR, "kgs", "not in the task"]],
      parts: [{ num: { v: 14.4, by: 0.5, unit: "kg/s", traps: [[12, "t1"], [1.8, "t2"], [9.6, "t3"]] } }], solve: [14.4] },
    { id: "1.3", look: "speed", wind: 5, guess: [3, 0], probe: { x: 0.425, y: 0.5, lock: "xy" }, show: ["v"],
      knobs: { gap: { from: 35, to: 100, step: 1, v: 85, say: "pct" } },
      scene: (v) => one(["channel", { gap: v.gap / 100 }], 0.05, 0.03),
      parts: [{ see: (b) => b.ready() && near(shown(b.spot.v), 1.8, 0.06), now: "v" }], solve: [(b) => b.set("gap", 60)] },
    { id: "1.4", look: "pressure", wind: 100 / 3.6, guess: [3, 0], probe: { x: 0.2, y: 0.8 }, show: ["p"], most: "p",
      scene: () => one(disc(0.24), 0.09, 0.014),
      parts: [{ see: (b) => shown(b.spot.p) >= 0.9, now: "p" }], solve: [(b) => b.look(0.262, 0.5)] },
    { id: "1.5", look: "pressure", wind: 100 / 3.6, guess: [3, 1], probe: { x: 0.15, y: 0.5 }, show: ["v", "p", "sum"],
      scene: () => ({ tunnels: [{ body: disc(0.24), wind: 0.08, re: 45 }] }),
      parts: [{ see: (b) => shown(b.spot.v) >= 1.25 && near(shown(b.spot.sum), 1, 0.1), now: "both" }, { see: (b) => !b.spot.solid && shown(b.spot.v) <= 0.75 && near(shown(b.spot.sum), 1, 0.1), now: "both" }, { see: (b) => !b.spot.solid && shown(b.spot.sum) <= 0.5, now: "sum" }],
      solve: [(b) => b.look(0.28, 0.26), (b) => b.look(0.25, 0.5), (b) => b.look(0.43, 0.5)] },

    /* ---------- 2. Viscosity and the Reynolds number ---------- */
    { id: "2.1", look: "speed", guess: [3, 0], probe: { x: 0.5, y: 0.75, lock: "x" }, show: ["v"], comb: { x: 0.5, y: 0.51 },
      knobs: { visc: { from: 0, to: 100, step: 1, v: 50, say: "visc" } },
      scene: (v) => one(["plate", {}], 0.07, nuOf(v.visc)),
      // how far from the wall the air has half of the speed of the wind; thick above 80, thin below 15
      parts: [{ see: (b) => b.v.visc >= 80 && b.ready() && near(shown(b.spot.v), 0.5, 0.05) && b.spot.y > 0.51, now: "half", keep: (b) => b.spot.y - 0.51 },
        { see: (b) => b.v.visc <= 15 && b.ready() && near(shown(b.spot.v), 0.5, 0.05) && b.spot.y > 0.51, now: "half", keep: (b) => b.spot.y - 0.51 }],
      solve: [(b) => { b.set("visc", 100); return halfway; }, (b) => { b.set("visc", 0); return halfway; }] },
    { id: "2.2", look: "curl", guess: [3, 0],
      knobs: { wind: { from: 20, to: 100, step: 1, v: 45, say: "wind" }, visc: { from: 0, to: 100, step: 1, v: 70, say: "visc" } },
      scene: (v) => one(shape("circle"), 0.03 + (v.wind - 20) / 80 * 0.06, nuOf(v.visc)),
      live: (b) => [["re", b.re(), "int"]],
      parts: [{ see: (b) => shown(b.re(), 0) >= 70, now: "re" }, { num: { v: 4.6 * (100 / 3.6) / NU / 1e6, by: 0.5, unit: "mln", traps: [[30.7, "t1"], [127.8, "t2"], [8518518, "t3"]] } }],
      solve: [(b) => { b.set("wind", 100); b.set("visc", 5); }, 8.5] },
    { id: "2.3", look: "curl", guess: [3, 0],
      knobs: { times: { from: 50, to: 200, step: 5, v: 100, say: "times" }, visc: { from: 60, to: 150, step: 5, v: 100, say: "times" } },
      // both tunnels in the same wind and the same air at first; the small one is half as large, with its cylinder
      scene: (v) => two({ body: disc(0.25), wind: 0.045, re: 70 }, { body: disc(0.25), wind: 0.045 * v.times / 100, nu: (all) => all[0].nu * v.visc / 100, half: true }, { light: false }),
      re: (v) => [70, 35 * v.times / v.visc],
      parts: [{ see: (b) => near(b.v.times / b.v.visc, 2, 0.1) && b.gauge().swing.count > 300 && b.gauge().swing.size() > 0.5, now: "res" }],
      solve: [(b) => b.set("times", 200)] },
    { id: "2.4", look: "curl", guess: [3, 1], chart: { x: "re", y: "swing", max: 90, ticks: [0, 20, 40, 60, 80], least: 0.5 },
      knobs: { re: { from: 20, to: 90, step: 1, v: 30, say: "int" } },
      scene: (v) => ({ tunnels: [{ body: disc(0.11), wind: 0.09, re: v.re }], light: true }),
      measure: { steps: 11000, clean: true, take: (b) => [b.v.re, b.gauge().swing.size(0.35)] },
      // a calm wake and a swinging one, not more than ten apart
      parts: [{ see: (b) => bracket(b.points) !== null, now: "points" }], calm: 0.1, swings: 0.2,
      solve: [(b) => [42, 50]] },

    /* ---------- 3. Drag ---------- */
    { id: "3.1", look: "speed", guess: [3, 2], shapes: ["square", "circle", "ellipse", "airfoil"], v: { shape: "square" }, tags: ["plate", "yours"],
      scene: (v) => two({ body: shape("square"), wind: 0.06, nu: THIN }, { body: shape(v.shape), wind: 0.06, nu: THIN }),
      parts: [{ see: (b) => b.ready() && shown(b.ratio()) <= 0.25, now: "ratio" }], solve: [(b) => b.set("shape", "ellipse")] },
    { id: "3.2", look: "speed", guess: [3, 1], shapes: ["circle", "ellipse", "airfoil", "strip"], v: { shape: "circle" }, split: true,
      scene: (v) => one(v.shape === "strip" ? ["plate", { from: 0.4, long: 0.8, thick: 0.03 }] : shape(v.shape), 0.0675, 0.02),
      parts: [{ see: (b) => b.ready() && shown(b.gauge().rub / b.gauge().whole) >= 0.65, now: "rub" }], solve: [(b) => b.set("shape", "airfoil")] },
    { id: "3.3", look: "speed", guess: [3, 2], tags: ["edge", "yours"], knobs: { angle: { from: 0, to: 90, step: 5, v: 0, say: "deg" } },
      scene: (v) => two({ body: shape("square", 90), wind: 0.06, nu: THIN }, { body: shape("square", 90 - v.angle), wind: 0.06, nu: THIN }),
      parts: [{ see: (b) => b.ready() && shown(b.ratio(), 1) >= 8, now: "times" }], solve: [(b) => b.set("angle", 80)] },
    { id: "3.4", look: "speed", guess: [3, 1], chart: { x: "kmh", y: "newton", max: 100, ticks: [0, 30, 60, 90], law: "square" },
      knobs: { kmh: { from: 30, to: 90, step: 5, v: 30, say: "kmh" } },
      // the same flow at the same pace of the grid; only the air gets thinner, and the film runs faster
      scene: (v) => ({ ...one(["box", { cx: 0.6, w: 0.045, h: PLATE }], 0.06, 0.0004 * 90 / v.kmh, v.kmh / 60), light: true }),
      measure: { steps: 6500, skip: 1500, take: (b, mean) => [b.v.kmh, 0.5 * AIR * (b.v.kmh / 3.6) ** 2 * mean.whole] },
      parts: [{ see: (b) => b.points.length >= 3 && doubled(b.points) !== null, now: "points" }, { num: { v: 4, by: 0.6, unit: "×", traps: [[2, "t1"], [8, "t2"]] } }],
      solve: [() => [30, 60, 90], 4] },
    { id: "3.5", look: "speed", guess: [3, 2], knobs: { kmh: { from: 50, to: 160, step: 5, v: 100, say: "kmh" } },
      scene: (v) => one(["car", {}], 0.06, 0.003, v.kmh / 100),
      live: (b) => { const c = carCost(b.v.kmh); return [["push", c.force, "N"], ["power", c.power / 1000, "kW"], ["per100", c.per100, "kWh"]]; },
      parts: [{ num: { v: 40, by: 3, unit: "%", traps: [[18, "t1"], [65, "t2"], [140, "t3"]] } }], solve: [40] },
    { id: "3.6", look: "speed", guess: [3, 1], draw: true, tags: ["box", "yours"], best: true,
      scene: () => two({ body: ["box", { cx: 0.66, w: 0.16, h: 0.26 }], wind: 0.06, nu: THIN }, { body: ["box", { cx: 0.66, w: 0.16, h: 0.26 }], wind: 0.06, nu: THIN, own: true }),
      parts: [{ see: (b) => b.drawn(b.main) > 20 && b.ready() && shown(b.ratio()) <= 0.6, now: "ratio" }],
      solve: [(b) => house(b, 0.12, 0.4)] },

    /* ---------- 4. The wake and its rhythm ---------- */
    { id: "4.1", look: "curl", guess: [3, 1], probe: { x: 0.62, y: 0.8 }, show: ["spin"],
      knobs: { wind: { from: 30, to: 100, step: 5, v: 45, say: "share" }, size: { from: 6, to: 16, step: 1, v: 8, say: "size" } },
      scene: (v) => one(disc(v.size / 100, { cx: 0.5 }), 0.09 * v.wind / 100, (all) => 8e-5 * all[0].ny),
      live: (b) => [["swing", b.gauge().swing.size(), "pct"], ["re", b.re(), "int"]],
      // the whole time one vortex after another passes the probe, and all of them turn the same way
      parts: [{ see: (b) => b.ready() && shown(b.gauge().swing.size()) >= 1, now: "swing" }, { see: (b) => b.turns(150, 3) === -1, now: "spin" }, { see: (b) => b.turns(150, 3) === 1, now: "spin" }],
      solve: [(b) => { b.set("wind", 100); b.set("size", 14); }, (b) => b.look(0.42, 0.63), (b) => b.look(0.42, 0.37)] },
    { id: "4.2", look: "curl", guess: [3, 0], chart: { x: "ms", y: "hz", max: 1.75, ticks: [0, 0.5, 1, 1.5], law: "line" }, tone: true,
      knobs: { ms: { from: 0.5, to: 1.5, step: 0.25, v: 0.5, say: "ms" } },
      // the real wire in real air, in slow motion
      scene: (v) => ({ tunnels: [{ body: disc(0.11, { cx: 0.5 }), wind: 0.08, tall: v.ms * WIRE / NU / 0.11 }], light: true }),
      live: (b) => [["hz", tone(b), "hz"]],
      measure: { steps: 7000, clean: true, take: (b) => [b.v.ms, tone(b)] },
      parts: [{ see: (b) => b.points.length >= 3 && doubled(b.points) !== null, now: "points", keep: (b) => pairOf(b.points) }, { num: { v: 400, by: 25, unit: "Hz", traps: [[0.4, "t1"], [800, "t2"], [2, "t3"]] } }],
      told: ([p], f) => p && { f1: f.num(p[0], 0), f2: f.num(p[1], 0) },
      solve: [() => [0.5, 1, 1.5], 400] },
    { id: "4.3", look: "curl", guess: [3, 1], draw: true, signs: ["tag_bare", "tag_fin"],
      scene: () => two({ body: disc(0.14, { cx: 0.5 }), wind: 0.08, tall: 1100 }, { body: disc(0.14, { cx: 0.5 }), wind: 0.08, tall: 1100, own: true }),
      live: (b) => [["calm", b.ready() ? calmer(b) : NaN, "pct"]],
      parts: [{ see: (b) => b.drawn(b.main) > 20 && b.ready() && shown(calmer(b)) <= 0.15, now: "calm", keep: calmer }],
      told: ([x], f) => ({ x: f.pct(x || 0) }),
      solve: [(b) => fin(b, 0.57, 0.75)] },
    { id: "4.4", look: "curl", guess: [3, 2], knobs: { kmh: { from: 20, to: 80, step: 2, v: 30, say: "kmh" } },
      // the deck in the proportions of the real one: 12 m wide, girders of 2.4 m, its own swing five seconds long
      scene: (v) => ({ tunnels: [{ body: ["deck", {}], wind: 0.06, tall: 2460, spring: { kmh: v.kmh } }], light: true, swift: true }),
      live: (b) => { const s = b.main.lab.spring; return [["twist", s.swing, "deg"], ["rate", s.rate, "hz1"]]; },
      parts: [{ num: { v: 0.87, by: 0.07, unit: "Hz", traps: [[3.1, "t1"], [0.17, "t2"], [7.9, "t3"]] } }, { see: (b) => b.main.lab.spring.swing >= 20, now: "twist", keep: (b) => b.v.kmh }],
      told: ([, v]) => ({ v }),
      solve: [0.87, (b) => b.set("kmh", 68)] },
    { id: "4.5", look: "speed", guess: [3, 1], signs: ["tag_lone", "tag_behind"],
      knobs: { gap: { from: 0.5, to: 7, step: 0.5, v: 6.5, say: "sizes" }, side: { from: 0, to: 1.5, step: 0.1, v: 0.8, say: "sizes" } },
      scene: (v) => two({ body: disc(0.14, { cx: 0.4 }), wind: 0.06, tall: 1406 }, { body: ["pair", { gap: v.gap, side: v.side }], wind: 0.06, tall: 1406 }, { anew: true, need: 800 }),
      live: (b) => [["rear", b.ready() ? b.ratio() : NaN, "pct"], ["front", b.ready() ? b.pull(1, "front") / b.pull(0) : NaN, "pct"]],
      parts: [{ see: (b) => b.ready() && shown(b.ratio()) <= 0.5, now: "rear", keep: (b) => [b.ratio(), b.pull(1, "front") / b.pull(0)] }, { num: { v: 146, by: 2, unit: "W", traps: [[54, "t1"], [173, "t2"], [74, "t3"]] } }],
      told: ([x], f) => x && { x: f.pct(x[0]), y: f.pct(x[1]) },
      solve: [(b) => { b.set("side", 0); b.set("gap", 2); }, 146] },
    { id: "4.6", look: "curl", guess: [3, 0], draw: true, best: "up",
      scene: () => ({ tunnels: [{ body: null, wind: 0.07, tall: 3500, own: true }] }),
      live: (b) => [["swing", b.ready() ? b.gauge().swing.size() : NaN, "pct"]], record: (b) => b.gauge().swing.size(),
      parts: [{ see: (b) => b.drawn(b.main) > 20 && b.ready() && shown(b.gauge().swing.size()) >= 2, now: "swing", keep: (b) => b.gauge().swing.size() }],
      told: ([x], f) => ({ x: f.pct(x || 0) }),
      solve: [(b) => wall(b, 0.5, 0.05, 0.26)] },

    /* ---------- 5. Where lift comes from ---------- */
    { id: "5.1", look: "speed", wind: 100 / 3.6, guess: [3, 0], probe: { x: 0.7, y: 0.5 }, show: ["way"], pull: "lift",
      knobs: { angle: { from: -10, to: 20, step: 1, v: 0, say: "deg" } },
      scene: (v) => ({ tunnels: [fly(v.angle)] }),
      live: (b) => [["lift", b.ready() ? load(b) : NaN, "load"]],
      parts: [{ see: (b) => b.ready() && shown(load(b), -1) >= 320, now: "lift", keep: load }, { see: (b) => b.spot.x > 0.43 && b.spot.n > 20 && b.spot.vx > 0.5 && shown(way(b.spot), 0) <= -5, now: "way" }],
      told: ([x], f) => x && { x: f.num(shown(x, -1), 0), a: f.num(x / 9.81, 0) },
      solve: [(b) => b.set("angle", 12), (b) => b.look(0.5, 0.36)] },
    { id: "5.2", look: "pressure", wind: 100 / 3.6, guess: [3, 1], probe: { x: 0.2, y: 0.8 }, show: ["p"], most: "p", pull: "lift",
      scene: () => ({ tunnels: [fly(12)] }),
      parts: [{ see: (b) => b.ready() && above(b) === 1 && shown(b.spot.p) <= -0.7, now: "p" }, { see: (b) => b.ready() && above(b) === -1 && shown(b.spot.p) >= 0.4, now: "p" }, { num: { v: 9600, by: 50, unit: "N", traps: [[3200, "t1"], [6400, "t2"], [600, "t3"]] } }],
      solve: [(b) => b.look(0.3, 0.6), (b) => b.look(0.285, 0.5), 9600] },
    { id: "5.3", look: "speed", guess: [3, 1], race: true,
      knobs: { angle: { from: -10, to: 14, step: 1, v: 0, say: "deg" } },
      scene: (v) => ({ tunnels: [fly(v.angle)], pace: 0.6 }),
      parts: [{ see: (b) => !!b.race && shown(b.race.lead) >= 0.1, now: "lead", keep: (b) => [b.race.lead, b.v.angle] }, { see: (b) => !!b.race && shown(b.race.lead) <= -0.05, now: "lead", keep: (b) => [-b.race.lead, b.v.angle] }],
      told: ([x, y], f) => x && y && { x: f.pct(x[0]), a: x[1] + "°", y: f.pct(y[0]), b: String(y[1]).replace("-", "−") + "°" },
      solve: [(b) => { b.set("angle", 10); return race; }, (b) => { b.set("angle", -8); return race; }] },
    { id: "5.4", look: "speed", guess: [3, 1], chart: { x: "deg", y: "cl", min: -10, max: 20, ticks: [-10, 0, 10, 20], low: -0.5, high: 2, law: "line" }, pull: "lift",
      knobs: { angle: { from: -10, to: 20, step: 2, v: 0, say: "deg" } },
      scene: (v) => ({ tunnels: [fly(v.angle)], light: true }),
      measure: { steps: 6000, skip: 2500, clean: true, take: (b, mean) => [b.v.angle, mean.lift] },
      parts: [{ see: (b) => b.points.length >= 4 && b.points.some((p) => p[0] <= -4) && twice(b.points) !== null, now: "points", keep: (b) => twice(b.points) }, { num: { v: 2, by: 0.45, unit: "×", traps: [[4, "t1"], [1, "t2"]] } }],
      told: ([p], f) => p && { a: p[0][0] + "°", b: p[1][0] + "°", x: f.num(p[0][1], 2), y: f.num(p[1][1], 2), k: f.num(p[1][1] / p[0][1], 1) },
      solve: [() => [-6, 0, 8, 16], 2] },
    { id: "5.5", look: "pressure", guess: [3, 0], draw: true, signs: ["tag_even", "tag_bent"], pull: "lift",
      knobs: { bend: { from: 0, to: 12, step: 1, v: 0, say: "pct" } },
      scene: (v) => two(fly(5, { bend: 0 }), { ...fly(5, { bend: v.bend / 100 }), own: true }),
      live: (b) => [["lifts", b.ready() ? b.ratio("lift") : NaN, "times"]],
      parts: [{ see: (b) => b.drawn(b.main) < 3 && b.ready() && shown(b.ratio("lift"), 1) >= 1.5, now: "lifts", keep: (b) => [b.v.bend, b.ratio("lift")] }, { see: (b) => b.drawn(b.main) >= 3 && b.ready() && shown(b.ratio("lift"), 1) >= 3, now: "lifts", keep: (b) => b.ratio("lift") }],
      told: ([x, y], f) => x && y && { a: x[0] + "%", x: f.num(x[1], 1), y: f.num(y, 1) },
      solve: [(b) => b.set("bend", 12), (b) => flap(b, 30)] },
    { id: "5.6", look: "pressure", guess: [3, 1], signs: ["tag_lifts", "tag_press"], pull: "lift", shapes: ["wing", "flip"], v: { shape: "wing" },
      knobs: { angle: { from: -16, to: 16, step: 1, v: 4, say: "deg" } },
      scene: (v) => two(fly(8), fly(v.angle, { flip: v.shape === "flip" })),
      live: (b) => [["down", b.ready() ? -b.ratio("lift") : NaN, "pct"]],
      parts: [{ see: (b) => b.ready() && Math.abs(b.v.angle) <= 10 && shown(-b.ratio("lift")) >= 1, now: "down", keep: (b) => [b.v.angle, -b.ratio("lift")] }],
      told: ([x], f) => x && { a: String(x[0]).replace("-", "−") + "°", x: f.pct(x[1]) },
      solve: [(b) => { b.set("shape", "flip"); b.set("angle", -9); }] },

    /* ---------- 6. A wing that pays ---------- */
    { id: "6.1", look: "speed", guess: [3, 1], chart: { x: "deg", y: "ld", min: 0, max: 24, ticks: [0, 8, 16, 24], high: 4 }, pull: "both",
      knobs: { angle: { from: 0, to: 24, step: 2, v: 2, say: "deg" } },
      scene: (v) => ({ tunnels: [fly(v.angle)], light: true }),
      measure: { steps: 6000, skip: 2500, clean: true, take: (b, mean) => [b.v.angle, Math.max(0, ld(mean))] },
      parts: [{ see: (b) => peak(b.points) !== null, now: "points", keep: (b) => peak(b.points) }, { num: { v: 36, by: 0.5, unit: "km", traps: [[36000, "t1"], [17.8, "t2"], [0.06, "t3"]] } }],
      told: ([p], f) => p && { a: p[0] + "°", x: f.num(p[1], 1) },
      solve: [() => [4, 8, 12, 16, 20], 36] },
    { id: "6.2", look: "speed", guess: [3, 1], signs: ["tag_ten", "tag_steep"], pull: "both",
      knobs: { angle: { from: 10, to: 30, step: 1, v: 12, say: "deg" } },
      scene: (v) => two(fly(10), fly(v.angle)),
      live: (b) => [["lifts", b.ready() ? b.ratio("lift") : NaN, "times"], ["drags", b.ready() ? b.ratio() : NaN, "times"]],
      parts: [{ see: (b) => b.ready() && shown(b.ratio(), 1) >= 3, now: "drags", keep: (b) => [b.v.angle, b.ratio("lift"), b.ratio()] }, { num: { v: 2200, by: 20, unit: "N", traps: [[55000, "t1"], [1100, "t2"]] } }],
      told: ([x], f) => x && { a: x[0] + "°", x: f.num(x[1], 1), y: f.num(x[2], 1) },
      solve: [(b) => b.set("angle", 24), 2200] },
    { id: "6.3", look: "speed", guess: [3, 1], leaves: true, pull: "lift",
      knobs: { angle: { from: 0, to: 24, step: 1, v: 11, say: "deg" } },
      scene: (v) => ({ tunnels: [fly(v.angle)] }),
      live: (b) => [["apart", b.ready() ? b.gauge().apart : NaN, "apart"], ["lift", b.ready() ? b.gauge().lift : NaN, "cl"]],
      parts: [{ see: (b) => b.ready() && shown(b.gauge().apart) <= 0.35, now: "apart", keep: (b) => b.v.angle }, { see: (b) => b.ready() && b.v.angle >= 3 && shown(b.gauge().apart) >= 0.9, now: "apart", keep: (b) => b.v.angle }],
      told: ([x, y]) => ({ a: x + "°", b: y + "°" }),
      solve: [(b) => b.set("angle", 20), (b) => b.set("angle", 4)] },
    { id: "6.4", look: "pressure", guess: [3, 0], best: "up", pull: "both",
      knobs: { angle: { from: 0, to: 20, step: 1, v: 6, say: "deg" }, bend: { from: 0, to: 12, step: 1, v: 2, say: "pct" }, thick: { from: 5, to: 18, step: 1, v: 14, say: "pct" } },
      scene: (v) => ({ tunnels: [fly(v.angle, { bend: v.bend / 100, thick: v.thick / 100 })], light: true }),
      live: (b) => [["lift", b.ready() ? b.gauge().lift : NaN, "cl"], ["ld", b.ready() ? ld(b.gauge()) : NaN, "one"]], record: (b) => (shown(b.gauge().lift, 1) >= 0.9 ? ld(b.gauge()) : 0),
      parts: [{ see: (b) => b.ready() && shown(b.gauge().lift, 1) >= 0.9 && shown(ld(b.gauge()), 1) >= 3.5, now: "wing", keep: (b) => ({ ...b.v, ld: ld(b.gauge()) }) }],
      told: ([x], f) => x && { a: x.angle + "°", b: x.bend + "%", c: x.thick + "%", x: f.num(x.ld, 1) },
      solve: [(b) => { b.set("thick", 6); b.set("bend", 8); b.set("angle", 10); }] },
    { id: "6.5", look: "speed", guess: [3, 0], pull: "lift", carry: true,
      knobs: { kmh: { from: 70, to: 220, step: 1, v: 180, say: "kmh" } },
      // the angle that carries the plane at this speed: a real wing gains about 0.09 a degree
      scene: (v) => ({ tunnels: [fly(Math.min(20, Math.round((needs(v.kmh) - 0.2) / 0.09)))], pace: v.kmh / 150 }),
      live: (b) => [["need", needs(b.v.kmh), "cl"], ["room", needs(b.v.kmh) <= PLANE.flaps + 1e-9 ? needs(b.v.kmh) / PLANE.flaps : Infinity, "room"]],
      parts: [{ see: (b) => needs(b.v.kmh) <= PLANE.flaps && needs(b.v.kmh - 2) > PLANE.flaps, now: "need", keep: (b) => b.v.kmh }, { num: { v: 110, by: 2, unit: "km/h", traps: [[30.6, "t1"], [127, "t2"]] } }],
      told: ([v]) => ({ v }),
      solve: [(b) => b.set("kmh", 96), 110] },
  ];
  // how many times a second the vortices behind the wire of 4.2 come in pairs: that is the tone one hears
  function tone(b) { const S = b.main, dt = WIRE / (0.11 * S.ny) * S.u0 / b.v.ms; return 1 / (b.gauge().swing.period() * dt); }
  // the swing of the wake with the fin of 4.3 against that of the bare cylinder
  function calmer(b) { return b.gauge(1).swing.size() / b.gauge(0).swing.size(); }
  // the lift on a square metre of the wing of 5.1, in newtons, in a wind of 100 km/h
  function load(b) { return b.gauge().lift * 0.5 * AIR * (100 / 3.6) ** 2; }
  // the direction of the air, in degrees; minus = down
  const way = (o) => Math.atan2(o.vy, o.vx) * 180 / Math.PI;
  // the probe against the wing of 5.2: 1 over it, -1 under it, 0 elsewhere
  function above(b) { const o = b.spot, x = o.x * 2, [x0] = onWing(wing(12)[1], 0, 0), [x1] = onWing(wing(12)[1], 1, 0); if (o.solid || x < x0 - 0.03 || x > x1) return 0; const q = (x - x0) / (x1 - x0), y = onWing(wing(12)[1], Math.max(0, q), 0)[1]; return Math.abs(o.y - y) > 0.3 ? 0 : o.y > y ? 1 : -1; }
  // two measured angles, one twice the other (not the small ones), with a lift that can be compared
  function twice(points) { for (const a of points) for (const c of points) if (a[0] >= 6 && c[0] === 2 * a[0] && a[1] > 0) return [a, c]; return null; }
  // the best of the measured points, once a worse one stands close to it on each side
  function peak(points) { let k = 0; points.forEach((p, j) => { if (p[1] > points[k][1]) k = j; }); const l = points[k - 1], r = points[k + 1]; return l && r && points[k][0] - l[0] <= 4 && r[0] - points[k][0] <= 4 ? points[k] : null; }
  // two measured points with the calm and the swinging wake next to each other, or null
  function bracket(points) {
    const calm = points.filter((p) => shown(p[1]) <= 0.1).map((p) => p[0]), wild = points.filter((p) => shown(p[1]) >= 0.2).map((p) => p[0]);
    for (const a of calm) for (const c of wild) if (c > a && c - a <= 10) return [a, c];
    return null;
  }
  // how many times the force grew when the wind doubled, or null while no two points are twice apart
  function doubled(points) { const p = pairOf(points); return p && p[1] / p[0]; }
  function pairOf(points) { for (const a of points) for (const c of points) if (near(c[0] / a[0], 2, 0.02)) return [a[1], c[1]]; return null; }
  // moves the probe of lesson 2.1 to where the air has half of the speed of the wind, for the test
  function halfway(b) { let y = 0.515; while (y < 0.9 && !(b.look(0.5, y), b.spot.v >= 0.5)) y += 0.002; }
  // solutions drawn by hand, for the test: cells where `inside` is true (in heights of the tunnel)
  function ink(b, inside) { const S = b.main; for (let y = 1; y < S.ny - 1; y++) for (let x = 1; x < S.nx - 1; x++) if (inside((x + 0.5) / S.ny, (y + 0.5) / S.ny)) S.setCell(x + y * S.nx, true); b.touched(S); }
  function fin(b, x0, long) { ink(b, (x, y) => x > x0 - 0.02 && x < x0 + long && Math.abs(y - 0.5) < 0.014); }
  function wall(b, x0, w, h) { ink(b, (x, y) => Math.abs(x - x0) < w / 2 && Math.abs(y - 0.5) < h / 2); }
  function flap(b, down) { const a = 5 * Math.PI / 180, g = a + down * Math.PI / 180, [X, Y] = onWing({ a: 5 }, 0.95, 0); ink(b, (x, y) => { const dx = x - X, dy = y - Y, u = dx * Math.cos(g) - dy * Math.sin(g), v = dx * Math.sin(g) + dy * Math.cos(g); return u > 0 && u < 0.16 && Math.abs(v) < 0.014; }); }
  function race(b) { if (!b.race && b.ready()) b.go(); }
  // a smooth cover around the box of lesson 3.6, for the test
  function house(b, front, back) {
    const S = b.main, w = 0.16, h = 0.26;
    for (let y = 1; y < S.ny - 1; y++) for (let x = 1; x < S.nx - 1; x++) {
      const X = (x + 0.5) / S.ny - 0.66, Y = Math.abs((y + 0.5) / S.ny - 0.5), H = h / 2 + 0.013;
      const half = X < -w / 2 ? H * Math.sqrt(Math.max(0, 1 - ((-X - w / 2) / front) ** 2)) : X < w / 2 ? H : H * Math.max(0, 1 - ((X - w / 2) / back) ** 1.6);
      if (Y <= half && X > -w / 2 - front && X < w / 2 + back) S.setCell(x + y * S.nx, true);
    }
    b.touched(S);
  }

  /* ---------------- the order of the course ---------------- */
  // old: the number of a short task from before the course; only the task and its text, no steps. Its id is its place in the plan.
  const CHAPTERS = [
    { n: 1, full: true, lessons: ["1.1", "1.2", "1.3", "1.4", "1.5"] },
    { n: 2, full: true, lessons: ["2.1", "2.2", "2.3", "2.4"] },
    { n: 3, full: true, lessons: ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6"] },
    { n: 4, full: true, lessons: ["4.1", "4.2", "4.3", "4.4", "4.5", "4.6"] },
    { n: 5, full: true, lessons: ["5.1", "5.2", "5.3", "5.4", "5.5", "5.6"] },
    { n: 6, full: true, lessons: ["6.1", "6.2", "6.3", "6.4", "6.5"] },
    { n: 7, lessons: ["7.1", "7.2", "7.4"], guide: 6, d3: true },
    { n: 10, lessons: ["10.1"], guide: 3 },
  ];
  const OLD = { "10.1": 11, "7.1": 16, "7.2": 17, "7.4": 18 };
  // what somebody had done before the course came: the old tasks went one after another, `n` of them are done
  const WAS = ["2.2", "3.1", "5.1", "1.4", "3.3", "5.6", "6.1", "6.2", null, "6.4", "10.1", "5.5", "4.1", "4.3", "4.6", "7.1", "7.2", "7.4"];
  const moved = (n) => WAS.slice(0, n).filter(Boolean);

  // the tests after a chapter: the right answers, in the order of the texts
  const TESTS = { 1: [1, 2, 0, 1, 2], 2: [0, 2, 1, 1, 0], 3: [2, 0, 1, 2, 1], 4: [0, 2, 1, 2, 0], 5: [1, 2, 0, 2, 1], 6: [1, 0, 2, 1, 2] };

  const SOURCES = {
    props: ["NASA, Air properties", "https://www.grc.nasa.gov/www/k-12/airplane/airprop.html"],
    mflow: ["NASA, Mass flow rate", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/mass-flow-rate/"],
    flow: ["OpenStax, Fluid dynamics", "https://openstax.org/books/university-physics-volume-1/pages/14-5-fluid-dynamics"],
    bern: ["OpenStax, Bernoulli's equation", "https://openstax.org/books/university-physics-volume-1/pages/14-6-bernoullis-equation"],
    visc: ["OpenStax, Viscosity and turbulence", "https://openstax.org/books/university-physics-volume-1/pages/14-7-viscosity-and-turbulence"],
    drag: ["OpenStax, Drag force", "https://openstax.org/books/university-physics-volume-1/pages/6-4-drag-force-and-terminal-speed"],
    disc: ["Wikipedia, Flow around a cylinder", "https://en.wikipedia.org/wiki/Potential_flow_around_a_circular_cylinder"],
    tall: ["Sustainability 2025, Tall buildings and wind", "https://mdpi.com/2071-1050/17/6/2343"],
    town: ["Frontiers 2021, Wind in downtown Toronto", "https://www.frontiersin.org/articles/10.3389/fbuil.2021.603836/full"],
    dyn: ["NASA, Dynamic pressure", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/dynamic-pressure/"],
    pitot: ["NASA, Pitot tube", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/pitot-static-tube-speedometer/"],
    nbern: ["NASA, Bernoulli's equation", "https://www.grc.nasa.gov/www/k-12/airplane/bern.html"],
    layer: ["NASA, Boundary layer", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/boundary-layer/"],
    dust: ["ScienceABC, Dust on a fan", "https://www.scienceabc.com/eyeopeners/why-do-ceiling-fans-get-dusty-if-theyre-always-moving"],
    sim: ["NASA, Similarity", "https://www.grc.nasa.gov/www/k-12/airplane/airsim.html"],
    ntf: ["NASA, National Transonic Facility", "https://commonresearchmodel.larc.nasa.gov/home-2/high-speed-crm/experimental-approach/facilities/ntf/"],
    onset1: ["arXiv 2509.07192, Cylinder wake", "https://arxiv.org/pdf/2509.07192"],
    onset2: ["arXiv 2102.01298, Cylinder wake", "https://arxiv.org/pdf/2102.01298"],
    shapes: ["NASA, Shape effects on drag", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/shape-effects-on-drag/"],
    rub: ["NASA, AIAA 2011-1129, Skin friction", "https://www.nasa.gov/wp-content/uploads/2014/02/AIAA-2011-1129-compliant.pdf"],
    wrub: ["Wikipedia, Skin friction drag", "https://en.wikipedia.org/wiki/Skin_friction_drag"],
    bike1: ["Defraeye et al. 2010, Cyclist positions", "https://lirias.kuleuven.be/retrieve/232736"],
    bike2: ["Mannion et al. 2018, Tandem cycling", "https://orbi.uliege.be/request-item/2268/226178/1/2018_JWEIAe.pdf"],
    eq: ["NASA, Drag equation", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/"],
    doe: ["US Department of Energy, Speed and fuel", "https://www.energy.gov/node/4609833"],
    feg: ["fueleconomy.gov, Driving habits", "https://www.fueleconomy.gov/feg/driveHabits.jsp"],
    karman: ["Wikipedia, Kármán vortex street", "https://en.wikipedia.org/wiki/K%C3%A1rm%C3%A1n_vortex_street"],
    shed: ["Wikipedia, Vortex shedding", "https://en.wikipedia.org/wiki/Vortex_shedding"],
    aeol: ["Wikipedia, Aeolian sound", "https://en.wikipedia.org/wiki/Aeolian_sound"],
    strou: ["Wikipedia, Strouhal number", "https://en.wikipedia.org/wiki/Strouhal_number"],
    gertie: ["STRUCTURE magazine, Galloping Gertie", "https://www.structuremag.org/article/revisiting-the-galloping-gertie/"],
    unruh: ["arXiv physics/0408101, Tacoma Narrows", "https://arxiv.org/abs/physics/0408101"],
    jfm: ["Journal of Fluid Mechanics 2022, Tacoma Narrows", "https://doi.org/10.1017/jfm.2022.748"],
    lesson: ["WSDOT, Lessons from the failure", "https://wsdot.wa.gov/TNBhistory/bridges-failure.htm"],
    meter: ["Wikipedia, Flow measurement", "https://en.wikipedia.org/wiki/Flow_measurement"],
    frost: ["NASA, Ice on the wing", "https://aircrafticing.grc.nasa.gov/1_1_3_2.html"],
    spoil: ["Wikipedia, Spoiler (aeronautics)", "https://en.wikipedia.org/wiki/Spoiler_(aeronautics)"],
    draft: ["Blocken et al. 2013, Two drafting cyclists", "https://wi-fi.cs.pub.ro/~dniculescu/altele/bicla/2013_CAF_BB_TD_EK_JC_PH_Preprint.pdf"],
    pack: ["TU Eindhoven, Cycling pelotons", "https://research.tue.nl/p/en/research-outputs/aerodynamic-drag-in-cycling-pelotons-new-insights-by-cfd-simulati"],
    turn: ["NASA, Lift from flow turning", "https://www.grc.nasa.gov/www/k-12/airplane/right2.html"],
    equal: ["NASA, The equal transit theory", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/foilw1/"],
    incl: ["NASA, Inclination effects on lift", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/foilinc/"],
    camber: ["NASA, Shape effects on lift", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/foilshape/"],
    wlift: ["Wikipedia, Lift (force)", "https://en.wikipedia.org/wiki/Lift_(force)"],
    flap: ["Wikipedia, Flap (aeronautics)", "https://en.wikipedia.org/wiki/Flap_(aeronautics)"],
    down: ["Wikipedia, Downforce", "https://en.wikipedia.org/wiki/Downforce"],
    nld: ["NASA, Lift to drag ratio", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/lift-to-drag-ratio/"],
    glide: ["NASA, Glide angle", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/glide-angle/"],
    wld: ["Wikipedia, Lift-to-drag ratio", "https://en.wikipedia.org/wiki/Lift-to-drag_ratio"],
    stall: ["Wikipedia, Stall", "https://en.wikipedia.org/wiki/Stall_(fluid_dynamics)"],
    leq: ["NASA, Lift equation", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/lift-equation/"],
  };
  const READ = {
    "1.1": ["disc", "tall", "town"], "1.2": ["props", "mflow", "flow"], "1.3": ["flow", "mflow", "town"], "1.4": ["dyn", "pitot", "bern"], "1.5": ["nbern", "bern"],
    "2.1": ["layer", "visc", "dust"], "2.2": ["visc", "sim"], "2.3": ["sim", "ntf"], "2.4": ["onset1", "onset2"],
    "3.1": ["shapes", "drag"], "3.2": ["rub", "wrub", "layer"], "3.3": ["bike1", "bike2", "eq"], "3.4": ["eq", "drag"], "3.5": ["drag", "doe", "feg"], "3.6": ["shapes", "drag"],
    "4.1": ["karman", "shed"], "4.2": ["aeol", "strou"], "4.3": ["karman", "shed"], "4.4": ["gertie", "unruh", "jfm", "lesson"], "4.5": ["draft", "pack"], "4.6": ["shed", "meter"],
    "5.1": ["turn", "wlift"], "5.2": ["wlift", "leq", "frost"], "5.3": ["equal", "wlift"], "5.4": ["incl", "leq"], "5.5": ["camber", "flap", "spoil"], "5.6": ["down", "incl"],
    "6.1": ["nld", "glide", "wld"], "6.2": ["nld", "incl"], "6.3": ["stall", "incl"], "6.4": ["nld", "camber"], "6.5": ["leq", "stall", "flap"],
  };
  for (const l of LESSONS) l.sources = (READ[l.id] || []).map((k) => SOURCES[k]);

  const api = { LESSONS, CHAPTERS, OLD, TESTS, moved, bracket, doubled, pairOf, twice, peak, tone, way, calmer, needs, PLANE, fin, carCost, CAR, PLATE, AIR, NU, nuOf, lesson: (id) => LESSONS.find((l) => l.id === id) };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelCourse = api;
})(typeof window !== "undefined" ? window : this);
