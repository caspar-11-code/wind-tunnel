/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: shapes the visitor builds out of clay.
   No page and no drawing here, so tools/verify-clay.js can test
   all of it in Node. The gestures and buttons are in build3d.js.

   A lump is the shape while it is being worked on:
     floor   it stands on the road
     parts   { k, at, size, turn, edge, keel, soft, pair, color, draw, skin },
             see sim3d.js; pair: away from the middle it has a twin on the
             other side; skin: too thin for the wind, which sees a stand-in
     air     those stand-ins and the ones for the cow's tail; twin: when
             its part has a twin, so has it
     marks   paint; loose: tail, udder, tongue, goggles
             all three are held by a part and go and turn where it goes

   A lump also fits into a line of text, for the browser's memory
   and for links. Version 1 of that text must be readable for ever.
   ============================================================ */
"use strict";

(function (root) {
  const T = typeof module !== "undefined" && module.exports ? require("./sim3d.js") : root.WindTunnel3D;
  const S2 = typeof module !== "undefined" && module.exports ? require("./sim.js") : root.WindTunnelSim;
  const KINDS = ["ball", "box", "disc", "wing", "cut", "spin", "hull"];      // the order is part of the saved text: add at the end only
  const MIN = 0.012, MAX = 0.4;                               // half sizes; anything thinner would fall between the cells of the coarsest grid
  const MOST = 48;                                            // parts in one lump
  const LINES = 8, DOTS = 96, ALL = 500;                      // drawings: outlines and points in one, points in the whole lump
  const SHARP = 0.006, SOFT = 0.06;                           // the edge a new angular body gets; the widest joint
  const CLAY = "#d9a27e";                                     // the colour of a new lump
  const magnet = (p) => clamp(0.4 * p.size[2], 0.012, 0.03);  // this close to the middle a part jumps onto it and has no twin
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  // Where clay may be, in the shape's own coordinates: far enough from the walls, however the shape is turned.
  const room = (floor) => ({ lo: [-0.42, floor ? -0.004 : -0.35, -0.4], hi: [0.42, floor ? 0.7 : 0.35, 0.4] });

  // The name a visitor gives to a shape. It also comes with links and files from anywhere, so only a short plain line is left of it.
  const NAME = 24;
  const called = (text) => (typeof text !== "string" ? "" : Array.from(text.slice(0, 400).normalize("NFC").replace(/\s+/g, " ").replace(/\p{C}/gu, "").trim()).slice(0, NAME).join("").trim());

  const drawn = (k) => k === "cut" || k === "spin" || k === "hull";
  const copy = (p) => ({ ...p, at: p.at.slice(), size: p.size && p.size.slice(), turn: p.turn && p.turn.slice(), ...(p.rims ? { rims: { ...p.rims } } : {}) });
  const reach = (p) => { const m = T.rotation(p.turn); return [0, 1, 2].map((r) => Math.abs(m[3 * r]) * p.size[0] + Math.abs(m[3 * r + 1]) * p.size[1] + Math.abs(m[3 * r + 2]) * p.size[2]); };
  const twinned = (p) => p.pair && (Math.abs(p.at[2]) > 1e-4 || !!p.turn[0] || !!p.turn[1]);

  /* ---------------- things held by a part ---------------- */
  // The place of a thing in the measure of the part that holds it: -1..1 along each of the part's own axes.
  function grip(p, side, at) {
    const m = T.rotation(p.turn), d = [at[0] - p.at[0], at[1] - p.at[1], side * at[2] - p.at[2]];
    return [0, 1, 2].map((a) => (m[a] * d[0] + m[3 + a] * d[1] + m[6 + a] * d[2]) / p.size[a]);
  }
  // On the part it stretches with it; what stands off the part keeps its distance.
  function placed(p, h) {
    const m = T.rotation(p.turn), side = h.side, v = h.q.map((x, a) => (Math.abs(x) <= 1 ? x * p.size[a] : Math.sign(x) * (p.size[a] + (Math.abs(x) - 1) * h.was[a]))), r = [0, 1, 2].map((k) => m[3 * k] * v[0] + m[3 * k + 1] * v[1] + m[3 * k + 2] * v[2] + p.at[k]);
    return [r[0], r[1], side * r[2]];
  }
  const held = (lump) => [...lump.air, ...lump.marks, ...lump.loose];
  const times = (a, b) => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => a[3 * r] * b[c] + a[3 * r + 1] * b[3 + c] + a[3 * r + 2] * b[6 + c]));
  const across = (m, side) => (side < 0 ? m.map((v, i) => ([2, 5, 6, 7].includes(i) ? -v : v)) : m);       // the same turn in the mirror
  // the angles that rotation() makes this out of
  function angles(m) {
    const D = 180 / Math.PI, up = Math.abs(m[6]) > 0.999999;
    return (up ? [Math.atan2(-Math.sign(m[6]) * m[1], m[4]), Math.asin(clamp(-m[6], -1, 1)), 0] : [Math.atan2(m[7], m[8]), Math.asin(-m[6]), Math.atan2(m[3], m[0])]).map((v) => v * D);
  }
  // Remembers how a thing sits on its part: the place, the size and how it is turned against it.
  function grab(p, h) {
    h.q = grip(p, h.side, h.at); h.was = p.size.slice();
    if (!h.size) return;
    const m = T.rotation(p.turn), back = [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
    h.full = h.size.slice(); h.lie = times(back, across(T.rotation(h.turn), h.side)); h.from = p.turn.slice();
  }
  // Called once, when a lump is opened.
  function hang(lump) { for (const h of held(lump)) grab(lump.parts[h.hold], h); return lump; }
  // After part i was moved or stretched.
  function carry(lump, i) {
    const p = lump.parts[i];
    for (const h of held(lump)) {
      if (h.hold !== i) continue;
      placed(p, h).forEach((v, a) => { h.at[a] = v; });          // in place: loose3d.js holds on to these arrays
      if (!h.full) continue;
      if (h.from.some((v, a) => v !== p.turn[a])) { h.turn = angles(across(times(T.rotation(p.turn), h.lie), h.side)); h.from = p.turn.slice(); }
      const k = p.size.map((v, a) => v / h.was[a]);           // each of its own axes grows as much as the part does that way
      h.full.forEach((v, a) => { h.size[a] = clamp(v * Math.hypot(...k.map((g, b) => g * h.lie[3 * b + a])), Math.min(v, lump.air.includes(h) ? 0.005 : 0.002), MAX); });
    }
  }
  // which part is nearest to a point, and on which side of the mirror
  function holder(parts, at) {
    let best = { hold: 0, side: 1 }, least = 1e9;
    parts.forEach((p, hold) => { for (const side of twinned(p) ? [1, -1] : [1]) { const q = grip(p, side, at), d = Math.hypot(...q.map((v, a) => Math.max(0, Math.abs(v) - 1) * p.size[a])) + 1e-3 * Math.hypot(...q); if (d < least) { least = d; best = { hold, side }; } } });
    return best;
  }

  /* ---------------- making lumps ---------------- */
  const newPart = (o) => ({ k: "ball", at: [0, 0, 0], size: [0.1, 0.1, 0.1], turn: [0, 0, 0], edge: 0, soft: 0, pair: true, color: CLAY, ...o });
  const fresh = () => hang({ floor: false, parts: [newPart({ size: [0.14, 0.09, 0.09] })], air: [], marks: [], loose: [] });
  // the grain a drawing starts from: the air hardly notices it, and the first drawing takes its place
  const seed = () => { const l = fresh(); l.parts[0].size = [0.025, 0.025, 0.025]; return l; };
  // One of these two, and nobody has done anything to it but put it on the road.
  const blank = (lump) => lump.parts.length === 1 && [fresh(), seed()].some((l) => {
    const y = lump.parts[0].at[1]; l.floor = lump.floor;
    if (lump.floor && Math.abs(y - lump.parts[0].size[1]) < 0.003) l.parts[0].at[1] = y;
    return encode(l) === encode(lump);
  });
  const same = (a, b) => Math.abs(a - b) < 1e-9;

  // A ready-made shape opened for work. Of the skein only the leader, larger, so that its wings are not thinner than a cell.
  const single = (name) => !!T.SHAPES[name].flock;
  function fromShape(name) {
    const s = T.SHAPES[name], one = single(name), k = one ? 2.5 : 1, lean = one ? [s.apart[0][0] + 0.01, 0, 0] : [0, 0, 0];
    const mine = (p) => !one || !p.bird, put = (v) => v.map((x, a) => (x - lean[a]) * k), grow = (v) => v.map((x) => x * k);
    const parts = [], air = [];
    for (const p of s.parts) {
      if (!mine(p) || (one && p.flow)) continue;
      const turn = (p.turn || [0, 0, 0]).slice(), z = put(p.at)[2];
      const q = newPart({ k: p.k, at: put(p.at), size: grow(p.size), turn, edge: (p.edge || 0) * k, soft: (p.soft || 0) * k, color: p.color || s.color, pair: !!p.twin || !(Math.abs(z) > 1e-4 || turn[0] || turn[1]) });
      if (p.draw) q.draw = p.draw;
      if (p.k === "hull") q.keel = p.keel === undefined ? q.edge : p.keel * k;
      if (p.skin && !one) q.skin = true;                      // the goose is enlarged, so the air can see all of it
      if (p.flow) { q.twin = !!p.twin; air.push(q); continue; }
      // written down as two mirrored parts: one part with a twin
      const other = parts.find((o) => o.k === q.k && o.at[2] !== 0 && same(o.at[0], q.at[0]) && same(o.at[1], q.at[1]) && same(o.at[2], -q.at[2]) && o.size.every((v, a) => same(v, q.size[a])));
      if (other) other.pair = true; else parts.push(q);
    }
    for (const p of parts) if (p.pair && p.at[2] < 0) flip(p);
    const marks = (s.paint || []).filter(mine).map((p) => ({ at: put(p.at), size: grow(p.size), color: p.color, twin: !!p.twin, ...(p.k && p.k !== "ball" ? { k: p.k } : {}), ...(p.turn ? { turn: p.turn.slice() } : {}), ...(p.draw ? { draw: p.draw } : {}), ...(p.line ? { line: p.line * k } : {}) }));
    const loose = (s.loose || []).map((l, id) => ({ id, at: l.at.slice() }));
    for (const h of [...air, ...marks, ...loose]) Object.assign(h, holder(parts, h.at));
    return hang({ floor: !!s.floor, parts, air, marks, loose });
  }

  // The lump as a shape for sim3d.js, loose3d.js and the picture.
  function toShape(lump) {
    const part = (p) => ({ k: p.k, at: p.at, size: p.size, turn: p.turn, edge: p.k === "hull" ? p.edge : Math.min(p.edge, 0.98 * Math.min(...p.size)), soft: p.soft, color: p.color, draw: p.draw, twin: twinned(p), ...(p.rims ? { rims: { ...p.rims } } : {}), ...(p.k === "hull" ? { keel: p.keel } : {}), ...(p.skin ? { skin: true } : {}) });
    return {
      mine: true, floor: lump.floor, color: lump.parts[0].color, view: null,
      parts: [...lump.parts.map(part), ...lump.air.map((p) => ({ ...part(p), twin: !!p.twin && twinned(lump.parts[p.hold]), flow: true }))],
      paint: lump.marks.map((m) => ({ at: m.at, size: m.size, color: m.color, twin: m.twin, ...(m.k ? { k: m.k } : {}), ...(m.turn ? { turn: m.turn } : {}), ...(m.draw ? { draw: m.draw } : {}), ...(m.line ? { line: m.line } : {}) })),
      loose: lump.loose.length ? lump.loose.map((l) => ({ ...T.SHAPES.cow.loose[l.id], at: l.at })) : undefined,
    };
  }

  /* ---------------- working on a lump ---------------- */
  const inside = (p, floor, slack) => { const r = reach(p), R = room(floor); return r.every((v, a) => p.at[a] - v >= R.lo[a] - slack && p.at[a] + v <= R.hi[a] + slack); };
  // A shape from a lesson may be too long for the room: it is moved to the middle, and a body that is still too large gets smaller.
  // Says whether anything was made smaller.
  function seat(lump) {
    const R = room(lump.floor), ends = lump.parts.map((p) => { const r = reach(p)[0]; return [p.at[0] - r, p.at[0] + r]; }), lo = Math.min(...ends.map((e) => e[0])), hi = Math.max(...ends.map((e) => e[1]));
    if (lo < R.lo[0] || hi > R.hi[0]) for (const p of [...lump.parts, ...lump.air, ...lump.marks, ...lump.loose]) p.at[0] -= (lo + hi) / 2;
    let cut = false;
    for (const p of lump.parts) p.size = p.size.map((v) => { if (v > MAX + 1e-9) cut = true; return Math.min(v, MAX); });
    return cut;
  }
  // Moves part i so that its middle comes as near to `to` as the room allows. side: -1 when the twin was grabbed.
  function move(lump, i, side, to) {
    const p = lump.parts[i], r = reach(p), R = room(lump.floor), at = [to[0], to[1], side * to[2]];
    if (p.pair) at[2] = Math.max(0, at[2]);
    if (Math.abs(at[2]) < magnet(p)) at[2] = 0;
    for (let a = 0; a < 3; a++) p.at[a] = r[a] * 2 >= R.hi[a] - R.lo[a] ? p.at[a] : clamp(at[a], Math.min(R.lo[a] + r[a], p.at[a]), Math.max(R.hi[a] - r[a], p.at[a]));
    carry(lump, i);
  }
  // The axis that is always as long as axis a, because the body is round there: -1 when there is none.
  const mate = (p, a) => (p.k === "disc" && a < 2 ? 1 - a : p.k === "spin" && a > 0 ? 3 - a : -1);
  const axisOf = (p, a) => { const m = T.rotation(p.turn); return [m[a], m[3 + a], m[6 + a]]; };
  // both ends move together: across the mirror when the part sits on it
  const even = (p, a) => p.pair && Math.abs(p.at[2]) < 1e-4 && Math.abs(axisOf(p, a)[2]) > 0.9;
  // Pulls one end of part i outwards by d along its own axis a; the other end stays. Returns how much of d there was room for.
  function stretch(lump, i, a, end, d) {
    const p = lump.parts[i], size = p.size.slice(), at = p.at.slice(), dir = axisOf(p, a), both = even(p, a), too = mate(p, a);
    const least = Math.min(MIN, size[a]), slack = inside(p, lump.floor, 1e-6) ? 1e-6 : 1;                // what is already outside may stay there
    const go = (k) => {
      const v = clamp(size[a] + (both ? k : k / 2), least, MAX), grown = v - size[a];
      p.size[a] = v; if (too >= 0) p.size[too] = v;
      for (let c = 0; c < 3; c++) p.at[c] = at[c] + (both ? 0 : dir[c] * end * grown);
      if (p.pair && p.at[2] < 0) p.at[2] = 0;
      return (both ? 1 : 2) * grown;
    };
    let done = go(d);
    if (d > 0 && !inside(p, lump.floor, slack)) {
      let lo = 0, hi = d;
      for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; go(mid); if (inside(p, lump.floor, slack)) lo = mid; else hi = mid; }
      done = go(lo);
    }
    carry(lump, i);
    return done;
  }
  // A new half size for axis a of part i, around its middle; at a wall the part steps back as far as it can.
  function resize(lump, i, a, half) {
    const p = lump.parts[i], R = room(lump.floor), was = p.size.slice(), too = mate(p, a), most = (v) => { p.size[a] = v; if (too >= 0) p.size[too] = v; const r = reach(p); return r.every((x, c) => 2 * x <= R.hi[c] - R.lo[c] + 1e-9); };
    let v = clamp(half, Math.min(MIN, was[a]), MAX);
    if (!most(v)) { let lo = Math.min(was[a], v), hi = v; for (let k = 0; k < 16; k++) { const mid = (lo + hi) / 2; if (most(mid)) lo = mid; else hi = mid; } most(v = lo); }
    const r = reach(p);
    for (let c = 0; c < 3; c++) p.at[c] = clamp(p.at[c], R.lo[c] + r[c], R.hi[c] - r[c]);
    carry(lump, i);
    return v;
  }
  // The bodies one can choose from. Some are drawings that everybody needs: a wedge pulled out, a cone turned around.
  const RAMP = [[[-1, -1], [1, -1], [1, 1]]], NOSE = [[[-1, 0], [1, 1], [1, -1]]];
  const BODIES = {
    ball: { k: "ball", form: [1, 1, 1] }, box: { k: "box", form: [0.85, 0.85, 0.85] }, tube: { k: "disc", form: [0.9, 0.9, 0.8] },
    cone: { k: "spin", form: [1.2, 0.8, 0.8], draw: NOSE }, wedge: { k: "cut", form: [1.1, 0.7, 0.9], draw: RAMP }, wing: { k: "wing", form: [1.4, 0.24, 1.7] },
  };
  // "hull": made of two drawings, which the pad cannot show, so no button stands for it.
  const bodyOf = (p) => (p.k === "hull" ? "hull" : !drawn(p.k) ? { ball: "ball", box: "box", disc: "tube", wing: "wing" }[p.k] : p.k === "cut" && alike(p.draw, RAMP) ? "wedge" : p.k === "spin" && alike(p.draw, NOSE) ? "cone" : "draw");
  const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const dots = (lump) => lump.parts.reduce((n, p) => n + (p.draw ? p.draw.reduce((m, l) => m + l.length, 0) : 0), 0);
  const heavy = (lump, draw, but) => !!draw && dots(lump) - (but && but.draw ? but.draw.reduce((m, l) => m + l.length, 0) : 0) + draw.reduce((m, l) => m + l.length, 0) > ALL;
  // A new body half sunk into the clay at this point. Returns its number, or -1 when the lump is full.
  function add(lump, at, normal, from, body = "ball") {
    const o = BODIES[body];
    if (lump.parts.length >= MOST || heavy(lump, o.draw)) return -1;
    const near = lump.parts[from] || lump.parts[0], r = clamp(0.62 * Math.cbrt(near.size[0] * near.size[1] * near.size[2]), 0.026, 0.06), size = o.form.map((v) => Math.max(MIN, v * r));
    const R = room(lump.floor), c = at.map((v, a) => clamp(v + 0.35 * size[a] * normal[a], R.lo[a] + size[a], R.hi[a] - size[a])), side = c[2] < 0 ? -1 : 1, round = body === "ball";
    lump.parts.push(newPart({ k: o.k, draw: o.draw, at: [c[0], c[1], near.pair ? Math.abs(c[2]) : c[2]], size, edge: round || o.k === "wing" || o.k === "spin" ? 0 : SHARP, soft: round ? 0.7 * r : 0.2 * r, pair: near.pair, color: near.color }));
    const i = lump.parts.length - 1;
    move(lump, i, near.pair ? side : 1, c);
    return i;
  }
  // Part i becomes another body of about the same size. draw: for a drawing of the visitor's own.
  function become(lump, i, body, draw) {
    const p = lump.parts[i], o = body === "draw" || body === "spin" ? { k: body === "spin" ? "spin" : "cut", draw } : BODIES[body], was = p.k;
    if (heavy(lump, o.draw, p)) return false;
    p.k = o.k; p.draw = o.draw; delete p.keel; delete p.rims;
    if (p.skin) { delete p.skin; p.size = p.size.map((v) => Math.max(MIN, v)); lump.air = lump.air.filter((h) => h.hold !== i); }       // a new body is thick enough for the air, so its stand-in goes
    if (p.k === "disc") p.size[0] = p.size[1] = Math.sqrt(p.size[0] * p.size[1]);
    if (p.k === "spin") p.size[1] = p.size[2] = Math.sqrt(p.size[1] * p.size[2]);
    if (p.k === "wing") p.size[1] = Math.max(MIN, Math.min(p.size[1], 0.16 * p.size[0]));
    if (p.k !== was) {
      p.edge = p.k === "box" || p.k === "disc" || p.k === "cut" ? SHARP : 0;
      if (i) p.soft = p.k === "ball" ? Math.max(p.soft, 0.4 * Math.min(...p.size)) : Math.min(p.soft, 0.2 * Math.min(...p.size));
    }
    fit(lump, p); carry(lump, i);
    return true;
  }
  // Brings a part back between the walls, smaller if it has to be.
  function fit(lump, p) {
    const R = room(lump.floor);
    let r = reach(p);
    const k = Math.min(1, ...r.map((v, a) => (R.hi[a] - R.lo[a]) / (2 * v)));
    if (k < 1) { p.size = p.size.map((v) => Math.max(0.004, v * k * 0.999)); r = reach(p); }
    for (let a = 0; a < 3; a++) p.at[a] = clamp(p.at[a], R.lo[a] + r[a], R.hi[a] - r[a]);
    if (p.pair && p.at[2] < 0) p.at[2] = 0;
  }
  // Turns part i about one of the shape's axes, to this angle. False, and nothing changes, when it has no room to turn.
  function turn(lump, i, axis, deg) {
    const p = lump.parts[i], was = p.turn[axis], R = room(lump.floor), before = reach(p);
    p.turn[axis] = clamp(deg, -180, 180);
    const r = reach(p);
    if (r.some((v, a) => 2 * v > R.hi[a] - R.lo[a] + 1e-9 && v > before[a] + 1e-9)) { p.turn[axis] = was; return false; }
    for (let a = 0; a < 3; a++) if (2 * r[a] <= R.hi[a] - R.lo[a]) p.at[a] = clamp(p.at[a], Math.min(R.lo[a] + r[a], p.at[a] + Math.max(0, r[a] - before[a])), Math.max(R.hi[a] - r[a], p.at[a] - Math.max(0, r[a] - before[a])));
    if (p.pair && p.at[2] < 0) p.at[2] = 0;
    carry(lump, i);
    return true;
  }
  // On the road the shape stands on its lowest point, in the air its middle is the middle of the tunnel. span: where its skin begins and ends upwards.
  function stand(lump, floor, span) {
    if (!!floor === lump.floor) return false;
    const R = room(!!floor), low = Math.min(...lump.parts.map((p) => p.at[1] - reach(p)[1])), top = Math.max(...lump.parts.map((p) => p.at[1] + reach(p)[1]));
    const up = Math.max(Math.min(floor ? -span[0] : -(span[0] + span[1]) / 2, R.hi[1] - top), R.lo[1] - low);         // all parts by the same way, so the shape stays as it is
    lump.floor = !!floor;
    lump.parts.forEach((p, i) => { if (2 * reach(p)[1] > R.hi[1] - R.lo[1]) fit(lump, p); const r = reach(p)[1]; p.at[1] = clamp(p.at[1] + up, R.lo[1] + r, Math.max(R.lo[1] + r, R.hi[1] - r)); carry(lump, i); });
    return true;
  }
  // How round all its edges are and how far it melts into the parts before it.
  function finish(lump, i, o) {
    const p = lump.parts[i];
    if (o.edge !== undefined) {
      delete p.rims;
      p.edge = p.k === "spin" || p.k === "ball" ? 0 : clamp(o.edge, 0, Math.min(ROUND, 0.98 * Math.min(...p.size)));
      if (p.k === "hull") p.keel = p.edge;
      else if (drawn(p.k)) for (const s of nooks(p)) rim(lump, i, s.id, o.edge);
      alikeInAir(lump, i);
    }
    if (o.soft !== undefined) p.soft = clamp(o.soft, 0, SOFT);
  }

  /* ---------------- single edges ---------------- */
  // Every edge has a number, the same as in `rims` of sim3d.js; a hull has two, 0 for its lower edges and 1 for the upper ones.
  const ROUND = 0.1, HALF = 1 - Math.SQRT1_2;                 // the widest rounding of all edges at once; how much nearer the middle of a round edge is than the corner was
  const nooks = (p) => T.corners(p.draw, p.size[0], p.size[1], p.k === "spin", p.rims).spots;
  const flatSides = (p) => p.k === "disc" || p.k === "wing" || p.k === "cut";
  // The numbers of the edges a part has.
  const rimIds = (p) => (p.k === "box" ? Array.from({ length: 12 }, (v, i) => i) : p.k === "hull" ? [0, 1] : [...(flatSides(p) ? [0, 1] : []), ...(p.k === "cut" || p.k === "spin" ? nooks(p).map((s) => s.id) : [])]);
  // How round edge `id` is, and how round it can get.
  function rimOf(p, id) {
    if (p.k === "hull") return { r: Math.min(id ? p.edge : p.keel, ROUND), most: ROUND };
    if (id >= T.NOOK && drawn(p.k)) { const s = nooks(p).find((o) => o.id === id); return s ? { r: s.r, most: Math.min(MAX, 0.999 * s.most) } : { r: 0, most: 0 }; }
    const a = id >> 2, most = 0.98 * (p.k === "box" ? Math.min(p.size[(a + 1) % 3], p.size[(a + 2) % 3]) : Math.min(...p.size));
    return { r: Math.min(most, p.rims && p.rims[id] !== undefined ? p.rims[id] : Math.min(p.edge, 0.98 * Math.min(...p.size))), most };
  }
  // The edge on the other side of the shape's middle plane: the one that has to change too when both sides are to stay alike. The edge itself when there is none.
  function partner(p, id) {
    if (p.k === "hull") return id;                            // always both sides at once
    const m = T.rotation(p.turn), n = [m[6], m[7], m[8]], a = n.findIndex((v) => Math.abs(v) > 0.985);       // the axis of the part that goes across the tunnel
    if (p.k === "box") {
      const own = id >> 2, u = (own + 1) % 3, v = (own + 2) % 3, e = [0, 0, 0], axis = [0, 0, 0]; e[u] = id & 1 ? 1 : -1; e[v] = id & 2 ? 1 : -1; axis[own] = 1;
      const over = (w) => { const d = 2 * dot(w, n); return w.map((x, k) => x - d * n[k]); }, f = over(e), g = over(axis), to = g.findIndex((x) => Math.abs(x) > 0.985);
      if (to < 0 || f.some((x, k) => Math.abs(Math.abs(x) - (k === to ? 0 : 1)) > 0.1)) return id;
      if (p.size.some((s, k) => { const w = over([0, 1, 2].map((c) => (c === k ? 1 : 0))), j = w.findIndex((x) => Math.abs(x) > 0.985); return j < 0 || Math.abs(p.size[j] - s) > 0.02 * s; })) return id;       // standing on its edge, but not as wide as it is high
      return 4 * to + (f[(to + 1) % 3] > 0 ? 1 : 0) + (f[(to + 2) % 3] > 0 ? 2 : 0);
    }
    if (a < 0) return id;
    if (id < T.NOOK) return a === 2 ? 1 - id : id;
    if (a === 2 || (p.k === "spin" && a === 1)) return id;
    const flat = p.draw.flat(), q = flat[id - T.NOOK].slice(); q[a] = -q[a];
    let best = id, least = 0.05;                              // drawn by hand, both sides are never quite the same
    for (const s of nooks(p)) { const o = flat[s.id - T.NOOK], d = Math.hypot(o[0] - q[0], o[1] - q[1]); if (d < least) { least = d; best = s.id; } }
    return best;
  }
  // What the air sees in place of a part has the same edges, when it is a body of the same kind.
  function alikeInAir(lump, i) { const p = lump.parts[i]; for (const h of lump.air) if (h.hold === i && h.k === p.k) { h.edge = p.edge; if (p.keel !== undefined) h.keel = p.keel; } }
  // Makes edge `id` of part i this round. Returns what it has become.
  function rim(lump, i, id, r) {
    const p = lump.parts[i], v = clamp(r, 0, rimOf(p, id).most);
    if (p.k === "hull") { if (id) p.edge = v; else p.keel = v; alikeInAir(lump, i); return v; }
    const rims = { ...p.rims }, plain = id >= T.NOOK && drawn(p.k) ? 0 : p.edge;
    if (Math.abs(v - plain) < 1e-6) delete rims[id]; else rims[id] = v;
    if (Object.keys(rims).length) p.rims = rims; else delete p.rims;
    return v;
  }
  // The lines of the edges as they run over the skin, in the measure of the shape: { id, segs: [from, to, a, b] }, a and b point outwards
  // from the two faces that meet there.
  function rimLines(p) {
    const m = T.rotation(p.turn), dir = (v) => [0, 1, 2].map((r) => m[3 * r] * v[0] + m[3 * r + 1] * v[1] + m[3 * r + 2] * v[2]), spot = (v) => dir(v).map((x, a) => x + p.at[a]), [sx, sy, sz] = p.size;
    const seg = (a, b, u, v) => [spot(a), spot(b), dir(u), dir(v)], r = (id) => rimOf(p, id).r, out = [];
    if (p.k === "box") for (let id = 0; id < 12; id++) {
      const a = id >> 2, u = (a + 1) % 3, v = (a + 2) % 3, su = id & 1 ? 1 : -1, sv = id & 2 ? 1 : -1, q = HALF * r(id), e = [0, 0, 0], f = [0, 0, 0]; e[u] = su; f[v] = sv;
      // it ends where the edges begin that go across it
      const end = (s) => { const o = [0, 0, 0]; o[a] = s; o[u] = su; o[v] = sv; const at = (b) => 4 * b + (o[(b + 1) % 3] > 0 ? 1 : 0) + (o[(b + 2) % 3] > 0 ? 2 : 0), c = [0, 0, 0]; c[a] = s * (p.size[a] - 0.5 * Math.max(r(at(u)), r(at(v)))); c[u] = su * (p.size[u] - q); c[v] = sv * (p.size[v] - q); return c; };
      out.push({ id, segs: [seg(end(-1), end(1), e, f)] });
    }
    if (p.k === "disc") for (const id of [0, 1]) {
      const s = id ? 1 : -1, q = HALF * r(id), at = (k) => { const w = k / 24 * PI; return [(sx - q) * Math.cos(w), (sx - q) * Math.sin(w), s * (sz - q)]; };
      out.push({ id, segs: Array.from({ length: 48 }, (v, k) => seg(at(k), at(k + 1), [Math.cos((k + 0.5) / 24 * PI), Math.sin((k + 0.5) / 24 * PI), 0], [0, 0, s])) });
    }
    if (p.k === "wing") for (const id of [0, 1]) {
      const s = id ? 1 : -1, q = HALF * r(id), n = 16, x = (k) => (1 - Math.cos(PI * k / n)) / 2, at = (k, up) => { const [mid, half] = T.foil(x(k), p.size); return [2 * sx * x(k) - sx, mid + up * Math.max(0, half - q), s * (sz - q)]; };
      out.push({ id, segs: [1, -1].flatMap((up) => Array.from({ length: n }, (v, k) => seg(at(k, up), at(k + 1, up), [0, up, 0], [0, 0, s]))) });
    }
    if (p.k === "cut" || p.k === "spin") {
      const { loops, spots } = T.corners(p.draw, sx, sy, p.k === "spin", p.rims);
      if (p.k === "cut") for (const id of [0, 1]) {
        const s = id ? 1 : -1, q = HALF * r(id), segs = [];
        loops.forEach((l, k) => {
          const area = l.reduce((v, a, i) => { const b = l[(i + 1) % l.length]; return v + a[0] * b[1] - b[0] * a[1]; }, 0), hole = loops.filter((o, j) => j !== k && within(l[0], o)).length % 2, way = (area > 0 ? 1 : -1) * (hole ? -1 : 1);
          l.forEach((a, i) => { const b = l[(i + 1) % l.length], w = Math.hypot(b[0] - a[0], b[1] - a[1]); if (w < 1e-9) return; const o = [way * (b[1] - a[1]) / w, -way * (b[0] - a[0]) / w]; segs.push(seg([a[0] - q * o[0], a[1] - q * o[1], s * (sz - q)], [b[0] - q * o[0], b[1] - q * o[1], s * (sz - q)], [o[0], o[1], 0], [0, 0, s])); });
        });
        out.push({ id, segs });
      }
      for (const { id, at, a, b } of spots) {
        if (p.k === "cut") { out.push({ id, segs: [seg([at[0], at[1], -sz + HALF * r(0)], [at[0], at[1], sz - HALF * r(1)], [a[0], a[1], 0], [b[0], b[1], 0])] }); continue; }
        if (at[1] < 1e-6) { const n = [Math.sign(a[0] + b[0]) || 1, 0, 0]; out.push({ id, segs: [seg([at[0], 0, 0], [at[0], 0, 0], n, n)] }); continue; }       // the tip of a body that was turned around
        const ring = (k) => [at[0], at[1] * Math.cos(k / 18 * PI), at[1] * Math.sin(k / 18 * PI)], round = (n, k) => [n[0], n[1] * Math.cos(k / 18 * PI), n[1] * Math.sin(k / 18 * PI)];
        out.push({ id, segs: Array.from({ length: 36 }, (v, k) => seg(ring(k), ring(k + 1), round(a, k + 0.5), round(b, k + 0.5))) });
      }
    }
    if (p.k === "hull") {
      const { val, n, dx } = T.ribs(p.draw, sx, sy, sz), step = Math.max(1, Math.floor(n / 40));
      for (const id of [0, 1]) {
        const up = id ? 1 : -1, segs = [];
        for (const s of [1, -1]) { const at = (k) => { const o = 7 * Math.min(k, n - 1), hy = val[o + 1], hz = val[o + 3], e = r(id); return [-sx + Math.min(k, n - 1) * dx, val[o] + up * (hy - HALF * Math.min(e, hy)), val[o + 2] + s * (hz - HALF * Math.min(e, hz))]; }; for (let k = 0; k < n - 1; k += step) segs.push(seg(at(k), at(k + step), [0, up, 0], [0, 0, s])); }
        out.push({ id, segs });
      }
    }
    return out;
  }
  const within = (p, l) => l.reduce((odd, a, i) => { const b = l[(i + 1) % l.length]; return (a[1] <= p[1]) !== (b[1] <= p[1]) && a[0] + (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) > p[0] ? !odd : odd; }, false);

  /* ---------------- drawings ---------------- */
  const PI = Math.PI, ring = (n, f) => Array.from({ length: n }, (v, i) => f(i / n * 2 * PI));
  const foil = () => {                                         // the profile of the sandbox, its nose to the wind
    const up = [], low = [], n = 22;
    for (let i = 0; i <= n; i++) { const x = (1 - Math.cos(PI * i / n)) / 2, m = S2.nacaCamber(x), h = S2.nacaThickness(x); up.push([2 * x - 1, 2 * (m + h)]); if (i && i < n) low.unshift([2 * x - 1, 2 * (m - h)]); }
    return [...up, ...low];
  };
  // the ready-made flat shapes, the longer side from -1 to 1
  const FLAT = {
    circle: ring(48, (a) => [Math.cos(a), Math.sin(a)]), airfoil: foil(), square: [[-1, -1], [1, -1], [1, 1], [-1, 1]], ellipse: ring(48, (a) => [Math.cos(a), 0.385 * Math.sin(a)]),
    triangle: [[-1, 0], [0.9, 1], [0.9, -1]], star: ring(10, (a) => { const r = Math.round(a / PI * 5) % 2 ? 0.45 : 1; return [r * Math.sin(a), r * Math.cos(a)]; }),
  };
  const awayFrom = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, k = l ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l, 0, 1) : 0; return Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy); };
  // Leaves out the points of a closed outline that lie within `tol` of the line without them.
  function thin(loop, tol) {
    const keep = new Uint8Array(loop.length), n = loop.length;
    let far = 0, d = -1;
    loop.forEach((p, i) => { const v = Math.hypot(p[0] - loop[0][0], p[1] - loop[0][1]); if (v > d) { d = v; far = i; } });
    keep[0] = keep[far] = 1;
    const cut = (a, b) => { let m = -1, w = tol; for (let i = a + 1; i < b; i++) { const v = awayFrom(loop[i], loop[a], loop[b % n]); if (v > w) { w = v; m = i; } } if (m > 0) { keep[m] = 1; cut(a, m); cut(m, b); } };
    cut(0, far); cut(far, n);
    return loop.filter((p, i) => keep[i]);
  }
  // A line drawn by hand has a tremble. Points at equal steps, each the mean of its neighbours.
  function calm(loop) {
    const n = loop.length, len = [0];
    for (let i = 0; i < n; i++) len.push(len[i] + Math.hypot(loop[(i + 1) % n][0] - loop[i][0], loop[(i + 1) % n][1] - loop[i][1]));
    const all = len[n], count = clamp(Math.round(all / 0.006), 24, 400), out = [];
    if (!(all > 0)) return loop;
    for (let k = 0, i = 0; k < count; k++) { const at = all * k / count; while (len[i + 1] < at) i++; const f = (at - len[i]) / (len[i + 1] - len[i] || 1), a = loop[i], b = loop[(i + 1) % n]; out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
    return out.map((p, i) => [0, 1].map((c) => { let s = 0; for (let j = -2; j <= 2; j++) s += out[(i + j + count) % count][c] * (3 - Math.abs(j)); return s / 9; }));
  }
  // Outlines cut down to what one drawing may hold, with as little change as possible.
  function tidy(loops) {
    let list = loops.map((l) => thin(l, 0.0004)).filter((l) => l.length > 2).slice(0, LINES);
    const count = () => list.reduce((n, l) => n + l.length, 0);
    for (let tol = 0.0008; count() > DOTS && tol < 0.02; tol *= 1.3) list = list.map((l) => thin(l, tol)).filter((l) => l.length > 2);
    const over = Math.ceil(count() / (DOTS - LINES)); if (count() > DOTS) list = list.map((l) => l.filter((p, i) => i % over === 0)).filter((l) => l.length > 2);       // a scribble: every so many points
    return list;
  }
  // Outlines in the measure of the tunnel become a drawing and the place and size it had: { draw, at: [x, y], size: [x, y] }. Null when it is too small.
  function flat(loops) {
    const list = loops.length <= LINES && loops.reduce((n, l) => n + l.length, 0) <= DOTS ? loops.filter((l) => l.length > 2) : tidy(loops);       // what fits stays as it is, point by point
    if (!list.length) return null;
    if (!list.length) return null;
    const all = list.flat(), lo = [0, 1].map((c) => Math.min(...all.map((p) => p[c]))), hi = [0, 1].map((c) => Math.max(...all.map((p) => p[c]))), at = [0, 1].map((c) => (lo[c] + hi[c]) / 2), size = [0, 1].map((c) => (hi[c] - lo[c]) / 2);
    if (size.some((v) => v < MIN * 0.8)) return null;
    const grid = (v) => Math.round(clamp(v, -1, 1) * 2047) / 2047;
    return { draw: list.map((l) => l.map((p) => [0, 1].map((c) => grid((p[c] - at[c]) / size[c])))), at, size: size.map((v) => Math.min(MAX, Math.max(MIN, v))) };
  }
  // What is left when outlines are turned around the line y = mid: their upper half and its mirror image.
  function turned(loops, mid = 0) {
    const out = [];
    for (const l of loops) {
      const up = [];
      l.forEach((a, i) => { const b = l[(i + 1) % l.length], p = a[1] - mid, q = b[1] - mid; if (p >= 0) up.push(a); if ((p < 0) !== (q < 0) && p && q) up.push([a[0] + (b[0] - a[0]) * p / (p - q), mid]); });
      if (up.length > 2) out.push(up, up.map(([x, y]) => [x, 2 * mid - y]).reverse());
    }
    return out;
  }
  // Where one draws from, and how a new drawing is turned then: its own axes go to the right, up and towards the eye.
  const WAYS = { side: [0, 0, 0], top: [-90, 0, 0], front: [0, -90, 0] };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // The sheet for a new drawing seen this way, or for the drawing of part i in its own plane. o: its middle, u, v, n: right, up and to the eye,
  // c: the middle in the measure of the sheet, lo and hi: how far it goes without leaving the room.
  function sheet(lump, i, way = "side") {
    const p = i >= 0 ? lump.parts[i] : newPart({ turn: WAYS[way].slice() }), [u, v, n] = [0, 1, 2].map((a) => axisOf(p, a)), R = room(lump.floor), low = [R.lo[0], lump.floor ? 0 : R.lo[1], R.lo[2]];
    let o = p.at.slice();
    if (i < 0) {                                              // from the side in the middle of the tunnel, otherwise through the middle of what is there
      const a = way === "top" ? 1 : way === "front" ? 0 : -1, ends = lump.parts.map((q) => [q.at[a] - reach(q)[a], q.at[a] + reach(q)[a]]);
      o = [0, 0, 0]; if (a >= 0) o[a] = (Math.min(...ends.map((e) => e[0])) + Math.max(...ends.map((e) => e[1]))) / 2;
    }
    const far = (d, s) => s * Math.min(...[0, 1, 2].map((a) => (Math.abs(d[a]) < 1e-6 ? 9 : Math.max(0, ((s * d[a] > 0 ? R.hi[a] : low[a]) - o[a]) / (s * d[a]))))), c = [dot(o, u), dot(o, v)];
    return { o, u, v, n, c, lo: [c[0] + far(u, -1), c[1] + far(v, -1)], hi: [c[0] + far(u, 1), c[1] + far(v, 1)] };
  }
  // Which of its own axes a part has along the length, the height and the width of the tunnel, as near as it can be said of a turned one.
  const ORDERS = [[0, 1, 2], [0, 2, 1], [2, 1, 0], [1, 0, 2], [1, 2, 0], [2, 0, 1]];
  function lies(p) {
    const d = [0, 1, 2].map((a) => axisOf(p, a)), sum = (o) => Math.abs(d[o[0]][0]) + Math.abs(d[o[1]][1]) + Math.abs(d[o[2]][2]);
    let best = ORDERS[0], most = sum(best) + 1e-6;
    for (const o of ORDERS) if (sum(o) > most) { most = sum(o); best = o; }
    return best;
  }
  // Puts a drawing into the lump where it was drawn, or in place of the drawing of part i.
  function sketch(lump, loops, spin, i, way = "side") {
    const f = flat(loops), old = i >= 0 ? lump.parts[i] : null;
    if (!f || (!old && lump.parts.length >= MOST) || heavy(lump, f.draw, old)) return -1;
    const s = sheet(lump, i, way), k = spin ? "spin" : "cut", deep = way === "top" ? clamp(0.12 * Math.max(...f.size), 0.03, 0.05) : clamp(0.4 * Math.max(...f.size), 0.03, 0.12), first = lump.parts[0];
    const p = old || newPart({ color: first.color, soft: 0.006, turn: WAYS[way].slice(), pair: way === "side" });       // from above or from the front both halves are drawn, so there is no twin
    const pulled = old && old.k === "cut", depth = pulled ? old.size[2] : deep, soon = pulled ? old.edge : clamp(0.25 * depth, SHARP, 0.016);       // what is new gets soft sides, not a cookie cutter's
    if (old && old.rims && !(old.k === k && alike(old.draw, f.draw))) { const kept = Object.fromEntries(Object.entries(old.rims).filter(([id]) => pulled && !spin && id < T.NOOK)); if (Object.keys(kept).length) old.rims = kept; else delete old.rims; }       // the corners are others now
    Object.assign(p, { k, draw: f.draw, at: s.o.map((c, a) => c + s.u[a] * (f.at[0] - s.c[0]) + s.v[a] * (f.at[1] - s.c[1])), size: [f.size[0], f.size[1], spin ? f.size[1] : depth], edge: spin ? 0 : Math.min(soon, 0.5 * Math.min(...f.size)) });
    if (!old) lump.parts.push(p);
    const n = old ? i : lump.parts.length - 1;
    fit(lump, p); carry(lump, n);
    return n;
  }
  // The outlines of a drawn part on its own sheet, to go on drawing.
  const lines = (p) => { const c = [dot(p.at, axisOf(p, 0)), dot(p.at, axisOf(p, 1))]; return p.draw.map((l) => l.map(([x, y]) => [c[0] + x * p.size[0], c[1] + y * p.size[1]])); };

  function remove(lump, i) {
    if (lump.parts.length < 2) return false;
    lump.parts.splice(i, 1);
    for (const list of ["air", "marks", "loose"]) lump[list] = lump[list].filter((h) => h.hold !== i).map((h) => { if (h.hold > i) h.hold--; return h; });
    return true;
  }
  // side: the twin that stays when the mirror is switched off
  function mirror(lump, i, on, side) {
    const p = lump.parts[i];
    if (on ? p.at[2] < 0 : side < 0 && twinned(p)) {
      flip(p);
      for (const h of held(lump)) if (h.hold === i) { if (h.twin && lump.air.includes(h)) flip(h); else h.side = -h.side; grab(p, h); }       // what lies on it stays where it is, its stand-in goes along
    }
    p.pair = on;
    carry(lump, i);
  }
  function flip(p) { p.at[2] = -p.at[2]; p.turn[0] = -p.turn[0]; p.turn[1] = -p.turn[1]; if (p.k === "hull") p.draw = T.mirrored(p.draw); if (p.rims) p.rims = Object.fromEntries(Object.entries(p.rims).map(([id, r]) => [overZ(p, +id), r])); }
  // the number of the same edge in the mirror that turns z around
  const overZ = (p, id) => (p.k === "box" ? (id < 4 ? id ^ 2 : id < 8 ? id ^ 1 : id) : id < T.NOOK ? 1 - id : id);

  /* ---------------- a lump as text ---------------- */
  // What came later uses bits that were always zero before, so the oldest texts are still read the same way:
  // the second byte of a part: 16 skin (or, for a stand-in, twin), 32 to 128 the higher half of the colour's number;
  // the first byte of a mark: 32, then another byte follows with its kind, 4 turned, 8 to 64 the higher half of the colour's number.
  // After everything else, only when there is any: 1, how many parts have edges with a rounding of their own, and for each of them its number,
  // how many edges, and for each edge its number and its radius.
  const UNIT = 20000, FINE = 2000, PAINTS = ["ball", "box", "cut"];       // steps in one height of the tunnel: places and sizes; edges and joints
  function encode(lump) {
    const b = [], n8 = (v) => b.push(clamp(Math.round(v), 0, 255)), n16 = (v) => { const x = clamp(Math.round(v), -32768, 32767) & 0xffff; b.push(x >> 8, x & 255); };
    const spot = (v) => v.forEach((x) => n16(x * UNIT)), hues = [], hue = (c) => { let i = hues.indexOf(c); if (i < 0) i = hues.push(c) - 1; return i; };
    [...lump.parts, ...lump.air, ...lump.marks].forEach((p) => hue(p.color));       // never more than 128
    const palette = hues.slice(), hold = (h) => n8(h.hold | (h.side < 0 ? 128 : 0));
    n8(1); n8(lump.floor ? 1 : 0); n8(palette.length);
    for (const c of palette) { const v = parseInt(c.slice(1), 16); b.push(v >> 16 & 255, v >> 8 & 255, v & 255); }
    const isTurned = (p) => !!p.turn && p.turn.some((v) => Math.abs(v) >= 0.05);
    const drawing = (draw) => { n8(draw.length); for (const l of draw) { n8(l.length); for (const q of l) { const [x, y] = q.map((v) => clamp(Math.round(v * 2047), -2047, 2047) + 2048); b.push(x >> 4, (x & 15) << 4 | y >> 8, y & 255); } } };       // 12 bits for each number
    const part = (p, mark) => {
      const turned = isTurned(p), c = hue(p.color);
      n8(KINDS.indexOf(p.k) | (p.pair ? 16 : 0) | (turned ? 32 : 0) | (p.edge ? 64 : 0) | (p.soft ? 128 : 0)); n8(c & 15 | (mark ? 16 : 0) | c >> 4 << 5);
      spot(p.at); spot(p.size);
      if (turned) p.turn.forEach((v) => n16(v * 10));
      if (p.edge) n8(p.edge * FINE);
      if (p.soft) n8(p.soft * FINE);
      if (p.k === "hull") n8(p.keel * FINE);
      if (drawn(p.k)) drawing(p.draw);
    };
    n8(lump.parts.length); lump.parts.forEach((p) => part(p, p.skin));
    n8(lump.air.length); lump.air.forEach((p) => { part(p, p.twin); hold(p); });
    n8(lump.marks.length); lump.marks.forEach((m) => {
      const c = hue(m.color), turned = isTurned(m), more = PAINTS.indexOf(m.k || "ball") | (turned ? 4 : 0) | c >> 4 << 3;
      n8(c & 15 | (m.twin ? 16 : 0) | (more ? 32 : 0)); if (more) n8(more);
      spot(m.at); spot(m.size);
      if (turned) m.turn.forEach((v) => n16(v * 10));
      if (m.k === "cut") { n8((m.line || 0) * UNIT); drawing(m.draw); }
      hold(m);
    });
    n8(lump.loose.length); lump.loose.forEach((l) => { n8(l.id); spot(l.at); hold(l); });
    const rimmed = lump.parts.map((p, i) => [i, Object.entries(p.rims || {})]).filter(([, e]) => e.length);
    if (rimmed.length) { n8(1); n8(rimmed.length); for (const [i, e] of rimmed) { n8(i); n8(e.length); for (const [id, r] of e) { n8(id); n16(r * UNIT); } } }
    let text = "";
    for (const v of b) text += String.fromCharCode(v);
    return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  const wide = (loop) => { const x = loop.map((p) => p[0]); return Math.max(...x) - Math.min(...x) > 0.05; };       // a hull needs a nose and a tail
  // Back from text. A link may come from anywhere, so nothing in it is trusted: null when it is not a sound lump.
  function decode(code) {
    try {
      if (typeof code !== "string" || !/^[\w-]{20,12000}$/.test(code)) return null;
      const raw = atob(code.replace(/-/g, "+").replace(/_/g, "/")), bad = () => { throw new Error("not a shape"); };
      let i = 0;
      const n8 = () => (i < raw.length ? raw.charCodeAt(i++) : bad()), n16 = () => { const v = n8() << 8 | n8(); return v > 32767 ? v - 65536 : v; };
      const spot = () => [n16() / UNIT, n16() / UNIT, n16() / UNIT], upTo = (most, least = 0) => { const v = n8(); return v < least || v > most ? bad() : v; };
      if (n8() !== 1) bad();
      const floor = !!(n8() & 1), hues = Array.from({ length: upTo(128, 1) }, () => "#" + [n8(), n8(), n8()].map((v) => v.toString(16).padStart(2, "0")).join(""));
      const hue = (v) => hues[v] || bad(), size = (least) => { const s = spot(); return s.every((v) => v >= least && v <= MAX + 1e-6) ? s : bad(); };
      const near = (at) => (at.every((v) => Math.abs(v) <= 0.9) ? at : bad());
      const angle = () => [n16() / 10, n16() / 10, n16() / 10];
      const drawing = () => {
        const draw = Array.from({ length: upTo(LINES, 1) }, () => Array.from({ length: upTo(DOTS, 3) }, () => { const u = n8(), v = n8(), w = n8(), q = [(u << 4 | v >> 4) - 2048, ((v & 15) << 8 | w) - 2048]; return q.every((x) => Math.abs(x) <= 2047) ? q.map((x) => x / 2047) : bad(); }));
        return draw.reduce((n, l) => n + l.length, 0) > DOTS ? bad() : draw;
      };
      const part = (mark) => {
        const f = n8(), c = n8(), color = hue(c & 15 | c >> 5 << 4), k = KINDS[f & 15] || bad(), at = near(spot()), s = size(0.004);
        const p = newPart({ k, pair: !!(f & 16), color, at, size: s, turn: f & 32 ? angle() : [0, 0, 0], edge: f & 64 ? n8() / FINE : 0, soft: f & 128 ? n8() / FINE : 0 });
        if (c & 16) p[mark] = true;
        if (k === "hull") p.keel = n8() / FINE;
        if (drawn(k)) p.draw = drawing();
        if ((k === "spin" && Math.abs(s[1] - s[2]) > 1e-3) || (k === "hull" && (p.draw.length !== 2 || !p.draw.every(wide)))) bad();
        return p;
      };
      const parts = Array.from({ length: upTo(MOST, 1) }, () => part("skin"));
      const hold = () => { const v = n8(); return (v & 127) < parts.length ? { hold: v & 127, side: v & 128 ? -1 : 1 } : bad(); };
      const air = Array.from({ length: upTo(16) }, () => ({ ...part("twin"), ...hold() }));
      const marks = Array.from({ length: upTo(64) }, () => {
        const f = n8(), g = f & 32 ? n8() : 0, m = { color: hue(f & 15 | g >> 3 << 4), twin: !!(f & 16), at: near(spot()), size: size(0.0005) }, k = PAINTS[g & 3] || bad();
        if (k !== "ball") m.k = k;
        if (g & 4) m.turn = angle();
        if (k === "cut") { const line = n8() / UNIT; if (line) m.line = line; m.draw = drawing(); }
        return { ...m, ...hold() };
      });
      const loose = Array.from({ length: upTo(8) }, () => ({ id: upTo(T.SHAPES.cow.loose.length - 1), at: near(spot()), ...hold() }));
      if (i < raw.length) {                                   // single edges
        if (n8() !== 1) bad();
        for (let k = upTo(parts.length, 1), last = -1; k > 0; k--) {
          const at = upTo(parts.length - 1, last + 1), p = parts[at], n = p.k === "box" ? 12 : p.k === "disc" || p.k === "wing" ? 2 : p.k === "cut" || p.k === "spin" ? T.NOOK + p.draw.flat().length : 0;
          last = at; p.rims = {};
          for (let e = upTo(n, 1), was = -1; e > 0; e--) { const id = upTo(n - 1, was + 1), r = n16() / UNIT; if (r < 0 || r > MAX + 1e-6 || (p.k === "spin" && id < T.NOOK)) bad(); was = id; p.rims[id] = r; }
        }
      }
      if (i !== raw.length || dots({ parts }) > ALL || dots({ parts: marks }) > ALL || !parts.every((p) => inside(p, floor, 0.03))) return null;
      return hang({ floor, parts, air, marks, loose });
    } catch { return null; }
  }

  /* ---------------- undo ---------------- */
  // Keeps the texts of the lump, so a step back is exact and cheap.
  function history(first) {
    let past = [first], at = 0;
    return {
      get now() { return past[at]; }, get back() { return at > 0; }, get forth() { return at < past.length - 1; },
      push(code) { if (code === past[at]) return false; past = past.slice(Math.max(0, at - 98), at + 1); past.push(code); at = past.length - 1; return true; },
      undo() { if (at > 0) at--; return past[at]; }, redo() { if (at < past.length - 1) at++; return past[at]; },
    };
  }

  /* ---------------- the skin ---------------- */
  // The same surface as surface() in sim3d.js, but it stays in memory and only the piece that changed is made again,
  // so the clay follows the finger. It also answers what a ray hits.
  function skin(h = 0.007) {
    const pad = 0.03, B = 4, R = room(false), len = R.hi.map((v, a) => Math.ceil((v - R.lo[a] + 2 * pad) / h / B) * B + 1);
    const [X, Y, Z] = len, STEP = [1, X, X * Y], val = new Float32Array(X * Y * Z).fill(1), slot = new Int32Array(X * Y * Z).fill(-1);
    let lo = [0, 0, 0], floor = null, clay = null, chosen = -1;
    let data = new Float32Array(9 * 8192), who = new Uint8Array(8192), cell = new Int32Array(8192).fill(-1), index = new Uint32Array(8192 * 6), top = 0, used = 0, free = [];
    // Blocks of 4 x 4 x 4 cells. A block whose middle is 4.5 cells away from the skin has no point that the skin could need.
    // kind: 0 only air, 1 the skin may run through it, 2 only clay; crowd: how many points it holds.
    const nb = len.map((v) => Math.ceil(v / B)), kind = new Uint8Array(nb[0] * nb[1] * nb[2]), crowd = new Uint8Array(kind.length);
    const LIT = 2;                                            // the normals of the chosen part are this long, and the shader makes it glow

    function clear(stands) {
      floor = stands; lo = room(stands).lo.map((v) => v - pad);
      val.fill(1); slot.fill(-1); cell.fill(-1); kind.fill(0); crowd.fill(0); top = 0; free = []; used = 0;
    }
    function spare() {
      if (free.length) return free.pop();
      if (top === cell.length) {
        const grow = (a) => { const b = new a.constructor(a.length * 2); b.set(a); return b; };
        data = grow(data); who = grow(who); cell = grow(cell); cell.fill(-1, top);
      }
      return top++;
    }
    const e = 0.35 * h, NEAR = 0.04 * h;
    function vertex(s, x, y, z, some) {
      let gx, gy, gz, l = 1;
      for (let pass = 0; pass < 2; pass++) {                  // four samples give the slope and the distance at once; a point that was nearly there needs them once
        const a = clay.dist(x + e, y - e, z - e, some), b = clay.dist(x - e, y - e, z + e, some), c = clay.dist(x - e, y + e, z - e, some), d = clay.dist(x + e, y + e, z + e, some);
        gx = a - b - c + d; gy = c + d - a - b; gz = b + d - a - c; l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        const go = clamp((a + b + c + d) * e / l, -h, h) * 0.95 / l;
        x -= go * gx; y -= go * gy; z -= go * gz;
        if (Math.abs(go) * l < NEAR) break;
      }
      const o = 9 * s, c = clay.color(x, y, z, some), id = clay.painted.id, k = (id === chosen ? LIT : 1) / l;
      data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = gx * k; data[o + 4] = gy * k; data[o + 5] = gz * k; data[o + 6] = c[0]; data[o + 7] = c[1]; data[o + 8] = c[2];
      who[s] = id;
    }
    // The middle of the points where the edges of one cell go through the skin: (px, py, pz) / m.
    let px = 0, py = 0, pz = 0, m = 0;
    function cut(u, v, x0, y0, z0, ax) {
      if ((u < 0) === (v < 0)) return;
      const f = u / (u - v);
      px += ax === 0 ? x0 + f : x0; py += ax === 1 ? y0 + f : y0; pz += ax === 2 ? z0 + f : z0; m++;
    }
    // next: the compiled clay (as the eye sees it). box: { lo, hi } around everything that is different now; none: all of it.
    function update(next, stands, box) {
      const all = !box || !clay || floor !== stands;
      clay = next;
      if (all) clear(stands);
      const from = [0, 1, 2].map((a) => (all ? 0 : clamp(Math.floor((box.lo[a] - lo[a]) / h / B) * B, 0, len[a] - 1))), to = [0, 1, 2].map((a) => (all ? len[a] - 1 : clamp(Math.ceil((box.hi[a] - lo[a]) / h), 0, len[a] - 1)));
      for (let zb = from[2]; zb <= to[2]; zb += B) for (let yb = from[1]; yb <= to[1]; yb += B) for (let xb = from[0]; xb <= to[0]; xb += B) {
        const cx = lo[0] + (xb + 1.5) * h, cy = lo[1] + (yb + 1.5) * h, cz = lo[2] + (zb + 1.5) * h, some = clay.pick(cx, cy, cz, 4.5 * h), block = xb / B + nb[0] * (yb / B + nb[1] * zb / B);
        const x1 = Math.min(X, xb + B), y1 = Math.min(Y, yb + B), z1 = Math.min(Z, zb + B), mid = some.length ? clay.safe(cx, cy, cz, some) : 1, flat = Math.abs(mid) > 4.5 * h, now = flat ? (mid < 0 ? 2 : 0) : 1;
        if (flat && kind[block] === now) continue;
        kind[block] = now;
        if (flat) { for (let z = zb; z < z1; z++) for (let y = yb; y < y1; y++) val.fill(mid, xb + X * (y + Y * z), x1 + X * (y + Y * z)); }
        // In eighths, because the skin passes through about half of them: two cells away from the middle of one there is no edge it could cut.
        else for (let zc = zb; zc < z1; zc += 2) for (let yc = yb; yc < y1; yc += 2) for (let xc = xb; xc < x1; xc += 2) {
          const x2 = Math.min(x1, xc + 2), y2 = Math.min(y1, yc + 2), z2 = Math.min(z1, zc + 2), far = clay.safe(lo[0] + (xc + 0.5) * h, lo[1] + (yc + 0.5) * h, lo[2] + (zc + 0.5) * h, some), none = Math.abs(far) > 2 * h;
          for (let z = zc; z < z2; z++) for (let y = yc; y < y2; y++) for (let x = xc, i = xc + X * (y + Y * z); x < x2; x++, i++) val[i] = none ? far : clay.dist(lo[0] + x * h, lo[1] + y * h, lo[2] + z * h, some);
        }
        // The outermost points are always air, so the skin is closed even where a soft joint swells out of the room.
        if (!xb || !yb || !zb || x1 === X || y1 === Y || z1 === Z) for (let z = zb; z < z1; z++) for (let y = yb; y < y1; y++) for (let x = xb, i = xb + X * (y + Y * z); x < x1; x++, i++) if (!x || !y || !z || x === X - 1 || y === Y - 1 || z === Z - 1) val[i] = Math.max(val[i], 0.1 * h);
      }
      for (let zb = Math.max(0, from[2] - B); zb <= to[2]; zb += B) for (let yb = Math.max(0, from[1] - B); yb <= to[1]; yb += B) for (let xb = Math.max(0, from[0] - B); xb <= to[0]; xb += B) {
        let some = null;
        const block = xb / B + nb[0] * (yb / B + nb[1] * zb / B);
        if (kind[block] !== 1 && !crowd[block]) continue;
        const x1 = Math.min(X - 1, xb + B), y1 = Math.min(Y - 1, yb + B), z1 = Math.min(Z - 1, zb + B);
        for (let z = zb; z < z1; z++) for (let y = yb; y < y1; y++) for (let x = xb, i = xb + X * (y + Y * z); x < x1; x++, i++) {
          const a = val[i], b = val[i + 1], c = val[i + X], d = val[i + X + 1], p = val[i + STEP[2]], q = val[i + STEP[2] + 1], r = val[i + STEP[2] + X], t = val[i + STEP[2] + X + 1];
          const k = (a < 0) + (b < 0) + (c < 0) + (d < 0) + (p < 0) + (q < 0) + (r < 0) + (t < 0);
          if (k === 0 || k === 8) { const s = slot[i]; if (s >= 0) { slot[i] = -1; cell[s] = -1; free.push(s); crowd[block]--; } continue; }
          px = py = pz = m = 0;
          cut(a, b, 0, 0, 0, 0); cut(c, d, 0, 1, 0, 0); cut(p, q, 0, 0, 1, 0); cut(r, t, 0, 1, 1, 0);
          cut(a, c, 0, 0, 0, 1); cut(b, d, 1, 0, 0, 1); cut(p, r, 0, 0, 1, 1); cut(q, t, 1, 0, 1, 1);
          cut(a, p, 0, 0, 0, 2); cut(b, q, 1, 0, 0, 2); cut(c, r, 0, 1, 0, 2); cut(d, t, 1, 1, 0, 2);
          let s = slot[i];
          if (s < 0) { s = slot[i] = spare(); cell[s] = i; crowd[block]++; }
          if (!some) some = clay.pick(lo[0] + (xb + 2) * h, lo[1] + (yb + 2) * h, lo[2] + (zb + 2) * h, 6 * h);
          vertex(s, lo[0] + (x + px / m) * h, lo[1] + (y + py / m) * h, lo[2] + (z + pz / m) * h, some);
        }
      }
      weave();
    }
    function weave() {                                        // the triangles, from the points that are in use
      used = 0;
      for (let s = 0; s < top; s++) {
        const i = cell[s];
        if (i < 0) continue;
        if (used + 18 > index.length) { const b = new Uint32Array(index.length * 2); b.set(index); index = b; }
        const here = val[i] < 0;
        for (let a = 0; a < 3; a++) {
          if (here === (val[i + STEP[a]] < 0)) continue;
          const u = STEP[(a + 1) % 3], w = STEP[(a + 2) % 3], A = slot[i - u - w], Bq = slot[i - w], D = slot[i - u];
          index[used] = A; index[used + 3] = A;
          if (here) { index[used + 1] = Bq; index[used + 2] = s; index[used + 4] = s; index[used + 5] = D; } else { index[used + 1] = s; index[used + 2] = Bq; index[used + 4] = D; index[used + 5] = s; }
          used += 6;
        }
      }
    }
    function choose(id) {
      chosen = id;
      for (let s = 0; s < top; s++) if (cell[s] >= 0) { const o = 9 * s + 3, l = (who[s] === id ? LIT : 1) / (Math.hypot(data[o], data[o + 1], data[o + 2]) || 1); data[o] *= l; data[o + 1] *= l; data[o + 2] *= l; }
    }
    // The first clay on the way from o along d (a unit vector): the point, its normal, the part and the side of the mirror.
    function hit(o, d) {
      const hi = lo.map((v, a) => v + (len[a] - 1) * h);
      let near = 0, far = 9;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) return null; continue; }
        const p = (lo[a] - o[a]) / d[a], q = (hi[a] - o[a]) / d[a]; near = Math.max(near, Math.min(p, q)); far = Math.min(far, Math.max(p, q));
      }
      const solid = (t) => val[Math.round((o[0] + d[0] * t - lo[0]) / h) + X * (Math.round((o[1] + d[1] * t - lo[1]) / h) + Y * Math.round((o[2] + d[2] * t - lo[2]) / h))] < 0;
      for (let t = near + 1e-6; t < far; t += 0.4 * h) {
        if (!solid(t)) continue;
        let a = Math.max(0, t - 2 * h), b = t + h;
        const at = (k) => o.map((v, i) => v + d[i] * k), f = (k) => clay.dist(...at(k));
        for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (f(m) < 0) b = m; else a = m; }
        const p = at(b), n = [0, 1, 2].map((i) => { const q = p.slice(), r = p.slice(); q[i] += e; r[i] -= e; return clay.dist(...q) - clay.dist(...r); }), l = Math.hypot(...n) || 1, part = clay.near(...p);
        return { at: p, normal: n.map((v) => v / l), id: part.id, side: part.side, far: b };
      }
      return null;
    }
    // from the lowest to the highest point
    function span() { let a = 1, b = -1; for (let s = 0; s < top; s++) if (cell[s] >= 0) { const y = data[9 * s + 1]; if (y < a) a = y; if (y > b) b = y; } return [a, b]; }
    return { h, update, choose, hit, span, get data() { return data; }, get index() { return index; }, get top() { return top; }, get used() { return used; }, get clay() { return clay; }, get who() { return who; }, get cell() { return cell; }, get points() { return top - free.length; } };
  }
  // Around part i as it is, twin and soft joint included: what has to be made again when it changes.
  function around(lump, i) {
    const p = lump.parts[i], r = reach(p), m = 0.012 + p.soft + 1.4 * Math.max(0, ...lump.parts.slice(i + 1).map((q) => q.soft)), z = twinned(p) ? Math.abs(p.at[2]) : 0;
    const box = { lo: [p.at[0] - r[0] - m, p.at[1] - r[1] - m, (z ? -z : p.at[2]) - r[2] - m], hi: [p.at[0] + r[0] + m, p.at[1] + r[1] + m, (z || p.at[2]) + r[2] + m] };
    if (p.k === "wing") { box.hi[1] += 0.08 * p.size[0]; box.hi[0] += 0.08 * p.size[0]; box.lo[0] -= 0.08 * p.size[0]; }
    for (const h of lump.marks) if (h.hold === i) for (const s of h.twin ? [1, -1] : [1]) for (let a = 0; a < 3; a++) { const v = a === 2 ? s * h.at[2] : h.at[a], w = 1.1 * reach(h)[a] + 0.012; box.lo[a] = Math.min(box.lo[a], v - w); box.hi[a] = Math.max(box.hi[a], v + w); }       // its paint may reach further than the part
    return box;
  }
  const join = (a, b) => (!a ? b : !b ? a : { lo: a.lo.map((v, k) => Math.min(v, b.lo[k])), hi: a.hi.map((v, k) => Math.max(v, b.hi[k])) });

  /* ---------------- a small picture for the list ---------------- */
  // the outlines of a drawn part as they look from the side
  function shadow(p) {
    if (T.nooks(p.rims)) { const { loops } = T.corners(p.draw, p.size[0], p.size[1], p.k === "spin", p.rims); return p.k === "spin" ? loops.flatMap((l) => [l, l.map(([x, y]) => [x, -y]).reverse()]) : loops; }
    return (p.k === "spin" ? turned(p.draw) : p.k === "hull" ? p.draw.slice(0, 1) : p.draw).map((l) => l.map(([x, y]) => [x * p.size[0], y * p.size[1]]));
  }
  // Seen from the side, far parts first: simple figures the page turns into SVG. y points down, as on a page.
  function outline(lump) {
    const list = lump.parts.map((p) => {
      const across = p.k === "spin" && Math.abs(axisOf(p, 0)[2]) > 0.95;                // a body turned around a line that goes across the tunnel is round from the side
      if (across) return { k: "ball", x: p.at[0], y: -p.at[1], a: p.size[1], b: p.size[1], turn: 0, color: p.color, z: Math.abs(p.at[2]) + p.size[0], path: null };
      const lean = !!((p.turn[0] && p.k !== "spin") || p.turn[1]), r = lean ? reach(p) : p.size;       // turned out of the picture: about as much as it covers
      return { k: lean && p.k !== "ball" ? "box" : p.k, x: p.at[0], y: -p.at[1], a: r[0], b: r[1], turn: lean ? 0 : -p.turn[2], color: p.color, z: Math.abs(p.at[2]) + r[2], path: !lean && p.draw ? shadow(p).map((l) => l.map(([x, y]) => [x, -y])) : null };
    }).sort((a, b) => a.z - b.z);
    const lo = [1, 1], hi = [-1, -1];
    for (const f of list) { const r = f.turn * Math.PI / 180, w = Math.hypot(f.a * Math.cos(r), f.b * Math.sin(r)), v = Math.hypot(f.a * Math.sin(r), f.b * Math.cos(r)); lo[0] = Math.min(lo[0], f.x - w); hi[0] = Math.max(hi[0], f.x + w); lo[1] = Math.min(lo[1], f.y - v); hi[1] = Math.max(hi[1], f.y + v); }
    return { list, box: [lo[0], lo[1], hi[0] - lo[0], hi[1] - lo[1]] };
  }

  const api = { KINDS, MIN, MAX, MOST, SOFT, DOTS, LINES, FLAT, BODIES, bodyOf, become, turn, finish, ROUND, rimIds, rimOf, rim, rimLines, partner, tidy, flat, calm, turned, sketch, lines, sheet, WAYS, lies, blank, stand, called, NAME, mate, magnet, room, reach, twinned, fresh, seed, fromShape, seat, single, toShape, copy, move, stretch, resize, add, remove, mirror, even, axisOf, around, join, encode, decode, history, skin, outline };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelClay = api;
})(typeof window !== "undefined" ? window : this);
