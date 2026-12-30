/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Checks the dangling parts of the cow (loose3d.js) on the processor:
     node tools/verify-loose.js
   Nothing may stretch, fall through the body, stop moving or cost much time, whichever way the cow is turned. */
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
{ // turning the cow swings what hangs on it
  const body = L.create(shape.loose, clay), tip = () => body.ropes[0].p[8].slice(), pose = (a) => body.place(T.pose(shape, 0, a), ground);
  pose(0); for (let f = 0; f < 200; f++) body.move(1 / 60, 0.8);
  const a = tip(); for (let k = 1; k <= 15; k++) { pose(6 * k); body.move(1 / 60, 0.8); } const b = tip();
  check("turning the cow takes the tail along", Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.15);
}
{ // triangles look outwards, so nothing is drawn inside out
  const body = L.create(shape.loose, clay); body.place(T.pose(shape, 0, 0), ground); for (let f = 0; f < 200; f++) body.move(1 / 60, 0.8);
  const d = body.skin(), v = (i, k) => [d[9 * i + k], d[9 * i + k + 1], d[9 * i + k + 2]]; let bad = 0;
  for (let i = 0; i < body.index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => v(body.index[i + k], 0)), n = v(body.index[i], 3), u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]);
    if ((u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2] < 0) bad++;
  }
  check("the skin faces outwards", bad / (body.index.length / 3) < 0.03, bad + " of " + body.index.length / 3);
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
