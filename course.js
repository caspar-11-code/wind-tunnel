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
  const PLATE = 0.12;                                         // the plate of lesson 3.4 in heights of the tunnel; it stands for one metre

  /* knobs: what can be changed: { from, to, step, v: at the start, say: how to write it }.
     shapes: ready shapes to choose from; draw: a pencil; probe: { x, y, lock }, lock = where it may go: "x" up and down only, "xy" nowhere.
     look: the colour of the picture; wind: the real wind in m/s that the numbers in brackets stand for.
     guess: how many answers, and the right one. parts: what has to be done, in any order:
       see: hold a condition for a moment; num: type a number { v, by, unit, traps: [[wrong, hint], ...] }.
       now: which number to show beside the condition; keep: what to remember for the words after the task.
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
    { id: "2.4", look: "curl", guess: [3, 1], chart: { x: "re", y: "swing", max: 90 },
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
    { id: "3.4", look: "speed", guess: [3, 1], chart: { x: "kmh", y: "newton", square: true, max: 100 },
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
  ];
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
    { n: 4, lessons: ["4.1", "4.3", "4.6"], guide: 5 },
    { n: 5, lessons: ["5.1", "5.5", "5.6"], guide: 2 },
    { n: 6, lessons: ["6.1", "6.2", "6.4", "10.1"], guide: 3 },
    { n: 7, lessons: ["7.1", "7.2", "7.4"], guide: 6, d3: true },
  ];
  const OLD = { "4.1": 13, "4.3": 14, "4.6": 15, "5.1": 3, "5.5": 12, "5.6": 6, "6.1": 7, "6.2": 8, "6.4": 10, "10.1": 11, "7.1": 16, "7.2": 17, "7.4": 18 };
  // what somebody had done before the course came: the old tasks went one after another, `n` of them are done
  const WAS = ["2.2", "3.1", "5.1", "1.4", "3.3", "5.6", "6.1", "6.2", null, "6.4", "10.1", "5.5", "4.1", "4.3", "4.6", "7.1", "7.2", "7.4"];
  const moved = (n) => WAS.slice(0, n).filter(Boolean);

  // the tests after a chapter: the right answers, in the order of the texts
  const TESTS = { 1: [1, 2, 0, 1, 2], 2: [0, 2, 1, 1, 0], 3: [2, 0, 1, 2, 1] };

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
  };
  const READ = {
    "1.1": ["disc", "tall", "town"], "1.2": ["props", "mflow", "flow"], "1.3": ["flow", "mflow", "town"], "1.4": ["dyn", "pitot", "bern"], "1.5": ["nbern", "bern"],
    "2.1": ["layer", "visc", "dust"], "2.2": ["visc", "sim"], "2.3": ["sim", "ntf"], "2.4": ["onset1", "onset2"],
    "3.1": ["shapes", "drag"], "3.2": ["rub", "wrub", "layer"], "3.3": ["bike1", "bike2", "eq"], "3.4": ["eq", "drag"], "3.5": ["drag", "doe", "feg"], "3.6": ["shapes", "drag"],
  };
  for (const l of LESSONS) l.sources = READ[l.id].map((k) => SOURCES[k]);

  const api = { LESSONS, CHAPTERS, OLD, TESTS, moved, bracket, doubled, pairOf, carCost, CAR, PLATE, AIR, NU, nuOf, lesson: (id) => LESSONS.find((l) => l.id === id) };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelCourse = api;
})(typeof window !== "undefined" ? window : this);
