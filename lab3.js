/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel: the bench of the lessons in the 3D tunnel.
   What lab.js is for the flat lessons, this file is for the
   lessons of chapters 7 to 12 in space: it puts a scene into the
   3D tunnel (view3d.js), keeps the mean forces, reads the probe,
   and says when the flow has settled. The page part (academy.js)
   uses both in the same way.

   Here are also the shapes that only the lessons use: a wing of
   any span, a propeller and a jet engine on their own, a van
   with another nose and tail, a single wheel, the rear wing of a
   racing car, and what the three projects of chapter 12 start
   from. Those three also open in the clay workshop.
   All numbers are in heights of the tunnel and in winds.
   ============================================================ */
"use strict";

(function (root) {
  const FROM = 2.5, NEED = 4.5;                               // heights of wind before the mean begins, and before it counts
  const LEAST = 12;                                           // and at least so many measurements
  const STILL = 10;                                           // readings of the probe before its number counts
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), RAD = Math.PI / 180;

  /* ---------------- shapes ---------------- */
  const GREY = "#e8edf5", RED = "#d8343c", DARK = "#1b1f27", GLASS = "#2f3d55", TYRE = "#23272f", STEEL = "#aeb7c4";
  const SPANS = [0.3, 0.45, 0.6, 0.75, 1.1], CHORD = 0.4;     // the wings of lesson 7.3; the last one goes from wall to wall, so it has no ends
  const NOSES = [0, 0.03, 0.06, 0.1, 0.16], TAILS = [0, 0.15, 0.3], LEFT = [1, 0.7, 0.35];       // the van of lesson 9.2: how long its round nose and its tail are, and how much of the end is left
  const VAN = { from: -0.3, to: 0.2, low: 0.04, high: 0.2, half: 0.1 };
  const FLAPS = [0, 15, 30, 45, 60];                          // the rear wing of lesson 10.4: how steep its flap is, in degrees
  const FAN = { r: 0.13 }, ENGINE = { k: 3.2, front: -0.0505 * 3.2, back: 0.036 * 3.2, in: 0.0262 * 3.2, out: 0.0215 * 3.2, r: 0.0285 * 3.2 };

  function makers(S) {
    const { cut, hull, spin, ball, disc, box, plate } = S, ring = (r, n = 24) => Array.from({ length: n }, (_, i) => [r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n)]);
    return {
      wing: (i) => ({ color: GREY, parts: [{ k: "wing", at: [0, 0, 0], size: [CHORD / 2, 0.028, SPANS[i] / 2] }] }),
      wheel: () => ({ floor: true, color: TYRE, parts: [disc([0, 0.14, 0], [0.14, 0.14, 0.055], { edge: 0.014 }), cut([ring(0.088), ...[0, 1, 2, 3, 4].map((k) => ring(0.02, 10).map(([x, y]) => [x + 0.052 * Math.cos(1.2566 * k + 1.57), y + 0.052 * Math.sin(1.2566 * k + 1.57)]))].map((l) => l.map(([x, y]) => [x, y + 0.14])), { z: 0.053, deep: 0.004, edge: 0.0012, twin: true, color: STEEL, skin: true })] }),
      fan() {
        const blade = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[0.02, 0.008], [0.05, 0.0135], [0.085, 0.0125], [0.115, 0.008], [0.127, 0.003], [0.127, -0.003], [0.115, -0.0075], [0.085, -0.0095], [0.05, -0.009], [0.02, -0.007]].map(([r, w]) => [r * c - w * s, r * s + w * c]); };
        return {
          color: GREY, engines: [{ k: "prop", at: [0, 0, 0], r: FAN.r, hub: 0.2, way: -1 }],
          parts: [ball([0.05, 0, 0], [0.085, 0.026, 0.026]), { ...spin([[-0.045, 0.0015], [-0.038, 0.012], [-0.022, 0.021], [0, 0.0255], [0.004, 0]]), color: RED, skin: true }, ...[0, 1, 2].map((k) => cut([blade(0.5 + k * 2.0944)], { from: "front", x: 0, deep: 0.0055, edge: 0.005, color: DARK, skin: true, on: 0 }))],
          paint: [box([0.075, 0, 0], [0.006, 0.05, 0.05], { color: RED })],
        };
      },
      engine() {
        const q = ENGINE.k, big = (l) => l.map((p) => p.map((v) => v * q));
        return {
          color: GREY, engines: [{ k: "jet", at: [0, 0, 0], r: ENGINE.r, in: ENGINE.in, out: ENGINE.out, front: ENGINE.front, back: ENGINE.back }],
          parts: [
            { ...spin(big([[-0.0505, 0.0262], [-0.03, 0.0285], [0, 0.0285], [0.036, 0.0215], [0.036, 0], [-0.0505, 0]])), flow: true },
            { ...spin(big([[-0.0505, 0.0205], [-0.049, 0.0238], [-0.043, 0.0265], [-0.022, 0.0282], [0.008, 0.0272], [0.036, 0.0215], [0.036, 0], [-0.03, 0], [-0.03, 0.0165], [-0.044, 0.0168], [-0.049, 0.018]]), { hollow: true }), color: "#1f4fa8", skin: true },
            { ...spin(big([[-0.0465, 0.0004], [-0.0415, 0.004], [-0.0305, 0.0068], [-0.0305, 0]])), color: "#39414f", skin: true, on: 0 },
            { ...spin(big([[-0.0355, 0], [-0.0355, 0.0166], [-0.0275, 0.0166], [-0.0275, 0]])), edge: 0.002, color: "#242b37", skin: true, on: 0 },
            { ...spin(big([[0.018, 0.0165], [0.043, 0.0142], [0.055, 0.0095], [0.07, 0.0005]])), color: "#6d7684", skin: true },
          ],
          paint: [
            cut([ring(0.0182 * q)], { from: "front", x: -0.038 * q, deep: 0.0135 * q, color: "#222a37" }), cut([ring(0.03 * q)], { from: "front", x: -0.048 * q, deep: 0.0055 * q, color: STEEL }),
            cut(Array.from({ length: 10 }, (_, i) => { const a = 2 * Math.PI * i / 10, p = (r, b) => [r * q * Math.cos(a + b), r * q * Math.sin(a + b)]; return [p(0.0068, 0), p(0.0157, 0.22), p(0.0157, 0.48), p(0.0068, 0.3)]; }), { from: "front", x: -0.0355 * q, deep: 0.004 * q, color: STEEL, on: 0 }),
          ],
        };
      },
      // the rear wing of a racing car: the tail of a wing that lifts points down, this one's points up. plates: the walls at its ends.
      // As thick as two cells of the coarsest grid, or the air would leak through it.
      spoiler(i, plates) {
        const a = FLAPS[i] * RAD, line = [[-0.17, 0.006], [-0.1, -0.004], [0.03, 0], ...[1, 2, 3].map((k) => [0.03 + 0.13 * k / 3 * Math.cos(a * (0.6 + 0.4 * k / 3)), 0.13 * k / 3 * Math.sin(a * (0.6 + 0.4 * k / 3))])];
        return { color: GREY, parts: [plate(line, 0.011, { deep: 0.25, edge: 0.004 }), ...(plates ? [box([0, 0.02, 0.255], [0.19, 0.095, 0.011], { edge: 0.006, twin: true, color: RED })] : [])] };
      },
      // where the projects of chapter 12 begin. 12.1: a tall box on four wheels
      cabin: () => ({
        floor: true, color: "#e0a13c",
        parts: [box([0, 0.17, 0], [0.1, 0.125, 0.1], { edge: 0.008 }), disc([-0.06, 0.04, 0.095], [0.04, 0.04, 0.016], { edge: 0.006, twin: true, color: TYRE }), disc([0.06, 0.04, 0.095], [0.04, 0.04, 0.016], { edge: 0.006, twin: true, color: TYRE })],
        paint: [box([-0.1, 0.225, 0], [0.02, 0.04, 0.08], { color: GLASS }), box([-0.02, 0.225, 0.1], [0.055, 0.04, 0.02], { twin: true, color: GLASS }), box([-0.1, 0.085, 0.072], [0.02, 0.012, 0.016], { twin: true, color: "#fff3cf" })],
      }),
      // 12.2: a glider with a wing that is much too short. A thicker or narrower one hardly carries in air this sticky, and then its length changes nothing
      glider: () => ({
        color: GREY,
        parts: [ball([0, 0, 0], [0.3, 0.05, 0.05]), { k: "wing", at: [-0.05, 0.03, 0], size: [0.18, 0.028, 0.15] }, box([0.27, 0.035, 0], [0.04, 0.013, 0.09], { edge: 0.006, color: RED }), box([0.27, 0.07, 0], [0.035, 0.05, 0.013], { edge: 0.006, color: RED })],
        paint: [ball([-0.19, 0.035, 0], [0.075, 0.03, 0.05], { color: GLASS })],
      }),
      // 12.3: a racing car without its wings
      bare: () => ({
        floor: true, color: "#2f7fd6",
        parts: [
          hull({ up: [[-0.36, 0.06], [-0.2, 0.095], [-0.05, 0.13], [0.05, 0.14], [0.2, 0.115], [0.34, 0.08]], low: [[-0.36, 0.045], [0.34, 0.045]], wide: [[-0.36, 0.018], [-0.2, 0.035], [-0.05, 0.06], [0.1, 0.06], [0.34, 0.025]], edge: 0.02 }),
          ball([-0.02, 0.145, 0], [0.025, 0.025, 0.022], { color: "#f4c430" }),
          disc([-0.23, 0.052, 0.115], [0.052, 0.052, 0.022], { edge: 0.01, twin: true, color: TYRE }), disc([0.22, 0.055, 0.112], [0.055, 0.055, 0.026], { edge: 0.01, twin: true, color: TYRE }),
        ],
      }),
      // the same box every time, with a nose of its own length of rounding and, behind it, a tail that gets narrower
      van(i, j) {
        const R = NOSES[i], L = TAILS[j], left = LEFT[j], { from: x0, to: x1, low: y0, high: h, half: w } = VAN, X = R ? Array.from({ length: 9 }, (_, k) => x0 + R * (1 - Math.cos(Math.PI * k / 16))) : [x0], up = [], low = [], wide = [];
        X.push(x1); if (L) for (let k = 1; k <= 5; k++) X.push(x1 + L * k / 5);
        for (const x of X) {
          const a = R && x < x0 + R ? Math.sqrt(Math.max(0.02, 1 - ((x0 + R - x) / R) ** 2)) : 1, e = x > x1 ? 1 - (1 - left) * Math.pow((x - x1) / L, 1.4) : 1, k = Math.min(1, R / 0.06);
          up.push([x, y0 + h * (0.35 + 0.65 * (1 - k * 0.7 * (1 - a))) - h * (1 - e) * 0.75]); low.push([x, y0 + h * (1 - e) * 0.25]); wide.push([x, w * (1 - 0.6 * k * (1 - a)) * e]);
        }
        const tyre = (x) => disc([x, 0.0385, 0.086], [0.0385, 0.0385, 0.0165], { edge: 0.006, twin: true, color: TYRE, skin: true }), hub = (x) => disc([x, 0.0385, 0.101], [0.019, 0.019, 0.004], { edge: 0.002, twin: true, color: STEEL, skin: true });
        return {
          floor: true, color: "#f4f6fa", view: { yaw: -38, pitch: 18, zoom: 1.15 },
          parts: [hull({ up, low, wide, edge: 0.006 }), tyre(-0.175), tyre(0.125), hub(-0.175), hub(0.125)],
          paint: [
            box([x0 + 0.02, 0.185, 0], [0.055 + R * 0.35, 0.03, 0.084], { color: GLASS }), box([-0.175, 0.185, 0.1], [0.055, 0.028, 0.03], { twin: true, color: GLASS }),
            box([x0, 0.075, 0.075], [0.03 + R * 0.3, 0.0095, 0.018], { twin: true, color: "#fff3cf" }), box([0.0, 0.105, 0.1], [0.4, 0.006, 0.03], { twin: true, color: RED }), box([x1 + 0.02 + L, 0.1, 0], [0.012, 0.02, 0.12], { color: RED }),
          ],
        };
      },
    };
  }
  // c_wing:3, c_van:2:1. Made when first asked for; the name stays, so the picture of it is made once.
  function shape(T, name) {
    if (T.SHAPES[name]) return T.SHAPES[name];
    const [kind, ...n] = name.slice(2).split(":"), of = makers(root.WindTunnelShapes || require("./shapes3d.js"));
    return (T.SHAPES[name] = { hidden: true, ...of[kind](...n.map(Number)) });
  }

  /* ---------------- the bench ---------------- */
  // get(): the 3D tunnel of the page (view3d.js), or null while it is on its way.
  function createBench(get) {
    const B = { deep: true, sims: [], v: {}, pace: 1, rush: 0, job: null, points: [], race: null, spot: null, notes: {}, grid: 0, need: NEED, lesson: null, loud: false };     // grid: how many cells had the tunnel the notes come from; loud: the arrows are drawn
    let sum = null, body = null, set = "";         // the mean forces since the flow settled; the body they belong to; the scene in words
    const T = () => root.WindTunnel3D;
    const scene = () => { const l = B.lesson; return { ...l.d3, ...(l.scene ? l.scene(B.v) : {}) }; };
    const again = () => { sum = null; if (B.spot) B.spot.n = 0; };
    // the engine of a shape pulls or blows as the lesson says
    function engine(o) {
      const [e] = T().SHAPES[o.shape].engines || [];
      if (!e) return;
      if (o.pull !== undefined) e.pull = o.pull;
      if (o.blow !== undefined) e.blow = o.blow;
    }
    const plain = ({ pull, blow, works, ...o }) => o;
    const hooks = {
      works: true,
      tap: null,
      meter(f, blown, b) {
        if (b.mask.length !== B.grid) { B.grid = b.mask.length; B.notes = {}; }      // another grid: what was measured on the old one is no longer compared with
        if (blown < FROM) { sum = null; return; }
        body = b;
        sum = sum && sum.f.length === f.length ? { k: sum.k + 1, f: sum.f.map((v, i) => v + (f[i] - v) / (sum.k + 1)) } : { k: 1, f: f.slice() };
        if (!B.ready()) return;
        const l = B.lesson, g = B.gauge();
        if (l.note) B.notes[l.note(B.v)] = { ...B.v, ...g };     // what each setting has given, to compare with
        if (l.take) { const p = l.take(B), at = p && B.points.findIndex((q) => q[0] === p[0]); if (p) { if (at >= 0) B.points[at] = p; else B.points.push(p); B.points.sort((a, c) => a[0] - c[0]); } }
      },
      arrows: () => (B.loud && B.lesson.arrows ? B.lesson.arrows(B) : []),
    };
    const wait = () => { const x = get(); return x && set ? x.blown : 0; };
    // a lesson begins: first its numbers, and once the 3D tunnel is there, its scene. tap(x, y): a click on the picture
    B.load = (l, v) => { B.lesson = l; B.v = { ...v }; B.points = []; B.notes = {}; B.grid = 0; B.spot = null; B.loud = false; sum = null; set = ""; };
    B.show = (tap) => {
      const o = scene();
      if (o.shape.startsWith("c_")) shape(T(), o.shape);
      engine(o);
      hooks.works = o.works !== false; hooks.tap = tap || null; set = JSON.stringify(o);
      get().show(plain(o), B.lesson.view, hooks);
    };
    B.set = (key, x) => {
      B.v[key] = x;
      const three = get(); if (!three || !set) return;
      const o = scene(), was = JSON.parse(set), now = JSON.stringify(o);
      if (now === set) return;                                // only the sums of the lesson have changed, the tunnel goes on
      set = now;
      if (o.shape.startsWith("c_")) shape(T(), o.shape);
      engine(o); hooks.works = o.works !== false;
      const other = ["pull", "blow", "works"].some((k) => o[k] !== was[k]), air = other || ["shape", "pitch", "yaw", "speed", "visc"].some((k) => o[k] !== was[k]);
      three.tune(plain(o), other);
      if (air) again();
      if (B.spot) { const a = { side: 2, top: 1, front: 0 }[o.cut]; if (a !== undefined && !air) { B.spot.at[a] = o.at / 100 * (a ? 1 : 2); B.look(B.spot.at); } }
    };
    B.now = scene;                                            // what is in the tunnel: shape, pitch, cut
    B.restart = () => { const three = get(); if (three) three.restart(); again(); };
    // how far the flow has settled, 0 to 1
    B.part = () => clamp(wait() / B.need, 0, 1);
    B.ready = () => wait() >= B.need && !!sum && sum.k >= LEAST;
    // drag, lift and side as coefficients, and as areas (times the area of the front), which is what a push is counted with; press: the
    // same for what presses the body down; vol: how much room it takes, in cubes as high as the tunnel;
    // along, across: the same in the axes of a body that stands aslant; wheels: their share of the drag
    B.gauge = () => {
      if (!sum) return { cd: NaN, lift: NaN, side: NaN, area: NaN, push: NaN, press: NaN, vol: NaN, each: [], wheels: NaN, along: NaN, across: NaN, ld: NaN };
      const f = sum.f, a = body.area, yaw = (scene().yaw || 0) * RAD;
      return {
        cd: f[0], lift: f[1], side: f[2], area: a, push: f[0] * a, press: -f[1] * a, vol: body.count / (body.mask.length / 2), floor: !!T().SHAPES[scene().shape].floor, ld: f[1] / f[0], wheels: body.wheels && f[0] > 0.01 ? f[3] / f[0] : NaN, each: body.wheels ? [] : f.slice(3).filter((v, i) => i % 2 === 0),
        along: (f[0] * Math.cos(yaw) - f[2] * Math.sin(yaw)) * a, across: (f[0] * Math.sin(yaw) + f[2] * Math.cos(yaw)) * a,
      };
    };
    B.ratio = () => NaN;
    B.re = () => NaN;
    /* ---- the probe: at = [along, up, across] ---- */
    B.look = (at) => {
      const was = B.spot;
      B.spot = { ...(was || { v: NaN, p: NaN, vx: NaN, vy: NaN, vz: NaN, solid: false }), at: at.slice(), n: 0 };
      const three = get(), mine = B.spot;
      if (!three) return;
      three.feel(mine.at, (r, blown) => {
        if (B.spot !== mine) return;
        mine.solid = !r;
        if (!r) { mine.n = 0; return; }
        const now = { vx: r[0], vy: r[1], vz: r[2], v: Math.hypot(r[0], r[1], r[2]), p: r[3] };
        mine.n = blown < FROM ? 1 : Math.min(mine.n + 1, 40);
        for (const k in now) mine[k] = mine.n === 1 ? now[k] : mine[k] + (now[k] - mine[k]) / mine.n;
      });
    };
    B.sure = () => B.part() >= 1 && !!B.spot && !B.spot.solid && B.spot.n >= STILL;
    B.leave = () => { const three = get(); if (three) three.feel(null); B.spot = null; set = ""; };
    return B;
  }

  const api = { createBench, makers, shape, SPANS, CHORD, NOSES, TAILS, FLAPS, FAN, ENGINE, FROM, NEED, STILL };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelLab3 = api;
})(typeof window !== "undefined" ? window : this);
