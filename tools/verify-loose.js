/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Checks the dangling parts of the cow (loose3d.js) on the processor:
     node tools/verify-loose.js
   Nothing may stretch, fall through the body, stop moving or cost much time, whichever way the cow is turned.
   Her goggles go on from 60 km/h, come off below and lie on the head. */
"use strict";
const T = require("../sim3d.js"), L = require("../loose3d.js");
let failed = 0;
const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? "PASS  " : "FAIL  ") + name + (note === undefined ? "" : "  (" + note + ")")); };
const shape = T.SHAPES.cow, clay = T.compile(shape, true), ground = 1 / 64;
const spread = (list) => Math.hypot(...[0, 1, 2].map((k) => Math.max(...list.map((p) => p[k])) - Math.min(...list.map((p) => p[k]))));

let stretch = 0, deep = 0, still = 9, wild = 0, calm = 9, turnedOver = 0, sane = true;
const busy = [];
for (const wind of [0, 0.85, 1]) for (const yaw of [0, 45, 90, 180, -90]) {
  const body = L.create(shape.loose, clay);
  body.place(T.pose(shape, 0, yaw), ground);
  const tails = body.ropes.filter((r) => !r.free), seen = tails.map(() => []), drop = [];
  for (let f = 0; f < 900; f++) {                               // 15 seconds at 60 frames a second
    const t0 = performance.now();
    body.move(1 / 60, wind); const data = body.skin();
    busy.push(performance.now() - t0);
    if (f < 120) continue;
    if (f % 30 === 0 && !data.every(Number.isFinite)) sane = false;
    tails.forEach((r, k) => {
      seen[k].push(body.into(r.p[r.n - 1]));
      for (let i = 1; i < r.n; i++) stretch = Math.max(stretch, Math.hypot(...[0, 1, 2].map((a) => r.p[i][a] - r.p[i - 1][a])) / r.seg - 1);
      for (let i = 2; i < r.n; i++) deep = Math.max(deep, -clay.dist(...body.into(r.p[i])));
    });
    drop.push(body.bags[0].d.slice());
  }
  // every second of the run has to have some movement in it
  for (const list of [...seen, drop]) for (let k = 0; k + 60 <= list.length; k += 60) { const s = spread(list.slice(k, k + 60)); if (list === drop) calm = Math.min(calm, s); else still = Math.min(still, s); }
  wild = Math.max(wild, ...drop.map((d) => Math.hypot(...d)));
}
check("the numbers stay finite", sane);
check("ropes keep their length", stretch < 0.05, (100 * stretch).toFixed(1) + " %");
check("tail and tongue stay out of the body", deep < 0.004, deep.toFixed(4));
check("tail and tongue never stop moving", still > 0.006, "least in a second " + still.toFixed(4));
check("the udder never stops moving and stays on", calm > 0.003 && wild < 0.035, calm.toFixed(4) + " to " + wild.toFixed(4));
const usual = busy.sort((a, b) => a - b)[busy.length >> 1];                 // the median: another busy program must not fail this
check("a frame is cheap", usual < 0.6, usual.toFixed(3) + " ms");

