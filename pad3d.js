/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: the drawing pad of the clay workshop. The camera
   looks at the shape straight from the side, a sheet of glass lies
   over the picture, and what is drawn on it lands in the tunnel
   exactly there. build3d.js then pulls the outline out into the
   third dimension, or turns it around its middle line.

   Without expert mode one outline, drawn in one go or chosen from
   the ready ones. With it: corners put down by tapping, several
   outlines, one inside another as a hole, points that can be moved.
   Coordinates are in the measure of the tunnel, 1 is its height.
   ============================================================ */
"use strict";

(function (root) {
  const K = root.WindTunnelClay;
  const NS = "http://www.w3.org/2000/svg";
  const MM = 100, LOCKED = { circle: 1, star: 1 };            // these keep their proportions
  const CORNERS = 24;                                         // an outline with more points is moved as a whole

  function create(env, hooks) {
    const { host, alive } = env, { el, t, fill, num, clamp } = host, svg = el("pad"), said = host.lengthSay(host.lengthOf(env.S));
    const on = (id, what, fn) => el(id).addEventListener(what, fn, alive);
    const make = (tag, cls) => { const n = document.createElementNS(NS, tag); n.setAttribute("class", cls); svg.append(n); return n; };
    svg.replaceChildren();
    const art = { grid: make("path", "pad__grid"), wall: make("path", "pad__wall"), body: make("path", "pad__body"), axis: make("path", "pad__axis"), line: make("path", "pad__line"), open: make("path", "pad__open"), dots: make("path", "pad__dots"), first: make("path", "pad__first") };
    let live = false, loops = [], corners = [], spin = false, tool = "pen", placed = -1, past = [], hand = null, frame = null, room = null, seen = "", hot = "";

    /* ---------------- the glass ---------------- */
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const toPage = ([x, y]) => env.toScreen(frame.o.map((c, i) => c + frame.u[i] * (x - frame.c[0]) + frame.v[i] * (y - frame.c[1])));
    function toPad(e) {
      const r = env.ray(e.clientX, e.clientY), k = dot(frame.o.map((c, i) => c - r.o[i]), frame.n) / dot(r.d, frame.n), d = r.o.map((c, i) => c + r.d[i] * k - frame.o[i]);
      return hold([frame.c[0] + dot(d, frame.u), frame.c[1] + dot(d, frame.v)]);
    }
    const hold = (q) => q.map((v, a) => clamp(v, room.lo[a], room.hi[a]));
    const snap = (q) => (host.expert ? hold(q.map((v) => Math.round(v * MM) / MM)) : q);                    // corners sit on whole millimetres
    const boxOf = (list) => { const all = list.flat(); return { lo: [0, 1].map((a) => Math.min(...all.map((q) => q[a]))), hi: [0, 1].map((a) => Math.max(...all.map((q) => q[a]))) }; };

    /* ---------------- steps ---------------- */
    const copy = (list) => list.map((l) => l.map((q) => q.slice()));
    function keep() { past.push({ loops: copy(loops), corners: corners.map((q) => q.slice()), placed }); if (past.length > 80) past.shift(); }
    function undo() { hand = null; const was = past.pop(); if (was) ({ loops, corners, placed } = was); paint(); }
    function clear() { if (!loops.length && !corners.length) return; keep(); loops = []; corners = []; placed = -1; hand = null; paint(); }
    // Seen from another side now: the drawing goes along to the same place around the middle of the new sheet, smaller if it has to be. The steps back as well.
    const home = (r) => [0, r.lo[1] < -0.1 ? 0 : 0.2];
    function turn(o) {
      const was = home(room), now = home(o.room), R = o.room;
      const carried = (e) => {
        const all = [...e.loops.flat(), ...e.corners];
        if (!all.length) return e;
        const b = boxOf([all]), mid = [0, 1].map((a) => (b.lo[a] + b.hi[a]) / 2), k = Math.min(1, ...[0, 1].map((a) => (R.hi[a] - R.lo[a]) / Math.max(1e-6, b.hi[a] - b.lo[a])));
        const to = mid.map((v, a) => { const half = k * (b.hi[a] - b.lo[a]) / 2; return clamp(v - was[a] + now[a], R.lo[a] + half, R.hi[a] - half); }), put = (q) => q.map((v, a) => clamp(to[a] + k * (v - mid[a]), R.lo[a], R.hi[a]));
        return { ...e, loops: e.loops.map((l) => l.map(put)), corners: e.corners.map(put) };
      };
      hand = null; ({ loops, corners } = carried({ loops, corners })); past = past.map(carried);
      ({ frame, room } = o); seen = ""; follow(); paint();
    }
    // A finished outline. Without expert mode it takes the place of the one before.
    function add(loop, over = -1) {
      if (!host.expert) loops = [loop];
      else if (over >= 0) loops[over] = loop;
      else if (loops.length >= K.LINES) { hooks.say(fill("pad_lines", { n: K.LINES })); return; }
      else loops.push(loop);
    }

    /* ---------------- ready-made outlines ---------------- */
    function ready(kind) {
      const flat = K.FLAT[kind], last = loops[loops.length - 1], b = last && boxOf([last]);
      let c = hold(home(room)), r = 0.14;
      if (b) { c = [0, 1].map((a) => (b.lo[a] + b.hi[a]) / 2); r = Math.max(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1]) / 2; if (host.expert && placed < 0) r = 0.5 * Math.min(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1]) / 2; }      // the next one goes inside the last: a hole
      r = Math.max(r, 0.02);
      keep(); corners = [];
      const before = loops.length;
      add(flat.map((q) => hold(q.map((v, a) => c[a] + r * v))), placed);
      placed = host.expert ? (placed >= 0 ? placed : loops.length > before ? loops.length - 1 : -1) : 0;
      paint();
    }
    // The same outline stretched between two corners.
    function between(kind, a, b) {
      const flat = K.FLAT[kind], box = boxOf([flat]);
      let w = b[0] - a[0], h = b[1] - a[1];
      if (LOCKED[kind]) { const s = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * s; h = Math.sign(h || 1) * s; }
      const lo = [Math.min(a[0], a[0] + w), Math.min(a[1], a[1] + h)], size = [Math.abs(w), Math.abs(h)];
      return flat.map((q) => hold(q.map((v, i) => lo[i] + size[i] * (v - box.lo[i]) / (box.hi[i] - box.lo[i]))));
    }

    /* ---------------- fingers ---------------- */
    const reach = (e) => (e.pointerType === "mouse" ? 9 : 18);
    const place = (e) => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    // What lies under the finger: a corner that can be moved, or the line of an outline.
    function under(e) {
      const at = place(e), near = reach(e);
      let best = null, d = near;
      loops.forEach((l, i) => {
        const p = l.map(toPage);
        if (host.expert && l.length <= CORNERS) p.forEach((q, k) => { const v = Math.hypot(q[0] - at[0], q[1] - at[1]); if (v < d) { d = v; best = { loop: i, dot: k }; } });
        if (best && best.dot >= 0) return;
        p.forEach((a, k) => {
          const b = p[(k + 1) % p.length], x = b[0] - a[0], y = b[1] - a[1], f = clamp(((at[0] - a[0]) * x + (at[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1), v = Math.hypot(at[0] - a[0] - f * x, at[1] - a[1] - f * y);
          if (v < d - 0.01) { d = v; best = { loop: i, dot: -1 }; }
        });
      });
      return best;
    }
    svg.addEventListener("contextmenu", (e) => e.preventDefault(), alive);
    svg.addEventListener("pointerdown", (e) => {
      if (!live || e.button > 0) return;
      e.preventDefault();
      if (hand) { if (e.pointerId !== hand.id) cancelHand(); return; }                          // a second finger: the first one did not mean to draw
      const q = toPad(e), hit = corners.length ? null : under(e);
      hand = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, start: q, line: [q], hit, was: hit ? copy([loops[hit.loop]])[0] : null, before: null };
      try { svg.setPointerCapture(e.pointerId); } catch { /**/ }
    }, alive);
    svg.addEventListener("pointermove", (e) => {
      if (!live) return;
      if (!hand) { if (e.pointerType === "mouse") { const h = corners.length ? null : under(e), c = !h ? "" : h.dot >= 0 ? "dot" : "line"; if (c !== hot) { hot = c; svg.dataset.hot = c; } } return; }
      if (e.pointerId !== hand.id) return;
      hand.far = Math.max(hand.far, Math.hypot(e.clientX - hand.x, e.clientY - hand.y));
      if (hand.far < 5) return;
      const q = toPad(e);
      if (hand.hit) {
        if (!hand.before) { keep(); hand.before = true; placed = -1; }
        const l = hand.was, i = hand.hit.loop;
        if (hand.hit.dot >= 0) loops[i][hand.hit.dot] = snap(q);
        else {
          const b = boxOf([l]), d = [0, 1].map((a) => clamp(q[a] - hand.start[a], room.lo[a] - b.lo[a], room.hi[a] - b.hi[a]));
          loops[i] = l.map((c) => c.map((v, a) => v + d[a]));
        }
      } else if (tool !== "pen") hand.shape = between(tool, snap(hand.start), snap(q));
      else for (const o of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) {
        const p = toPad(o), last = hand.line[hand.line.length - 1];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.0015) hand.line.push(p);
      }
      paint();
    }, alive);
    svg.addEventListener("pointerup", (e) => {
      if (!live || !hand || e.pointerId !== hand.id) return;
      const g = hand; hand = null;
      if (g.hit) { if (!g.before && host.expert) tap(e, g.start); paint(); return; }
      if (g.far < 5) { if (tool === "pen" && host.expert) tap(e, g.start); else if (tool !== "pen") paint(); paint(); return; }
      if (g.shape) { const b = boxOf([g.shape]); if (b.hi[0] - b.lo[0] > 0.02 && b.hi[1] - b.lo[1] > 0.02) { keep(); add(g.shape, placed); placed = -1; } }
      else if (g.line.length > 2) {
        keep(); placed = -1;
        if (corners.length) { corners.push(...g.line.slice(1)); if (closes(e)) close(); }
        else if (host.expert) { const l = K.tidy([...loops, g.line]); if (l.length > loops.length && loops.length < K.LINES) loops = l; else { past.pop(); hooks.say(loops.length < K.LINES ? t("pad_small") : fill("pad_lines", { n: K.LINES })); } }
        else { const l = K.tidy([K.calm(g.line)]); if (l.length) loops = l; else past.pop(); }
      }
      paint();
    }, alive);
    const cancelHand = () => { const g = hand; hand = null; if (g && g.hit && g.before) undo(); else paint(); };
    svg.addEventListener("pointercancel", (e) => { if (hand && e.pointerId === hand.id) cancelHand(); }, alive);
    // Expert mode: a tap puts down a corner. Back at the first one the outline is closed.
    const closes = (e) => { if (corners.length < 3) return false; const a = toPage(corners[0]), b = place(e); return Math.hypot(a[0] - b[0], a[1] - b[1]) < reach(e) + 4; };
    function tap(e, q) {
      if (tool !== "pen") return;
      if (loops.length >= K.LINES) { hooks.say(fill("pad_lines", { n: K.LINES })); return; }
      keep(); placed = -1;
      if (closes(e)) close(); else if (corners.length < K.DOTS) corners.push(snap(q));
    }
    function close() { const l = corners.length > 2 ? K.tidy([...loops, corners]) : loops; corners = []; if (l.length > loops.length) loops = l; else hooks.say(t("pad_small")); }

    /* ---------------- the picture ---------------- */
    const path = (list, shut) => list.filter((l) => l.length).map((l) => "M" + l.map((q) => { const p = toPage(q); return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L") + (shut ? "Z" : "")).join("");
    const rounds = (list, r) => list.map((q) => { const [x, y] = toPage(q); return `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`; }).join("");
    const set = (k, d) => art[k].setAttribute("d", d);
    function paint() {
      if (!live) return;
      const now = hand && hand.shape ? (host.expert ? loops.map((l, i) => (i === placed ? [] : l)).filter((l) => l.length).concat([hand.shape]) : [hand.shape]) : loops;
      const stroke = hand && !hand.hit && !hand.shape && hand.line.length > 1 ? hand.line : null, shown = stroke && !host.expert ? [] : now;
      const mid = shown.length ? boxOf(shown) : null, y0 = mid ? (mid.lo[1] + mid.hi[1]) / 2 : 0;
      set("body", path(spin && mid ? K.turned(shown, y0) : shown, true));
      set("axis", spin && mid ? path([[[mid.lo[0] - 0.04, y0], [mid.hi[0] + 0.04, y0]]], false) : "");
      set("line", path(shown, true));
      set("open", path([[...corners, ...(stroke ? (corners.length ? stroke.slice(1) : stroke) : [])]], false));
      set("dots", host.expert ? rounds(shown.filter((l) => l.length <= CORNERS).flat().concat(corners), 4) : "");
      set("first", corners.length > 2 ? rounds([corners[0]], 9) : "");
      const all = [...shown, ...(corners.length ? [corners] : []), ...(stroke ? [stroke] : [])], b = all.flat().length > 1 ? boxOf(all) : null;
      const word = b ? fill("pad_size", { w: said((b.hi[0] - b.lo[0]) * MM), h: said((b.hi[1] - b.lo[1]) * MM) }) : t(tool !== "pen" ? "pad_tip_span" : host.expert ? "pad_tip_expert" : "pad_tip");
      el("pad-tip").querySelector("span").textContent = word;
      ui();
    }
    function paintGrid() {
      const lines = [], cm = 0.1, [x0, y0] = room.lo, [x1, y1] = room.hi;
      for (let x = Math.ceil(x0 / cm) * cm; x <= x1; x += cm) lines.push([[x, y0], [x, y1]]);
      for (let y = Math.ceil(y0 / cm - 0.1) * cm; y <= y1; y += cm) lines.push([[x0, Math.max(y, y0)], [x1, Math.max(y, y0)]]);
      set("grid", path(lines, false)); set("wall", path([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], true));
    }
    // Every frame: the drawing stays on its place in the tunnel while the camera is still on its way.
    function follow() {
      if (!live) return;
      const key = [[0, 0], [0.1, 0], [0, 0.1]].map((q) => toPage(q).slice(0, 2).map((v) => v.toFixed(1))).join();
      if (key !== seen) { seen = key; paintGrid(); paint(); }
    }
    const can = () => loops.length > 0 || corners.length > 2;
    function ui() {
      document.querySelectorAll("[data-pad]").forEach((b) => { const yes = b.dataset.pad === tool; b.setAttribute("aria-pressed", String(yes)); b.classList.toggle("is-on", yes); });
      document.querySelectorAll("[data-pad-way]").forEach((b) => host.press(b, (b.dataset.padWay === "spin") === spin));
      el("pad-undo").disabled = !past.length; el("pad-clear").disabled = !loops.length && !corners.length; el("pad-done").disabled = !can();
    }
    const shown = (yes) => { live = yes; svg.toggleAttribute("hidden", !yes); el("pad-tip").hidden = !yes; el("padbar").hidden = !yes; };
    function close_() { shown(false); hand = null; loops = []; corners = []; past = []; }
    function done() {
      if (!live || !can()) return;
      if (corners.length > 2) { keep(); close(); }
      hooks.done(copy(loops), spin);
    }

    document.querySelectorAll("[data-pad]").forEach((b) => b.addEventListener("click", () => { if (!live) return; tool = b.dataset.pad; if (tool === "pen") { placed = -1; paint(); } else ready(tool); }, alive));
    document.querySelectorAll("[data-pad-way]").forEach((b) => b.addEventListener("click", () => { spin = b.dataset.padWay === "spin"; paint(); }, alive));
    document.querySelectorAll("[data-pad-from]").forEach((b) => b.addEventListener("click", () => { if (live) hooks.from(b.dataset.padFrom); }, alive));
    on("pad-undo", "click", undo); on("pad-clear", "click", clear); on("pad-done", "click", done); on("pad-cancel", "click", () => hooks.cancel());

    return {
      get on() { return live; }, get loops() { return copy(loops); }, get corners() { return corners.slice(); }, get spin() { return spin; }, get tool() { return tool; }, toPage, turn, get room() { return room; },
      // o: { loops, spin, frame: { o, u, v, n, c }, room }
      open(o) { ({ frame, room, spin } = o); loops = copy(o.loops); corners = []; past = []; placed = -1; tool = "pen"; hand = null; seen = ""; shown(true); follow(); },
      close: close_, follow, undo, refresh: paint,
      key(k) {
        if (k === "escape") { if (hand) cancelHand(); else if (corners.length) { keep(); corners = []; paint(); } else hooks.cancel(); }
        else if (k === "enter") { if (document.activeElement && document.activeElement.tagName === "BUTTON") return false; done(); }       // Enter presses the button that has the focus
        else if (k === "backspace" || k === "delete") undo();
        else return k.startsWith("arrow") || ["+", "=", "-", "0", "n", ".", ","].includes(k);        // the camera and the clay wait
        return true;
      },
    };
  }

  root.WindTunnelPad = { create };
})(window);
