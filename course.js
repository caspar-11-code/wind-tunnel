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
  function carCost(kmh, cd = CAR.cd) { const v = kmh / 3.6, force = 0.5 * AIR * v * v * cd * CAR.area; return { force, power: force * v, per100: force * 1e5 / 3.6e6 }; }
  const WIRE = 0.005;                                         // the wire of lesson 4.2: 5 mm
  const wing = (a, o) => ["wing", { a, ...o }], TALL = 1640;  // the air of chapters 5 and 6: for a wing of 0.6 of the height it is Re 1000, whatever its angle
  const fly = (a, o) => ({ body: wing(a, o), wind: 0.06, tall: TALL });
  const ld = (g) => g.lift / g.whole;
  // the plane of lesson 6.5: kg, m², and the largest lift coefficient with flaps and without
  const PLANE = { mass: 1100, area: 16, flaps: 1.6, clean: 1.2 }, needs = (kmh) => 2 * PLANE.mass * 9.81 / (AIR * PLANE.area * (kmh / 3.6) ** 2);
  // chapters 7 to 9: directions in the 3D tunnel, an arrow that stays in the picture, spans in metres (the last one: from wall to wall), the cow from the front
  const AHEAD = [1, 0, 0], BACK = [-1, 0, 0], UP = [0, 1, 0], DOWN = [0, -1, 0], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), size = (v) => (Number.isFinite(v) ? clamp(v, 0, 0.75) : 0);
  const SPAN = [1.2, 1.8, 2.4, 3, 4], COW = 0.065;
  // chapters 10 to 12: what a height² of the tunnel means in newtons for the rear wing of 10.4 (1 m wide, 250 km/h); its flaps in degrees; a racing car with its driver (kg), how
  // well its tyres hold, its top speed; the grids of 11.1; the wind of the 3D lessons in units of the grid
  const REAR = 0.6 * (250 / 3.6) ** 2 * 4, FLAP = [0, 15, 30, 45, 60], RACER = { mass: 800, grip: 1.5, top: 350 }, ROWS = [24, 48, 64, 82], DEEP = 0.081;
  const PLATE = 0.12;                                         // the plate of lesson 3.4 in heights of the tunnel; it stands for one metre

  /* knobs: what can be changed: { from, to, step, v: at the start, say: how to write it }.
     shapes: ready shapes to choose from; draw: a pencil; probe: { x, y, lock }, lock = where it may go: "x" up and down only, "xy" nowhere.
     look: the colour of the picture; wind: the real wind in m/s that the numbers in brackets stand for.
     guess: how many answers, and the right one. parts: what has to be done, in any order:
       see: hold a condition for a moment; num: type a number { v, by, unit, traps: [[wrong, hint], ...] }.
       now: which number to show beside the condition; keep: what to remember for the words after the task, and told: how to say it.
     live: numbers shown beside the controls (a fourth word: not while the task is being done). solve: for the test only; in a project { clay(lump) } does to the start what a visitor would do in the workshop. */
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

    /* ---------- 7. The third dimension (the 3D tunnel, see lab3.js) ---------- */
    // d3: the scene of view3d.js; scene(v): what of it depends on the controls; probe: its place [along, up, across]; note: the name under which
    // a settled setting is remembered; take: the point of the chart it gives; arrows: what is drawn, [direction, length, colour, name].
    { id: "7.1", look: "speed", wind: 10, guess: [3, 2], d3: { shape: "cow", speed: 88, visc: 22, cut: "top", at: 20 }, view: { yaw: -40, pitch: 30, zoom: 1.1 },
      knobs: { yaw: { from: 0, to: 180, step: 5, v: 0, say: "turned" } },
      scene: (v) => ({ yaw: v.yaw }), note: (v) => String(v.yaw),
      arrows: (b) => [[AHEAD, size(b.gauge().push * 4), "drag", "f_push"]],
      live: (b) => [["pushes", b.ready() ? cow(b) : NaN, "times"], ["areas", b.ready() ? broad(b) : NaN, "times"]],
      parts: [{ see: (b) => b.ready() && shown(cow(b), 1) >= 2, now: "pushes", keep: (b) => [b.v.yaw, cow(b), broad(b)] }, { num: { v: 660, by: 15, unit: "N", traps: [[330, "t1"], [264, "t2"], [165, "t3"]] } }],
      told: ([x], f) => x && { a: x[0] + "°", x: f.num(x[1], 1), y: f.num(x[2], 1) },
      solve: [(b) => b.set("yaw", 90), 660] },
    { id: "7.2", look: "curl", wind: 200 / 3.6, guess: [3, 1], d3: { shape: "wing", speed: 88, visc: 30, cut: "front" }, view: { yaw: -48, pitch: 14, zoom: 1.2, to: [0.95, 0.48, 0.5] }, probe: { at: [1.2, 0.72, 0.5] }, show: ["rise"],
      knobs: { angle: { from: 0, to: 14, step: 2, v: 10, say: "deg" }, at: { from: 46, to: 90, step: 1, v: 60, say: "behind" } },
      scene: (v) => ({ pitch: v.angle, at: v.at }),
      arrows: (b) => [[UP, size(b.gauge().lift * 0.3), "lift", "f_lift"]],
      parts: [{ see: (b) => b.sure() && shown(b.spot.vy) >= 0.08, now: "rise" }, { see: (b) => b.sure() && shown(b.spot.vy) <= -0.08, now: "rise" }, { num: { v: 8.3, by: 0.2, unit: "km", traps: [[500, "t1"], [0.139, "t2"], [4.17, "t3"]] } }],
      solve: [(b) => b.look([1.2, 0.48, 0.13]), (b) => b.look([1.2, 0.54, 0.25]), 8.3] },
    { id: "7.3", look: "pressure", wind: 100 / 3.6, guess: [3, 0], d3: { pitch: 16, speed: 88, visc: 15, cut: "front", at: 62 }, view: { yaw: -42, pitch: 24, zoom: 1.1 }, clay: { h: 4 },
      knobs: { span: { from: 0, to: 4, step: 1, v: 0, say: "span" } }, chart: { x: "span", y: "ld", min: 0.8, max: 4.2, ticks: SPAN, high: 2.5 },
      scene: (v) => ({ shape: "c_wing:" + v.span }), note: (v) => String(v.span), take: (b) => [SPAN[b.v.span], Math.max(0, b.gauge().ld)],
      arrows: (b) => [[UP, size(b.gauge().lift * 0.12), "lift", "f_lift"], [AHEAD, size(b.gauge().cd * 0.12), "drag", "f_drag"]],
      live: (b) => [["lift", b.ready() ? b.gauge().lift * b.gauge().area / (0.4 * Math.min(1, [0.3, 0.45, 0.6, 0.75, 1.1][b.v.span])) : NaN, "cl"], ["ld", b.ready() ? b.gauge().ld : NaN, "one"]],
      parts: [{ see: (b) => longer(b) !== null && shown(longer(b), 1) >= 1.5, now: "points", keep: (b) => [b.notes[0].ld, b.notes[4].ld, longer(b)] }, { num: { v: 30, by: 0.5, unit: "", traps: [[3.06, "t1"], [0.033, "t2"]] } }],
      told: ([x], f) => x && { a: f.num(x[0], 1), b: f.num(x[1], 1), x: f.num(x[2], 1) },
      solve: [() => [0, 4], 30] },
    { id: "7.4", look: "curl", wind: 60 / 3.6, guess: [3, 2], d3: { shape: "geese", speed: 88, visc: 30, cut: "front" }, view: { yaw: -40, pitch: 24, zoom: 1.5, to: [0.68, 0.47, 0.5] }, probe: { at: [0.48, 0.66, 0.5] }, show: ["rise"],
      knobs: { at: { from: 20, to: 44, step: 1, v: 24, say: "behind" } },
      scene: (v) => ({ at: v.at }),
      live: (b) => [["others", b.ready() && b.gauge().each.length > 1 ? b.gauge().each.slice(1).reduce((s, v) => s + v, 0) / (b.gauge().each.length - 1) / b.gauge().each[0] : NaN, "pct"]],
      parts: [{ see: (b) => b.sure() && b.v.at <= 28 && Math.abs(b.spot.at[2] - 0.5) >= 0.11 && Math.abs(b.spot.at[2] - 0.5) <= 0.25 && shown(b.spot.vy) >= 0.05, now: "rise" }, { see: (b) => b.sure() && b.v.at <= 28 && Math.abs(b.spot.at[2] - 0.5) <= 0.1 && shown(b.spot.vy) <= -0.03, now: "rise" }, { num: { v: 2.4, by: 0.1, unit: "t", traps: [[48, "t1"], [0.3, "t2"], [24, "t3"]] } }],
      solve: [(b) => b.look([0.48, 0.545, 0.34]), (b) => b.look([0.48, 0.52, 0.43]), 2.4] },

    /* ---------- 8. Propulsion ---------- */
    { id: "8.1", look: "speed", guess: [3, 1], d3: { shape: "plane", speed: 88, visc: 22, cut: "none" }, view: { yaw: -20, pitch: 12, zoom: 1.05 },
      knobs: { thrust: { from: 0, to: 2200, step: 50, v: 600, say: "newton" }, kmh: { from: 100, to: 220, step: 5, v: 150, say: "kmh" } },
      scene: (v) => ({ pitch: Math.round(clamp((flight(v).cl - 0.2) / 0.09, 0, 14)) }),
      arrows: (b) => { const o = flight(b.v); return [[UP, 0.3 * o.lift / o.weight, "lift", "f_lift"], [DOWN, 0.3, "ring", "f_weight"], [AHEAD, size(1.5 * o.drag / o.weight), "drag", "f_drag5"], [BACK, size(1.5 * b.v.thrust / o.weight), "move", "f_thrust5"]]; },
      live: (b) => { const o = flight(b.v); return [["climb", o.climb, "ms1"], ["force", o.drag, "N10"], ["carry", o.lift, "N10"]]; },
      parts: [{ see: (b) => b.v.kmh >= 180 && Math.abs(b.v.thrust - flight(b.v).drag) <= 35, now: "climb", keep: (b) => [b.v.kmh, b.v.thrust] }, { see: (b) => shown(flight(b.v).climb, 1) >= 3, now: "climb", keep: (b) => [b.v.thrust, flight(b.v)] }, { see: (b) => b.v.thrust === 0 && shown(flight(b.v).climb, 1) >= -3.5, now: "climb", keep: (b) => [b.v.kmh, flight(b.v)] }, { num: { v: 3, by: 0.1, unit: "m/s", traps: [[0.075, "t1"], [6.6, "t2"]] } }],
      told: ([x, y, z], f) => x && y && z && { a: x[0], t: x[1], l: f.big(Math.round(y[1].lift / 10) * 10), w: f.big(Math.round(y[1].weight / 10) * 10), c: f.num(y[1].climb, 1), g: z[0], s: f.num(-z[1].climb, 1) },
      solve: [(b) => { b.set("kmh", 180); b.set("thrust", 1050); }, (b) => { b.set("kmh", 140); b.set("thrust", 2000); }, (b) => { b.set("kmh", 130); b.set("thrust", 0); }, 3] },
    { id: "8.2", look: "speed", wind: 38, guess: [3, 1], d3: { shape: "c_fan", speed: 88, visc: 15, cut: "side", at: 50 }, view: { yaw: -24, pitch: 14, zoom: 1.35, to: [0.78, 0.5, 0.5] }, probe: { at: [0.4, 0.5, 0.5] }, show: ["v"],
      knobs: { pull: { from: 0, to: 2, step: 0.1, v: 0.5, say: "propel" } },
      scene: (v) => ({ pull: v.pull, works: v.pull > 0 }),
      arrows: (b) => [[BACK, size(b.v.pull * 0.2), "move", "f_thrust"]],
      live: (b) => [["theory", Math.sqrt(1 + b.v.pull), "winds"]],
      parts: [{ see: (b) => b.sure() && b.spot.at[0] > 0.64 && shown(b.spot.v) >= 1.5, now: "v", keep: (b) => [b.v.pull, b.spot.v] }, { see: (b) => b.sure() && b.v.pull === 0 && b.spot.at[0] > 0.64 && Math.abs(b.spot.at[1] - 0.5) < 0.13 && shown(b.spot.v) >= 0.9 && shown(b.spot.v) <= 1.1, now: "v" }, { num: { v: 2400, by: 30, unit: "N", traps: [[8480, "t1"], [6080, "t2"], [15, "t3"]] } }],
      told: ([x], f) => x && { x: f.num(x[1], 2), y: f.num(Math.sqrt(1 + x[0]), 2) },
      solve: [(b) => { b.set("pull", 1.6); b.look([0.74, 0.59, 0.5]); }, (b) => b.set("pull", 0), 2400] },
    { id: "8.3", look: "speed", wind: 80, guess: [3, 1], d3: { shape: "c_engine", speed: 88, visc: 15, cut: "side", at: 50 }, view: { yaw: -30, pitch: 14, zoom: 1.35, to: [0.74, 0.5, 0.5] }, probe: { at: [0.28, 0.5, 0.5] }, show: ["v"],
      knobs: { blow: { from: 1, to: 2.2, step: 0.1, v: 1.4, say: "blow" } },
      scene: (v) => ({ blow: v.blow }),
      arrows: (b) => [[BACK, size(b.v.blow * (b.v.blow - 1) * 0.15), "move", "f_thrust"]],
      live: (b) => [["flows", jetOf(b.v.blow).mass, "kgs"], ["thrust", jetOf(b.v.blow).thrust / 1000, "kN"]],
      parts: [{ see: (b) => b.sure() && b.spot.at[0] < 0.46 && shown(b.spot.v) >= 1.2, now: "v" }, { see: (b) => b.sure() && b.spot.at[0] > 0.73 && shown(b.spot.v) >= 2, now: "v", keep: (b) => [b.spot.v, jetOf(b.v.blow).thrust / 1000] }, { num: { v: 98, by: 1, unit: "kN", traps: [[126, "t1"], [28, "t2"], [98000, "t3"]] } }],
      told: ([, x], f) => x && { x: f.num(x[0], 1), y: f.num(x[1], 0) },
      solve: [(b) => { b.set("blow", 2.2); b.look([0.425, 0.5, 0.5]); }, (b) => { b.set("blow", 2.2); b.look([0.82, 0.5, 0.5]); }, 98] },
    { id: "8.4", look: "speed", guess: [3, 0], d3: { speed: 88, visc: 22, cut: "none" }, view: { yaw: -22, pitch: 12, zoom: 1 },
      knobs: { mass: { from: 1, to: 80, step: 1, v: 70, say: "tons" }, ld: { from: 4, to: 60, step: 1, v: 10, say: "int" } },
      scene: (v) => (v.mass < 5 ? { shape: "plane", pitch: 6 } : { shape: "jet", pitch: 8 }),
      arrows: (b) => [[UP, 0.3, "lift", "f_lift"], [DOWN, 0.3, "ring", "f_weight"], [AHEAD, size(1.5 / b.v.ld), "drag", "f_drag5"], [BACK, size(1.5 / b.v.ld), "move", "f_thrust5"]],
      live: (b) => [["weighs", b.v.mass * 9.81, "kN"], ["needed", b.v.mass * 9.81 / b.v.ld, "kN1"]],
      parts: [{ see: (b) => b.v.mass === 60 && shown(b.v.mass * 9.81 / b.v.ld, 1) <= 36, now: "needed", keep: (b) => b.v.ld }, { num: { v: 98, by: 2, unit: "N", traps: [[10, "t1"], [4905, "t2"], [245250, "t3"]] } }],
      told: ([x]) => x && { x }, solve: [(b) => { b.set("mass", 60); b.set("ld", 17); }, 98] },

    /* ---------- 9. A car on the road ---------- */
    { id: "9.1", look: "pressure", wind: 130 / 3.6, guess: [3, 1], d3: { shape: "car", speed: 88, visc: 22, cut: "side", at: 50 }, view: { yaw: -14, pitch: 10, zoom: 1.45, to: [0.62, 0.2, 0.5] }, probe: { at: [0.4, 0.34, 0.5] }, show: ["p"], most: "p",
      parts: [{ see: (b) => b.sure() && b.spot.at[1] > 0.04 && shown(b.spot.p) >= 0.8, now: "p" }, { see: (b) => b.sure() && shown(b.spot.p) <= -0.4, now: "p" }, { see: (b) => b.sure() && b.spot.at[0] >= 0.45 && b.spot.at[0] <= 0.57 && b.spot.at[1] >= 0.12 && b.spot.at[1] <= 0.24 && shown(b.spot.p) >= 0.1, now: "p" }, { num: { v: 624, by: 15, unit: "N", traps: [[1560, "t1"], [64, "t2"], [312, "t3"]] } }],
      solve: [(b) => b.look([0.265, 0.075, 0.5]), (b) => b.look([0.635, 0.245, 0.5]), (b) => b.look([0.52, 0.2, 0.5]), 624] },
    { id: "9.2", look: "speed", wind: 25, guess: [3, 0], d3: { speed: 88, visc: 10, cut: "side", at: 50 }, view: { yaw: -38, pitch: 18, zoom: 1.15 }, clay: { h: 10 },
      knobs: { nose: { from: 0, to: 4, step: 1, v: 0, say: "nose" }, tail: { from: 0, to: 2, step: 1, v: 0, say: "tail" } },
      scene: (v) => ({ shape: "c_van:" + v.nose + ":" + v.tail }), note: (v) => v.nose + ":" + v.tail,
      arrows: (b) => [[AHEAD, size(b.gauge().push * 8), "drag", "f_drag"]],
      live: (b) => [["van", b.ready() ? van(b) : NaN, "pct"]],
      parts: [{ see: (b) => b.ready() && b.v.tail === 0 && shown(van(b)) <= 0.85, now: "van", keep: (b) => [b.v.nose, van(b)] }, { see: (b) => b.ready() && b.v.tail === 2 && b.v.nose >= 3 && !!b.notes[b.v.nose + ":0"], now: "van", keep: (b) => [van(b), b.notes[b.v.nose + ":0"].push / b.notes["0:0"].push] }, { num: { v: 13, by: 0.2, unit: "kW", traps: [[12, "t1"], [46.8, "t2"], [25, "t3"], [13000, "t4"]] } }],
      told: ([x, y], f) => x && y && { x: f.pct(x[1]), a: f.pct(y[1]), b: f.pct(y[0]) },
      solve: [() => [[0, 0], [4, 0]], () => [[4, 2]], 13] },
    { id: "9.3", look: "speed", wind: 110 / 3.6, guess: [3, 1], d3: { speed: 88, visc: 22, cut: "side" }, view: { yaw: -30, pitch: 14, zoom: 1.25 }, shapes: ["c_wheel", "car", "racer"], toggle: { roll: ["t_stand", "t_roll"] }, v: { shape: "c_wheel", roll: 0 },
      scene: (v) => ({ shape: v.shape, works: !!v.roll, at: v.shape === "car" ? 61 : v.shape === "racer" ? 62 : 50, visc: 22 }), note: (v) => v.shape + v.roll,
      arrows: (b) => [[UP, size(b.gauge().lift * 0.3), "lift", "f_lift"], [AHEAD, size(b.gauge().cd * 0.25), "drag", "f_drag"]],
      live: (b) => [["lift", b.ready() ? b.gauge().lift : NaN, "cl"], ["wheels", b.ready() ? b.gauge().wheels : NaN, "pct"]],
      parts: [{ see: (b) => { const a = b.notes.c_wheel0, c = b.notes.c_wheel1; return !!a && !!c && a.lift >= 0.2 && c.lift <= 0.6 * a.lift; }, now: "two_wheels", keep: (b) => [b.notes.c_wheel0.lift, b.notes.c_wheel1.lift] }, { see: (b) => { const a = b.notes.car1, c = b.notes.racer1; return !!a && !!c && c.wheels >= 2 * a.wheels; }, now: "two_cars", keep: (b) => [b.notes.car1.wheels, b.notes.racer1.wheels] }, { num: { v: 4.7, by: 0.15, unit: "kW", traps: [[18.8, "t1"], [16.9, "t2"], [4690, "t3"]] } }],
      told: ([x, y], f) => x && y && { a: f.num(x[0], 2), b: f.num(x[1], 2), c: f.pct(y[0]), d: f.pct(y[1]) },
      solve: [() => [["c_wheel", 0], ["c_wheel", 1]], () => [["car", 1], ["racer", 1]], 4.7] },
    { id: "9.4", look: "speed", wind: 25, guess: [3, 2], d3: { shape: "truck", speed: 88, visc: 15, cut: "top", at: 16 }, view: { yaw: -24, pitch: 46, zoom: 1.15 },
      knobs: { side: { from: 0, to: 60, step: 5, v: 0, say: "side" } },
      scene: (v) => ({ yaw: Math.round(Math.atan2(v.side, 90) * 180 / Math.PI) }), note: (v) => String(v.side),
      arrows: (b) => { const g = b.gauge(), a = Math.atan2(b.v.side, 90), c = Math.cos(a), s = Math.sin(a); return [[[c, 0, -s], size(g.along * 2.5), "drag", "f_drag"], [[s, 0, c], size(g.across * 2.5), "lift", "f_side"]]; },
      live: (b) => [["sideways", b.ready() ? b.gauge().across / b.gauge().along : NaN, "times"]],
      parts: [{ see: (b) => b.ready() && shown(b.gauge().across / b.gauge().along, 1) >= 1.2, now: "sideways", keep: (b) => [b.v.side, b.gauge().across / b.gauge().along] }, { num: { v: 4.5, by: 0.12, unit: "kN", traps: [[58.8, "t1"], [9.07, "t2"], [4536, "t3"]] } }],
      told: ([x], f) => x && { a: x[0], x: f.num(x[1], 1) },
      solve: [(b) => b.set("side", 45), 4.5] },
    { id: "9.5", look: "speed", guess: [3, 1], d3: { shape: "car", speed: 88, visc: 22, cut: "side", at: 50 }, view: { yaw: -30, pitch: 14, zoom: 1.25 },
      knobs: { kmh: { from: 50, to: 160, step: 5, v: 100, say: "kmh" }, cd: { from: 0.2, to: 0.45, step: 0.01, v: 0.3, say: "cd" } },
      live: (b) => { const o = carCost(b.v.kmh, b.v.cd); return [["push", o.force, "N"], ["power", o.power / 1000, "kW"], ["per100", o.per100, "kWh"]]; },
      parts: [{ see: (b) => shown(b.v.cd) === 0.3 && Math.abs(carCost(b.v.kmh, 0.3).per100 / carCost(100, 0.3).per100 - 2) <= 0.06, now: "per100", keep: (b) => b.v.kmh }, { num: { v: 282, by: 8, unit: "km", traps: [[418, "t1"], [857, "t2"], [12.8, "t3"]] } }],
      told: ([v]) => v && { v }, solve: [(b) => b.set("kmh", 140), 281] },

    /* ---------- 10. Downforce ---------- */
    // the wing of chapter 5 upside down, with its nose down. Without a bend it cannot do this task at any angle
    { id: "10.1", look: "pressure", wind: 200 / 3.6, guess: [3, 1], pull: "both",
      knobs: { angle: { from: 0, to: 20, step: 1, v: 4, say: "deg" }, bend: { from: 0, to: 12, step: 1, v: 0, say: "pct" } },
      scene: (v) => ({ tunnels: [fly(-v.angle, { bend: v.bend / 100, flip: true })], light: true }),
      live: (b) => [["pressed", b.ready() ? -b.gauge().lift : NaN, "c2"], ["force", b.ready() ? b.gauge().whole : NaN, "c2"]],
      parts: [{ see: (b) => b.ready() && shown(-b.gauge().lift, 1) >= 1.2 && shown(b.gauge().whole) <= 0.45, now: "pressing", keep: (b) => ({ ...b.v, down: -b.gauge().lift, drag: b.gauge().whole }) }, { num: { v: 50, by: 1, unit: "kW", traps: [[180, "t1"], [16.2, "t2"], [50000, "t3"]] } }],
      told: ([x], f) => x && { a: x.angle + "°", b: x.bend + "%", x: f.num(x.down, 1), y: f.num(x.drag, 2) },
      solve: [(b) => { b.set("bend", 12); b.set("angle", 13); }, 50] },
    { id: "10.2", look: "pressure", wind: 150 / 3.6, guess: [3, 1], d3: { speed: 88, visc: 22, cut: "side", at: 50 }, view: { yaw: -24, pitch: 12, zoom: 1.3, to: [0.72, 0.2, 0.5] }, probe: { at: [0.5, 0.4, 0.5] }, show: ["p"], shapes: ["car", "racer"], v: { shape: "car" },
      scene: (v) => ({ shape: v.shape }), note: (v) => v.shape,
      arrows: (b) => { const l = b.gauge().lift; return [[l > 0 ? UP : DOWN, size(Math.abs(l) * 0.45), "lift", l > 0 ? "f_lift" : "f_down"]]; },
      live: (b) => [["upward", b.ready() ? b.gauge().lift : NaN, "updown"]],
      parts: [{ see: (b) => { const a = b.notes.car, c = b.notes.racer; return !!a && !!c && a.lift >= 0.15 && c.lift <= -0.12; }, now: "two_lifts", keep: (b) => [b.notes.car.lift, b.notes.racer.lift] },
        { see: (b) => rear(b, 0.8, 0.98, 0.17) && shown(b.spot.p) >= 0.25, now: "p", keep: (b) => b.spot.p }, { see: (b) => rear(b, 0.93, 1.15, 0.05) && b.spot.at[1] < 0.28 && shown(b.spot.p) <= -0.1, now: "p", keep: (b) => b.spot.p }, { num: { v: 20000, by: 200, unit: "N", traps: [[10000, "t1"], [40000, "t2"]] } }],
      told: ([x, p, q], f) => x && p && q && { a: f.num(x[0], 2), b: f.num(x[1], 2), p: f.pct(p), q: f.pct(q) },
      solve: [() => ["car", "racer"], (b) => b.look([0.9, 0.23, 0.5]), (b) => b.look([1.02, 0.2, 0.5]), 20000] },
    { id: "10.3", look: "speed", guess: [3, 2], d3: { shape: "racer", speed: 88, visc: 22, cut: "top", at: 12 }, view: { yaw: -32, pitch: 26, zoom: 1.25 },
      knobs: { down: { from: 0, to: 16000, step: 500, v: 0, say: "down" }, radius: { from: 30, to: 150, step: 10, v: 100, say: "metres" } },
      arrows: (b) => { const o = corner(b.v); return [[DOWN, size(Math.min(o.press, 3e4) / 6e4), "lift", "f_down"], [[0, 0, 1], size(Math.min(o.side, 6e4) / 9e4), "move", "f_grip"]]; },
      live: (b) => { const o = corner(b.v); return [["bend", o.kmh, "bend"], ["gs", o.g, "gs"]]; },
      parts: [{ see: (b) => b.v.radius === 100 && Math.round(corner(b.v).kmh) >= 200, now: "bend", keep: (b) => [b.v.down, corner(b.v).kmh] }, { num: { v: 197, by: 3, unit: "km/h", traps: [[139, "t1"], [54.8, "t2"], [3000, "t3"]] } }],
      told: ([x], f) => x && { a: f.big(x[0]), x: f.num(x[1], 0) },
      solve: [(b) => b.set("down", 9000), 197] },
    { id: "10.4", look: "pressure", wind: 250 / 3.6, guess: [3, 1], d3: { speed: 88, visc: 15, cut: "front", at: 58 }, view: { yaw: -38, pitch: 18, zoom: 1.35 }, clay: { h: 2 },
      knobs: { flap: { from: 0, to: 4, step: 1, v: 1, say: "flap" } }, toggle: { plates: ["t_open", "t_plates"] }, v: { plates: 0 },
      scene: (v) => ({ shape: "c_spoiler:" + v.flap + ":" + v.plates }), note: (v) => v.flap + ":" + v.plates,
      arrows: (b) => [[DOWN, size(b.gauge().press * 2.6), "lift", "f_down"], [AHEAD, size(b.gauge().push * 2.6), "drag", "f_drag"]],
      live: (b) => [["pressed", b.ready() ? Math.max(0, b.gauge().press) * REAR : NaN, "N10"], ["force", b.ready() ? b.gauge().push * REAR : NaN, "N10"]],
      parts: [{ see: (b) => shown(plated(b)[1]) >= 1.15, now: "plated", keep: (b) => plated(b) }, { see: (b) => shown(opened(b)[2]) >= 0.2, now: "opened", keep: (b) => opened(b) }, { num: { v: 14.4, by: 0.2, unit: "kW", traps: [[51.8, "t1"], [2.78, "t2"], [14400, "t3"]] } }],
      told: ([x, y], f) => x && y && { a: FLAP[x[0]] + "°", x: f.pct(x[1] - 1), b: FLAP[y[0]] + "°", c: FLAP[y[1]] + "°", y: f.pct(y[2]) },
      solve: [() => [[3, 0], [3, 1]], () => [[0, 1]], 14.4] },

    /* ---------- 11. When to believe a measurement ---------- */
    // the same cylinder on a finer and a finer grid. The set of grids is the same on a phone and on a computer
    { id: "11.1", look: "speed", guess: [3, 0], cells: true, chart: { x: "rows", y: "cd", min: 0, max: 90, ticks: [0, 24, 48, 64, 82], low: 2, high: 3.6 },
      knobs: { grid: { from: 0, to: 3, step: 1, v: 0, say: "grid" } },
      scene: (v) => ({ tunnels: [{ body: ["disc", { d: 0.25, cx: 0.6 }], wind: 0.06, re: 60 }], rows: ROWS[v.grid] }),
      measure: (v) => ({ steps: Math.round(ROWS[v.grid] * 116), skip: Math.round(ROWS[v.grid] * 66), clean: true, take: (b, mean) => [ROWS[v.grid], mean.whole] }),
      parts: [{ see: (b) => settled(b.points) !== null, now: "points", keep: (b) => settled(b.points) }, { num: { v: 1.44, by: 0.004, unit: "", traps: [[1.45, "t1"], [1.42, "t2"], [1.46, "t3"]] } }],
      told: ([x], f) => x && { a: x[0], x: f.num(x[1], 2), b: x[2], y: f.num(x[3], 2), d: f.pct(x[4], 1) },
      solve: [() => [0, 1, 2, 3], 1.44] },
    { id: "11.2", look: "curl", guess: [3, 2], chart: { x: "shut", y: "st", min: 0, max: 26, ticks: [0, 5, 10, 15, 20, 25], low: 0.1, high: 0.3 },
      knobs: { shut: { from: 8, to: 24, step: 2, v: 24, say: "shut" } },
      scene: (v) => ({ tunnels: [{ body: ["disc", { d: v.shut / 100, cx: 0.5 }], wind: 0.08, re: 100 }], light: true }),
      measure: { steps: 8000, clean: true, take: (b) => [b.v.shut, rhythm(b)] },
      parts: [{ see: (b) => tight(b.points) !== null, now: "points", keep: (b) => tight(b.points) }, { num: { v: 44, by: 0.5, unit: "m²", traps: [[0.11, "t1"], [0.44, "t2"], [11, "t3"]] } }],
      told: ([x], f) => x && { a: x[0] + "%", x: f.num(x[1], 2), b: x[2] + "%", y: f.num(x[3], 2), d: f.pct(x[4]) },
      solve: [() => [22, 10], 44] },
    { id: "11.3", look: "speed", guess: [3, 2], d3: { shape: "car", speed: 88, cut: "side", at: 50 }, view: { yaw: -26, pitch: 14, zoom: 1.25 }, chart: { x: "re", y: "cd", min: 0, max: 1400, ticks: [0, 400, 800, 1200], low: 0, high: 2.4 },
      knobs: { air: { from: 10, to: 70, step: 10, v: 70, say: "pct" } },
      scene: (v) => ({ visc: v.air }), note: (v) => String(v.air), take: (b) => [deepRe(b), b.gauge().cd],
      live: (b) => [["re", b.ready() ? deepRe(b) : NaN, "int"], ["cd", b.ready() ? b.gauge().cd : NaN, "c2"]],
      parts: [{ see: (b) => fallen(b.points) !== null, now: "points", keep: (b) => fallen(b.points) }, { num: { v: 172000, by: 3000, unit: "", traps: [[172, "t1"], [17200000, "t2"], [619200, "t3"]] } }],
      told: ([x], f) => x && { a: f.big(x[0]), x: f.num(x[1], 2), b: f.big(x[2]), y: f.num(x[3], 2) },
      solve: [() => [70, 10], 172000] },
    // nothing is solved here but a formula, and the lesson says so: the tunnel of this page takes the air as one that cannot be squeezed
    { id: "11.4", look: "speed", guess: [3, 1], sound: true,
      knobs: { kmh: { from: 0, to: 2500, step: 10, v: 900, say: "kmh" }, high: { from: 0, to: 18, step: 1, v: 0, say: "high" } },
      scene: () => one(null, 0.05, 0.02),
      live: (b) => { const o = sound(b.v); return [["sonic", o.c, "sonic"], ["mach", o.mach, "mach"], ["dense", o.dense, "dense"]]; },
      parts: [{ see: (b) => b.v.high === 0 && shown(sound(b.v).mach) === 0.3, now: "mach", keep: (b) => [b.v.kmh, sound(b.v).dense] }, { see: (b) => b.v.high === 11 && shown(sound(b.v).mach) === 0.85, now: "mach", keep: (b) => b.v.kmh }, { num: { v: 2.03, by: 0.03, unit: "", traps: [[1.76, "t1"], [7.32, "t2"], [0.49, "t3"]] } }],
      told: ([x, y], f) => x && y && { a: x[0], x: f.pct(x[1], 1), b: y },
      solve: [(b) => b.set("kmh", 370), (b) => { b.set("high", 11); b.set("kmh", 900); }, 2.03] },

    /* ---------- 12. Projects ---------- */
    /* own: the visitor builds this shape in the clay workshop and brings it back. start: the shape it begins with and is compared with,
       h: metres in one height of the tunnel, name: what the copy is called on the list of own shapes. Everything is a comparison with the
       start on the same grid, so the same shape passes on a phone and on a computer. */
    { id: "12.1", look: "speed", wind: 100 / 3.6, guess: [3, 0], d3: { speed: 88, visc: 5, cut: "side", at: 50 }, view: { yaw: -34, pitch: 16, zoom: 1.2 }, own: { start: "c_cabin", h: 10 }, v: { shape: "c_cabin" }, best: "down", as: "pct",
      scene: (v) => ({ shape: v.shape }), note: (v) => v.shape,
      arrows: (b) => [[AHEAD, size(b.gauge().push * 5), "drag", "f_drag"]],
      live: (b) => [["bulk", b.ready() ? b.gauge().vol * 1000 : NaN, "m3"], ["ofstart", against(b, "push"), "pct"]],
      record: (b) => (roomy(b) ? against(b, "push") : NaN),
      parts: [{ see: (b) => roomy(b) && shown(against(b, "push")) <= 0.6, now: "own1", keep: (b) => [b.gauge().vol * 1000, against(b, "push")] }, { num: { v: 15, by: 0.3, unit: "kWh", traps: [[25, "t1"], [10, "t2"], [54, "t3"]] } }],
      told: ([x], f) => x && { a: f.num(x[0], 1), x: f.pct(x[1]) },
      solve: [{ clay(l) { put(l.parts[0], [0, 0.115, 0], [0.25, 0.07, 0.074]); } }, 15] },
    { id: "12.2", look: "pressure", wind: 25, guess: [3, 1], d3: { pitch: 12, speed: 88, visc: 15, cut: "front", at: 56 }, view: { yaw: -42, pitch: 24, zoom: 1.1 }, own: { start: "c_glider", h: 15 }, v: { shape: "c_glider" }, best: "up", as: "times",
      scene: (v) => ({ shape: v.shape }), note: (v) => v.shape,
      arrows: (b) => [[UP, size(b.gauge().lift * b.gauge().area * 4), "lift", "f_lift"], [AHEAD, size(b.gauge().push * 4), "drag", "f_drag"]],
      live: (b) => [["carries", against(b, "press"), "times"], ["ld", b.ready() ? b.gauge().ld : NaN, "one"], ["better", against(b, "ld"), "times"]],
      record: (b) => (b.v.shape !== b.lesson.own.start && against(b, "press") >= 1 ? against(b, "ld") : NaN),
      parts: [{ see: (b) => b.v.shape !== b.lesson.own.start && shown(against(b, "press"), 1) >= 1 && shown(against(b, "ld"), 1) >= 1.5, now: "own2", keep: (b) => [b.gauge().ld, against(b, "ld")] }, { num: { v: 32, by: 0.5, unit: "min", traps: [[48, "t1"], [0.53, "t2"], [1920, "t3"]] } }],
      told: ([x], f) => x && { a: f.num(x[0], 1), x: f.num(x[1], 1) },
      solve: [{ clay(l) { put(l.parts[1], [-0.05, 0.03, 0], [0.18, 0.024, 0.39]); } }, 32] },
    { id: "12.3", look: "pressure", wind: 200 / 3.6, guess: [3, 2], d3: { speed: 88, visc: 15, cut: "side", at: 50 }, view: { yaw: -32, pitch: 16, zoom: 1.25 }, own: { start: "c_bare", h: 7 }, v: { shape: "c_bare" }, best: "up", as: "pct",
      scene: (v) => ({ shape: v.shape }), note: (v) => v.shape,
      arrows: (b) => { const p = b.gauge().press; return [[p > 0 ? DOWN : UP, size(Math.abs(p) * 12), "lift", p > 0 ? "f_down" : "f_lift"], [AHEAD, size(b.gauge().push * 4), "drag", "f_drag"]]; },
      live: (b) => [["presses", b.ready() ? pressing(b) : NaN, "pressed"], ["ofstart", against(b, "push"), "pct"]],
      record: (b) => (quick(b) ? pressing(b) : NaN),
      parts: [{ see: (b) => quick(b) && shown(pressing(b)) >= 0.2, now: "own3", keep: (b) => [pressing(b), against(b, "push")] }, { num: { v: 3.8, by: 0.1, unit: "g", traps: [[1.5, "t1"], [2.25, "t2"], [37.5, "t3"]] } }],
      told: ([x], f) => x && { x: f.pct(x[0]), y: f.pct(x[1]) },
      solve: [{ clay(l) { for (const [x, y, c, w] of [[-0.35, 0.085, 0.07, 0.15], [0.33, 0.215, 0.07, 0.15]]) l.parts.push({ k: "wing", at: [x, y, 0], size: [c, 0.02, w], turn: [0, 0, 30], edge: 0, soft: 0, pair: true, color: "#d8343c" }); l.parts.push({ k: "box", at: [0.33, 0.14, 0], size: [0.02, 0.07, 0.012], turn: [0, 0, 0], edge: 0.004, soft: 0, pair: true, color: "#262b34" }); } }, 3.8] },
  ];
  /* ---- the sums of chapters 10 to 12 ---- */
  // a racing car in a flat bend: `down` newtons of downforce at 200 km/h, more of them the faster it goes; tyres that hold 1.5 times what presses them
  function corner({ down, radius }) {
    const k = down / (200 / 3.6) ** 2, a = RACER.mass / radius - RACER.grip * k, top = RACER.top / 3.6, v = a > 0 ? Math.min(top, Math.sqrt(RACER.grip * RACER.mass * 9.81 / a)) : top;
    return { kmh: v * 3.6, flat: v >= top - 1e-9, press: k * v * v, side: RACER.mass * v * v / radius, g: v * v / radius / 9.81 };
  }
  // the probe of 10.2 by the rear wing of the racing car, when the air around it has settled
  function rear(b, x0, x1, y0) { const [x, y, z] = b.spot.at; return b.v.shape === "racer" && b.sure() && !b.spot.solid && x >= x0 && x <= x1 && y >= y0 && Math.abs(z - 0.5) < 0.13; }
  // what the walls at the ends give at one and the same angle of the flap: [which flap, how many times as much downforce]; 0 until both have been measured
  function plated(b) { let best = [b.v.flap, 0]; for (let i = 0; i < FLAP.length; i++) { const a = b.notes[i + ":0"], c = b.notes[i + ":1"]; if (a && c && a.press > 0.01 && c.press / a.press > best[1]) best = [i, c.press / a.press]; } return best; }
  // how much drag is gone when the flap is laid flat: [the steep one, the flat one, the part that is gone]
  function opened(b) { let best = [b.v.flap, 0, 0]; for (const p of [0, 1]) for (let i = 1; i < FLAP.length; i++) for (let j = 0; j < i; j++) { const a = b.notes[i + ":" + p], c = b.notes[j + ":" + p]; if (a && c && 1 - c.push / a.push > best[2]) best = [i, j, 1 - c.push / a.push]; } return best; }
  // two neighbouring grids, not the two coarsest, that give nearly the same: [grid, result, grid, result, how far apart]
  function settled(points) { for (let k = 1; k < points.length; k++) { const [a, x] = points[k - 1], [c, y] = points[k], d = Math.abs(x / y - 1); if (c > 48 && points.length > 2 && d <= 0.05) return [a, x, c, y, d]; } return null; }
  // the rhythm of the wake without units: the Strouhal number
  function rhythm(b) { const S = b.main; return S.charLength() / S.u0 / b.gauge().swing.period(); }
  // a cylinder that shuts much of the tunnel and one that shuts little, with rhythms that are far apart
  function tight(points) { for (const a of points) for (const c of points) if (a[0] >= 20 && c[0] <= 10 && a[1] / c[1] >= 1.15) return [a[0], a[1], c[0], c[1], a[1] / c[1] - 1]; return null; }
  // the Reynolds number in the 3D tunnel, rounded to tens
  function deepRe(b) { return Math.round(DEEP * 2 * Math.sqrt(b.gauge().area / Math.PI) / (1e-5 * 100 ** (b.v.air / 100)) / 10) * 10; }
  function fallen(points) { for (const a of points) for (const c of points) if (c[0] >= 1000 && a[1] / c[1] >= 1.5) return [a[0], a[1], c[0], c[1]]; return null; }
  // the standard atmosphere: 15 °C at the sea, 6.5 degrees less with every kilometre up to 11 km, then the same. dense: how much the air thickens where it is stopped, below the speed of sound
  function sound({ kmh, high }) { const T = 288.15 - 6.5 * Math.min(high, 11), c = Math.sqrt(1.4 * 287.05 * T), mach = kmh / 3.6 / c; return { T, c, mach, dense: mach < 1 ? (1 + 0.2 * mach * mach) ** 2.5 - 1 : 1 }; }
  // a shape of the visitor against the one the project starts with, both on the same grid
  function against(b, k) { const o = b.notes[b.lesson.own.start]; return b.ready() && o ? b.gauge()[k] / o[k] : NaN; }
  const mine = (b) => b.ready() && b.v.shape !== b.lesson.own.start;
  function roomy(b) { return mine(b) && b.gauge().floor && shown(against(b, "vol")) >= 0.9; }
  function pressing(b) { const o = b.notes[b.lesson.own.start]; return b.ready() && o ? b.gauge().press / o.push : NaN; }
  function quick(b) { return mine(b) && b.gauge().floor && shown(against(b, "push")) <= 2; }
  /* ---- the sums of chapters 7 to 9 ---- */
  // how much harder the wind pushes the cow of 7.1 than from the front. Before she has been measured from the front: what every grid gives within a tenth
  function cow(b) { return b.gauge().push / (b.notes[0] ? b.notes[0].push : COW); }
  function broad(b) { return b.gauge().area / (b.notes[0] ? b.notes[0].area : 0.05); }
  // the longest wing of 7.3 against the shortest, once both have been measured
  function longer(b) { const a = b.notes[0], c = b.notes[4]; return a && c ? c.ld / a.ld : null; }
  function van(b) { const o = b.notes["0:0"]; return o ? b.gauge().push / o.push : NaN; }
  // the light plane of 8.1 in steady flight: the numbers of a Cessna Skyhawk (drag without lift 0.0319, best L/D 11.6), the weight and the wing of 6.5
  function flight({ thrust, kmh }) {
    const v = kmh / 3.6, weight = PLANE.mass * 9.81, qs = 0.5 * AIR * v * v * PLANE.area, k = 1 / (4 * 0.0319 * 11.6 ** 2); let lift = weight, cl = 0, drag = 0, sin = 0;
    for (let i = 0; i < 20; i++) { cl = lift / qs; drag = qs * (0.0319 + k * cl * cl); sin = clamp((thrust - drag) / weight, -0.9, 0.9); lift = weight * Math.sqrt(1 - sin * sin); }
    return { v, weight, lift, cl, drag, climb: v * sin };
  }
  // an engine with a way out of 1.3 m² that flies at 80 m/s and blows the air out `blow` times as fast
  function jetOf(blow) { const mass = AIR * 1.3 * 80 * blow; return { mass, thrust: mass * 80 * (blow - 1) }; }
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
  // a part of a clay shape in another place and of another size, for the test
  function put(p, at, size) { p.at = at; p.size = size; }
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
  // full: a test comes at its end; exam: the exam of the whole course. Lessons with `d3` need the 3D tunnel. d3 here: all of them do, and the test too.
  const CHAPTERS = [
    { n: 1, full: true, lessons: ["1.1", "1.2", "1.3", "1.4", "1.5"] },
    { n: 2, full: true, lessons: ["2.1", "2.2", "2.3", "2.4"] },
    { n: 3, full: true, lessons: ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6"] },
    { n: 4, full: true, lessons: ["4.1", "4.2", "4.3", "4.4", "4.5", "4.6"] },
    { n: 5, full: true, lessons: ["5.1", "5.2", "5.3", "5.4", "5.5", "5.6"] },
    { n: 6, full: true, lessons: ["6.1", "6.2", "6.3", "6.4", "6.5"] },
    { n: 7, full: true, d3: true, lessons: ["7.1", "7.2", "7.3", "7.4"] },
    { n: 8, full: true, d3: true, lessons: ["8.1", "8.2", "8.3", "8.4"] },
    { n: 9, full: true, d3: true, lessons: ["9.1", "9.2", "9.3", "9.4", "9.5"] },
    { n: 10, full: true, lessons: ["10.1", "10.2", "10.3", "10.4"] },
    { n: 11, full: true, lessons: ["11.1", "11.2", "11.3", "11.4"] },
    { n: 12, exam: true, lessons: ["12.1", "12.2", "12.3"] },
  ];
  // what somebody had done before the course came: the old tasks went one after another, `n` of them are done
  const WAS = ["2.2", "3.1", "5.1", "1.4", "3.3", "5.6", "6.1", "6.2", null, "6.4", "10.1", "5.5", "4.1", "4.3", "4.6", "7.1", "7.2", "7.4"];
  const moved = (n) => WAS.slice(0, n).filter(Boolean);

  // the tests after a chapter: the right answers, in the order of the texts
  const TESTS = { 1: [1, 2, 0, 1, 2], 2: [0, 2, 1, 1, 0], 3: [2, 0, 1, 2, 1], 4: [0, 2, 1, 2, 0], 5: [1, 2, 0, 2, 1], 6: [1, 0, 2, 1, 2], 7: [1, 2, 0, 2, 1], 8: [0, 2, 1, 1, 2], 9: [1, 0, 2, 1, 2], 10: [2, 1, 0, 2, 1], 11: [1, 2, 0, 1, 0] };
  // the exam: 20 questions, 16 right answers to pass. From every chapter one of these two, and the rest from the tests. Two in a row belong to a chapter.
  const EXAM = { n: 20, pass: 16, keys: [1, 0, 2, 1, 0, 2, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1] };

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
    wake: ["Wikipedia, Wake turbulence", "https://en.wikipedia.org/wiki/Wake_turbulence"],
    induced: ["NASA, Induced drag", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/induced-drag-coefficient/"],
    winglet: ["NASA, Winglets", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/winglets/"],
    birds: ["Audubon, Why birds fly in a V", "https://www.audubon.org/magazine/why-birds-fly-v-formation-migration-science"],
    vform: ["Wikipedia, V formation", "https://en.wikipedia.org/wiki/V_formation"],
    four: ["NASA, Four forces on an airplane", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/four-forces-on-an-airplane/"],
    climb: ["NASA, Forces in a climb", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/forces-in-a-climb"],
    hawk: ["NASA SP-468, Data of aeroplanes", "https://www.nasa.gov/wp-content/uploads/static/history/SP-468/app-a2.htm"],
    prop: ["NASA, Propeller thrust", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/propeller-thrust/"],
    cfm: ["Wikipedia, CFM56 engine", "https://en.wikipedia.org/wiki/CFM_International_CFM56"],
    inlet: ["Patent US 3157104, Air inlet before the windscreen", "https://patents.google.com/patent/US3157104A/en"],
    spinoff: ["NASA Spinoff, Vans and trucks", "https://spinoff.nasa.gov/node/10568"],
    wheel: ["Chalmers, Wheels and the drag of cars", "https://research.chalmers.se/en/publication/510629"],
    windy: ["National Highways, Driving in high winds", "https://nationalhighways.co.uk/road-safety/travelling-in-severe-weather/travelling-in-high-winds/"],
    evs: ["fueleconomy.gov, Electric cars", "https://www.fueleconomy.gov/feg/atv-ev.shtml"],
    merc: ["Mercedes F1, Downforce explained", "https://mercedesamgf1.com/news/feature-downforce-in-formula-one-explained"],
    drs: ["Wikipedia, Drag reduction system", "https://en.wikipedia.org/wiki/Drag_reduction_system"],
    active: ["Silverstone, Active aero explained", "https://www.silverstone.co.uk/news/active-aero-explained-f101-beginners-guide-f1s-aerodynamics-2026"],
    tail: ["Wikipedia, Spoiler (car)", "https://en.wikipedia.org/wiki/Spoiler_(car)"],
    bend: ["OpenStax, Centripetal force", "https://openstax.org/books/university-physics-volume-1/pages/6-3-centripetal-force"],
    f1: ["Wikipedia, Formula One car", "https://en.wikipedia.org/wiki/Formula_One_car"],
    plates: ["SAE 2002-01-3292, End plates of a wing", "https://saemobilus.sae.org/content/2002-01-3292"],
    ends: ["F1technical, Endplates", "https://f1technical.net/features/20279"],
    grids: ["NASA, Examining spatial convergence", "https://www.grc.nasa.gov/www/wind/valid/tutorial/spatconv.html"],
    rich: ["Wikipedia, Richardson extrapolation", "https://en.wikipedia.org/wiki/Richardson_extrapolation"],
    block: ["West and Apelt 1982, Tunnel blockage", "https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/effects-of-tunnel-blockage-and-aspect-ratio-on-the-mean-flow-past-a-circular-cylinder-with-reynolds-numbers-between-104-and-105/2FF7B31C0A3D078B78C77821802B2F07"],
    walls: ["SAE 2025-01-8771, Blockage and road vehicles", "https://saemobilus.sae.org/articles/consideration-factors-influencing-blockage-corrections-road-vehicles-closed-jet-wind-tunnels-2025-01-8771"],
    ball: ["NASA, Drag of a sphere", "https://www.nasa.gov/aeronautics/aeronautics-stem/bga/drag-of-a-sphere/"],
    golf: ["Li et al. 2017, Flow past a rotating golf ball", "https://pmc.ncbi.nlm.nih.gov/articles/PMC6044256"],
    crisis: ["Wikipedia, Drag crisis", "https://en.wikipedia.org/wiki/Drag_crisis"],
    cars: ["Wikipedia, Drag coefficients of cars", "https://en.wikipedia.org/wiki/Automobile_drag_coefficient"],
    mach: ["NASA, Mach number", "https://www.grc.nasa.gov/www/k-12/airplane/mach.html"],
    tone: ["NASA, Speed of sound", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/speed-of-sound-interactive/"],
    sky: ["NASA, Earth atmosphere model", "https://www.grc.nasa.gov/www/k-12/airplane/atmosmet.html"],
    trans: ["Wikipedia, Transonic", "https://en.wikipedia.org/wiki/Transonic"],
    conc: ["Wikipedia, Concorde", "https://en.wikipedia.org/wiki/Concorde"],
    xl1: ["Wikipedia, Volkswagen XL1", "https://en.wikipedia.org/wiki/Volkswagen_XL1"],
    leq: ["NASA, Lift equation", "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/lift-equation/"],
  };
  const READ = {
    "1.1": ["disc", "tall", "town"], "1.2": ["props", "mflow", "flow"], "1.3": ["flow", "mflow", "town"], "1.4": ["dyn", "pitot", "bern"], "1.5": ["nbern", "bern"],
    "2.1": ["layer", "visc", "dust"], "2.2": ["visc", "sim"], "2.3": ["sim", "ntf"], "2.4": ["onset1", "onset2"],
    "3.1": ["shapes", "drag"], "3.2": ["rub", "wrub", "layer"], "3.3": ["bike1", "bike2", "eq"], "3.4": ["eq", "drag"], "3.5": ["drag", "doe", "feg"], "3.6": ["shapes", "drag"],
    "4.1": ["karman", "shed"], "4.2": ["aeol", "strou"], "4.3": ["karman", "shed"], "4.4": ["gertie", "unruh", "jfm", "lesson"], "4.5": ["draft", "pack"], "4.6": ["shed", "meter"],
    "5.1": ["turn", "wlift"], "5.2": ["wlift", "leq", "frost"], "5.3": ["equal", "wlift"], "5.4": ["incl", "leq"], "5.5": ["camber", "flap", "spoil"], "5.6": ["down", "incl"],
    "6.1": ["nld", "glide", "wld"], "6.2": ["nld", "incl"], "6.3": ["stall", "incl"], "6.4": ["nld", "camber"], "6.5": ["leq", "stall", "flap"],
    "7.1": ["eq", "drag"], "7.2": ["wake", "induced", "winglet"], "7.3": ["induced", "wld", "nld"], "7.4": ["birds", "vform"],
    "8.1": ["four", "climb", "hawk"], "8.2": ["prop", "four"], "8.3": ["prop", "cfm"], "8.4": ["nld", "wld", "glide"],
    "9.1": ["dyn", "inlet"], "9.2": ["spinoff", "shapes"], "9.3": ["wheel", "eq"], "9.4": ["windy", "eq"], "9.5": ["eq", "feg", "evs"],
    "10.1": ["down", "active", "drs"], "10.2": ["merc", "down", "tail"], "10.3": ["bend", "merc", "f1"], "10.4": ["plates", "ends", "winglet"],
    "11.1": ["grids", "rich"], "11.2": ["block", "walls"], "11.3": ["ball", "crisis", "golf", "sim"], "11.4": ["mach", "tone", "sky", "trans", "conc"],
    "12.1": ["cars", "xl1", "shapes"], "12.2": ["wld", "induced", "glide"], "12.3": ["merc", "down", "f1"],
  };
  for (const l of LESSONS) l.sources = (READ[l.id] || []).map((k) => SOURCES[k]);

  const api = { LESSONS, CHAPTERS, TESTS, EXAM, moved, bracket, doubled, pairOf, twice, peak, tone, way, calmer, needs, PLANE, fin, carCost, flight, jetOf, corner, sound, settled, tight, fallen, plated, opened, against, pressing, SPAN, FLAP, ROWS, CAR, PLATE, AIR, NU, nuOf, lesson: (id) => LESSONS.find((l) => l.id === id) };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelCourse = api;
})(typeof window !== "undefined" ? window : this);