// the wind carries the tail with it: it points downwind whichever way the cow stands
for (const yaw of [0, 90, 180, -90]) {
  const body = L.create(shape.loose, clay), r = body.ropes[0]; let x = 0;
  body.place(T.pose(shape, 0, yaw), ground);
  for (let f = 0; f < 600; f++) { body.move(1 / 60, 1); if (f >= 180) x += (r.p[r.n - 1][0] - r.p[0][0]) / 420; }
  // turned round, the rump is right behind the tail and stops it: it leans on the body and may not point into the wind
  check("turned by " + yaw + "°: the tail blows with the wind", x > (yaw === 180 ? 0 : 0.05), x.toFixed(3));
}
// the stronger the wind, the further the tail and the tongue are carried along and the quicker and wider they flutter
for (const yaw of [0, 90]) {
  const all = [0, 0.3, 0.6, 1, 1.8].map((wind) => {
    const body = L.create(shape.loose, clay), ropes = body.ropes.filter((r) => !r.free), rec = ropes.map(() => []); let worst = 0;
    body.place(T.pose(shape, 0, yaw), ground);
    for (let f = 0; f < 720; f++) { body.move(1 / 60, wind); if (f < 120) continue; ropes.forEach((r, k) => { rec[k].push(r.p[r.n - 1].map((v, a) => v - r.p[0][a])); for (let i = 2; i < r.n; i++) worst = Math.max(worst, -clay.dist(...body.into(r.p[i]))); }); }
    return { worst, ropes: rec.map((q) => { const m = [0, 1, 2].map((a) => q.reduce((s, p) => s + p[a], 0) / q.length); return { up: m[1], sway: Math.sqrt(q.reduce((s, p) => s + Math.hypot(...p.map((v, a) => v - m[a])) ** 2, 0) / q.length), way: q.slice(1).reduce((s, p, i) => s + Math.hypot(...p.map((v, a) => v - q[i][a])), 0) / (q.length / 60) }; }) };
  });
  for (const [k, name] of [[0, "tail"], [1, "tongue"]]) {
    const o = all.map((x) => x.ropes[k]), grows = (f) => o.every((x, i) => !i || f(x) > f(o[i - 1]));
    check("turned by " + yaw + "°: the " + name + " rises, swings wider and flutters quicker, the stronger the wind", grows((x) => x.up) && grows((x) => x.sway) && grows((x) => x.way) && o[3].way > 4 * o[0].way && o[3].sway > 1.7 * o[0].sway, o.map((x) => [x.up, x.sway, x.way].map((v) => v.toFixed(2)).join("/")).join("  "));
  }
  check("turned by " + yaw + "°: and they stay out of the body", all.every((x) => x.worst < 0.005), Math.max(...all.map((x) => x.worst)).toFixed(4));
}
{ // turning the cow swings what hangs on it
  const body = L.create(shape.loose, clay), tip = () => body.ropes[0].p[8].slice(), pose = (a) => body.place(T.pose(shape, 0, a), ground);
  pose(0); for (let f = 0; f < 200; f++) body.move(1 / 60, 0.8);
  const a = tip(); for (let k = 1; k <= 15; k++) { pose(6 * k); body.move(1 / 60, 0.8); } const b = tip();
  check("turning the cow takes the tail along", Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.15);
}
{ // triangles look outwards, so nothing is drawn inside out
  const body = L.create(shape.loose, clay); body.place(T.pose(shape, 0, 0), ground); for (let f = 0; f < 200; f++) body.move(1 / 60, 0.8, 100);
  const d = body.skin(), v = (i, k) => [d[9 * i + k], d[9 * i + k + 1], d[9 * i + k + 2]]; let bad = 0;
  for (let i = 0; i < body.index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => v(body.index[i + k], 0)), n = v(body.index[i], 3), u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]);
    if ((u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2] < 0) bad++;
  }
  check("the skin faces outwards", bad / (body.index.length / 3) < 0.03, bad + " of " + body.index.length / 3);
}
{ // the goggles: on from 60 km/h, off below, on the head and not in it, and they go where the head goes
  const list = shape.loose.map((l) => ({ ...l, at: l.at.slice() })), body = L.create(list, clay), w = body.worn[0], n = w.pos.length / 3, run = (kmh, s) => { for (let t = 0; t < s; t += 1 / 60) body.move(1 / 60, 0.5, kmh); return w.t; };
  const points = () => { const d = body.skin(); return Array.from({ length: n }, (_, i) => Array.from(d.subarray(9 * (w.first + i), 9 * (w.first + i) + 9))); };
  body.place(T.pose(shape, 0, 0), ground);
  const calm = run(59, 2), none = spread(points()), half = run(60, 0.3), on = run(60, 1), worn = points(), size = spread(worn);
  check("goggles: none at 59 km/h, on at 60", calm === 0 && none < 1e-6 && half > 0.3 && half < 0.7 && on === 1 && size > 0.08 && size < 0.2, [calm, half.toFixed(2), on, size.toFixed(3)].join(" "));
  const is = (p, hex) => [1, 3, 5].every((k, i) => Math.abs(p[6 + i] - parseInt(hex.slice(k, k + 2), 16) / 255) < 0.003), far = (p) => clay.dist(p[0], p[1], p[2]), glass = worn.filter((p) => is(p, "#d3edf7") || is(p, "#1d1a18")).map(far), strap = worn.filter((p) => is(p, "#4b2d18")).map(far);
  check("goggles: the glass is in front of the eyes, the strap lies on the head", glass.length > 300 && Math.min(...glass) > 0.002 && strap.length > 300 && Math.min(...strap) > -0.008 && Math.max(...strap) < 0.016, [Math.min(...glass), Math.min(...strap), Math.max(...strap)].map((v) => v.toFixed(4)).join(" "));
  const even = worn.filter((p) => p[2] > 0.01).length - worn.filter((p) => p[2] < -0.01).length; check("goggles: both sides alike", Math.abs(even) < 12, even);
  list.find((l) => l.k === "goggles").at[1] += 0.05; const up = points(); check("goggles: they move with the head", up.every((p, i) => Math.abs(p[1] - worn[i][1] - 0.05) < 1e-5));
  const off = run(20, 1); check("goggles: and come off when the wind drops", off === 0 && spread(points()) < 1e-6);
  run(100, 1); body.reset(); check("goggles: a new start is without them", w.t === 0);
}
{ // the geese change places without touching, and each of them leads
  const G = T.SHAPES.geese, birds = L.flock(G.apart), led = new Set(), n = G.apart.length;
  const one = { ...G, parts: G.parts.filter((p) => p.bird === 0).map((p) => ({ ...p, at: [p.at[0] - G.apart[0][0], p.at[1], p.at[2] - G.apart[0][1]] })), paint: [] };
  const bird = T.compile(one, true), skin = T.surface(bird, 0.02), pts = []; for (let i = 0; i < skin.count; i++) pts.push([0, 1, 2].map((a) => skin.data[9 * i + a]));
  const spot = (k) => [G.apart[k][0] + birds.by[3 * k], birds.by[3 * k + 1], G.apart[k][1] + birds.by[3 * k + 2]];
  let gap = 9, jump = 0, moving = 0, frames = 0, wide = 0, last = G.apart.map((_, k) => spot(k));
  for (let t = 0; t < 10 * (L.TURN.every + L.TURN.lasts); t += 0.05) {
    frames++; led.add(birds.who[0]);
    if (!birds.move(0.05)) continue;
    moving++;
    const at = last.map((_, k) => spot(k));
    at.forEach((p, k) => { jump = Math.max(jump, Math.hypot(...p.map((v, a) => v - last[k][a]))); wide = Math.max(wide, Math.abs(p[0]), Math.abs(p[2])); }); last = at;
    if (moving % 4) continue;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && Math.hypot(...at[i].map((v, a) => v - at[j][a])) < 0.34) for (const p of pts) gap = Math.min(gap, bird.dist(...p.map((v, a) => v + at[i][a] - at[j][a])));
  }
  check("geese: every one of the five leads", led.size === n, [...led].join(" "));
  check("geese: they never touch on the way", gap > 0.01, gap.toFixed(4));
  check("geese: no jumps, and they stay in the tunnel", jump < 0.02 && wide < 0.36, jump.toFixed(4) + ", " + wide.toFixed(3));
  const free = G.apart.map((_, k) => spot(k)).every(([x, y, z]) => Math.abs(y) < 1e-6 && G.apart.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1e-6));
  check("geese: between the turns all five places are taken", free && new Set(birds.who).size === n && moving / frames > 0.2 && moving / frames < 0.45, (moving / frames).toFixed(2));
  birds.reset(); check("geese: a question starts with everyone at home", birds.by.every((v) => v === 0) && birds.who.every((b, k) => b === k));
}
console.log(failed ? failed + " checks failed" : "All checks passed");
process.exit(failed ? 1 : 0);
