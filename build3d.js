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
    const nameOf = (id) => "my" + id, title = (e) => e.name || fill("clay_name", { n: e.id });
    const entry = (key) => list.find((e) => nameOf(e.id) === key) || (guest && nameOf(guest.id) === key ? guest : null);
    let guest = null;                                         // a shape from a link that there was no room to keep

    /* ---------------- memory ---------------- */
    let warned = false;
    function save() {
      const text = JSON.stringify({ v: 1, list: list.map(({ id, code, name }) => ({ id, code, name: name || undefined })) });
      store.set(KEY, text);
      if (!warned && store.get(KEY) !== text) { warned = true; say(t("clay_nosave")); }             // a private window, or the memory is full
    }
    function register(e, l) { T.SHAPES[nameOf(e.id)] = K.toShape(l); }
    function read() {
      const found = [];
      try {
        for (const e of (JSON.parse(store.get(KEY)) || {}).list || []) {
          const l = K.decode(e.code), id = Math.floor(e.id);
          if (l && id > 0 && found.length < MOST && !found.some((o) => o.id === id)) found.push({ id, code: e.code, name: K.called(e.name), l });
        }
      } catch { /* nothing saved, or not by us */ }
      return found;
    }
    // The list from the browser's memory. What is being built here is newer than what is written there.
    function sync() {
      const was = list, next = read();
      list = next.map(({ id, code, name, l }) => { const o = was.find((e) => e.id === id); if (o && (o === open || o.code === code)) { o.name = name; return o; } const e = { id, code, name }; register(e, l); return e; });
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
      const e = { id: nextId(), code: K.encode(l) }, from = env.ctl.shape;
      list.push(e); register(e, l);
      env.pick(nameOf(e.id), copy ? pose() : null);
      begin(e, from);
      if (!copy) choose(0);                                   // a new lump is one piece, so there is nothing to look for
      return true;
    }
    function begin(e, from) {
      open = e; born = from; lump = K.decode(e.code); log = K.history(e.code); sel = -1; side = 1; adding = false; say("");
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
      const e = open, from = born, untouched = born && !log.back && !log.forth && !e.name;
      open = null; born = null; sel = -1; adding = false; el("knobs").hidden = true; env.glow(-1); env.focus(false, look); tip("");
      if (untouched) { list = list.filter((o) => o !== e); env.pick(from, pose()); delete T.SHAPES[nameOf(e.id)]; }       // nothing was changed, so there is nothing to keep
      save(); ui(); tiles();
      if (!quiet) announce(t("a_clay_off"));
    }

    /* ---------------- changes ---------------- */
    // The part being worked on has changed: only the clay around its old and its new place is made again.
    function changed() {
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
      env.reload(); if (lump.floor !== was) env.stands(); choose(sel, side); save(); env.settled(); ui();
    }
    function undo() { if (!open) return; if (sheet.on) { sheet.undo(); return; } flush(); cancel(); if (!log.back) return; travel(log.undo()); announce(t("a_clay_undo")); }
    function redo() { if (!open || sheet.on) return; flush(); cancel(); if (!log.forth) return; travel(log.redo()); announce(t("a_clay_redo")); }
    // On the road or in the air.
    function setGround(floor) {
      if (!open || sheet.on || lump.floor === floor) return;
      flush(); cancel(); arm(false); say("");
      K.stand(lump, floor, env.span()); register(open, lump); env.stands(); choose(sel, side); commit(); announce(t(floor ? "a_clay_road" : "a_clay_air"));
    }
    function choose(i, s = 1) { sel = i; side = i >= 0 && K.twinned(lump.parts[i]) ? s : 1; last = i >= 0 ? K.around(lump, i) : null; env.glow(i); ui(); }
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
      flush(); cancel(); if (adding) arm(false);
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
      if (!hit) return false;
      if (adding) { if (!grow(hit.at, hit.normal, hit.id, hit.side)) return true; hold(e, ray, hit.at, true); return true; }
      choose(hit.id, hit.side); hold(e, ray, hit.at, false);
      return true;
    }
    function drag(e) {
      if (!grab) return;
      const dx = e.clientX - grab.x, dy = e.clientY - grab.y;
      grab.now = [e.clientX, e.clientY]; grab.far = Math.max(grab.far, Math.hypot(dx, dy));
      if (!grab.moved && grab.what === "move" && grab.far < (e.pointerType === "mouse" ? 3 : 7)) return;
      grab.moved = true;
      if (grab.what === "move") {
        const now = meet(env.ray(e.clientX, e.clientY), grab.plane);
        K.move(lump, sel, side, grab.home.map((v, i) => v + now[i] - grab.from[i]));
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
    const rough = matchMedia("(hover: none)"), knobs = new Map(), toKnob = () => { place(); knobs.get("c").el.focus({ preventScroll: true }); };          // for the keyboard: straight to the knob that moves the part
    const dirOf = (a) => { const d = K.axisOf(lump.parts[sel], a); return [d[0], d[1], side * d[2]]; };
    for (const [name, axis, end] of [...KNOBS, ["c", -1, 0]]) {
      const b = document.createElement("button"), id = axis < 0 ? "c" : name + (end > 0 ? "+" : "-"), o = { el: b, axis, end, x: NaN, y: NaN, shown: null };
      b.type = "button"; b.className = "knob" + (axis < 0 ? " knob--mid" : ""); b.dataset.knob = id; b.append(host.icon(axis < 0 ? "i-move" : "i-next"));
      if (axis >= 0) b.setAttribute("role", "slider");
      el("knobs").append(b); knobs.set(id, o);
      b.addEventListener("pointerdown", (e) => {
        if (!open || sel < 0 || grab || e.button > 0) return;
        e.preventDefault(); e.stopPropagation(); flush(); b.focus({ preventScroll: true });
        try { b.setPointerCapture(e.pointerId); } catch { /**/ }
        o.pointer = e.pointerId;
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
      if (!live) return;
      const p = lump.parts[sel], c = middle(), C = env.toScreen(c), [W, H] = env.size, least = rough.matches ? 46 : 38;
      for (const o of knobs.values()) {
        let x = C[0], y = C[1], shown = true;
        if (o.axis >= 0) {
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
        if (shown !== o.shown) { o.shown = shown; o.el.hidden = !shown && document.activeElement !== o.el; }
        if (x !== o.x || y !== o.y) { o.x = x; o.y = y; o.el.style.transform = "translate(" + x + "px," + y + "px)"; }
      }
    }

    /* ---------------- buttons, sliders, list ---------------- */
    const REAL = { unit: "mm", digits: 1, get: (v) => v, set: (r) => r }, mm = (v) => num(v, v < 9.95 ? 1 : 0) + " mm";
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
    const finish = [["edge", (p) => ["box", "disc", "cut", "hull"].includes(p.k)], ["soft", () => sel > 0]].map(([k, fits]) => ({ k, fits, s: host.slider("in3-" + k, "out3-" + k, mm, REAL, (v) => {
      if (!open || sel < 0) return;
      K.finish(lump, sel, { [k]: v / MM }); changed(); numbers(); later();
    }) }));
    const bars = [...sizes, ...turns.map((o) => o.s), ...finish.map((o) => o.s)];
    bars.forEach((s) => s.in.addEventListener("input", () => s.use(s.read()), alive));
    function numbers() {
      const p = open && sel >= 0 ? lump.parts[sel] : null;
      const show = (s, can, v) => { s.in.disabled = !can; s.in.closest("label").classList.toggle("is-off", !can); host.paintSlider(s, can ? v : 0); if (!can) s.out.textContent = t("dash"); };
      const lies = p && K.lies(p);                              // a drawing made from above has its height where others have their width
      sizes.forEach((s, a) => show(s, !!p, p && 2 * MM * p.size[lies[a]]));
      turns.forEach(({ s, a }) => show(s, !!p, p && p.turn[a]));
      finish.forEach(({ s, k, fits }) => show(s, !!p && fits(p), p && MM * (k === "edge" ? Math.min(p.edge, 0.98 * Math.min(...p.size)) : p.soft)));
      if (!p) return;
      for (const [id, o] of knobs) {
        if (o.axis < 0) { o.el.setAttribute("aria-label", t("clay_knob_c")); o.el.title = t("clay_knob_c"); continue; }
        const v = 2 * MM * p.size[o.axis], to = lies.indexOf(o.axis), on = o.end * K.axisOf(p, o.axis)[to] * (to === 2 ? side : 1) > 0;
        o.el.setAttribute("aria-label", t("clay_knob_" + "xyz"[to] + (on ? "2" : "1"))); o.el.setAttribute("aria-valuemin", "2"); o.el.setAttribute("aria-valuemax", "80");
        o.el.setAttribute("aria-valuenow", v.toFixed(1)); o.el.setAttribute("aria-valuetext", mm(v));
      }
    }
    function tip(key) { const b = el("clay-tip"); b.classList.toggle("is-hidden", !key); if (key) { b.dataset.key = key; b.querySelector("span").textContent = t(key); } }
    function say(text) { el("clay-note").textContent = text; el("clay-note").hidden = !text; if (text) announce(text); }
    function ui() {
      const p = open && sel >= 0 ? lump.parts[sel] : null, mine = entry(env.ctl.shape), press = (id, v) => { el(id).setAttribute("aria-pressed", String(v)); el(id).classList.toggle("is-on", v); };
      document.getElementById("stage").toggleAttribute("data-build", !!open);
      el("knobs").classList.toggle("is-armed", adding);
      el("claybar").hidden = el("clay-bodies").hidden = !open || sheet.on; el("clay-panel").hidden = !open; el("clay-form").hidden = sheet.on; el("clay-whole").hidden = !open; el("clay-pick").hidden = !!open;
      el("grp3-shape").textContent = t(open ? "clay" : "grp_shape");
      el("clay-own").hidden = !mine || !!open;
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
      press("clay-add", adding); press("clay-mirror", !!(p && p.pair));
      el("clay-mirror").disabled = el("clay-del").disabled = !p; el("clay-del").disabled = !p || lump.parts.length < 2;
      el("clay-undo").disabled = !(open && (log.back || waiting)); el("clay-redo").disabled = !(open && log.forth);
      el("clay-hint").textContent = (sheet.on ? t("pad_see_" + (sketching.way || "own")) + " " : "") + t(sheet.on ? (host.expert ? "pad_hint_expert" : "pad_hint") : p ? "clay_hint_part" : "clay_hint_none");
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
    const linkOf = (e) => location.origin + location.pathname + "#3d=" + e.code + (e.name ? "&n=" + packed(e.name) : "");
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
      const text = JSON.stringify({ app: "Wind Tunnel", page: "https://tunnel.gamestheory.org/", format: FORMAT, v: 1, shapes: which.map((e) => (e.name ? { name: e.name, code: e.code } : e.code)) }, null, 1) + "\n";
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" })), a = document.createElement("a");
      a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      say(fill("clay_saved", { name }));
    }
    // The texts of the shapes in a file: ours, a list copied out of the browser, or any text with links to shapes in it.
    function codesIn(text) {
      try {
        const o = JSON.parse(text), rows = Array.isArray(o) ? o : o.shapes || o.list || [];
        if (rows.length) return Array.from(rows, (r) => (r && typeof r === "object" ? { code: r.code, name: K.called(r.name) } : { code: r, name: "" }));
      } catch { /* not JSON */ }
      const links = [...text.matchAll(/#3d=([\w-]+)(?:&(?:amp;)?n=([\w%]*))?/g)].map((m) => ({ code: m[1], name: unpacked(m[2]) }));
      return links.length ? links : /^\s*[\w-]{20,12000}\s*$/.test(text) ? [{ code: text.trim(), name: "" }] : [];
    }
    async function load(files) {
      const seen = new Set();
      let got = 0, same = 0, called = 0, full = 0, bad = 0, show = null;
      stop(true);
      for (const f of [...files].slice(0, 20)) {
        let codes = [];
        try { if (f.size <= 1e6) codes = codesIn(await f.text()); } catch { /* the file cannot be read */ }
        for (const { code: c, name } of codes.slice(0, 500)) {
          const l = K.decode(c), code = l && K.encode(l);
          if (!l) { bad++; continue; }
          if (seen.has(code)) continue;
          seen.add(code);
          const old = list.find((e) => e.code === code);
          if (old) { same++; show = show || old; if (name && !old.name) { old.name = name; called++; } continue; }
          if (list.length >= MOST) { full++; continue; }
          const e = { id: nextId(), code, name };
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
    // A shape that came with a link.
    function receive(code, text) {
      const l = K.decode(code);
      if (!l) { say(t("clay_bad")); return false; }
      stop(true);
      const clean = K.encode(l), name = unpacked(text);
      let e = list.find((o) => o.code === clean);
      if (e && name && !e.name) { e.name = name; save(); }
      if (!e) { e = { id: nextId(), code: clean, name }; register(e, l); if (list.length < MOST) { list.push(e); save(); } else guest = e; }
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
      down, drag, drop, cancel, yields, place, start, stop, undo, redo, receive, ui, make: () => make(K.fresh(), null),
      tapAway() { if (open && !adding && !sheet.on && sel >= 0) { flush(); choose(-1); } },
      // is the pointer over clay? for the cursor
      over(e) { return !!open && !!env.hit(env.ray(e.clientX, e.clientY)); },
      key(k) {
        if (!open) return false;
        if (sheet.on) return sheet.key(k);
        if (k === "delete" || k === "backspace") removePart();
        else if (k === "escape") { if (adding) arm(false); else if (sel >= 0) choose(-1); else stop(); }
        else if (k === "n") growOnTop();
        else if (k === "." || k === ",") { flush(); const c = lump.parts.length; choose((sel + (k === "." ? 1 : c - 1) + (sel < 0 && k === "," ? 1 : 0)) % c); toKnob(); }
        else return false;
        return true;
      },
      refresh() { tiles(); ui(); sheet.refresh(); calmDown(); if (!el("clay-tip").classList.contains("is-hidden")) tip(el("clay-tip").dataset.key); },
      // everything the browser remembered is being cleared
      forget() { stop(true); const shown = entry(env.ctl.shape); list = []; guest = null; if (shown) env.pick("car"); tiles(); ui(); },
      // how much of the tunnel the shape shuts, after the air has got it
      shuts(area) { const big = !!entry(env.ctl.shape) && area > 0.11; if (big !== hushed) { hushed = big; el("clay-big").hidden = !big; } },
    };
  }

  root.WindTunnelBuild = { create };
})(window);
