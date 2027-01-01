/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: the visitor's models from files. The tiles, the
   panel under them, the worker that does the sums (model3d.js) and
   the browser's memory. A file never leaves the device.

   What is kept is not the file but the clean mesh made from it, in
   IndexedDB, because it is too large for the memory of the clay.
   A model is prepared for the tunnel when it is chosen, and again
   when it is turned, sized or put on the road.
   ============================================================ */
"use strict";

(function (root) {
  const T = root.WindTunnel3D, M = root.WindTunnelModel, K = root.WindTunnelClay;
  const MOST = 8, BASE = "gt.tunnel", MM = 100;               // models in the memory; its name; the tunnel is 100 mm high
  const HOLES = 0.002, THIN = 0.01;                           // from which share of loose edges, and of thin walls, the visitor is told

  // Two shelves in IndexedDB: "models", what the list needs, and "meshes", the heavy part. Every step may fail (a private window,
  // no room left); then the models stay until the page is closed.
  function memory() {
    let base = null;
    const open = () => base || (base = new Promise((ok, no) => {
      const q = indexedDB.open(BASE, 1);
      q.onupgradeneeded = () => { q.result.createObjectStore("models", { keyPath: "id" }); q.result.createObjectStore("meshes"); };
      q.onsuccess = () => { const db = q.result; db.onversionchange = () => { db.close(); base = null; }; ok(db); }; q.onerror = q.onblocked = () => { base = null; no(q.error); };
    }));
    const run = async (mode, fn) => { const db = await open(); return new Promise((ok, no) => { const a = db.transaction(["models", "meshes"], mode); let r = null; a.oncomplete = () => ok(r && r.result); a.onerror = a.onabort = () => no(a.error); r = fn(a.objectStore("models"), a.objectStore("meshes")); }); };
    return {
      list: () => run("readonly", (a) => a.getAll()), mesh: (id) => run("readonly", (a, b) => b.get(id)),
      put: (e, mesh) => run("readwrite", (a, b) => { a.put(e); if (mesh) b.put(mesh, e.id); }), drop: (id) => run("readwrite", (a, b) => { a.delete(id); b.delete(id); }), clear: () => run("readwrite", (a, b) => { a.clear(); b.clear(); }),
    };
  }

  // The sums, beside the page. Without workers they are done on the page, which then stands still for a moment.
  function helper(file, alive) {
    let worker = null, broken = !file || typeof Worker === "undefined", here = null, id = 0; const waiting = new Map();
    const lost = () => { if (worker) worker.terminate(); worker = null; broken = true; for (const [, w] of waiting) w.no(Object.assign(new Error("worker"), { why: "worker" })); waiting.clear(); };
    alive.signal.addEventListener("abort", () => { if (worker) worker.terminate(); worker = null; waiting.clear(); });
    const post = (msg, give) => new Promise((ok, no) => {
      try {
        if (!worker) { worker = new Worker(file); worker.onerror = (e) => { e.preventDefault(); lost(); }; worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); if (w) w.ok(data); }; }
        waiting.set(++id, { ok, no }); worker.postMessage({ ...msg, id }, give);
      } catch (e) { broken = true; no(Object.assign(e, { why: "worker" })); }
    });
    return async (msg, give = []) => {
      let r = null;
      if (!broken) try { r = await post(msg, give.map((b) => b.buffer)); } catch (e) { if (e.why !== "worker" || give.some((b) => !b.length)) throw e; }       // what has been given away cannot be used here any more
      if (!r) { here = here || M.serve(); r = await here(msg); }
      if (r.why) throw Object.assign(new Error(r.why), r);
      return r;
    };
  }

  function create(env, shop) {                                // shop: { say, changed }: the line for messages, and a word that the list has changed
    const { host, alive } = env, { el, t, fill, num, announce } = host, on = (id, what, fn) => el(id).addEventListener(what, fn, alive);
    const store = memory(), ask = helper(host.sums, alive), keyOf = (id) => "model" + id, entry = (key) => list.find((e) => keyOf(e.id) === key) || null, title = (e) => e.name || t("model");
    let list = [], sure = 0, waiting = 0, turnOf = 0, named = null, kept = true, busy = 0;      // turnOf: the last request; older answers are thrown away

    /* ---------------- the list ---------------- */
    // Written without waiting. What cannot be written stays in e.mesh.
    async function save(e, mesh) {
      if (!list.includes(e)) return;
      const { id, name, unit, kind, tris, small, open, stand, thumb, long } = e;       // long: its longest side in metres, when the visitor has set it
      try { await store.put({ id, name, unit, kind, tris, small, open, stand, thumb, long }, mesh); if (mesh) e.mesh = null; } catch { if (mesh) e.mesh = mesh; if (kept) { kept = false; shop.say(t("model_nosave")); } }
    }
    (async () => {
      let found = [];
      try { found = await store.list(); } catch { return; }
      list = [...found.filter((e) => e && e.stand && !list.some((o) => o.id === e.id)), ...list];
      if (found.length && !alive.signal.aborted) shop.changed();
    })();
    function drop(e) {
      clearTimeout(waiting); waiting = 0; clearTimeout(e.later);
      list = list.filter((o) => o !== e); store.drop(e.id).catch(() => { /* it was not there */ });
      if (env.ctl.shape === keyOf(e.id)) env.pick("car");
      env.scrap(keyOf(e.id)); e.ready = null; shop.changed();
    }

    /* ---------------- from a file ---------------- */
    const nameOf = (file) => K.called(file.replace(/\.[^.]*$/, "").replace(/[_\s]+/g, " "));
    const trouble = (e, name) => fill("model_bad_" + (["other", "packed", "apart", "empty", "big", "many", "memory"].includes(e.why) ? e.why : "broken"), { name, n: num(e.n || 0, 0), mb: M.LIMITS.bytes / 1e6, most: num(M.LIMITS.tris, 0) });
    async function load(files) {
      const beside = files.filter((f) => M.kind(f.name) === "mtl"), solid = files.filter((f) => !beside.includes(f)), words = []; let show = null;
      if (!solid.length) { shop.say(t("model_bad_mtl")); return; }
      busy++; ui();
      const paints = await Promise.all(beside.slice(0, 4).filter((f) => f.size < 1e7).map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))).catch(() => []);
      for (const f of solid) {
        if (list.length >= MOST) { words.push(fill("model_full", { n: MOST })); break; }
        shop.say(fill("model_wait", { name: f.name }));
        try {
          if (f.size > M.LIMITS.bytes) throw Object.assign(new Error("big"), { why: "big" });
          if (M.kind(f.name) === "other") throw Object.assign(new Error("other"), { why: "other" });
          const id = Date.now() + list.length, bytes = new Uint8Array(await f.arrayBuffer()), r = await ask({ what: "read", of: id, name: f.name, bytes, beside: paints }, [bytes]);
          const e = { id, name: nameOf(f.name), kind: r.mesh.kind, unit: r.mesh.kind === "glb" ? "m" : r.unit, tris: r.mesh.tris, small: r.mesh.kept, open: r.mesh.open, stand: r.stance, thumb: null, mesh: r.mesh };
          list.push(e); show = e; words.push(fill("model_got", { name: title(e) }));
          await stand(e); save(e, r.mesh);
        } catch (e) { if (show && !show.ready) { list = list.filter((o) => o !== show); show = null; words.pop(); } words.push(trouble(e, f.name)); }
      }
      busy--; shop.changed();
      if (show && show.ready) env.pick(keyOf(show.id));
      ui(); shop.say(words.join(" "));
    }

    /* ---------------- into the tunnel ---------------- */
    // Prepares the model as it is to stand. Of several requests only the last one counts.
    async function stand(e, free) {                           // free: the best size again
      const mine = e.asked = ++turnOf, was = e.stand.len, opt = { ...e.stand, len: free ? 0 : e.stand.len };
      let r = await ask({ what: "stand", of: e.id, opt });
      if (r.again) { const mesh = e.mesh || await store.mesh(e.id); if (!mesh) throw new Error("gone"); r = await ask({ what: "stand", of: e.id, opt, model: mesh }); }
      if (e.asked !== mine || !list.includes(e)) return false;       // asked again, or deleted meanwhile
      // the hand may have moved the slider since: a newer wish is not overwritten
      if (free ? !e.stand.own : e.stand.len === was) e.stand.len = r.len;
      e.ready = r.p; e.room = r.room; e.thumb = r.p.thumb;
      T.SHAPES[keyOf(e.id)] = M.shape(r.p);
      // only the one in the tunnel and the newest stay ready, each takes some thirty megabytes
      for (const o of list) if (o !== e && o.ready && env.ctl.shape !== keyOf(o.id)) { o.ready = null; env.scrap(keyOf(o.id)); }
      return true;
    }
    async function choose(e) {
      shop.say("");
      if (e.ready && T.SHAPES[keyOf(e.id)]) { env.pick(keyOf(e.id)); return; }
      busy++; shop.say(fill("model_wait", { name: title(e) })); ui();
      try { if (await stand(e)) { env.pick(keyOf(e.id)); shop.say(""); } } catch { shop.say(fill("model_gone", { name: title(e) })); }
      busy--; ui();
    }
    // The model that is in the tunnel has been turned, sized or put on the road.
    // While the sums run, new wishes gather and are carried out at once, so ten quick taps do not wait in a line.
    async function again(e, free, air) {
      clearTimeout(waiting); waiting = 0;
      if (e.next !== undefined) { e.next = { free, air: air || !!(e.next && e.next.air) }; return; }
      busy++; let job = { free, air };
      try {
        while (job) { e.next = null; ui(); if (await stand(e, job.free)) { env.renew(keyOf(e.id), job.air); if (waiting) swell(e); } job = e.next; }
        save(e); shop.changed();
      } catch { shop.say(fill("model_gone", { name: title(e) })); }
      e.next = undefined; busy--; ui();
    }
    const swell = (e) => env.swell(e.stand.len / (e.ready.k * Math.max(...e.ready.raw)));       // the picture alone in another size

    /* ---------------- the panel ---------------- */
    const now = () => entry(env.ctl.shape);
    const size = host.slider("in3-big", "out3-big", (v) => num(v, v < 9.95 ? 1 : 0) + (host.real ? "%" : " mm"), { get unit() { return host.real ? "%" : "mm"; }, digits: 1, get: (v) => v, set: (r) => r }, (v) => {       // of a real thing: how much of the height of the tunnel it takes
      const e = now(); if (!e || !e.ready) return;
      e.stand.len = v / MM; e.stand.own = true; host.paintSlider(size, v); info(e);
      swell(e);                                               // the picture follows at once, the air when the hand rests
      clearTimeout(waiting); waiting = setTimeout(() => again(e), 350);
    });
    size.in.addEventListener("input", () => size.use(size.read()), alive);
    document.querySelectorAll("[data-mturn]").forEach((b) => b.addEventListener("click", () => { const e = now(); if (!e) return; e.stand.turn = M.quarter(+b.dataset.mturn, e.stand.turn); again(e, !e.stand.own); announce(t("a_model_turn")); }, alive));
    document.querySelectorAll("[data-mground]").forEach((b) => b.addEventListener("click", () => { const e = now(), floor = b.dataset.mground === "road"; if (!e || e.stand.floor === floor) return; e.stand.floor = floor; again(e, false, true); announce(t(floor ? "a_clay_road" : "a_clay_air")); }, alive));
    document.querySelectorAll("[data-munit]").forEach((b) => b.addEventListener("click", () => { const e = now(); if (!e) return; e.unit = b.dataset.munit; e.long = undefined; save(e); ui(); env.rescaled(); }, alive));
    on("model-name", "input", () => { const e = now(); if (!e) return; e.name = K.called(el("model-name").value); const s = el("mine3").querySelector('[data-shape3="' + keyOf(e.id) + '"] span'); if (s) s.textContent = title(e); clearTimeout(e.later); e.later = setTimeout(() => save(e), 400); });
    on("model-name", "change", () => { named = null; el("model-name").blur(); ui(); });
    on("model-name", "keydown", (e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.stopPropagation(); el("model-name").blur(); } });
    function calm() { clearTimeout(sure); sure = 0; el("model-drop").querySelector("span").textContent = t("clay_drop"); el("model-drop").classList.remove("is-sure"); }
    on("model-drop", "click", () => {                         // asks once more on the same button
      const e = now(); if (!e) return;
      if (!sure) { sure = setTimeout(calm, 4000); el("model-drop").querySelector("span").textContent = t("clay_sure"); el("model-drop").classList.add("is-sure"); announce(t("clay_sure")); return; }
      calm(); drop(e); announce(t("a_clay_dropped")); el("clay-load").focus({ preventScroll: true });
    });

    // Its real size: what the file says, or what the visitor has said. h: the height of the tunnel in metres.
    const longest = (e) => e.long || Math.max(...e.ready.raw) * M.UNITS[e.unit];
    function scaleOf(key) { const e = entry(key); return e && e.ready && e.stand.len > 0 ? { h: longest(e) / e.stand.len, top: host.scales.OWN.top / 3.6 } : null; }
    function setLong(key, long, len) { const e = entry(key); if (!e || !e.ready) return; e.long = +(long / len * e.stand.len).toPrecision(5); save(e); env.rescaled(); }
    // Its size in the file, what that is to the tunnel, and what had to be done to it.
    function info(e) {
      const m = e.ready.raw.map((v) => v * M.UNITS[e.unit]), top = Math.max(...m), [per, unit, digits] = top >= 1 ? [1, "m", 2] : top >= 0.01 ? [0.001, "mm", top < 0.1 ? 1 : 0] : [0.001, "mm", 2], k = e.stand.len * MM / 1000 / top;       // k: how much of its real size it has here
      const round = m.every((v) => Math.abs(v / per - Math.round(v / per)) < 0.02) ? 0 : digits;       // 60 x 20, not 60.0 x 20.0
      const lines = [fill("model_size", { size: m.map((v) => num(v / per, round)).join(" × ") + " " + unit }) + " " + (host.real ? "" : k > 0.98 && k < 1.02 ? t("model_same") : fill(k < 1 ? "model_scale" : "model_big", { n: num(k < 1 ? 1 / k : k, (k < 1 ? 1 / k : k) < 10 ? 1 : 0) }))];
      lines.push(fill(e.small < e.tris ? "model_less" : "model_tris", { n: num(e.tris, 0), m: num(e.small, 0) }));
      if (e.open > HOLES) lines.push(t("model_holes"));
      if ((e.ready.thin[env.grid] || 0) > THIN) lines.push(t("model_thin"));
      el("model-info").textContent = lines.join(" ");
    }
    function ui() {
      const e = now();
      el("model-box").hidden = !e; el("clay-load").disabled = busy > 0; el("model-box").classList.toggle("is-busy", busy > 0);
      if (!e) { named = null; return; }
      const field = el("model-name");
      if (named !== e || document.activeElement !== field) { field.value = e.name || ""; field.placeholder = t("model"); } named = e;
      document.querySelectorAll("[data-mground]").forEach((b) => host.press(b, (b.dataset.mground === "road") === e.stand.floor));
      el("model-units").hidden = el("lbl3-units").hidden = e.kind === "glb";       // a GLB file is always in metres
      document.querySelectorAll("[data-munit]").forEach((b) => host.press(b, b.dataset.munit === e.unit));
      if (!e.ready) return;
      host.limit(size, Math.round(MM * e.room.most * 10) / 10); host.paintSlider(size, MM * e.stand.len); info(e);
    }
    // The tiles stand before the one that makes a new shape.
    function tiles(box, before) {
      for (const e of list) {
        const b = document.createElement("button"), s = document.createElement("span"), c = document.createElement("canvas");
        b.type = "button"; b.className = "preset preset--model"; b.dataset.shape3 = keyOf(e.id); b.setAttribute("aria-pressed", String(env.ctl.shape === keyOf(e.id)));
        c.width = 120; c.height = 72; c.className = "shape"; c.setAttribute("aria-hidden", "true");
        if (e.thumb) c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(e.thumb.data), e.thumb.w, e.thumb.h), 0, 0);
        s.textContent = title(e); b.append(c, s); b.addEventListener("click", () => choose(e)); before.before(b);
      }
    }
    ui();
    return {
      takes: (f) => !!M.kind(f.name), load, tiles, ui, entry, scaleOf, setLong, get list() { return list; },
      // those that can go into the tunnel at once
      get ready() { return list.filter((e) => e.ready && T.SHAPES[keyOf(e.id)]).map((e) => ({ key: keyOf(e.id), name: title(e), thumb: e.thumb })); }, get busy() { return busy > 0; },
      refresh() { calm(); ui(); },
      async forget() { list.forEach((e) => { if (env.ctl.shape !== keyOf(e.id)) env.scrap(keyOf(e.id)); }); const shown = now(); list = []; if (shown) { env.pick("car"); env.scrap(keyOf(shown.id)); } shop.changed(); try { await store.clear(); } catch { /* there was none */ } },
    };
  }

  root.WindTunnelLoad = { create, BASE };
})(window);
