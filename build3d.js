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
  const T = root.WindTunnel3D, K = root.WindTunnelClay;
  const KEY = "gt.tunnel.clay", MOST = 12;                    // own shapes in the browser's memory
  const KNOBS = [["x", 0, -1], ["x", 0, 1], ["y", 1, 1], ["y", 1, -1], ["z", 2, 1], ["z", 2, -1]];
  const MM = 100;                                             // the tunnel is 100 mm high
  const NS = "http://www.w3.org/2000/svg";

  function create(env) {
    const { host, alive } = env, { el, t, fill, num, clamp, announce, store } = host;
    const on = (id, what, fn) => el(id).addEventListener(what, fn, alive);
    let list = [], open = null, lump = null, log = null, born = null;       // open: the entry being worked on; born: it was made just now, from this shape
    let sel = -1, side = 1, adding = false, grab = null, last = null, waiting = 0, sure = 0, hushed = false;
    const nameOf = (id) => "my" + id, title = (e) => fill("clay_name", { n: e.id });
    const entry = (key) => list.find((e) => nameOf(e.id) === key) || (guest && nameOf(guest.id) === key ? guest : null);
    let guest = null;                                         // a shape from a link that there was no room to keep

    /* ---------------- memory ---------------- */
    let warned = false;
    function save() {
      const text = JSON.stringify({ v: 1, list: list.map(({ id, code }) => ({ id, code })) });
      store.set(KEY, text);
      if (!warned && store.get(KEY) !== text) { warned = true; say(t("clay_nosave")); }             // a private window, or the memory is full
    }
    function register(e, l) { T.SHAPES[nameOf(e.id)] = K.toShape(l); }
    function read() {
      const found = [];
      try {
        for (const e of (JSON.parse(store.get(KEY)) || {}).list || []) {
          const l = K.decode(e.code), id = Math.floor(e.id);
          if (l && id > 0 && found.length < MOST && !found.some((o) => o.id === id)) found.push({ id, code: e.code, l });
        }
      } catch { /* nothing saved, or not by us */ }
      return found;
    }
    // The list from the browser's memory. What is being built here is newer than what is written there.
    function sync() {
      const was = list, next = read();
      list = next.map(({ id, code, l }) => { const o = was.find((e) => e.id === id); if (o && (o === open || o.code === code)) return o; const e = { id, code }; register(e, l); return e; });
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
      if (list.length >= MOST) { say(fill("clay_full", { n: MOST })); return; }
      const e = { id: nextId(), code: K.encode(l) }, from = env.ctl.shape;
      list.push(e); register(e, l);
      env.pick(nameOf(e.id), copy ? pose() : null);
      begin(e, from);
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
      flush(); cancel();
      const e = open, from = born, untouched = born && !log.back && !log.forth;
      open = null; born = null; sel = -1; adding = false; el("knobs").hidden = true; env.glow(-1); env.focus(false); tip("");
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
      open.code = code; lump = K.decode(code); register(open, lump);
      if (sel >= lump.parts.length) sel = -1;
      env.reload(); choose(sel, side); save(); env.settled(); ui();
    }
    function undo() { if (!open) return; flush(); cancel(); if (!log.back) return; travel(log.undo()); announce(t("a_clay_undo")); }
    function redo() { if (!open) return; flush(); cancel(); if (!log.forth) return; travel(log.redo()); announce(t("a_clay_redo")); }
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
    // Armed, the next press on the clay grows a ball there. The knobs step aside, or a press on the middle of the chosen part would move it.
    function arm(yes) {
      adding = yes && !!open;
      if (adding && lump.parts.length >= K.MOST) { adding = false; say(fill("clay_most", { n: K.MOST })); }
      tip(adding ? "clay_tip_add" : ""); ui();
    }
    function grow(at, normal, from, s) {                      // a new ball in this place of part `from`
      const i = K.add(lump, at, normal, from);
      if (i < 0) return false;
      arm(false); register(open, lump); choose(i, s); env.changed(last); return true;
    }
    // Without a finger to point with: on top of the chosen part, or of the first one.
    function growOnTop() {
      const from = Math.max(0, sel), p = lump.parts[from], r = K.reach(p);
      if (grow([p.at[0], p.at[1] + r[1], side * p.at[2]], [0, 1, 0], from, side)) { commit(); announce(t("a_clay_added")); toKnob(); }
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
      if (!open || grab) return false;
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
      K.resize(lump, sel, a, v / 2 / MM); changed(); numbers(); later();
    }));
    sizes.forEach((s) => s.in.addEventListener("input", () => s.use(+s.in.value), alive));
    function numbers() {
      const p = open && sel >= 0 ? lump.parts[sel] : null;
      sizes.forEach((s, a) => {
        s.in.disabled = !p; s.in.closest("label").classList.toggle("is-off", !p);
        host.paintSlider(s, p ? 2 * MM * p.size[p.k === "disc" && a === 1 ? 0 : a] : 0);
        if (!p) s.out.textContent = t("dash");
      });
      if (!p) return;
      for (const [id, o] of knobs) {
        if (o.axis < 0) { o.el.setAttribute("aria-label", t("clay_knob_c")); o.el.title = t("clay_knob_c"); continue; }
        const v = 2 * MM * p.size[o.axis];
        o.el.setAttribute("aria-label", t("clay_knob_" + id[0] + (o.end > 0 ? "2" : "1"))); o.el.setAttribute("aria-valuemin", "2"); o.el.setAttribute("aria-valuemax", "80");
        o.el.setAttribute("aria-valuenow", v.toFixed(1)); o.el.setAttribute("aria-valuetext", mm(v));
      }
    }
    function tip(key) { const b = el("clay-tip"); b.classList.toggle("is-hidden", !key); if (key) { b.dataset.key = key; b.querySelector("span").textContent = t(key); } }
    function say(text) { el("clay-note").textContent = text; el("clay-note").hidden = !text; if (text) announce(text); }
    function ui() {
      const p = open && sel >= 0 ? lump.parts[sel] : null, mine = entry(env.ctl.shape), press = (id, v) => { el(id).setAttribute("aria-pressed", String(v)); el(id).classList.toggle("is-on", v); };
      document.getElementById("stage").toggleAttribute("data-build", !!open);
      el("knobs").classList.toggle("is-armed", adding);
      el("claybar").hidden = !open; el("clay-panel").hidden = !open; el("clay-pick").hidden = !!open;
      el("grp3-shape").textContent = t(open ? "clay" : "grp_shape");
      el("clay-own").hidden = !mine || !!open;
      el("clay-edit").querySelector("span").textContent = t(mine && mine !== guest ? "clay_go_on" : "clay_edit");
      press("clay-add", adding); press("clay-mirror", !!(p && p.pair));
      el("clay-mirror").disabled = el("clay-del").disabled = !p; el("clay-del").disabled = !p || lump.parts.length < 2;
      el("clay-undo").disabled = !(open && (log.back || waiting)); el("clay-redo").disabled = !(open && log.forth);
      el("clay-hint").textContent = t(p ? "clay_hint_part" : "clay_hint_none");
      numbers();
    }
    const svg = (tag, o) => { const n = document.createElementNS(NS, tag); for (const k in o) n.setAttribute(k, o[k]); return n; };
    function thumb(l) {                                       // seen from the side, in its own colours
      const { list: figs, box } = K.outline(l), s = svg("svg", { class: "shape shape--clay", "aria-hidden": "true", focusable: "false", viewBox: box.map((v, i) => (i < 2 ? v - 0.01 : v + 0.02).toFixed(3)).join(" ") });
      for (const rim of [true, false]) for (const f of figs) {                  // first a pale rim around the whole, so that dark clay shows on a dark page
        const o = { ...(rim ? { class: "rim" } : { fill: f.color }), transform: "translate(" + f.x.toFixed(3) + " " + f.y.toFixed(3) + ") rotate(" + f.turn.toFixed(1) + ")" };
        s.append(f.k === "box" ? svg("rect", { ...o, x: -f.a, y: -f.b, width: 2 * f.a, height: 2 * f.b, rx: Math.min(f.a, f.b) * 0.4 }) : svg("ellipse", { ...o, rx: f.a, ry: f.b }));
      }
      return s;
    }
    function tiles() {
      const box = el("mine3");
      box.querySelectorAll("[data-shape3]").forEach((b) => b.remove());
      for (const e of guest ? [...list, guest] : list) {
        const b = document.createElement("button"), s = document.createElement("span"), l = K.decode(e.code);
        b.type = "button"; b.className = "preset"; b.dataset.shape3 = nameOf(e.id); b.setAttribute("aria-pressed", String(env.ctl.shape === nameOf(e.id)));
        s.textContent = title(e); b.append(thumb(l), s);
        b.addEventListener("click", () => { env.pick(nameOf(e.id)); say(""); });
        el("clay-new").before(b);
      }
    }
    async function share() {
      const e = entry(env.ctl.shape);
      if (!e) return;
      const url = location.origin + location.pathname + "#3d=" + e.code;
      if (navigator.share && rough.matches) { navigator.share({ title: "Wind Tunnel", url }).catch(() => { /* closed by the visitor */ }); return; }
      try { await navigator.clipboard.writeText(url); say(t("clay_copied")); } catch { say(url); }           // no way to copy: the link itself, to be marked by hand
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
    function receive(code) {
      const l = K.decode(code);
      if (!l) { say(t("clay_bad")); return false; }
      stop(true);
      const clean = K.encode(l);
      let e = list.find((o) => o.code === clean);
      if (!e) { e = { id: nextId(), code: clean }; register(e, l); if (list.length < MOST) { list.push(e); save(); } else guest = e; }
      tiles(); env.pick(nameOf(e.id)); say(t(e === guest ? "clay_guest" : "clay_got"));
      return true;
    }

    on("clay-new", "click", () => make(K.fresh(), null));
    on("clay-edit", "click", start);
    on("clay-done", "click", () => { stop(); el("clay-edit").focus({ preventScroll: true }); });
    on("clay-add", "click", (e) => { if (!open) return; flush(); if (e.detail === 0) { arm(true); if (adding) growOnTop(); } else arm(!adding); });       // detail 0: pressed with the keyboard
    on("clay-del", "click", removePart);
    on("clay-mirror", "click", () => { if (open && sel >= 0) setMirror(!lump.parts[sel].pair); });
    on("clay-undo", "click", undo); on("clay-redo", "click", redo);
    on("clay-share", "click", share); on("clay-drop", "click", dropShape);
    tiles(); ui();

    return {
      get on() { return !!open; }, get busy() { return !!grab; }, get adding() { return adding; }, get sel() { return open ? sel : -1; }, get lump() { return lump; }, get list() { return list; },
      down, drag, drop, cancel, yields, place, start, stop, undo, redo, receive, ui, make: () => make(K.fresh(), null),
      tapAway() { if (open && !adding && sel >= 0) { flush(); choose(-1); } },
      // is the pointer over clay? for the cursor
      over(e) { return !!open && !!env.hit(env.ray(e.clientX, e.clientY)); },
      key(k) {
        if (!open) return false;
        if (k === "delete" || k === "backspace") removePart();
        else if (k === "escape") { if (adding) arm(false); else if (sel >= 0) choose(-1); else stop(); }
        else if (k === "n") growOnTop();
        else if (k === "." || k === ",") { flush(); const c = lump.parts.length; choose((sel + (k === "." ? 1 : c - 1) + (sel < 0 && k === "," ? 1 : 0)) % c); toKnob(); }
        else return false;
        return true;
      },
      refresh() { tiles(); ui(); calmDown(); if (!el("clay-tip").classList.contains("is-hidden")) tip(el("clay-tip").dataset.key); },
      // everything the browser remembered is being cleared
      forget() { stop(true); const shown = entry(env.ctl.shape); list = []; guest = null; if (shown) env.pick("car"); tiles(); ui(); },
      // how much of the tunnel the shape shuts, after the air has got it
      shuts(area) { const big = !!entry(env.ctl.shape) && area > 0.11; if (big !== hushed) { hushed = big; el("clay-big").hidden = !big; } },
    };
  }

  root.WindTunnelBuild = { create };
})(window);
