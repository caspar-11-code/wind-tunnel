/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: the clay workshop. Fingers, knobs, buttons, the
   list of the visitor's own shapes and the link that carries one.
   What clay is and what it may do: clay3d.js. The picture and the
   air: view3d.js, which makes the workshop and lends it `env`.

   Pull the clay and the part under the finger moves. Pull a knob
   and the part gets longer on that side. Anywhere else the finger
   turns the camera, as always. The wind never stops.
   ============================================================ */
"use strict";

(function (root) {
  const T = root.WindTunnel3D, K = root.WindTunnelClay, P = root.WindTunnelPad;
  const KEY = "gt.tunnel.clay", MOST = 12;                    // own shapes in the browser's memory
  const KNOBS = [["x", 0, -1], ["x", 0, 1], ["y", 1, 1], ["y", 1, -1], ["z", 2, 1], ["z", 2, -1]];
  const FORMAT = "wind-tunnel-clay";                          // the kind of file, written inside it
  const DEG = Math.PI / 180;
  const MM = 100;                                             // the tunnel is 100 mm high
  const NS = "http://www.w3.org/2000/svg";

  function create(env) {
    const { host, alive } = env, { el, t, fill, num, clamp, announce, store } = host;
    const on = (id, what, fn) => el(id).addEventListener(what, fn, alive);
    let list = [], open = null, lump = null, log = null, born = null;       // open: the entry being worked on; born: it was made just now, from this shape
    let sel = -1, side = 1, adding = false, body = "ball", grab = null, last = null, waiting = 0, sure = 0, hushed = false;       // body: what is added next
    const models = root.WindTunnelLoad.create(env, { say: (text) => say(text), changed: () => { tiles(); ui(); } });       // from files: load3d.js
    const nameOf = (id) => "my" + id, title = (e) => e.name || fill("clay_name", { n: e.id });
    const entry = (key) => list.find((e) => nameOf(e.id) === key) || (guest && nameOf(guest.id) === key ? guest : null);
    let rimming = false, rim = -1, both = true;              // the edges can be touched; the chosen one, -1: all of them; its partner on the other side goes along
    let sized = false;                                        // the visitor has said how long the open one is in reality
    let guest = null;                                         // a shape from a link that there was no room to keep

    /* ---------------- memory ---------------- */
    let warned = false;
    function save() {
      const text = JSON.stringify({ v: 1, list: list.map(({ id, code, name, h, top }) => ({ id, code, name: name || undefined, h, top })) });
      store.set(KEY, text);
      if (!warned && store.get(KEY) !== text) { warned = true; say(t("clay_nosave")); }             // a private window, or the memory is full
    }
    function register(e, l) { T.SHAPES[nameOf(e.id)] = K.toShape(l); }
    // The scale of a shape: how many metres the height of the tunnel stands for, and the wind at the end of the slider in m/s (scale.js).
    // Nothing, when it is not known or is not a number that makes sense.
    const scaled = (h, top) => (+h >= 1e-3 && +h <= 1e5 ? { h: +(+h).toPrecision(5), ...(+top >= 0.1 && +top <= 100 ? { top: +(+top).toPrecision(4) } : null) } : null);
    function read() {
      const found = [];
      try {
        for (const e of (JSON.parse(store.get(KEY)) || {}).list || []) {
          const l = K.decode(e.code), id = Math.floor(e.id);
          if (l && id > 0 && found.length < MOST && !found.some((o) => o.id === id)) found.push({ id, code: e.code, name: K.called(e.name), l, ...scaled(e.h, e.top) });
        }
      } catch { /* nothing saved, or not by us */ }
      return found;
    }
    // The list from the browser's memory. What is being built here is newer than what is written there.
    function sync() {
      const was = list, next = read();
      list = next.map(({ id, code, name, l, h, top }) => { const o = was.find((e) => e.id === id); if (o && (o === open || o.code === code)) { Object.assign(o, { name, h, top }); return o; } const e = { id, code, name, h, top }; register(e, l); return e; });
      if (open && !list.includes(open)) list.push(open);
    }
    sync();
    // Another tab of this browser has changed the list.
    window.addEventListener("storage", (e) => { if (e.key !== KEY && e.key !== null) return; const code = (entry(env.ctl.shape) || {}).code; sync(); tiles(); ui(); if (!open && (entry(env.ctl.shape) || {}).code !== code) env.reload(); }, alive);
    const nextId = () => { let id = 1; while (list.some((e) => e.id === id) || T.SHAPES[nameOf(id)]) id++; return id; };

    /* ---------------- opening and closing ---------------- */
    function start() {
      if (open) return;
      const mine = entry(env.ctl.shape);
      if (mine === guest && guest && list.length < MOST) { list.push(guest); guest = null; }       // there is room for it now
      if (mine && mine !== guest) begin(mine, null);
      else make(mine ? K.decode(mine.code) : K.fromShape(env.ctl.shape), true);
    }
    const pose = () => ({ pitch: env.ctl.pitch, yaw: env.ctl.yaw });
    function make(l, copy) {                                  // copy: of the shape in the tunnel, so it stays as it was turned
      if (list.length >= MOST) { say(fill("clay_full", { n: MOST })); return false; }
      const from = env.ctl.shape, now = env.scale(), e = { id: nextId(), code: K.encode(l), ...(copy ? scaled(now.h, now.top) : null) };
      list.push(e); register(e, l);
      env.pick(nameOf(e.id), copy ? pose() : null);
      begin(e, from);
      if (!copy) choose(0);                                   // a new lump is one piece, so there is nothing to look for
      return true;
    }
    function begin(e, from) {
      open = e; born = from; lump = K.decode(e.code); log = K.history(e.code); sel = -1; side = 1; adding = false; rimming = false; rim = -1; sized = false; say("");
      register(e, lump);
      env.reload(); env.focus(true); ui();
      tip(store.get(KEY + ".seen") ? "" : "clay_tip");
      announce(t("a_clay_on"));
    }
    function stop(quiet) {
      if (!open) return;
      const look = sheet.on ? { yaw: sketching.view.yaw, pitch: sketching.view.pitch } : null;
      if (look) { sheet.close(); sketching = null; }
      flush(); cancel();
      const e = open, from = born, untouched = born && !log.back && !log.forth && !e.name && !sized;
      open = null; born = null; sel = -1; adding = false; rimming = false; rim = -1; el("knobs").hidden = true; env.glow(-1); env.focus(false, look); tip("");
      if (untouched) { list = list.filter((o) => o !== e); env.pick(from, pose()); delete T.SHAPES[nameOf(e.id)]; }       // nothing was changed, so there is nothing to keep
      save(); ui(); tiles();
      if (!quiet) announce(t("a_clay_off"));
    }

    /* ---------------- changes ---------------- */
    // The part being worked on has changed: only the clay around its old and its new place is made again.
    function changed() {
      lines = null;
      const now = K.around(lump, sel);
      register(open, lump); env.changed(K.join(last, now)); last = now;
    }
    // A step that undo can take back, and the browser's memory.
    function commit() {
      clearTimeout(waiting); waiting = 0;
      const code = K.encode(lump);
      if (log.push(code)) { open.code = code; save(); }
      env.settled(); ui();
    }
    const later = () => { clearTimeout(waiting); waiting = setTimeout(commit, 400); };       // sliders and keys: one step for a series
    const flush = () => { if (waiting) commit(); };
    function travel(code) {
      const was = lump.floor;
      open.code = code; lump = K.decode(code); register(open, lump);
      if (sel >= lump.parts.length) sel = -1;
      env.reload(); if (lump.floor !== was) env.stands(); choose(sel, side, true); save(); env.settled(); ui();
    }
    function undo() { if (!open) return; if (sheet.on) { sheet.undo(); return; } flush(); cancel(); if (!log.back) return; travel(log.undo()); announce(t("a_clay_undo")); }
    function redo() { if (!open || sheet.on) return; flush(); cancel(); if (!log.forth) return; travel(log.redo()); announce(t("a_clay_redo")); }
    // On the road or in the air.
    function setGround(floor) {
      if (!open || sheet.on || lump.floor === floor) return;
      flush(); cancel(); arm(false); say("");
      K.stand(lump, floor, env.span()); register(open, lump); env.stands(); choose(sel, side); commit(); announce(t(floor ? "a_clay_road" : "a_clay_air"));
    }
    function choose(i, s = 1, keep) {                         // keep: the chosen edge stays, if there still is one
      lines = null; if (!keep || i < 0 || !K.rimIds(lump.parts[i]).includes(rim)) rim = -1;
      sel = i; side = i >= 0 && K.twinned(lump.parts[i]) ? s : 1; last = i >= 0 ? K.around(lump, i) : null; env.glow(i); if (rimming) rimTip(); ui();
    }
    function removePart() {
      if (!open || sel < 0) return;
      flush();
      if (!K.remove(lump, sel)) { announce(t("a_clay_last")); say(t("a_clay_last")); return; }
      register(open, lump); sel = -1; env.reload(); choose(-1); commit(); announce(t("a_clay_gone"));
    }
    function setMirror(yes) {
      if (!open || sel < 0) return;
      flush(); K.mirror(lump, sel, yes, side); side = 1;
      register(open, lump); env.reload(); choose(sel); commit(); announce(t(yes ? "a_clay_twin" : "a_clay_alone"));
    }
    // Armed, the next press on the clay grows a new part there. The knobs step aside, or a press on the middle of the chosen part would move it.
    function arm(yes) {
      adding = yes && !!open;
      if (adding) edges(false, true);
      if (adding && lump.parts.length >= K.MOST) { adding = false; say(fill("clay_most", { n: K.MOST })); }
      tip(adding ? "clay_tip_add" : ""); ui();
    }
    function grow(at, normal, from, s) {                      // a new part in this place of part `from`
      const i = K.add(lump, at, normal, from, body);
      if (i < 0) { arm(false); say(fill("clay_most", { n: K.MOST })); return false; }
      arm(false); register(open, lump); choose(i, s); env.changed(last); return true;
    }
    // Without a finger to point with: on top of the chosen part, or of the first one.
    function growOnTop() {
      const from = Math.max(0, sel), p = lump.parts[from], r = K.reach(p);
      if (grow([p.at[0], p.at[1] + r[1], side * p.at[2]], [0, 1, 0], from, side)) { commit(); announce(t("a_clay_added")); toKnob(); }
    }

    let tried = null;                                         // the part as it was before its body was changed
    // The row of bodies. A chosen part becomes the body that is pressed. While adding, or with nothing chosen, it is what grows next.
    function pickBody(k, byKey) {
      if (!open) return;
      flush();
      if (k === "draw") { const own = !adding && sel >= 0 && K.bodyOf(lump.parts[sel]) === "draw"; startSketch(own ? sel : -1); return; }
      if (adding || sel < 0) { body = k; arm(true); if (byKey && adding) growOnTop(); return; }
      if (K.bodyOf(lump.parts[sel]) === k) return;
      // Trying one body after another starts from the same part each time, or a wing would leave a flat ball behind.
      if (!tried || tried.i !== sel || tried.code !== log.now) tried = { i: sel, part: K.copy(lump.parts[sel]), air: lump.air };
      lump.parts[sel] = K.copy(tried.part); lump.air = tried.air;
      if (K.bodyOf(tried.part) !== k && !K.become(lump, sel, k)) { say(t("clay_heavy")); return; }
      changed(); body = k; commit(); tried.code = log.now; announce(t("clay_b_" + k));
    }

    /* ---------------- drawing (pad3d.js) ---------------- */
    let sketching = null;                                     // { i: the part drawn anew or -1, was: the part chosen before, fresh: the shape begins with this drawing, view: where the camera was, way: seen from which side, none: in the plane of a part that is turned }
    const sheet = P.create(env, { done: endSketch, cancel: dropSketch, from: lookFrom, say });
    function startSketch(i, fresh) {
      if (!open || sheet.on) return;
      if (i < 0 && lump.parts.length >= K.MOST) { say(fill("clay_most", { n: K.MOST })); return; }
      flush(); cancel(); if (adding) arm(false); edges(false, true);
      const p = i >= 0 ? lump.parts[i] : null;
      sketching = { i, was: sel, fresh: !!fresh, view: env.view, way: p ? null : "side" };
      choose(-1); say(""); tip("");
      const f = K.sheet(lump, i);
      if (p) sketching.way = Object.keys(K.WAYS).find((w) => { const q = K.sheet(lump, -1, w); return [0, 1, 2].every((a) => Math.abs(q.n[a] - f.n[a]) < 0.02 && Math.abs(q.u[a] - f.u[a]) < 0.02); }) || null;
      look(f);
      sheet.open({ loops: p ? K.lines(p) : [], spin: !!p && p.k === "spin", frame: f, room: f });
      ui(); announce(t("a_pad_on") + " " + t("pad_see_" + (sketching.way || "own")));
    }
    // The camera straight in front of the sheet.
    function look(f) {
      const mid = [0, 1].map((a) => (f.lo[a] + f.hi[a]) / 2 - f.c[a]);
      sketching.sight = env.facing(f.n, f.u, f.o.map((c, a) => c + f.u[a] * mid[0] + f.v[a] * mid[1]), 1.06 * (f.hi[0] - f.lo[0]), 1.12 * (f.hi[1] - f.lo[1]));
      env.go(sketching.sight);
    }
    // A new drawing can be made from the side, from above or from the front, and what is drawn already goes along.
    function lookFrom(way) {
      if (!sheet.on || sketching.i >= 0 || sketching.way === way) return;
      sketching.way = way; say("");
      const f = K.sheet(lump, -1, way);
      look(f); sheet.turn({ frame: f, room: f }); ui(); announce(t("pad_see_" + way));
    }
    const along = (a, b) => { const d = (v) => [Math.sin(v.yaw * DEG) * Math.cos(v.pitch * DEG), Math.sin(v.pitch * DEG), Math.cos(v.yaw * DEG) * Math.cos(v.pitch * DEG)], p = d(a), q = d(b); return p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; };
    // Back from the drawing: turned aside, so that one can see how deep it is and pull it.
    function endSketch(loops, spin) {
      const { i, view, sight, way } = sketching, alone = i < 0 && K.blank(lump);
      let n = K.sketch(lump, loops, spin, i, way || "side");
      if (n < 0) { say(t(K.flat(loops) ? "clay_heavy" : "pad_small")); return; }
      if (alone) { K.remove(lump, 0); n = 0; const p = lump.parts[0]; p.soft = 0; if (lump.floor && way === "top") p.at[1] = K.reach(p)[1]; }                       // the drawing takes the place of the lump nobody has touched
      sheet.close(); sketching = null; register(open, lump); env.reload();
      const flat = Math.abs(along(view, sight)) > 0.85;                                      // the camera stood almost in front of the drawing before, too
      env.go({ yaw: flat ? sight.yaw + 38 : view.yaw, pitch: flat ? clamp(view.pitch, 18, 40) : view.pitch, ...env.closeUp() });
      choose(n); commit(); announce(t("a_clay_added"));
      if (!spin) tip("clay_tip_pull");
    }
    function dropSketch() {
      if (!sketching) return;
      const { was, fresh, view } = sketching;
      if (fresh) { stop(); return; }
      sheet.close(); sketching = null; env.go(view); choose(was); announce(t("a_pad_off"));
    }

    /* ---------------- edges ---------------- */
    // The edges of the chosen part lie over the picture as lines. One of them can be touched and pulled inwards, and it gets rounder.
    let lines = null, seen = "", hot = -1, spot = null, onClay = false;       // lines: the edges in the shape and on the screen; seen: the view they were drawn for; hot: under the mouse; spot: where the chosen edge was touched
    const drawn = {};
    function edges(yes, quiet) {
      if (rimming === !!yes) return;
      rimming = !!yes; rim = -1; hot = -1; spot = null; lines = null;
      if (rimming) { if (adding) arm(false); rimTip(); }
      if (!quiet) { if (!rimming) tip(""); ui(); announce(t(rimming ? "a_clay_rim" : "a_clay_rim_off")); }
    }
    const rimTip = () => tip(sel < 0 ? "clay_tip_rim_part" : !K.rimIds(lump.parts[sel]).length ? "clay_tip_rim_none" : store.get(KEY + ".rims") ? "" : "clay_tip_rim");
    const twins = () => { const p = lump.parts[sel], q = rim < 0 ? -1 : K.partner(p, rim); return both && q !== rim && K.rimIds(p).includes(q) ? q : -1; };
    // How round the chosen edge is. With none chosen: the roundest one of the part.
    function roundness() {
      const p = lump.parts[sel];
      if (rim >= 0) return K.rimOf(p, rim);
      return { r: Math.max(0, ...K.rimIds(p).map((id) => K.rimOf(p, id).r)), most: p.k === "hull" || p.k === "spin" ? K.ROUND : Math.min(K.ROUND, 0.98 * Math.min(...p.size)) };
    }
    function setRound(r) {
      if (rim < 0) K.finish(lump, sel, { edge: r });
      else { const q = twins(), v = K.rim(lump, sel, rim, r); if (q >= 0) K.rim(lump, sel, q, v); }
      changed();
    }
    function chooseRim(id, at) { rim = id; spot = at || null; seen = ""; ui(); }
    // The lines on the screen: made anew only when the part or the camera has changed.
    function project() {
      if (!lines) { lines = K.rimLines(lump.parts[sel]).map(({ id, segs }) => ({ id, segs: side < 0 ? segs.map((s) => s.map(([x, y, z]) => [x, y, -z])) : segs })); seen = ""; }
      const p = lump.parts[sel], c = middle(), look = [c, [c[0] + 0.1, c[1], c[2]], [c[0], c[1] + 0.1, c[2]], [c[0], c[1], c[2] + 0.1]].map((q) => env.toScreen(q).map((v) => v.toFixed(2)).join()).join() + [rim, hot, both, p.k];
      if (look === seen) return;
      seen = look;
      const eye = env.ray(0, 0).o, q = twins(), d = { near: "", far: "", on: "", back: "", hot: "" };
      for (const l of lines) {
        l.flat = l.segs.map(([a, b, u, v]) => {
          const A = env.toScreen(a), B = env.toScreen(b), to = eye.map((x, i) => x - (a[i] + b[i]) / 2), faces = (n) => n[0] * to[0] + n[1] * to[1] + n[2] * to[2] > 0;
          return { A, B, a, b, u, v, near: faces(u) || faces(v) };
        });
        const on = l.id === rim || l.id === q;
        for (const { A, B, near } of l.flat) {
          const line = "M" + A[0].toFixed(1) + " " + A[1].toFixed(1) + "L" + B[0].toFixed(1) + " " + B[1].toFixed(1);
          if (on) d[near ? "on" : "back"] += line; else { d[near ? "near" : "far"] += line; if (l.id === hot && near) d.hot += line; }
        }
      }
      for (const [k, v] of [["shade", d.near], ["far", d.far], ["near", d.near], ["hot", d.hot], ["back", d.back], ["rim", d.on], ["on", d.on]]) drawn[k].setAttribute("d", v);
    }
    // The edge under the finger, if no other clay lies in front of it.
    function edgeAt(e, hit) {
      if (!rimming || sel < 0) return null;
      project();
      const r = el("view3d").getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, reach = e.pointerType === "mouse" ? 12 : 24;
      let best = null, least = reach;
      for (const l of lines) for (const { A, B, a, b, near } of l.flat) {
        if (!near) continue;
        const vx = B[0] - A[0], vy = B[1] - A[1], k = clamp(((x - A[0]) * vx + (y - A[1]) * vy) / (vx * vx + vy * vy || 1), 0, 1), far = Math.hypot(A[0] + k * vx - x, A[1] + k * vy - y);
        if (far < least) { least = far; best = { id: l.id, at: a.map((v, i) => v + k * (b[i] - v)), deep: A[2] + k * (B[2] - A[2]) }; }
      }
      if (best && hit && (hit.id !== sel || hit.side !== side) && env.toScreen(hit.at)[2] < best.deep - 0.02) return null;
      return best;
    }
    // The place on the chosen edge closest to where it was touched, and which way is out of the clay there, on the screen for one height of the tunnel.
    function grip() {
      const l = rim >= 0 && lines && lines.find((o) => o.id === rim);
      if (!l || !l.flat) return null;
      const list = l.flat.some((s) => s.near) ? l.flat.filter((s) => s.near) : l.flat;
      let best = null, least = Infinity;
      for (const s of list) {
        const w = s.b.map((v, i) => v - s.a[i]), n = w[0] ** 2 + w[1] ** 2 + w[2] ** 2, k = spot && n ? clamp(w.reduce((m, v, i) => m + v * (spot[i] - s.a[i]), 0) / n, 0, 1) : 0.5, at = s.a.map((v, i) => v + k * w[i]);
        const far = spot ? Math.hypot(...at.map((v, i) => v - spot[i])) : -Math.min(1, Math.hypot(s.B[0] - s.A[0], s.B[1] - s.A[1]) / 40) + 1e-3 * s.A[2];
        if (far < least) { least = far; best = { s, at }; }
      }
      const out = best.s.u.map((v, i) => v + best.s.v[i]), n = Math.hypot(...out) || 1, P = env.toScreen(best.at), Q = env.toScreen(best.at.map((v, i) => v + out[i] / n * 0.05));
      let x = (Q[0] - P[0]) / 0.05, y = (Q[1] - P[1]) / 0.05; const len = Math.hypot(x, y), least2 = 0.35 * P[3];
      if (len < 1e-3 * P[3]) { x = 0; y = -least2; } else if (len < least2) { x *= least2 / len; y *= least2 / len; }          // it points at the eye: any pull counts as if from a little aside
      return { P, x, y };
    }
    const pullRim = (e) => { project(); const g = grip(); take(e, { what: "rim", way: g ? [g.x, g.y] : [0, -200], r: roundness().r }); };
    function nextRim(step) {
      if (sel < 0) { choose(0); if (!K.rimIds(lump.parts[0]).length) return; }
      const ids = K.rimIds(lump.parts[sel]);
      if (!ids.length) { announce(t("clay_tip_rim_none")); return; }
      flush(); chooseRim(ids[(ids.indexOf(rim) + (rim < 0 && step < 0 ? 0 : step) + ids.length) % ids.length]); toKnob("e"); announce(fill("clay_rim_nr", { n: ids.indexOf(rim) + 1, m: ids.length }));
    }
    function pressRim(what) {
      if (!open || !rimming || sel < 0) return;
      flush();
      if (what === "both") { both = !both; seen = ""; ui(); return; }
      if (what === "all") { chooseRim(-1); return; }
      setRound(what === "sharp" ? 0 : 0.6 * roundness().most); numbers(); commit();
    }

    /* ---------------- fingers on the clay ---------------- */
    // Clay moves in one of the three planes of the shape, the one that faces the camera most. So a part of a symmetric
    // body seen from the side never drifts off its middle.
    function plane(ray, through) { const d = ray.d.map(Math.abs), a = d[2] >= d[0] && d[2] >= d[1] ? 2 : d[1] >= d[0] ? 1 : 0; return { a, v: through[a] }; }
    const meet = (ray, p) => { const k = (p.v - ray.o[p.a]) / ray.d[p.a]; return ray.o.map((v, i) => v + ray.d[i] * k); };
    const middle = () => { const p = lump.parts[sel]; return [p.at[0], p.at[1], side * p.at[2]]; };
    function take(e, o) { grab = { id: e.pointerId, x: e.clientX, y: e.clientY, now: [e.clientX, e.clientY], far: 0, ...o }; el("knobs").classList.add("is-held"); }        // a second finger must reach the picture, not a knob
    const letGo = () => { const g = grab; grab = null; for (const o of knobs.values()) o.pointer = null; el("knobs").classList.remove("is-held"); return g; };
    function hold(e, ray, at, fresh) { const p = plane(ray, at); take(e, { what: "move", plane: p, from: at, home: middle(), fresh }); }
    // The finger came down on the canvas. True: it holds clay now, the camera should not move.
    function down(e) {
      if (!open || grab || sheet.on) return false;
      flush();
      const ray = env.ray(e.clientX, e.clientY), hit = env.hit(ray);
      if (rimming) {                                          // an edge is taken; beside the edges the finger turns the camera
        let edge = edgeAt(e, hit);
        onClay = !!hit || !!edge;
        if (!edge && hit && (hit.id !== sel || hit.side !== side)) { choose(hit.id, hit.side); edge = edgeAt(e, hit); }
        if (!edge) { if (hit && rim >= 0) chooseRim(-1); return false; }
        chooseRim(edge.id, edge.at); pullRim(e);
        return true;
      }
      if (!hit) return false;
      if (adding) { if (!grow(hit.at, hit.normal, hit.id, hit.side)) return true; hold(e, ray, hit.at, true); return true; }
      choose(hit.id, hit.side); hold(e, ray, hit.at, false);
      return true;
    }
    function drag(e) {
      if (!grab) return;
      const dx = e.clientX - grab.x, dy = e.clientY - grab.y;
      grab.now = [e.clientX, e.clientY]; grab.far = Math.max(grab.far, Math.hypot(dx, dy));
      if (!grab.moved && grab.what !== "stretch" && grab.far < (e.pointerType === "mouse" ? 3 : 7)) return;
      grab.moved = true;
      if (grab.what === "move") {
        const now = meet(env.ray(e.clientX, e.clientY), grab.plane);
        K.move(lump, sel, side, grab.home.map((v, i) => v + now[i] - grab.from[i]));
      } else if (grab.what === "rim") {
        const d = (dx * grab.way[0] + dy * grab.way[1]) / (grab.way[0] ** 2 + grab.way[1] ** 2);
        setRound(Math.max(0, grab.r - d)); numbers(); tip(""); store.set(KEY + ".rims", "1");
        return;
      } else {
        const p = lump.parts[sel], d = (dx * grab.way[0] + dy * grab.way[1]) / (grab.way[0] ** 2 + grab.way[1] ** 2);
        p.size.splice(0, 3, ...grab.size); p.at.splice(0, 3, ...grab.at);
        K.stretch(lump, sel, grab.axis, grab.end, d);
      }
      changed(); numbers();
      tip(""); store.set(KEY + ".seen", "1");
    }
    function drop() {
      if (!grab) return;
      const g = letGo();
      if (g.moved || g.fresh) { commit(); if (g.fresh) { store.set(KEY + ".seen", "1"); announce(t("a_clay_added")); } }
    }
    function cancel() {                                       // the gesture was not meant, or was taken away: everything as before it
      if (!grab) return;
      const g = letGo();
      if (g.moved || g.fresh) travel(log.now);
    }
    // A second finger came down. If the first one has hardly moved, both were meant for the camera: gives back where the first one is.
    function yields() { if (!grab || grab.fresh || grab.far > 14) return null; const { id, now: [x, y] } = grab; cancel(); return { id, x, y }; }

    /* ---------------- knobs ---------------- */
    el("knobs").replaceChildren();
    const rough = matchMedia("(hover: none)"), knobs = new Map(), toKnob = (id = "c") => { place(); knobs.get(id).el.focus({ preventScroll: true }); };          // for the keyboard: straight to the knob that moves the part
    {
      const s = document.createElementNS(NS, "svg"); s.setAttribute("class", "edges"); s.setAttribute("aria-hidden", "true"); s.style.display = "none";
      for (const k of ["shade", "far", "near", "hot", "back", "rim", "on"]) { drawn[k] = document.createElementNS(NS, "path"); drawn[k].setAttribute("class", "edges__" + k); s.append(drawn[k]); }
      drawn.svg = s; el("knobs").append(s);
    }
    const dirOf = (a) => { const d = K.axisOf(lump.parts[sel], a); return [d[0], d[1], side * d[2]]; };
    for (const [name, axis, end] of [...KNOBS, ["c", -1, 0], ["e", -2, 0]]) {
      const b = document.createElement("button"), id = name + (axis < 0 ? "" : end > 0 ? "+" : "-"), o = { el: b, axis, end, x: NaN, y: NaN };
      b.type = "button"; b.className = "knob" + (axis === -1 ? " knob--mid" : ""); b.dataset.knob = id; b.append(host.icon(axis === -2 ? "i-rim" : axis < 0 ? "i-move" : "i-next"));
      if (axis !== -1) b.setAttribute("role", "slider");
      el("knobs").append(b); knobs.set(id, o);
      b.addEventListener("pointerdown", (e) => {
        if (!open || sel < 0 || grab || e.button > 0) return;
        e.preventDefault(); e.stopPropagation(); flush(); b.focus({ preventScroll: true });
        try { b.setPointerCapture(e.pointerId); } catch { /**/ }
        o.pointer = e.pointerId;
        if (axis === -2) { pullRim(e); return; }
        if (axis < 0) { const ray = env.ray(e.clientX, e.clientY), p = plane(ray, middle()); take(e, { what: "move", plane: p, from: meet(ray, p), home: middle() }); return; }
        const c = middle(), d = dirOf(axis), A = env.toScreen(c), Z = env.toScreen(c.map((v, i) => v + d[i] * end * 0.05)), p = lump.parts[sel];
        take(e, { what: "stretch", axis, end, way: [(Z[0] - A[0]) / 0.05, (Z[1] - A[1]) / 0.05], size: p.size.slice(), at: p.at.slice() });
      }, alive);
      b.addEventListener("pointermove", (e) => { if (grab && e.pointerId === o.pointer) drag(e); }, alive);
      b.addEventListener("pointerup", (e) => { if (e.pointerId === o.pointer) { o.pointer = null; drop(); } }, alive);
      b.addEventListener("pointercancel", (e) => { if (e.pointerId === o.pointer) { o.pointer = null; cancel(); } }, alive);
      b.addEventListener("keydown", (e) => {
        const s = (e.shiftKey ? 5 : 1) / MM, way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
        if (!open || sel < 0) return;
        if (axis === -2) { if (!way || rim < 0) return; e.preventDefault(); e.stopPropagation(); setRound(Math.max(0, roundness().r + way * s / 2)); numbers(); later(); return; }
        if (axis >= 0) { if (!way) return; K.stretch(lump, sel, axis, end, way * s); }
        else {
          const m = { ArrowRight: [s, 0, 0], ArrowLeft: [-s, 0, 0], ArrowUp: [0, s, 0], ArrowDown: [0, -s, 0], PageUp: [0, 0, s], PageDown: [0, 0, -s] }[e.key];
          if (!m) return;
          const p = lump.parts[sel], c = middle();
          if (m[2] && !p.at[2]) m[2] = Math.sign(m[2]) * Math.max(s, K.magnet(p) + 0.001);               // out of the middle in one step, it would only jump back
          K.move(lump, sel, side, c.map((v, i) => v + m[i]));
        }
        e.preventDefault(); e.stopPropagation(); changed(); numbers(); later();
      }, alive);
    }
    // Every frame: the knobs sit at the ends of the chosen part, but never closer to its middle than a finger needs.
    function place() {
      sheet.follow();
      const box = el("knobs"), live = !!open && sel >= 0;
      if (box.hidden === live) box.hidden = !live;
      const showing = rimming ? "block" : "none";
      if (drawn.svg.style.display !== showing) drawn.svg.style.display = showing;
      if (!live) return;
      if (rimming) project();
      const p = lump.parts[sel], c = middle(), C = env.toScreen(c), [W, H] = env.size, least = rough.matches ? 46 : 38;
      for (const o of knobs.values()) {
        let x = C[0], y = C[1], shown = !rimming;
        if (o.axis === -2) {                                  // beside the chosen edge, on the outside
          const g = rimming ? grip() : null; shown = !!g;
          if (g) { const l = Math.hypot(g.x, g.y), far = rough.matches ? 30 : 24; x = g.P[0] + g.x / l * far; y = g.P[1] + g.y / l * far; }
        } else if (o.axis >= 0 && shown) {
          const d = dirOf(o.axis), tipP = env.toScreen(c.map((v, i) => v + d[i] * o.end * p.size[o.axis])), one = env.toScreen(c.map((v, i) => v + d[i] * o.end * 0.05));
          let vx = one[0] - C[0], vy = one[1] - C[1]; const l = Math.hypot(vx, vy), facing = one[2] < C[2];
          shown = l > 0.05 * 0.24 * C[3] && !(K.even(p, o.axis) && !facing);
          vx /= l || 1; vy /= l || 1;
          const far = Math.max(Math.hypot(tipP[0] - C[0], tipP[1] - C[1]) + 14, o.axis === 2 ? least * 1.3 : least);
          x += vx * far; y += vy * far;
          const r = Math.round(Math.atan2(vy, vx) * 180 / Math.PI);
          if (r !== o.r) { o.r = r; o.el.style.setProperty("--r", r + "deg"); }
        }
        x = Math.round(clamp(x, 16, W - 16)); y = Math.round(clamp(y, 16, H - 16));
        // a knob the keyboard holds stays, even when it points at the eye, but not one of the other mode
        const gone = !shown && !(document.activeElement === o.el && rimming === (o.axis === -2));
        if (o.el.hidden !== gone) o.el.hidden = gone;
        if (x !== o.x || y !== o.y) { o.x = x; o.y = y; o.el.style.transform = "translate(" + x + "px," + y + "px)"; }
      }
    }

    /* ---------------- buttons, sliders, list ---------------- */
    const REAL = host.lengthOf(env.S), mm = host.lengthSay(REAL);       // hundredths of the tunnel, said in the units of its scale
    const sizes = ["len", "hgt", "wid"].map((k, a) => host.slider("in3-" + k, "out3-" + k, mm, REAL, (v) => {
      if (!open || sel < 0) return;
      K.resize(lump, sel, K.lies(lump.parts[sel])[a], v / 2 / MM); changed(); numbers(); later();
    }));
    let tight = false;
    // How the part is turned about the axes of the shape. Without expert mode only the one seen from the side.
    const turns = [["roll", 0], ["swivel", 1], ["tilt", 2]].map(([k, a]) => ({ a, s: host.slider("in3-" + k, "out3-" + k, host.degrees, host.ANGLE, (v) => {
      if (!open || sel < 0) return;
      // near a wall a long part turns as far as it can
      const p = lump.parts[sel], from = p.turn[a]; let k = 24;
      while (k > 0 && !K.turn(lump, sel, a, from + (v - from) * k / 24)) k--;
      const stuck = k < 24; if (stuck !== tight) { tight = stuck; say(stuck ? t("clay_tight") : ""); }
      changed(); numbers(); later();
    }) }));
    const finish = [["edge", (p) => K.rimIds(p).length > 0], ["soft", () => sel > 0]].map(([k, fits]) => ({ k, fits, s: host.slider("in3-" + k, "out3-" + k, mm, REAL, (v) => {
      if (!open || sel < 0) return;
      if (k === "edge") setRound(v / MM); else { K.finish(lump, sel, { [k]: v / MM }); changed(); }
      numbers(); later();
    }) }));
    const bars = [...sizes, ...turns.map((o) => o.s), ...finish.map((o) => o.s)];
    bars.forEach((s) => s.in.addEventListener("input", () => s.use(s.read()), alive));
    function numbers() {
      const p = open && sel >= 0 ? lump.parts[sel] : null;
      const show = (s, can, v) => { s.in.disabled = !can; s.in.closest("label").classList.toggle("is-off", !can); host.paintSlider(s, can ? v : 0); if (!can) s.out.textContent = t("dash"); };
      const lies = p && K.lies(p);                              // a drawing made from above has its height where others have their width
      sizes.forEach((s, a) => show(s, !!p, p && 2 * MM * p.size[lies[a]]));
      turns.forEach(({ s, a }) => show(s, !!p, p && p.turn[a]));
      const has = !!p && K.rimIds(p).length > 0, now = has ? roundness() : { r: 0, most: K.ROUND }, two = has && rim >= 0 && (twins() >= 0 || p.k === "hull");
      host.limit(finish[0].s, MM * Math.max(0.002, now.most));       // a thin part takes a small rounding only
      { const n = el("clay-edge-name"), key = rim < 0 ? "clay_edge" : two ? "clay_edge_two" : "clay_edge_one"; if (n.dataset.i18n !== key) { n.dataset.i18n = key; n.textContent = t(key); } }
      finish.forEach(({ s, k, fits }) => show(s, !!p && fits(p), p && MM * (k === "edge" ? now.r : p.soft)));
      el("clay-rims-lbl").textContent = has ? fill(rim < 0 ? "clay_rims_all" : two ? "clay_rims_two" : "clay_rims_one", { v: mm(MM * now.r) }) : t("clay_rims_none");
      if (rimming) for (const [k, v] of [["sharp", has && now.r < 5e-4], ["round", has && now.r > 0.5 * now.most]]) mark(rims[k], v);
      if (!p) return;
      for (const [id, o] of knobs) {
        if (o.axis === -2) {
          o.el.setAttribute("aria-label", t("clay_knob_e")); o.el.title = t("clay_knob_e"); o.el.setAttribute("aria-valuemin", "0"); o.el.setAttribute("aria-valuemax", (MM * now.most).toFixed(1));
          o.el.setAttribute("aria-valuenow", (MM * now.r).toFixed(1)); o.el.setAttribute("aria-valuetext", mm(MM * now.r)); continue;
        }
        if (o.axis < 0) { o.el.setAttribute("aria-label", t("clay_knob_c")); o.el.title = t("clay_knob_c"); continue; }
        const v = 2 * MM * p.size[o.axis], to = lies.indexOf(o.axis), on = o.end * K.axisOf(p, o.axis)[to] * (to === 2 ? side : 1) > 0;
        o.el.setAttribute("aria-label", t("clay_knob_" + "xyz"[to] + (on ? "2" : "1"))); o.el.setAttribute("aria-valuemin", "2"); o.el.setAttribute("aria-valuemax", "80");
        o.el.setAttribute("aria-valuenow", v.toFixed(1)); o.el.setAttribute("aria-valuetext", mm(v));
      }
    }
    const mark = (b, v) => { b.setAttribute("aria-pressed", String(!!v)); b.classList.toggle("is-on", !!v); }, rims = {};
    document.querySelectorAll("[data-rim]").forEach((b) => { rims[b.dataset.rim] = b; b.addEventListener("click", () => pressRim(b.dataset.rim), alive); });
    function tip(key) { const b = el("clay-tip"); b.classList.toggle("is-hidden", !key); if (key) { b.dataset.key = key; b.querySelector("span").textContent = t(key); } }
    function say(text) { el("clay-note").textContent = text; el("clay-note").hidden = !text; if (text) announce(text); }
    function ui() {
      const p = open && sel >= 0 ? lump.parts[sel] : null, mine = entry(env.ctl.shape), press = (id, v) => { el(id).setAttribute("aria-pressed", String(v)); el(id).classList.toggle("is-on", v); };
      document.getElementById("stage").toggleAttribute("data-build", !!open);
      el("knobs").classList.toggle("is-armed", adding);
      el("claybar").hidden = !open || sheet.on; el("clay-bodies").hidden = !open || sheet.on || rimming; el("clay-rims").hidden = !open || sheet.on || !rimming; el("clay-panel").hidden = !open; el("clay-form").hidden = sheet.on; el("clay-whole").hidden = !open; el("clay-pick").hidden = !!open;
      el("grp3-shape").textContent = t(open ? "clay" : "grp_shape");
      el("clay-own").hidden = !mine || !!open; el("clay-acts").hidden = !!models.entry(env.ctl.shape); models.ui();
      const own = mine && mine !== guest ? mine : null, field = el("clay-name"), slot = el(open ? "clay-panel" : "clay-named-slot");
      if (el("clay-named").parentNode !== slot) slot.prepend(el("clay-named"));
      el("clay-named").hidden = !own || sheet.on;
      if (own && (named !== own || document.activeElement !== field)) { field.value = own.name || ""; field.placeholder = fill("clay_name", { n: own.id }); }
      named = own;
      el("clay-ground").hidden = !open || sheet.on;
      document.querySelectorAll("[data-ground]").forEach((b) => host.press(b, !!open && (b.dataset.ground === "road") === lump.floor));
      el("pad-from").hidden = !sketching || sketching.i >= 0;
      document.querySelectorAll("[data-pad-from]").forEach((b) => host.press(b, !!sketching && b.dataset.padFrom === sketching.way));
      el("clay-edit").querySelector("span").textContent = t(mine && mine !== guest ? "clay_go_on" : "clay_edit");
      press("clay-add", adding); press("clay-rim", rimming);
      { const ids = p ? K.rimIds(p) : [], pair = p && (rim < 0 ? ids.some((id) => K.partner(p, id) !== id) : K.partner(p, rim) !== rim); mark(rims.all, ids.length && rim < 0); mark(rims.both, both && pair); for (const k in rims) rims[k].disabled = !ids.length || (k === "both" && !pair); } press("clay-mirror", !!(p && p.pair));
      el("clay-mirror").disabled = el("clay-del").disabled = !p; el("clay-del").disabled = !p || lump.parts.length < 2;
      el("clay-undo").disabled = !(open && (log.back || waiting)); el("clay-redo").disabled = !(open && log.forth);
      el("clay-hint").textContent = (sheet.on ? t("pad_see_" + (sketching.way || "own")) + " " : "") + t(sheet.on ? (host.expert ? "pad_hint_expert" : "pad_hint") : rimming ? "clay_hint_rim" : p ? "clay_hint_part" : "clay_hint_none");
      el("clay-body").textContent = t(adding ? "clay_body_add" : p ? "clay_body_part" : "clay_body_next");
      const now = adding ? body : p ? K.bodyOf(p) : "";
      document.querySelectorAll("[data-body]").forEach((b) => { const yes = b.dataset.body === now; b.setAttribute("aria-pressed", String(yes)); b.classList.toggle("is-on", yes); });
      numbers();
    }
    const svg = (tag, o) => { const n = document.createElementNS(NS, tag); for (const k in o) n.setAttribute(k, o[k]); return n; };
    function thumb(l) {                                       // seen from the side, in its own colours
      const { list: figs, box } = K.outline(l), s = svg("svg", { class: "shape shape--clay", "aria-hidden": "true", focusable: "false", viewBox: box.map((v, i) => (i < 2 ? v - 0.01 : v + 0.02).toFixed(3)).join(" ") });
      for (const rim of [true, false]) for (const f of figs) {                  // first a pale rim around the whole, so that dark clay shows on a dark page
        const o = { ...(rim ? { class: "rim" } : { fill: f.color }), transform: "translate(" + f.x.toFixed(3) + " " + f.y.toFixed(3) + ") rotate(" + f.turn.toFixed(1) + ")" };
        s.append(f.path ? svg("path", { ...o, "fill-rule": "evenodd", d: f.path.map((l) => "M" + l.map((q) => q.map((v) => v.toFixed(3)).join(" ")).join("L") + "Z").join("") }) : f.k === "box" ? svg("rect", { ...o, x: -f.a, y: -f.b, width: 2 * f.a, height: 2 * f.b, rx: Math.min(f.a, f.b) * 0.4 }) : svg("ellipse", { ...o, rx: f.a, ry: f.b }));
      }
      return s;
    }
    function tiles() {
      const box = el("mine3");
      el("clay-all").hidden = list.length < 2;
      box.querySelectorAll("[data-shape3]").forEach((b) => b.remove());
      for (const e of guest ? [...list, guest] : list) {
        const b = document.createElement("button"), s = document.createElement("span"), l = K.decode(e.code);
        b.type = "button"; b.className = "preset"; b.dataset.shape3 = nameOf(e.id); b.setAttribute("aria-pressed", String(env.ctl.shape === nameOf(e.id)));
        s.textContent = title(e); b.append(thumb(l), s);
        b.addEventListener("click", () => { env.pick(nameOf(e.id)); say(""); });
        el("clay-new").before(b);
      }
      models.tiles(box, el("clay-new"));
    }
    // The name, on every letter: the tile, the browser's memory, later the link and the file.
    let named = null;                                         // whose name the field shows
    function rename() {
      const e = entry(env.ctl.shape);
      if (!e || e === guest) return;
      e.name = K.called(el("clay-name").value);
      const b = el("mine3").querySelector('[data-shape3="' + nameOf(e.id) + '"] span');
      if (b) b.textContent = title(e);
      save();
    }
    // A name as it stands in a link. Signs that programs cut off at the end of a link are written as numbers too.
    const packed = (name) => encodeURIComponent(name).replace(/[!'()*.~_-]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
    const unpacked = (text) => { try { return K.called(decodeURIComponent(text || "")); } catch { return ""; } };
    const linkOf = (e) => location.origin + location.pathname + "#3d=" + e.code + (e.name ? "&n=" + packed(e.name) : "") + (e.h ? "&s=" + e.h + (e.top ? "," + e.top : "") : "");
    // and in the name of a file
    const plain = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l").replace(/Ł/g, "L").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const fileOf = (e) => "wind-tunnel-" + (plain(e.name || "") || (host.lang === "pl" ? "ksztalt-" : "shape-") + e.id) + ".json";
    async function share() {
      const e = entry(env.ctl.shape);
      if (!e) return;
      const url = linkOf(e);
      if (navigator.share && rough.matches) { navigator.share({ title: "Wind Tunnel", url }).catch(() => { /* closed by the visitor */ }); return; }
      try { await navigator.clipboard.writeText(url); say(t("clay_copied")); } catch { say(url); }           // no way to copy: the link itself, to be marked by hand
    }
    /* ---------------- files ---------------- */
    // A shape in a file is the same text as in a link, so a file from today will open in every later version too.
    function download(which, name) {
      const text = JSON.stringify({ app: "Wind Tunnel", page: "https://tunnel.gamestheory.org/", format: FORMAT, v: 1, shapes: which.map((e) => (e.name || e.h ? { name: e.name || undefined, code: e.code, h: e.h, top: e.top } : e.code)) }, null, 1) + "\n";
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" })), a = document.createElement("a");
      a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      say(fill("clay_saved", { name }));
    }
    // The texts of the shapes in a file: ours, a list copied out of the browser, or any text with links to shapes in it.
    function codesIn(text) {
      try {
        const o = JSON.parse(text), rows = Array.isArray(o) ? o : o.shapes || o.list || [];
        if (rows.length) return Array.from(rows, (r) => (r && typeof r === "object" ? { code: r.code, name: K.called(r.name), ...scaled(r.h, r.top) } : { code: r, name: "" }));
      } catch { /* not JSON */ }
      const links = [...text.matchAll(/#3d=([\w-]+)(?:&(?:amp;)?n=([\w%]*))?(?:&(?:amp;)?s=([\d.]+)(?:,([\d.]+))?)?/g)].map((m) => ({ code: m[1], name: unpacked(m[2]), ...scaled(m[3], m[4]) }));
      return links.length ? links : /^\s*[\w-]{20,12000}\s*$/.test(text) ? [{ code: text.trim(), name: "" }] : [];
    }
    async function load(all) {
      const solid = [...all].filter(models.takes), files = [...all].filter((f) => !solid.includes(f));
      if (solid.length) { stop(true); await models.load(solid.slice(0, 20)); if (!files.length) return; }
      const seen = new Set();
      let got = 0, same = 0, called = 0, full = 0, bad = 0, show = null;
      stop(true);
      for (const f of [...files].slice(0, 20)) {
        let codes = [];
        try { if (f.size <= 1e6) codes = codesIn(await f.text()); } catch { /* the file cannot be read */ }
        for (const { code: c, name, h, top } of codes.slice(0, 500)) {
          const l = K.decode(c), code = l && K.encode(l);
          if (!l) { bad++; continue; }
          const key = code + " " + (h || "");
          if (seen.has(key)) continue;
          seen.add(key);
          const old = known(code, h, top);
          if (old) { same++; show = show || old; if (name && !old.name) { old.name = name; called++; } continue; }
          if (list.length >= MOST) { full++; continue; }
          const e = { id: nextId(), code, name, ...scaled(h, top) };
          register(e, l); list.push(e); if (!got++) show = e;
        }
      }
      if (got || called) save();
      tiles();
      if (show) env.pick(nameOf(show.id));
      ui();
      const words = [[got, "file_got"], [same, "file_same"], [full, "file_full"], [bad, "file_bad"]].filter(([n]) => n).map(([n, k]) => fill(k, { n, m: MOST }));
      say(got || same || full ? words.join(" ") : t("file_none"));
    }

    // Deleting asks once more on the same button.
    function calmDown() { clearTimeout(sure); sure = 0; el("clay-drop").querySelector("span").textContent = t("clay_drop"); el("clay-drop").classList.remove("is-sure"); }
    function dropShape() {
      const e = entry(env.ctl.shape);
      if (!e) return;
      if (!sure) { sure = setTimeout(calmDown, 4000); el("clay-drop").querySelector("span").textContent = t("clay_sure"); el("clay-drop").classList.add("is-sure"); announce(t("clay_sure")); return; }
      calmDown();
      if (e === guest) guest = null; else list = list.filter((o) => o !== e);
      save(); env.pick("car"); delete T.SHAPES[nameOf(e.id)]; tiles(); ui(); announce(t("a_clay_dropped"));
      el("clay-new").focus({ preventScroll: true });
    }
    // The same shape on the list already? Another size makes it another shape; one that has none yet takes the size that came.
    function known(code, h, top) {
      const all = list.filter((o) => o.code === code), e = !h ? all[0] : all.find((o) => o.h && Math.abs(o.h / h - 1) < 0.01) || all.find((o) => !o.h);
      if (e && h && !e.h) { Object.assign(e, scaled(h, top)); save(); }
      return e;
    }
    // A shape that came with a link.
    function receive(code, text, h, top) {
      const l = K.decode(code);
      if (!l) { say(t("clay_bad")); return false; }
      stop(true);
      const clean = K.encode(l), name = unpacked(text);
      let e = known(clean, h, top);
      if (e && name && !e.name) { e.name = name; save(); }
      if (!e) { e = { id: nextId(), code: clean, name, ...scaled(h, top) }; register(e, l); if (list.length < MOST) { list.push(e); save(); } else guest = e; }
      tiles(); env.pick(nameOf(e.id)); say(t(e === guest ? "clay_guest" : "clay_got"));
      return true;
    }

    on("clay-new", "click", () => make(K.fresh(), null));
    on("clay-sketch", "click", () => { if (make(K.seed(), null)) startSketch(-1, true); });
    document.querySelectorAll("[data-body]").forEach((b) => b.addEventListener("click", (e) => pickBody(b.dataset.body, e.detail === 0), alive));
    on("clay-edit", "click", start);
    on("clay-done", "click", () => { stop(); el("clay-edit").focus({ preventScroll: true }); });
    on("clay-add", "click", (e) => { if (!open) return; flush(); if (e.detail === 0) { arm(true); if (adding) growOnTop(); } else arm(!adding); });       // detail 0: pressed with the keyboard
    on("clay-del", "click", removePart);
    on("clay-rim", "click", (e) => { if (!open) return; flush(); edges(!rimming); if (rimming && e.detail === 0) nextRim(1); });
    on("clay-mirror", "click", () => { if (open && sel >= 0) setMirror(!lump.parts[sel].pair); });
    on("clay-undo", "click", undo); on("clay-redo", "click", redo);
    on("clay-file", "click", () => { const e = entry(env.ctl.shape); if (e) download([e], fileOf(e)); });
    on("clay-name", "input", rename); on("clay-name", "change", () => { rename(); named = null; el("clay-name").blur(); ui(); });
    on("clay-name", "keydown", (e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.stopPropagation(); el("clay-name").blur(); } });
    document.querySelectorAll("[data-ground]").forEach((b) => b.addEventListener("click", () => setGround(b.dataset.ground === "road"), alive));
    on("clay-all", "click", () => download(list, "wind-tunnel-" + (host.lang === "pl" ? "ksztalty" : "shapes") + ".json"));
    on("clay-load", "click", () => el("clay-input").click());
    on("clay-input", "change", (e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) load(f); });
    // or a file dropped on the picture
    const wrap = el("view3d").parentNode, mayDrop = (e) => !el("view3d").hidden && (open || el("clay-load").offsetParent) && e.dataTransfer && [...e.dataTransfer.types].includes("Files");
    wrap.addEventListener("dragover", (e) => { if (mayDrop(e)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } }, alive);
    wrap.addEventListener("drop", (e) => { if (mayDrop(e)) { e.preventDefault(); load(e.dataTransfer.files); } }, alive);
    on("clay-share", "click", share); on("clay-drop", "click", dropShape);
    tiles(); ui();

    return {
      get on() { return !!open; }, get busy() { return !!grab; }, get adding() { return adding; }, get sel() { return open ? sel : -1; }, get lump() { return lump; }, get list() { return list; }, get sheet() { return sheet; }, get body() { return body; },
      get rimming() { return rimming; }, get rim() { return rim; }, get both() { return both; }, get models() { return models; },
      down, drag, drop, cancel, yields, place, start, stop, undo, redo, receive, ui, make: () => make(K.fresh(), null),
      // a copy of a shape from a lesson, h: how many metres one height of the tunnel stands for, pitch: how it was turned there
      // name: of a project in the course. Then one untouched copy is enough, and a shape of the visitor's own is opened itself.
      take(key, h, pitch, name) {
        if (open) stop(true);
        if (name && entry(key)) { env.pick(key); start(); return !!open; }
        const l = K.fromShape(key), cut = K.seat(l), old = name && known(K.encode(l), h);
        if (old) { env.pick(nameOf(old.id)); start(); return !!open; }
        if (!make(l, false)) return false;
        const e = open; Object.assign(e, scaled(h)); if (name) e.name = K.called(name); sized = true; if (pitch) { env.ctl.pitch = pitch; env.reload(); } save(); env.rescaled(); tiles(); ui(); if (cut) say(t("clay_cut")); return true;
      },
      // what a project of the course can be done with: the shape it starts from, the visitor's own shapes, and models from files that are ready for the tunnel
      shapes(from) {
        const pic = (e) => { const c = document.createElement("canvas"), i = e.thumb; c.className = "shape shape--model"; c.width = i ? i.w : 1; c.height = i ? i.h : 1; c.setAttribute("aria-hidden", "true"); if (i) c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(i.data), i.w, i.h), 0, 0); return c; };
        return [{ key: from, pic: () => thumb(K.fromShape(from)) }, ...(guest ? [...list, guest] : list).map((e) => ({ key: nameOf(e.id), name: title(e), pic: () => thumb(K.decode(e.code)) })), ...models.ready.map((e) => ({ key: e.key, name: e.name, pic: () => pic(e) }))];
      },
      // How large the visitor's own shapes are in reality. long: the length in metres, len: the same in heights of the tunnel.
      scaleOf(key) { const e = entry(key), O = host.scales.OWN; return e ? { h: e.h || O.h, top: e.top || O.top / 3.6 } : models.scaleOf(key); },
      setLong(key, long, len) { const e = entry(key); if (!e) { models.setLong(key, long, len); return; } Object.assign(e, scaled(long / len, e.top)); if (e === open) sized = true; save(); env.rescaled(); },
      tapAway() {
        if (!open || adding || sheet.on || (rimming && onClay)) return;
        flush();
        if (rimming && rim >= 0) chooseRim(-1); else if (rimming) edges(false); else if (sel >= 0) choose(-1);
      },
      // is the pointer over clay? for the cursor
      over(e) { return !!open && !!env.hit(env.ray(e.clientX, e.clientY)); },
      cursor(e) {
        const hit = env.hit(env.ray(e.clientX, e.clientY));
        if (!rimming) return !hit ? "grab" : adding ? "add" : "clay";
        const edge = edgeAt(e, hit); hot = edge ? edge.id : -1;
        return edge || (hit && (hit.id !== sel || hit.side !== side)) ? "rim" : "grab";
      },
      key(k) {
        if (!open) return false;
        if (sheet.on) return sheet.key(k);
        if (k === "delete" || k === "backspace") removePart();
        else if (k === "e") { flush(); edges(!rimming); if (rimming) nextRim(1); }
        else if (k === "escape") { if (adding) arm(false); else if (rimming && rim >= 0) chooseRim(-1); else if (rimming) edges(false); else if (sel >= 0) choose(-1); else stop(); }
        else if (k === "n") growOnTop();
        else if (rimming && (k === "." || k === ",")) nextRim(k === "." ? 1 : -1);
        else if (k === "." || k === ",") { flush(); const c = lump.parts.length; choose((sel + (k === "." ? 1 : c - 1) + (sel < 0 && k === "," ? 1 : 0)) % c); toKnob(); }
        else return false;
        return true;
      },
      refresh() { tiles(); ui(); sheet.refresh(); models.refresh(); calmDown(); if (!el("clay-tip").classList.contains("is-hidden")) tip(el("clay-tip").dataset.key); },
      // everything the browser remembered is being cleared
      forget() { stop(true); const shown = entry(env.ctl.shape); list = []; guest = null; if (shown) env.pick("car"); models.forget(); tiles(); ui(); },
      // how much of the tunnel the shape shuts, after the air has got it
      shuts(area) { const big = !!(entry(env.ctl.shape) || models.entry(env.ctl.shape)) && area > 0.11; if (big !== hushed) { hushed = big; el("clay-big").hidden = !big; } },
    };
  }

  root.WindTunnelBuild = { create };
})(window);
