/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel: the Academy on the page.
   The card of a lesson in five steps, its bench under the
   tunnel (controls, numbers, chart), the probe, the tests, the
   map of the course, and the short tasks from before the course.

   lab.js    the bench: tunnels, probe, measurements
   lab3.js   the same for the lessons in the 3D tunnel
   course.js lessons, tasks, right answers, order
   lessons.js all the words, Polish and English
   app.js    lends its tunnel, its drawing and its units (host)
   ============================================================ */
"use strict";

(function () {
  const LAB = window.WindTunnelLab, LAB3 = window.WindTunnelLab3, C = window.WindTunnelCourse, TEXT = window.WindTunnelLessons;
  const KEY = "gt.tunnel.course", OLD_KEY = "gt.tunnel.academy";
  const HOLD_MS = 900;                                        // a condition counts once it has held this long
  const PASS = 4;                                             // right answers needed in a test of five
  const LATER = [1, 3, 7], AT_ONCE = 10;                      // a question answered wrong comes back after so many days; at most ten in one go
  const WATT = 0.5 * C.AIR;

  function create(host) {
    const { el, clamp, store, num, icon, announce } = host;

    /* ---------------- words ---------------- */
    // one-letter Polish words never stay alone at the end of a line, and a number keeps its unit
    const UNITS = /(\d) (?=(?:m\/s|km\/h|km|kg|kN|kWh|kW|mm|cm|Hz|Pa|m[²³]?|N|t|s|°|×|÷|=)(?![\wąćęłńóśźż]))/g, each = (o, f) => JSON.parse(JSON.stringify(o), (k, v) => (typeof v === "string" ? f(v) : v));
    const T = { pl: each(TEXT.pl, (s) => host.glue(s).replace(UNITS, "$1\u00a0")), en: each(TEXT.en, (s) => s.replace(UNITS, "$1\u00a0")) };
    const words = () => T[host.lang], put = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (k in o ? o[k] : m));
    const ui = (k, o) => (o ? put(words().ui[k], o) : words().ui[k]);
    const big = (v) => num(v, 0).replace(/\B(?=(\d{3})+$)/g, v < 1e4 ? "" : host.lang === "pl" ? "\u00a0" : ",");       // 10 790, and 1050 as it is
    const pct = (v, d = 0) => num(v * 100, d).replace("-", "−") + "%", sign = (v, s) => (v >= 0 ? "+" : "") + s;

    /* ---------------- small helpers ---------------- */
    function h(tag, props, ...kids) {
      const n = document.createElement(tag);
      for (const k in props) {
        const v = props[k];
        if (v === undefined || v === null || v === false) continue;
        if (k === "html") n.innerHTML = v;                    // our own words from lessons.js, with <strong> in them
        else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
        else if (k in n && k !== "list") n[k] = v; else n.setAttribute(k, v === true ? "" : v);
      }
      n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
      return n;
    }
    const button = (cls, text, onclick, ic, o) => h("button", { type: "button", className: cls, onclick, ...o }, ic && icon("i-" + ic), h("span", {}, text));
    const primary = (text, onclick, o) => h("button", { type: "button", className: "btn btn--primary", onclick, ...o }, h("span", {}, text), icon("i-next"));

    /* ---------------- the order, and what has been done ---------------- */
    const gpu = !!navigator.gpu, ROW = [];
    for (const c of C.CHAPTERS) {
      for (const id of c.lessons) ROW.push({ id, ch: c.n, kind: c.full ? "lesson" : "task", off: !!c.d3 && !gpu });
      if (c.full) ROW.push({ id: c.n + ".T", ch: c.n, kind: "test", off: !!c.d3 && !gpu });
    }
    const item = (id) => ROW.find((r) => r.id === id), able = ROW.filter((r) => !r.off), of = (ch, kind) => able.filter((r) => r.ch === ch && (!kind || r.kind === kind));
    const saved = { v: 1, done: {}, tests: {}, at: ROW[0].id, best: {}, again: {} };     // again: "4.2" (chapter, question) -> { d: the day it comes back, g: after how many days }
    try {
      const s = JSON.parse(store.get(KEY) || "null");
      if (s && typeof s === "object") {
        for (const r of ROW) if (s.done && s.done[r.id]) saved.done[r.id] = 1;
        for (const n in C.TESTS) if (s.tests && s.tests[n] >= 0) saved.tests[n] = clamp(s.tests[n] | 0, 0, C.TESTS[n].length);
        for (const l of C.LESSONS) if (l.best && s.best && s.best[l.id] > 0) saved.best[l.id] = +s.best[l.id];
        for (const k in s.again || {}) { const [ch, q] = k.split("."), o = s.again[k]; if (C.TESTS[ch] && C.TESTS[ch][q] !== undefined && o && Number.isInteger(o.d) && LATER.includes(o.g)) saved.again[k] = { d: o.d, g: o.g }; }
        if (item(s.at) && !item(s.at).off) saved.at = s.at;
      } else {                                                // somebody who was here before the course
        const old = JSON.parse(store.get(OLD_KEY) || "null");
        if (old && old.progress > 0) for (const id of C.moved(old.progress | 0)) saved.done[id] = 1;
      }
    } catch { /* unreadable: start from the beginning */ }
    const save = () => store.set(KEY, JSON.stringify(saved));
    const count = () => able.filter((r) => saved.done[r.id]).length;
    function finish(id) { if (saved.done[id]) return; saved.done[id] = 1; save(); }

    /* ---- questions answered wrong come back: tomorrow, then after 3 days, then after 7 ---- */
    const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
    const due = () => Object.keys(saved.again).filter((k) => saved.again[k].d <= today()).sort((a, b) => saved.again[a].d - saved.again[b].d);
    function later(k, ok) {
      const was = saved.again[k], g = !ok ? LATER[0] : was && LATER[LATER.indexOf(was.g) + 1];
      if (g) saved.again[k] = { d: today() + g, g }; else delete saved.again[k];
    }

    /* ---------------- where we are ---------------- */
    const card = el("academy-hud"), desk = el("bench"), tag = el("probe-tag"), signs = [el("strip-a"), el("strip-b")];
    const ring = el("probe-ring"), tips = el("tips3");         // the probe and the names of the arrows in the 3D tunnel
    const flat = LAB.createBench(host.make, host.rows), solid = LAB3.createBench(() => host.three);
    let bench = flat;                                         // the one this lesson works on
    const seen = new Map();                                   // the state of every lesson opened since the page was loaded
    let now = null;                                           // the one on screen: { id, ch, kind, ... }
    let live = { knobs: [], tiles: [], parts: [] };           // the nodes that change while the tunnel runs
    let L = null;                                             // its lesson from course.js
    const txt = () => words().lessons[now.id];
    const fresh = (r) => ({ ...r, step: 0, reach: 0, pick: null, parts: [], hold: [], vals: [], miss: [], say: [], calc: [], kept: [], skipped: false, q: 0, picks: [], over: false, passed: false, score: 0 });

    // what came back for today: a short test made of old questions
    function again() {
      const list = due().slice(0, AT_ONCE); if (!list.length) return;
      now = { ...fresh({ id: "again", ch: +list[0].split(".")[0], kind: "again" }), list };
      el("stage").dataset.lesson = "test"; delete el("stage").dataset.step; desk.hidden = true;
      host.setPaused(false); host.release(); L = null;
      openLab(); render(); lookAt("ah-title");
    }
    function go(id, o = {}) {
      const r = item(id) && !item(id).off ? item(id) : able[0];
      if (!seen.has(r.id) || o.anew) seen.set(r.id, fresh(r));
      now = seen.get(r.id);
      saved.at = r.id; if (!o.quiet) save();
      const full = now.kind !== "task";
      el("stage").dataset.lesson = full ? now.kind : ""; delete el("stage").dataset.step; desk.hidden = now.kind !== "lesson";
      host.setPaused(false); host.release();
      L = now.kind === "lesson" ? C.lesson(now.id) : null;
      if (full) openLab(); else { closeLab(); openTask(); }
      render();
      if (o.focus !== false) lookAt("ah-title");
    }
    function lookAt(id) {
      const n = el(id); if (!n) return;
      n.focus({ preventScroll: true });
      card.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }

    /* ---------------- the laboratory of a lesson ---------------- */
    const SHOW = { 1: ["1.1"], 2: ["2.2", { wind: 100, visc: 5 }], 3: ["3.1", { shape: "ellipse" }], 4: ["4.1", { wind: 100, size: 12 }], 5: ["5.1", { angle: 10 }], 6: ["6.1", { angle: 12 }], 7: ["7.4"], 8: ["8.2", { pull: 1.5 }], 9: ["9.1"] };       // what the tunnel plays while a test is on
    function openLab() {
      const [id, set] = L ? [L.id] : SHOW[now.ch], l = L || C.lesson(id), v = { ...l.v };
      if (now.v) for (const k in v) if (k in now.v) v[k] = now.v[k];
      for (const k in l.knobs) v[k] = now.v && k in now.v ? now.v[k] : l.knobs[k].v;
      if (now.v && now.v.shape) v.shape = now.v.shape;
      Object.assign(v, set);
      host.setTool("draw"); tag.hidden = true;
      if (bench.deep) bench.leave();
      bench = l.d3 ? solid : flat;
      if (l.d3) { openDeep(l, v); return; }
      host.setSpace("2d");
      bench.load(l.scene, v);
      if (L && now.points) bench.points = now.points;
      host.setField(l.look, true);
      if (L && L.probe) bench.look(...(now.spot || [L.probe.x, L.probe.y]));
      host.newStage(bench.sims);
    }
    // the same in the 3D tunnel, which may still have to be loaded
    function openDeep(l, v) {
      const mine = now;
      bench.load(l, v);
      if (L && now.points) bench.points = now.points;
      if (L && now.notes) bench.notes = now.notes;
      host.setField(l.look, true);
      host.deep(() => {
        if (now !== mine || !bench.deep) return;
        bench.show((x, y) => { const p = free() && host.three.onSlice(x, y); if (p) moveDeep(p); });
        if (L && L.probe) bench.look(now.spot || L.probe.at);
      });
      host.newStage(null);
    }
    function closeLab() { if (bench.deep) bench.leave(); host.newStage(null); tag.hidden = ring.hidden = tips.hidden = true; signs.forEach((s) => { s.hidden = true; }); host.still(false); }
    // what was set by hand stays when somebody leaves the lesson and comes back
    function setKnob(k, x) { bench.set(k, x); now.v = { ...bench.v }; live.said = 0; paintDesk(); }

    /* ---------------- the card ---------------- */
    function head() {
      const list = of(now.ch, now.kind === "test" ? "" : now.kind), at = list.findIndex((r) => r.id === now.id), n = due().length;
      const where = now.kind === "again" ? ui("again_where") : ui(now.kind, { c: now.ch, n: at + 1, t: list.length });
      return [h("div", { className: "mission__top" }, h("span", { className: "mission__lvl", id: "ah-level" }, where),
        h("button", { type: "button", className: "linkish", id: "ah-map", onclick: openMap }, icon("i-academy"), h("span", {}, ui("map")), h("b", { className: "course__n" }, count() + "/" + able.length))),
      n > 0 && now.kind !== "again" && dueButton("ah-due", again)];
    }
    const dueButton = (id, onclick) => h("button", { type: "button", className: "due", id, onclick }, icon("i-redo"), h("span", {}, ui("again_n", { n: due().length })), icon("i-next"));
    function render() {
      live = { knobs: [], tiles: [], parts: [] };
      const body = now.over ? (now.kind === "again" ? againEnd() : chapterEnd()) : now.kind === "lesson" ? lesson() : now.kind === "task" ? task() : test();
      card.replaceChildren(...[...head(), body].flat().filter(Boolean));
      if (L) renderDesk();
      host.still(!!L && now.step === 0);
      bench.loud = !!L && now.step > 0;
      paintSigns();
    }
    const title = (s) => h("h2", { className: "mission__title", id: "ah-title", tabIndex: -1 }, s);

    /* ---- a lesson in five steps ---- */
    function lesson() {
      const x = txt(), s = now.step, steps = ui("steps");
      const row = h("ol", { className: "steps", "aria-label": ui("step", { n: s + 1, s: steps[s] }) }, steps.map((name, k) => {
        const done = k < now.reach || (k === 4 && saved.done[now.id] && now.reach === 4);
        return h("li", { className: (k === s ? "is-now" : "") + (done && k !== s ? " is-done" : "") },
          h("button", { type: "button", disabled: k > now.reach, "aria-current": k === s ? "step" : null, title: ui("step", { n: k + 1, s: name }), onclick: () => step(k) },
            h("i", {}, done && k !== s ? icon("i-check") : String(k + 1)), h("span", {}, name)));
      }));
      const part = [guess, look, why, work, keep][s](x);
      return [row, title(x.title), h("div", { className: "lesson" }, part)];
    }
    function step(k) {
      if (now.step === 0 && k > 0) bench.restart();           // the wind starts
      now.step = k; now.reach = Math.max(now.reach, k);
      render();
      announce(ui("a_step", { n: k + 1, s: ui("steps")[k] }));
      lookAt("ah-title");
    }
    const nav = (...kids) => h("div", { className: "lesson__nav" }, kids);
    const back = () => button("btn btn--back", ui("back"), () => step(now.step - 1), null);

    function guess(x) {
      return [h("p", { className: "lesson__lead" }, x.guess),
        h("div", { className: "quiz__opts", role: "group", "aria-label": ui("guess_lead") }, x.answers.map((a, k) => button("q-opt" + (now.pick === k ? " is-picked" : ""), a, () => { now.pick = k; step(1); }))),
        h("button", { type: "button", className: "linkish lesson__skip", onclick: () => { now.pick = -1; step(1); } }, ui("skip_guess"))];
    }
    function look(x) {
      return [h("p", { className: "lesson__guess" }, now.pick >= 0 ? [h("b", {}, ui("your_guess") + " "), x.answers[now.pick] + ". "] : ui("no_guess") + " ", ui("watch")),
        h("p", { className: "lesson__lead" }, x.look), nav(back(), primary(ui("next"), () => step(2), { id: "ah-next" }))];
    }
    function verdict(ok, head2, text) {
      return h("div", { className: "callout " + (ok ? "is-ok" : "is-no") }, icon(ok ? "i-check" : "i-x"), h("div", {}, h("p", { className: "callout__t" }, head2), text && h("p", { className: "callout__b" }, text)));
    }
    const sum = (text) => h("p", { className: "formula" }, text);
    function why(x) {
      const right = x.answers[L.guess[1]], ok = now.pick === L.guess[1];
      return [now.pick >= 0 ? verdict(ok, ui(ok ? "right" : "wrong"), ui("right_is") + " " + right + ".") : h("div", { className: "callout is-plain" }, icon("i-info"), h("div", {}, h("p", { className: "callout__t" }, ui("right_is")), h("p", { className: "callout__b" }, right + "."))),
        h("p", { className: "lesson__text", html: x.why }), x.formula && sum(x.formula), nav(back(), primary(ui("to_do"), () => step(3), { id: "ah-next" }))];
    }

    /* ---- the task: conditions that have to hold, and numbers to work out ---- */
    function work(x) {
      const out = h("div", { className: "parts" }, L.parts.map((p, k) => (p.num ? sumPart(x, p, k) : seePart(x, k))));
      const all = L.parts.every((p, k) => now.parts[k]), after = [];
      if (all) after.push(h("div", { className: "callout is-ok" }, icon("i-check"), h("div", {}, h("p", { className: "callout__t" }, ui("all_done")), x.done && h("p", { className: "callout__b" }, put(x.done, doneWords())), L.tone && button("btn btn--hear", ui("listen", { x: L.parts.find((p) => p.num).num.v }), () => hear(L.parts.find((p) => p.num).num.v), "play", { id: "listen" }))));
      after.push(all ? nav(back(), primary(ui("next"), () => step(4), { id: "ah-next" })) : nav(back(), button("linkish", ui("skip_task"), () => { now.skipped = true; step(4); })));
      return [out, h("div", { id: "ah-done", "aria-live": "polite" }, after)];
    }
    function seePart(x, k) {
      const done = !!now.parts[k], bar = h("i", { className: "goal__hold" }), val = h("b", {}), row = h("span", { className: "goal__now", hidden: done }, ui("now") + " ", val);
      const box = h("div", { className: "goal" + (done ? " is-met" : "") }, icon(done ? "i-check" : "i-quiz", "ic goal__ic"), h("div", { className: "goal__body" }, h("span", { className: "goal__txt", html: x.parts[k] }), row), bar);
      live.parts.push({ k, box, bar, val, row });
      return box;
    }
    function sumPart(x, p, k) {
      const done = !!now.parts[k], id = "sum-" + k;
      const field = h("input", { type: "text", id, inputMode: "decimal", autocomplete: "off", value: now.vals[k] || "", disabled: done, enterKeyHint: "done", "aria-label": ui("your_answer"), oninput: () => { now.vals[k] = field.value; } });
      const say = h("p", { className: "sum__say" + (done ? " is-ok" : ""), role: "status" }, now.say[k] || "");
      const answer = (e) => {
        e.preventDefault();
        const v = host.readNumber(field.value), { v: right, by, traps } = p.num;
        now.vals[k] = field.value;
        if (!Number.isFinite(v)) now.say[k] = ui("no_number");
        else if (Math.abs(v - right) <= by + 1e-9) { now.parts[k] = true; now.say[k] = ui("good"); }
        else {
          const trap = traps.find(([w]) => Math.abs(v - w) <= Math.max(0.02 * Math.abs(w), 1e-9));
          now.miss[k] = (now.miss[k] || 0) + 1;
          now.say[k] = trap ? x[trap[1]] : ui(v < right ? "bad_low" : "bad_high");
        }
        partDone(k);
      };
      const calc = (done || now.miss[k] >= 2) && (now.calc[k] || done ? h("p", { className: "sum__calc" }, h("b", {}, ui("calc") + ": "), put(x.calc, doneWords())) : button("linkish", ui("show_calc"), () => { now.calc[k] = true; render(); }, "info"));
      return h("form", { className: "goal goal--sum" + (done ? " is-met" : ""), onsubmit: answer, noValidate: true }, icon(done ? "i-check" : "i-quiz", "ic goal__ic"),
        h("div", { className: "goal__body" }, h("label", { className: "goal__txt", htmlFor: id, html: x.parts[k] }),
          h("span", { className: "sum" }, field, h("i", {}, p.num.unit), h("button", { type: "submit", className: "btn", disabled: done }, ui("check"))), say, calc));
    }
    function partDone(k) {
      const all = L.parts.every((p, j) => now.parts[j]), was = saved.done[now.id];
      if (all) { now.skipped = false; finish(now.id); }
      const typed = document.activeElement && document.activeElement.id;
      render();
      if (now.parts[k]) announce(all ? ui("all_done") : ui("a_done"));
      if (all && !was) { const n = el("ah-next"); if (n) n.scrollIntoView({ block: "nearest" }); }
      if (typed && el(typed) && !el(typed).disabled) el(typed).focus({ preventScroll: true });
    }
    // the numbers in the words after a task: those of this visitor
    function doneWords() {
      if (L.told) return L.told(now.kept, { num: (v, d) => num(v, d).replace("-", "−"), pct, big }) || {};
      const o = {}, k = now.kept, mm = (v) => num(v * bench.main.ny * host.cellMm, 1) + "\u00a0mm";
      if (now.id === "1.3" && k[0]) { o.gap = k[0] + "%"; o.mean = num(100 / k[0], 2); }
      if (now.id === "2.1" && k[0] && k[1]) { o.a = mm(k[0]); o.b = mm(k[1]); }
      if (now.id === "2.3" && k[0]) { o.u = num(k[0][0] / 100, 2); o.n = k[0][1] + "%"; }
      if (now.id === "2.4" && k[0]) [o.a, o.b] = k[0];
      if (now.id === "3.1" || now.id === "3.2" || now.id === "3.6") o.x = k[0] ? pct(k[0]) : "";
      if (now.id === "3.3" && k[0]) { o.a = k[0][0] + "°"; o.x = num(k[0][1], 0); }
      if (now.id === "3.4" && k[0]) { o.f1 = num(k[0][0], 0); o.f2 = num(k[0][1], 0); o.k = num(k[0][1] / k[0][0], 1); }
      return o;
    }
    function remember(k) {
      const p = L.parts[k], g = bench.gauge();
      now.kept[k] = p.keep ? p.keep(bench) : now.id === "1.3" ? bench.v.gap : now.id === "2.3" ? [bench.v.times, bench.v.visc] : now.id === "2.4" ? C.bracket(bench.points) : now.id === "3.2" ? g.rub / g.whole
        : now.id === "3.3" ? [bench.v.angle, bench.ratio()] : now.id === "3.4" ? C.pairOf(bench.points) : bench.sims.length > 1 ? bench.ratio() : 1;
    }

    // the tone of the wire, for two seconds; made here, no file
    let sound = null;
    function hear(hz) {
      const Sound = window.AudioContext || window.webkitAudioContext; if (!Sound) return;
      if (!sound) sound = new Sound();
      sound.resume();
      const t = sound.currentTime, main = sound.createGain(); main.connect(sound.destination);
      main.gain.setValueAtTime(0, t); main.gain.linearRampToValueAtTime(0.16, t + 0.25); main.gain.setValueAtTime(0.16, t + 1.5); main.gain.linearRampToValueAtTime(0, t + 2.1);
      for (const [k, v] of [[1, 1], [2, 0.25]]) { const o = sound.createOscillator(), g = sound.createGain(); o.frequency.setValueAtTime(hz * k * 0.94, t); o.frequency.linearRampToValueAtTime(hz * k, t + 0.5); g.gain.value = v; o.connect(g); g.connect(main); o.start(t); o.stop(t + 2.2); }
    }

    /* ---- what to take home ---- */
    function keep(x) {
      const next = after(now.id);
      return [h("div", { className: "keep" }, h("p", { className: "keep__t" }, ui("keep")), h("p", {}, x.keep)),
        h("div", { className: "takeaway" }, h("h3", {}, icon("i-home"), ui("use")), h("p", {}, x.use)),
        h("details", { className: "more" }, h("summary", {}, ui("not")), h("p", {}, x.not)),
        h("details", { className: "more" }, h("summary", {}, ui("sources")), h("ul", {}, L.sources.map(([name, url]) => h("li", {}, h("a", { href: url, target: "_blank", rel: "noopener" }, name))))),
        !saved.done[now.id] && h("p", { className: "lesson__guess" }, ui("skipped")),
        nav(back(), primary(next && next.kind === "test" ? ui("to_test") : ui("next_lesson"), () => go(next.id), { id: "ah-next" })),
        h("button", { type: "button", className: "linkish lesson__skip", onclick: () => go(now.id, { anew: true }) }, icon("i-reset"), ui("redo"))];
    }
    const after = (id) => able[able.findIndex((r) => r.id === id) + 1] || null;

    /* ---- the test of a chapter ---- */
    // the questions on the card: [chapter, number, words, right answer]
    const asked = () => (now.list || C.TESTS[now.ch].map((a, k) => now.ch + "." + k)).map((id) => { const [ch, k] = id.split("."); return { id, q: words().tests[ch][k], key: C.TESTS[ch][k] }; });
    function test() {
      const set = asked(), qs = set.map((x) => x.q), keys = set.map((x) => x.key), q = qs[now.q], pick = now.picks[now.q], said = pick !== undefined;
      const dots = h("div", { className: "dots", "aria-hidden": "true" }, qs.map((x, k) => h("i", { className: k < now.picks.length ? (now.picks[k] === keys[k] ? "ok" : "no") : k === now.q ? "now" : "" })));
      const opts = h("div", { className: "quiz__opts" }, q.a.map((a, k) => button("q-opt" + (said ? (k === keys[now.q] ? " is-correct" : k === pick ? " is-wrong" : "") : ""), a, () => { now.picks[now.q] = k; render(); announce(ui(k === keys[now.q] ? "right" : "wrong") + " " + q.why); el("ah-next").focus({ preventScroll: true }); }, null, { disabled: said })));
      const last = now.q === qs.length - 1, ok = pick === keys[now.q];
      const out = [title(now.list ? ui("again_where") : words().chapters[now.ch].name), now.list && now.q === 0 && !said && h("p", { className: "mission__brief" }, ui("again_why")), dots, h("p", { className: "mission__lvl" }, ui("q_of", { n: now.q + 1, t: qs.length })), h("p", { className: "quiz__q", id: "test-q", tabIndex: -1 }, q.q), opts];
      if (said) out.push(h("div", { className: "quiz__fb" }, verdict(ok, ui(ok ? "right" : "wrong"), q.why), primary(ui(last ? "q_end" : "q_next"), () => { if (last) endTest(); else { now.q++; render(); el("test-q").focus({ preventScroll: true }); } }, { id: "ah-next" })));
      return out;
    }
    function endTest() {
      const set = asked(), n = set.filter((x, k) => x.key === now.picks[k]).length;
      Object.assign(now, { over: true, score: n, passed: n >= PASS });
      set.forEach((x, k) => { const ok = x.key === now.picks[k]; if (now.list || !ok) later(x.id, ok); });
      if (now.list) { save(); render(); lookAt("ah-title"); return; }
      saved.tests[now.ch] = Math.max(saved.tests[now.ch] || 0, n);
      if (now.passed) finish(now.id);
      save(); render(); lookAt("ah-title");
    }
    const toLessons = (ids) => h("div", { className: "cert__again" }, ids.map((id) => button("btn", ui("go_lesson", { id }) + ": " + words().lessons[id].title, () => go(id, { anew: true }))));
    function againEnd() {
      const set = asked(), bad = [...new Set(set.filter((x, k) => x.key !== now.picks[k]).map((x) => x.q.from))], left = due().length, days = Math.min(...Object.values(saved.again).map((o) => o.d)) - today();
      return h("div", { className: "mission__cert", id: "ah-cert" }, icon("i-medal", "ic cert__ic"), h("h2", { className: "cert__title", id: "ah-title", tabIndex: -1 }, ui("again_done")),
        h("p", { className: "cert__sub" }, ui("score", { n: now.score, t: set.length }) + " " + (left ? "" : Number.isFinite(days) ? ui("again_next", { x: days <= 1 ? ui("tomorrow") : ui("in_days", { n: days }) }) : ui("again_none"))),
        bad.length > 0 && [h("p", { className: "cert__sub" }, ui("review") + ":"), toLessons(bad)],
        left > 0 && dueButton("ah-more", again), primary(ui("again_back"), () => go(saved.at), { id: "ah-again" }));
    }
    // the end of a chapter: after its test, or after the last of its short tasks
    function chapterEnd() {
      const c = words().chapters[now.ch], keys = C.TESTS[now.ch], ok = now.kind === "task" || now.passed, next = after(now.id), total = keys && keys.length;
      const kids = [icon(ok ? "i-medal" : "i-quiz", "ic cert__ic" + (ok ? "" : " is-dim")), h("h2", { className: "cert__title", id: "ah-title", tabIndex: -1 }, !ok ? ui("failed") : next ? ui("passed", { n: now.ch }) : ui("final"))];
      if (now.kind === "test") kids.push(h("p", { className: "cert__sub" }, ui("score", { n: now.score, t: total }) + " " + (ok ? c.sub : ui("need", { n: PASS }))));
      else kids.push(h("p", { className: "cert__sub" }, next ? c.sub : ui("final_sub", { n: count(), t: able.length })));
      if (now.kind === "test" && now.score < total) {
        const from = [...new Set(words().tests[now.ch].filter((q, k) => now.picks[k] !== keys[k]).map((q) => q.from))];
        kids.push(h("p", { className: "cert__sub" }, ui("review") + ":"), toLessons(from), h("p", { className: "cert__sub" }, ui("again_later")));
      }
      if (ok && next) kids.push(primary(ui("to_chapter", { n: next.ch }), () => go(next.id), { id: "ah-again" }));
      if (!ok) kids.push(primary(ui("again"), () => go(now.id, { anew: true }), { id: "ah-again" }));
      if (ok && !next) kids.push(button("btn btn--primary", ui("to_map"), openMap, "academy", { id: "ah-again" }));
      return h("div", { className: "mission__cert", id: "ah-cert" }, kids);
    }

    /* ---------------- the bench under the tunnel ---------------- */
    const NAMES = { square: "s_plate", circle: "s_circle", ellipse: "s_ellipse", airfoil: "s_airfoil", strip: "s_strip", wing: "s_wing", flip: "s_flip", c_wheel: "s_wheel", car: "s_car", racer: "s_racer" };
    const KNOB = { "1.2": { wind: "k_wind", area: "k_area" }, "1.3": { gap: "k_gap" }, "2.1": { visc: "k_visc" }, "2.2": { wind: "k_wind", visc: "k_visc" }, "2.3": { times: "k_times", visc: "k_visc2" }, "2.4": { re: "k_re" }, "3.3": { angle: "k_angle" }, "3.4": { kmh: "k_kmh_wind" }, "3.5": { kmh: "k_kmh" },
      "4.4": { kmh: "k_kmh_wind" }, "4.5": { gap: "k_gap2", side: "k_side" }, "6.5": { kmh: "k_plane" }, "8.1": { thrust: "k_thrust", kmh: "k_plane" }, "9.4": { side: "k_wind_side" }, "9.5": { kmh: "k_kmh", cd: "k_cd" } };
    const KNOBS = { wind: "k_wind", size: "k_size", ms: "k_ms", angle: "k_angle", bend: "k_bend", thick: "k_thick",
      yaw: "k_yaw", at: "k_at", span: "k_span", pull: "k_pull", blow: "k_blow", mass: "k_mass", ld: "k_ld", nose: "k_nose", tail: "k_tail" };       // where a lesson has no name of its own for it
    const minus = (s) => s.replace("-", "−"), mm = (v, d = 1) => num(v * bench.main.ny * host.cellMm, d) + "\u00a0mm";
    const SAY = {
      ms: (v) => num(v, v % 1 ? (v * 10 % 1 ? 2 : 1) : 0) + "\u00a0m/s (" + num(v * 3.6, v < 3 ? 1 : 0) + "\u00a0km/h)", m2: (v) => num(v, 1) + "\u00a0m²", pct: (v) => v + "%", int: (v) => String(v), deg: (v) => minus(v + "°"), size: (v) => mm(v / 100), share: (v) => num(v / 100, 2) + "\u00a0m/s", sizes: (v) => ui("sizes", { x: num(v, 1) }), kmh: (v) => v + "\u00a0km/h",
      visc: (v) => v + "% (" + num(C.nuOf(v) * host.cellMm * 1000 / 0.09, 0) + "\u00a0mm²/s)", wind: (v) => num((0.03 + (v - 20) / 80 * 0.06) / 0.09, 2) + "\u00a0m/s", times: (v) => "× " + num(v / 100, 2),
      turned: (v) => v + "°" + (v % 90 ? "" : " (" + ui("turned")[v / 90] + ")"), behind: (v) => ui("along", { x: v + "%" }), span: (v) => num(C.SPAN[v], 1) + "\u00a0m" + (v === 4 ? " (" + ui("to_walls") + ")" : ""), newton: (v) => num(v, 0) + "\u00a0N",
      propel: (v) => (v ? num(v * 50, 0) + "%" : ui("prop_off")), blow: (v) => put(ui("r_times"), { x: num(v, 1) }) + " (" + num(v * 80, 0) + "\u00a0m/s)", tons: (v) => v + "\u00a0t", side: (v) => v + "\u00a0km/h (" + num(v / 3.6, 0) + "\u00a0m/s)", cd: (v) => "Cd " + num(v, 2),
      nose: (v) => (v ? num(LAB3.NOSES[v] * 10, 1) + "\u00a0m" : ui("none_nose")), tail: (v) => (v ? num(LAB3.TAILS[v] * 10, 1) + "\u00a0m" : ui("none_tail")),
    };
    // the numbers of the lessons: [the number, a word under it]. u: its unit in course.js
    const SMALL = { swing: "of_wind", calm: "of_top", rear: "of_lone", front: "of_lone", down: "of_wing", room: "of_flaps", lifts: "times_top", drags: "times_top", twist: "each_side",
      pushes: "than_front", areas: "than_front", others: "of_leader", van: "of_box", wheels: "of_drag", sideways: "of_along", carry: "weight_is" };
    const UNIT = {
      pct: (v) => pct(v), times: (v) => num(v, 1).replace("-", "−") + "\u00a0×", deg: (v) => num(v, v < 9.95 ? 1 : 0) + "°", hz1: (v) => num(v, 2) + "\u00a0Hz", hz: (v) => num(v, v < 99.5 ? 1 : 0) + "\u00a0Hz",
      load: (v) => [minus(num(Math.round(v / 10) * 10, 0)) + "\u00a0N/m²", "(" + ui("kilos", { x: minus(num(v / 9.81, 0)) }) + ")"], cl: (v) => ["Cl " + minus(num(v, 2)), ""], one: (v) => minus(num(v, 1)),
      room: (v) => (Number.isFinite(v) ? pct(v) : [host.t("dash"), ui("too_slow")]), apart: (v) => (v >= 0.995 ? [ui("all_way"), ""] : [pct(v), ui("of_chord")]),
      int: (v) => num(v, 0), m3s: (v) => num(v, v >= 99.5 ? 0 : 1) + "\u00a0m³/s", kgs: (v) => num(v, v >= 99.5 ? 0 : 1) + "\u00a0kg/s", N: (v) => num(v, v >= 99.5 ? 0 : 1) + "\u00a0N", kW: (v) => num(v, v >= 99.5 ? 0 : 1) + "\u00a0kW", kWh: (v) => num(v, v >= 99.5 ? 0 : 1) + "\u00a0kWh",
      ms1: (v) => { const r = Math.round(v * 10) / 10 || 0; return [minus(sign(r, num(r, 1))) + "\u00a0m/s", ui(r > 0 ? "goes_up" : r < 0 ? "goes_down" : "goes_level")]; }, N10: (v) => big(Math.round(v / 10) * 10) + "\u00a0N", kN: (v) => num(v, 0) + "\u00a0kN", kN1: (v) => num(v, 1) + "\u00a0kN", winds: (v) => put(ui("r_times"), { x: num(v, 2) }),
    };
    function written(key, v, u) { if (Number.isNaN(v)) return [host.t("dash"), ""]; const a = UNIT[u](v); return Array.isArray(a) ? a : [a, SMALL[key] ? ui(SMALL[key]) : ""]; }
    // which way the vortices at the probe turn, and which way the air goes there
    const spins = () => { const s = bench.spot; if (s.solid) return ui("r_inside"); const t = bench.turns(150, 3), most = Math.max(0, ...s.spins.slice(-150).map(Math.abs)); return ui(t < 0 ? "spin_right" : t > 0 ? "spin_left" : most >= 3 ? "spin_both" : "spin_none"); };
    const ways = () => { const s = bench.spot; if (s.solid) return ui("r_inside"); const a = Math.round(C.way(s)); return s.vx < 0 ? ui("way_back") : a === 0 ? ui("way_flat") : ui(a < 0 ? "way_down" : "way_up", { x: Math.abs(a) }); };
    // up or down, and how fast against the wind
    const rises = () => { const s = bench.spot; if (s.solid) return ui("r_inside"); const r = Math.round(s.vy * 100) || 0; return Number.isNaN(s.vy) ? host.t("dash") : (r > 0 ? "▲ " : r < 0 ? "▼ " : "") + Math.abs(r) + "%"; };
    const lead = () => { const r = bench.race, d = r && Math.round(r.lead * 100); return !r || !r.done ? host.t("dash") : d === 0 ? ui("lead_same") : ui(d > 0 ? "lead_less" : "lead_more", { x: Math.abs(d) + "%" }); };
    function renderDesk() {
      const on = now.step > 0, left = [], right = [], x = ui;
      desk.hidden = !on; el("stage").dataset.step = now.step;
      for (const k in L.knobs) {
        const o = L.knobs[k], out = h("output", {}), bar = h("input", { type: "range", id: "knob-" + k, min: o.from, max: o.to, step: o.step, value: bench.v[k], oninput: () => setKnob(k, +bar.value) });
        left.push(h("label", { className: "slider" }, h("span", { className: "slider__top" }, h("span", {}, x((KNOB[now.id] || KNOBS)[k])), out), bar));
        live.knobs.push({ k, o, out, bar });
      }
      if (L.shapes) left.push(h("div", { className: "presets" + (L.shapes.length < 4 ? " presets--" + L.shapes.length : ""), role: "group", "aria-label": x("k_shape") }, L.shapes.map((s) => {
        const pic = s === "strip" ? strip() : s === "c_wheel" ? icon("s-wheel", "shape") : s === "wing" || s === "flip" ? icon("s-airfoil", "shape" + (s === "flip" ? " is-flip" : "")) : icon("s-" + s, "shape");
        return h("button", { type: "button", className: "preset", "aria-pressed": String(bench.v.shape === s), "data-lab": s, onclick: (e) => { setKnob("shape", s); for (const b of e.currentTarget.parentNode.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); } }, pic, h("span", {}, x(NAMES[s])));
      })));
      for (const k in L.toggle) left.push(h("div", { className: "desk__row", role: "group", "aria-label": x("k_" + k) }, L.toggle[k].map((name, v) => button("chip" + (bench.v[k] === v ? " is-on" : ""), x(name), (e) => {
        setKnob(k, v); for (const b of e.currentTarget.parentNode.children) { const me = b === e.currentTarget; b.classList.toggle("is-on", me); b.setAttribute("aria-pressed", String(me)); }
      }, null, { "aria-pressed": String(bench.v[k] === v), "data-set": k + v }))));
      if (L.draw) {
        const pen = (name, ic) => button("chip" + (host.tool === name ? " is-on" : ""), x(name), (e) => { host.setTool(name); for (const b of e.currentTarget.parentNode.querySelectorAll("[aria-pressed]")) { const me = b === e.currentTarget; b.classList.toggle("is-on", me); b.setAttribute("aria-pressed", String(me)); } }, ic, { "aria-pressed": String(host.tool === name) });
        const size = h("output", {}, String(host.brush)), thick = h("input", { type: "range", min: 1, max: 9, step: 1, value: host.brush, oninput: () => { host.brush = +thick.value; size.textContent = thick.value; fill(thick); } });
        left.push(h("div", { className: "desk__row" }, pen("draw", "draw"), pen("erase", "erase"), button("chip", x("wipe"), () => bench.wipe(bench.main), "trash")), h("label", { className: "slider slider--row" }, h("span", {}, x("size")), thick, size));
        queueMicrotask(() => fill(thick));
      }
      if (L.measure) left.push(h("div", { className: "desk__row" }, live.go = button("btn btn--primary", x("measure"), startMeasure, "play", { id: "measure" }), live.clear = button("linkish", x("clear"), () => { bench.points = now.points = []; paintChart(true); }, "trash")));
      if (L.race) left.push(h("div", { className: "desk__row" }, live.race = button("btn btn--primary", x("race"), () => { host.setPaused(false); bench.go(); live.said = 0; paintDesk(); }, "play", { id: "race" })));

      if (L.clay) left.push(h("div", { className: "desk__row" }, button("btn", x("to_clay"), () => { const o = bench.now(); host.workshop(o.shape, L.clay.h, o.pitch || 0); }, "clay", { id: "to-clay" })));

      const tile = (key, label) => { const val = h("b", {}), sub = h("small", {}); live.tiles.push({ key, val, sub }); return h("div", { className: "tile" }, h("span", {}, label), val, sub); };
      const tiles = [];
      if (L.show && L.show.includes("sum")) tiles.push(tile("motion", x("r_motion")), tile("press", x("r_press")), tile("sum", x("r_sum")));
      else if (L.show) tiles.push(tile(L.show[0], x("r_" + L.show[0])));
      if (L.race) tiles.push(tile("lead", x("r_lead")));
      if (L.most) tiles.push(tile("most", x("r_most_" + L.most)), tile("least", x("r_least_" + L.most)));
      if (L.comb) tiles.push(tile("half", x("r_half")));
      if (L.live) for (const [key, , , away] of L.live(bench)) if (!(away && now.step === 3)) tiles.push(tile("live:" + key, x("r_" + key)));
      if (now.id === "2.3") tiles.push(tile("re1", x("r_re1")), tile("re2", x("r_re2")));
      if (L.tags) tiles.push(tile("ratio", x(now.id === "3.6" ? "r_ratio_box" : now.id === "3.3" ? "r_ratio_turn" : "r_ratio")));
      if (L.best) tiles.push(tile("best", x("r_record")));
      if (tiles.length) right.push(h("div", { className: "tiles" }, tiles));
      if (L.probe && L.probe.lock !== "xy") right.push(h("p", { className: "desk__tip" + (bench.deep ? " is-always" : "") }, x(bench.deep ? "probe_deep" : "probe_keys")));
      if (L.split) right.push(live.split = h("div", { className: "split" }, h("p", { className: "tile__lbl" }, x("r_split")), h("div", { className: "split__bar", "aria-hidden": "true" }, h("i", { className: "is-a" }), h("i", { className: "is-b" })),
        h("p", { className: "split__key" }, h("span", { className: "is-a" }, x("r_pressure") + " ", h("b", {})), h("span", { className: "is-b" }, x("r_friction") + " ", h("b", {})))));
      if (L.chart) right.push(live.chart = h("div", { className: "chart" }));
      const settle = h("div", { className: "settle" }, h("span", {}, x("settle")), h("i", {}, live.settle = h("b", {})));
      live.settleBox = !L.measure && !L.gate && (bench.deep ? L.note || L.probe : L.tags || L.split || L.comb || now.id === "1.3" || now.id > "4" && !L.carry && now.id !== "4.4") ? settle : null;
      desk.replaceChildren(...[left.length && h("div", { className: "desk__in" }, left), right.length && h("div", { className: "desk__out" }, right, live.settleBox)].filter(Boolean));
      desk.classList.toggle("is-single", !left.length || !right.length);
      live.said = 0; paintDesk(); paintChart(true);
    }
    const strip = () => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), r = document.createElementNS("http://www.w3.org/2000/svg", "rect"); s.setAttribute("viewBox", "0 0 40 24"); s.setAttribute("class", "shape"); s.setAttribute("aria-hidden", "true"); for (const [k, v] of [["x", 3], ["y", 10.6], ["width", 34], ["height", 2.8], ["rx", 0.6]]) r.setAttribute(k, v); s.append(r); return s; };
    const fill = (bar) => host.fillTrack(bar, (bar.value - bar.min) / (bar.max - bar.min), -1);
    function paintDesk() {
      if (!L) return;
      for (const { k, o, out, bar } of live.knobs) { out.textContent = SAY[o.say](bench.v[k]); bar.disabled = !!bench.job; bar.setAttribute("aria-valuetext", out.textContent); fill(bar); }
      const s = bench.spot, g = bench.gauge(), q = L.wind ? WATT * L.wind * L.wind : 0, ready = bench.ready(), dash = host.t("dash");
      const values = L.live ? Object.fromEntries(L.live(bench).map(([key, v, unit]) => ["live:" + key, written(key, v, unit)])) : {};
      if (L.race) { values.lead = [lead(), ""]; const r = bench.race, on = !!r && !r.done; live.race.disabled = !ready || on; live.race.lastChild.textContent = ui(!ready ? "race_wait" : on ? "racing" : "race"); }
      if (s) {
        const out = s.solid;
        values.v = out ? [dash, ui("r_inside")] : [put(ui("r_times"), { x: num(s.v, 2) }), L.wind ? "(" + host.speedText(s.v * L.wind) + ")" : ""];
        values.p = out ? [dash, ui("r_inside")] : [sign(s.p, pct(s.p)), "(" + sign(s.p * q, num(s.p * q, 0).replace("-", "−")) + "\u00a0Pa)"];
        values.motion = out ? [dash, ui("r_inside")] : [pct(s.v * s.v), "(" + host.speedText(s.v * L.wind) + ")"];
        values.press = out ? [dash, ""] : [sign(s.p, pct(s.p)), "(" + sign(s.p * q, num(s.p * q, 0).replace("-", "−")) + "\u00a0Pa)"];
        values.sum = out ? [dash, ""] : [pct(s.sum), ""];
        values.rise = [rises(), out || Number.isNaN(s.vy) || !L.wind ? "" : "(" + num(Math.abs(s.vy) * L.wind, 1) + "\u00a0m/s)"];
        if (L.most && !out && s.n > 8 && now.step > 0 && (bench.deep ? bench.sure() : bench.main.lab.k > 120)) { now.most = Math.max(now.most ?? -9, s[L.most]); now.least = Math.min(now.least ?? 9, s[L.most]); }
        for (const k of L.most ? ["most", "least"] : []) values[k] = now[k] === undefined || L.most === "p" && (k === "most" ? now[k] < 0 : now[k] > 0) ? [dash, ""] : L.most === "v" ? [put(ui("r_times"), { x: num(now[k], 2) }), "(" + host.speedText(now[k] * L.wind) + ")"] : [sign(now[k], pct(now[k])), "(" + sign(now[k], num(now[k] * q, 0).replace("-", "−")) + "\u00a0Pa)"];
        if (L.show[0] === "spin") values.spin = [spins(), ""];
        if (L.show[0] === "way") values.way = [ways(), ""];
        if (L.comb) values.half = [num((s.y - L.comb.y) * bench.main.ny * host.cellMm, 1) + "\u00a0mm", ""];
      }
      if (now.id === "2.3") { const [a, b] = L.re(bench.v); values.re1 = [num(a, 0), ""]; values.re2 = [num(b, 0), ""]; }
      if (L.tags) {
        const r = bench.ratio(), kind = now.id === "3.1" ? 0 : now.id === "3.3" ? 1 : 2;
        // half way to a settled flow the number is already a fair guess, and says that it is one
        const part = Math.min(...bench.sims.map((S) => S.lab.k)) / bench.need, sure = bench.sims.every((S) => S.lab.n >= 40), write = () => (kind === 1 ? num(r, 1) + " ×" : pct(r));
        live.soft = part < 0.45 ? dash : ready ? write() : sure && r > 0 ? "≈ " + write() : live.soft || dash;
        values.ratio = [r > 0 ? live.soft : dash, ui("r_of")[kind]];
      }
      if (L.best) values.best = [saved.best[now.id] ? (now.id === "6.4" ? "L/D " + num(saved.best[now.id], 1) : pct(saved.best[now.id])) : dash, ""];
      for (const { key, val, sub } of live.tiles) { const [a, b] = values[key] || [dash, ""]; val.textContent = a; sub.textContent = b; val.classList.toggle("is-words", a.length > 9); if (key === "sum") val.parentNode.dataset.ok = String(!!s && !s.solid && Math.abs(s.sum - 1) <= 0.1); }
      if (live.split) {
        const share = ready && g.whole > 0 ? clamp(g.rub / g.whole, 0, 1) : NaN, [a, b] = live.split.querySelectorAll(".split__bar i"), [x, y] = live.split.querySelectorAll(".split__key b");
        a.style.flexGrow = Number.isNaN(share) ? 1 : 1 - share; b.style.flexGrow = Number.isNaN(share) ? 1 : share; live.split.classList.toggle("is-wait", Number.isNaN(share));
        x.textContent = Number.isNaN(share) ? dash : pct(1 - share); y.textContent = Number.isNaN(share) ? dash : pct(share);
      }
      if (live.settleBox) { const p = bench.deep ? bench.part() : Math.min(...bench.sims.map((S) => S.lab.k / bench.need)); live.settleBox.classList.toggle("is-off", p >= 1); live.settle.style.width = pct(Math.min(1, p)); }
      if (live.go) { const j = bench.job; live.go.disabled = !!j; live.go.lastChild.textContent = ui(j ? "measuring" : "measure") + (j ? " " + pct(j.done / j.steps) : ""); live.go.style.setProperty("--p", j ? pct(j.done / j.steps) : "0%"); live.clear.hidden = !bench.points.length || !!j; }
    }

    /* ---- the chart: one series, points that were measured, and the law through them ---- */
    function startMeasure() { if (bench.job) return; host.setPaused(false); bench.measure(L.measure); live.said = 0; paintDesk(); }
    let drawn = "";
    // along and up the chart: its name, how a value is written in full, and short at the axis
    const AXIS = {
      re: ["ch_re", (v) => "Re " + v], kmh: ["ch_kmh", (v) => SAY.kmh(v)], ms: ["ch_ms", (v) => num(v, 2) + "\u00a0m/s", (v) => num(v, v % 1 ? 1 : 0)], deg: ["ch_deg", (v) => minus(v + "°")],
      swing: ["ch_swing", (v) => pct(v)], newton: ["ch_newton", (v) => num(v, 0) + "\u00a0N", (v) => num(v, 0)], hz: ["ch_hz", (v) => num(v, 0) + "\u00a0Hz", (v) => num(v, 0)], cl: ["ch_cl", (v) => "Cl " + minus(num(v, 2)), (v) => minus(num(v, 1))], ld: ["ch_ld", (v) => "L/D " + num(v, 1), (v) => num(v, 1)],
      span: ["ch_span", (v) => num(v, 1) + "\u00a0m" + (v === 4 ? " (" + ui("to_walls") + ")" : ""), (v) => num(v, 1)],
    };
    function paintChart(force) {
      const mark = bench.points.length + JSON.stringify(bench.points);
      if (!live.chart || (!force && drawn === mark)) return;
      drawn = mark;
      const pts = bench.points, o = L.chart;
      const W = 340, H = 172, l = 44, r = 12, t = 10, b = 36, [xName, xSay, xShort] = AXIS[o.x], [yName, ySay, yShort] = AXIS[o.y];
      if (!pts.length) { live.chart.replaceChildren(h("p", { className: "chart__empty" }, ui(bench.deep ? "points_hint" : "measure_hint"))); return; }
      const nice = (v) => { const e = Math.pow(10, Math.floor(Math.log10(v))); return [1, 2, 2.5, 5, 10].find((q) => q * e >= v - 1e-9) * e; };
      const most = Math.max(...pts.map((p) => p[1])), X0 = o.min || 0, X1 = o.max, Y0 = o.low || 0, Y1 = o.high || Math.max(o.least || 0, nice(Math.max(most, 1e-3) * 1.05));
      const sx = (x) => l + (x - X0) / (X1 - X0) * (W - l - r), sy = (y) => H - b - clamp((y - Y0) / (Y1 - Y0), 0, 1) * (H - t - b), N = "http://www.w3.org/2000/svg";
      const s = (tagName, a, ...kids) => { const n = document.createElementNS(N, tagName); for (const q in a) n.setAttribute(q, a[q]); n.append(...kids); return n; };
      const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": ui(yName) + ", " + ui(xName) });
      for (const y of Y0 < 0 ? [Y0, 0, Y1 / 2, Y1] : [0, Y1 / 2, Y1]) svg.append(s("line", { x1: l, x2: W - r, y1: sy(y), y2: sy(y), class: "ch-grid" + (Y0 < 0 && y === 0 ? " is-zero" : "") }), s("text", { x: l - 6, y: sy(y) + 4, class: "ch-t", "text-anchor": "end" }, (yShort || ySay)(y)));
      for (const x of o.ticks) svg.append(s("text", { x: sx(x), y: H - b + 16, class: "ch-t", "text-anchor": "middle" }, xShort ? xShort(x) : minus(String(x))));
      svg.append(s("text", { x: (l + W - r) / 2, y: H - 4, class: "ch-t ch-t--name", "text-anchor": "middle" }, ui(xName)));
      // the law through the points: a line, a line through zero, or the square of the speed; without a law the points are only joined
      const sum = (f) => pts.reduce((a, p) => a + f(p), 0), n = pts.length;
      let law = null;
      if (n > 1 && o.law === "square") { const k = sum((p) => p[1] * p[0] * p[0]) / sum((p) => p[0] ** 4); law = (x) => k * x * x; }
      else if (n > 1 && o.law && Y0 === 0) { const k = sum((p) => p[1] * p[0]) / sum((p) => p[0] ** 2); law = (x) => k * x; }
      else if (n > 1 && o.law) { const mx = sum((p) => p[0]) / n, my = sum((p) => p[1]) / n, k = sum((p) => (p[0] - mx) * (p[1] - my)) / sum((p) => (p[0] - mx) ** 2); law = (x) => my + k * (x - mx); }
      if (law) { let d = ""; for (let q = 0; q <= 40; q++) { const x = X0 + (X1 - X0) * q / 40, y = law(x); if (y > Y1 || y < Y0) continue; d += (d ? "L" : "M") + sx(x).toFixed(1) + " " + sy(y).toFixed(1); } svg.append(s("path", { d, class: "ch-law" })); }
      else if (n > 1 && o.y === "ld") svg.append(s("path", { d: pts.map(([x, y], k) => (k ? "L" : "M") + sx(x).toFixed(1) + " " + sy(y).toFixed(1)).join(""), class: "ch-law" }));
      if (o.y === "swing") for (const [y, key] of [[L.calm, "calm"], [L.swings, "swings"]]) svg.append(s("line", { x1: l, x2: W - r, y1: sy(y), y2: sy(y), class: "ch-mark" }), s("text", { x: W - r, y: key === "calm" ? sy(y) + 12 : sy(y) - 5, class: "ch-t", "text-anchor": "end" }, (key === "calm" ? "≤ " : "≥ ") + pct(y) + ": " + ui(key)));
      for (const [x, y] of pts) {
        const text = xSay(x) + ": " + ySay(y), dot = s("g", { class: "ch-dot", tabindex: 0, role: "img", "aria-label": text }, s("title", {}, text), s("circle", { cx: sx(x), cy: sy(y), r: 14, class: "ch-hit" }), s("circle", { cx: sx(x), cy: sy(y), r: 5 }));
        const tip = s("text", { x: clamp(sx(x), l + 48, W - r - 48), y: sy(y) > t + 26 ? sy(y) - 12 : sy(y) + 22, class: "ch-tip", "text-anchor": "middle" }, text); dot.append(tip); svg.append(dot);
      }
      live.chart.replaceChildren(h("p", { className: "chart__y" }, ui(yName)), svg,
        h("details", { className: "more" }, h("summary", {}, ui("table") + " (" + n + ")"), h("table", {}, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, ui(xName)), h("th", { scope: "col" }, ui(yName)))), h("tbody", {}, pts.map(([x, y]) => h("tr", {}, h("td", {}, o.x === "ms" ? num(x, 2) : minus(String(x))), h("td", {}, o.y === "swing" ? pct(y) : minus(num(y, o.y === "cl" ? 2 : o.y === "ld" ? 1 : 0)))))))));
    }

    /* ---------------- on top of the tunnel ---------------- */
    function paintSigns() {
      const two = bench.sims.length > 1 && now.kind !== "task", list = !two ? [] : now.id === "2.3" ? ["tag_big", "tag_small"] : now.id === "3.3" ? ["tag_edge", "tag_turn"] : now.id === "3.6" ? ["tag_box", "tag_cover"] : L && L.signs || ["tag_plate", "tag_yours"];
      signs.forEach((s, k) => { s.hidden = !list[k] || !L; s.textContent = list[k] ? ui(list[k]) : ""; });
    }
    // the two forces of a wing as the arrows show them: the last mean that had enough samples, so that they do not blink when a new one starts
    function pulled(S) { const g = S.lab; if (!S.bbox || g.k < 40) return g.arrows = null; if (g.n >= 40) g.arrows = [g.lift, g.whole]; return g.arrows; }
    // drawn on the tunnel itself, in its own colours; k: which tunnel of the two
    function over(k, c) {
      const { ctx, w, h: H, dpr, pal } = c, px = (x) => x * w, py = (y) => (1 - y) * H;
      if (!L || (now.step === 0 && !L.gate)) return;
      const mine = k === bench.sims.length - 1;
      ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
      if (L.gate) {                                           // the window, and the air that passes it in one second
        const x0 = 0.12, half = bench.v.area / 3 * 0.36, long = bench.v.wind / 15 * 0.8;
        ctx.fillStyle = pal.move; ctx.globalAlpha = 0.2; ctx.fillRect(px(x0), py(0.5 + half), px(long), 2 * half * H);
        ctx.globalAlpha = 1; ctx.strokeStyle = pal.move; ctx.lineWidth = 1.5 * dpr; ctx.setLineDash([6 * dpr, 5 * dpr]); ctx.strokeRect(px(x0), py(0.5 + half), px(long), 2 * half * H); ctx.setLineDash([]);
        ctx.lineCap = "butt"; ctx.lineWidth = 7 * dpr; ctx.strokeStyle = pal.body[0]; ctx.beginPath(); ctx.moveTo(px(x0), 0); ctx.lineTo(px(x0), py(0.5 + half)); ctx.moveTo(px(x0), py(0.5 - half)); ctx.lineTo(px(x0), H); ctx.stroke();
        const text = num(bench.v.wind * bench.v.area, 1) + " m³: " + ui("block"); ctx.font = "600 " + 13 * dpr + "px " + host.font; ctx.textBaseline = "middle"; ctx.lineWidth = 4 * dpr; ctx.strokeStyle = pal.halo; ctx.fillStyle = pal.ring; ctx.strokeText(text, px(x0) + 12 * dpr, py(0.5)); ctx.fillText(text, px(x0) + 12 * dpr, py(0.5));
      }
      if (L.comb) {                                           // arrows of the wind above the plate
        const S = bench.main, x = L.comb.x, unit = w * 0.13;
        ctx.strokeStyle = ctx.fillStyle = pal.move; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.moveTo(px(x), py(L.comb.y)); ctx.lineTo(px(x), py(0.8)); ctx.stroke(); ctx.beginPath();
        for (let q = 0; q <= 16; q++) { const y = L.comb.y + 0.004 + q * 0.018, r = LAB.probe(S, x, y), at = px(x) + Math.max(0, r.solid ? 0 : r.vx) * unit; ctx.moveTo(px(x), py(y)); ctx.lineTo(at, py(y)); }
        ctx.stroke(); ctx.beginPath();
        for (let q = 0; q <= 60; q++) { const y = L.comb.y + 0.002 + q * 0.0049, r = LAB.probe(S, x, y), at = px(x) + Math.max(0, r.solid ? 0 : r.vx) * unit; if (q) ctx.lineTo(at, py(y)); else ctx.moveTo(at, py(y)); }
        ctx.lineWidth = 2.5 * dpr; ctx.strokeStyle = pal.ring; ctx.stroke();
      }
      if (now.id === "3.6" && mine) {                         // the box stays visible under the cover
        const [x, y, a, b] = [0.66 * H, 0.5 * H, 0.16 * H, 0.26 * H];
        ctx.strokeStyle = pal.edge; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.5 * dpr; ctx.setLineDash([5 * dpr, 4 * dpr]); ctx.strokeRect(x - a / 2, y - b / 2, a, b); ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
      if (L.tags && now.step > 0 && bench.ready()) {          // the drag of each, on one scale for both
        const pulls = bench.sims.map((S, q) => bench.pull(q)), most = Math.max(...pulls), S = bench.sims[k], bb = S.bbox;
        if (bb && most > 0) { const len = pulls[k] / most * w * 0.2; if (len > 5 * dpr) host.arrow((bb.maxx + 1.5) / S.nx * w + 4 * dpr, py(0.5), len, 0, pal.drag); }
      }
      if (L.pull && now.step > 0 && bench.sims.every((S) => pulled(S))) {       // lift, and drag too, on one scale
        const S = bench.sims[k], bb = S.bbox, wide = (v) => v / S.nx * w, edge = (S, lift) => (lift > 0 ? S.ny - S.bbox.maxy : S.bbox.miny) / S.ny * H - 22 * dpr;
        const unit = Math.min(...bench.sims.map((S) => { const [l] = pulled(S); return Math.min(H * (bench.sims.length > 1 ? 0.5 : 0.2), edge(S, l) / Math.max(0.05, Math.abs(l))); }));
        const [lift, pull] = pulled(S).map((v) => v * unit), x = wide((bb.minx + bb.maxx) / 2 + 0.5), y = (v) => (1 - v / S.ny) * H;
        if (Math.abs(lift) > 6 * dpr) host.arrow(x, y(lift > 0 ? bb.maxy + 2 : bb.miny - 1), 0, -lift, pal.lift);
        if (L.pull === "both" && pull > 6 * dpr) host.arrow(wide(bb.maxx + 2.5), y((bb.miny + bb.maxy) / 2 + 0.5), pull, 0, pal.drag);
      }
      if (L.leaves && mine && now.step > 0 && bench.ready() && bench.main.lab.apart < 0.995) {       // where the air turns back
        const S = bench.main, q = S.lab.apart, [x0, y0] = LAB.topOf(S.lab.wing, q), x = x0 * H, y = (1 - y0) * H;
        ctx.strokeStyle = pal.halo; ctx.lineWidth = 6 * dpr; ctx.beginPath(); ctx.moveTo(x, y - 3 * dpr); ctx.lineTo(x, y - 30 * dpr); ctx.stroke(); ctx.strokeStyle = pal.drag; ctx.lineWidth = 2.5 * dpr; ctx.stroke();
        ctx.fillStyle = pal.drag; ctx.beginPath(); ctx.arc(x, y - 3 * dpr, 4 * dpr, 0, 2 * Math.PI); ctx.fill(); label(c, ui("leaves"), x, y - 40 * dpr);
      }
      if (L.race && mine && now.step > 0 && bench.race) {     // the two puffs and the line they run to
        const X = bench.race.xe * H; ctx.strokeStyle = pal.ring; ctx.globalAlpha = 0.75; ctx.lineWidth = 1.5 * dpr; ctx.setLineDash([5 * dpr, 5 * dpr]); ctx.beginPath(); ctx.moveTo(X, H * 0.12); ctx.lineTo(X, H * 0.88); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; label(c, ui("finish_line"), X, H * 0.07);
        for (const p of bench.race.puffs) { ctx.beginPath(); for (const [a, e] of p.dots) { ctx.moveTo(a * H + 3.4 * dpr, (1 - e) * H); ctx.arc(a * H, (1 - e) * H, 3.4 * dpr, 0, 2 * Math.PI); } ctx.strokeStyle = pal.halo; ctx.lineWidth = 3 * dpr; ctx.stroke(); ctx.fillStyle = p.side > 0 ? pal.lift : pal.drag; ctx.fill(); }
      }
      if (L.show && L.show[0] === "way" && bench.spot && !bench.spot.solid && mine && now.step > 0) {
        const s = bench.spot, v = Math.hypot(s.vx, s.vy), len = 46 * dpr * Math.min(1.5, v); if (len > 12 * dpr) host.arrow(px(s.x), py(s.y), s.vx / v * len, -s.vy / v * len, pal.move);
      }
      if (bench.spot && mine && now.step > 0) {
        const x = px(bench.spot.x), y = py(bench.spot.y), r = 11 * dpr;
        ctx.globalAlpha = 1; ctx.strokeStyle = pal.halo; ctx.lineWidth = 5 * dpr; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.stroke();
        ctx.strokeStyle = pal.ring; ctx.lineWidth = 2.25 * dpr; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.stroke(); ctx.fillStyle = pal.ring; ctx.beginPath(); ctx.arc(x, y, 2.5 * dpr, 0, 2 * Math.PI); ctx.fill();
      }
      ctx.restore();
      if (L.draw && mine && now.step > 0) host.drawBrush();
    }
    function label({ ctx, w, dpr, pal }, text, x, y) {
      ctx.save(); ctx.font = "600 " + 12 * dpr + "px " + host.font; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 4 * dpr; ctx.strokeStyle = pal.halo; ctx.fillStyle = pal.ring;
      const half = ctx.measureText(text).width / 2 + 6 * dpr, at = clamp(x, half, w - half); ctx.strokeText(text, at, y); ctx.fillText(text, at, y); ctx.restore();
    }
    function paintTag() {                                     // the number beside the probe
      const s = bench.spot, on = !!L && !!s && now.step > 0;
      tag.hidden = !on;
      if (!on) return;
      const p = L.show.includes("p") && !L.show.includes("v");
      tag.textContent = s.solid ? ui("r_inside") : Number.isNaN(s.v) ? host.t("dash") : L.show[0] === "rise" ? rises() : L.show[0] === "spin" ? spins() : L.show[0] === "way" ? ways() : p ? sign(s.p, pct(s.p)) : L.show.includes("sum") ? put(ui("r_times"), { x: num(s.v, 2) }) + ", " + pct(s.sum) : put(ui("r_times"), { x: num(s.v, 2) });
      const [x, y] = bench.deep ? host.three.onPage(s.at) : host.onScreen(s.x, s.y), w = tag.parentNode.clientWidth, half = tag.offsetWidth / 2 + 6;
      tag.style.left = clamp(x, half, w - half) + "px"; tag.style.top = y + (y > 52 ? -19 : 19) + "px"; tag.classList.toggle("is-under", y <= 52);
    }

    // the probe of the 3D tunnel is a button over the picture, and so are the names of the arrows: both go where the camera puts them
    function paintDeep() {
      const three = host.three, on = free() && !host.busy();
      ring.hidden = !on;
      if (on) { const [x, y] = three.onPage(bench.spot.at); ring.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; const said = ui("probe") + ": " + tag.textContent; if (ring.getAttribute("aria-label") !== said) ring.setAttribute("aria-label", said); }
      const list = bench.loud ? three.tips.filter((a) => a[4]) : [], w = tips.clientWidth || tips.parentNode.clientWidth, H = tips.parentNode.clientHeight;
      tips.hidden = !list.length;
      while (tips.children.length < list.length) tips.append(h("span", {}));
      [...tips.children].forEach((n, k) => {
        const a = list[k]; n.hidden = !a; if (!a) return;
        const text = ui(a[4]); if (n.textContent !== text) n.textContent = text;
        const half = n.offsetWidth / 2, x = a[0] + a[2] * (half + 8), y = a[1] + a[3] * 16;
        n.style.transform = `translate(${clamp(x, half + 4, w - half - 4).toFixed(1)}px, ${clamp(y, 14, H - 14).toFixed(1)}px) translate(-50%, -50%)`;
      });
    }

    /* ---- the probe under the finger ---- */
    let hand = null;
    const free = () => !!L && !!bench.spot && now.step > 0 && L.probe.lock !== "xy";
    function moveDeep(p) { bench.look([clamp(p[0], 0.03, 1.96), clamp(p[1], 0.015, 0.98), clamp(p[2], 0.03, 0.97)]); now.spot = bench.spot.at; live.said = 0; }
    let held = null;                                          // the ring in the hand: where it was taken and where it stood
    ring.addEventListener("pointerdown", (e) => { if (e.button || !free()) return; e.preventDefault(); ring.focus({ preventScroll: true }); const b = ring.getBoundingClientRect(); held = { id: e.pointerId, dx: b.left + b.width / 2 - e.clientX, dy: b.top + b.height / 2 - e.clientY }; try { ring.setPointerCapture(e.pointerId); } catch { /**/ } });
    ring.addEventListener("pointermove", (e) => { if (!held || e.pointerId !== held.id || !free()) return; const p = host.three.onSlice(e.clientX + held.dx, e.clientY + held.dy); if (p) moveDeep(p); });
    for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) ring.addEventListener(k, () => { held = null; });
    // one step of an arrow key: along the edge of the slice that runs most nearly that way on the screen
    function stepDeep([dx, dy], d) {
      const at = bench.spot.at, from = host.three.onPage(at), flat = { side: 2, top: 1, front: 0 }[bench.now().cut];
      const go = [0, 1, 2].filter((a) => a !== flat).map((a) => { const to = host.three.onPage(at.map((v, i) => v + (i === a ? 0.02 : 0))); return [a, (to[0] - from[0]) * dx - (to[1] - from[1]) * dy]; }).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      moveDeep(at.map((v, i) => (i === go[0] ? v + Math.sign(go[1]) * d : v)));
    }
    function move(x, y) {
      const s = bench.spot, up = L.probe.lock === "x";
      bench.look(up ? s.x : clamp(x, 0.02, 0.97), clamp(y, up ? L.comb.y + 0.004 : 0.03, 0.97)); now.spot = [bench.spot.x, bench.spot.y]; live.said = 0;
    }
    // true: this press belongs to the lesson
    function down(ev) {
      if (now.kind === "task") return false;
      if (L && L.draw && now.step > 0) return "draw";
      if (!free()) return true;
      const p = host.place(ev), touch = ev.pointerType !== "mouse";
      hand = { id: ev.pointerId, touch, from: p, spot: [bench.spot.x, bench.spot.y], far: false };
      try { ev.target.setPointerCapture(ev.pointerId); } catch { /**/ }
      if (!touch) move(p.x, p.y);
      return true;
    }
    function drag(ev) {
      if (!hand || ev.pointerId !== hand.id) return;
      const p = host.place(ev);
      if (!hand.touch) { move(p.x, p.y); return; }
      // a finger covers what it points at, so it moves the probe from a distance
      const dx = p.x - hand.from.x, dy = p.y - hand.from.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.015) hand.far = true;
      if (hand.far) move(hand.spot[0] + dx, hand.spot[1] + dy);
    }
    function up(ev) {
      if (!hand || ev.pointerId !== hand.id) return;
      if (hand.touch && !hand.far && ev.type === "pointerup") move(hand.from.x, hand.from.y);      // a tap puts it there
      hand = null;
    }
    function key(k, fast) {
      const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] }[k];
      if (!way || !free()) return false;
      if (bench.deep) { if (document.activeElement === el("view3d")) return false; stepDeep(way, fast ? 0.04 : 0.008); return true; }       // on the picture itself they turn the camera
      const d = fast ? 0.04 : 0.008; move(bench.spot.x + way[0] * d / 2, bench.spot.y + way[1] * d);
      return true;
    }

    /* ---------------- the tasks from before the course ---------------- */
    const shorts = makeShorts();
    function openTask() { shorts.start(C.OLD[now.id]); }
    function task() {
      const n = C.OLD[now.id], t = host.t, next = after(now.id), same = next && next.ch === now.ch, guide = C.CHAPTERS.find((c) => c.n === now.ch).guide;
      const hold = h("i", { className: "goal__hold", id: "ah-hold" }), val = h("b", { id: "ah-now" }), row = h("span", { className: "goal__now", id: "ah-now-row", hidden: now.passed }, ui("now") + " ", val);
      const goal = h("div", { className: "goal" + (now.passed ? " is-met" : ""), id: "ah-goal" }, icon(now.passed ? "i-check" : "i-quiz", "ic goal__ic"), h("div", { className: "goal__body" }, h("span", { className: "goal__txt" }, t("l" + n + "_goal")), row), hold);
      live.goal = goal; live.hold = hold; live.now = val; live.row = row;
      return [title(t("l" + n + "_title")), !now.passed && h("p", { className: "mission__brief" }, t("l" + n + "_brief")), goal,
        h("div", { id: "ah-done", "aria-live": "polite" }, now.passed && [h("p", { className: "mission__lesson", html: t("l" + n + "_lesson") }), primary(same ? ui("next_task") : ui(next ? "next" : "finish"), () => { if (same) go(next.id); else { now.over = true; render(); lookAt("ah-title"); } }, { id: "ah-next" })]),
        guide && h("button", { type: "button", className: "linkish lesson__skip", id: "ah-guide", onclick: () => host.chapter(ui("chapter", { n: now.ch }) + ": " + words().chapters[now.ch].name, t("ch" + guide + "_guide")) }, icon("i-info"), t("ac_guide"))];
    }
    // what is left of the 18 levels of the old Academy; the numbers are theirs (see OLD in course.js)
    function makeShorts() {
      const t = host.t, { relCd, relCl } = host;
      let held = 0, said = 0, lv = null;
      const lift = (cl) => (cl > 0.3 ? "▲ " : cl < -0.3 ? "▼ " : "≈ ") + num(Math.abs(cl), 1), drag2 = (cd) => t("ro_drag").toLowerCase() + ": " + host.dragWord(cd);
      const SHORT = {
        // strong downforce with the drag under a cap (an angle of -13 to -16, both grids)
        11: { setup: { shape: "airfoil", speed: 70, visc: 30, aoa: 0 }, check() { const cl = relCl(), cd = relCd(); return { met: cl <= -9.6 && cd <= 4.9, now: lift(cl) + " · " + drag2(cd) }; } },
      };
      return {
        start(n) { lv = SHORT[n]; held = 0; host.setup(lv.setup); },
        tick(dt) {
          if (now.passed || now.over || host.busy()) return;
          const r = lv.check(), time = performance.now();
          if (time - said > 120) { said = time; live.row.hidden = !r.now; live.now.textContent = r.now; }
          held = r.met ? held + dt : 0;
          live.goal.classList.toggle("is-near", r.met); live.hold.style.transform = "scaleX(" + Math.min(1, held / 1100).toFixed(3) + ")";
          if (held < 1100) return;
          now.passed = true; finish(now.id); render(); announce(ui("a_done"));
          card.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        },
      };
    }

    /* ---------------- the map ---------------- */
    function openMap() {
      const box = el("course-body"), n = count();
      const row = (r) => {
        const done = !!saved.done[r.id], name = r.kind === "test" ? ui("test_row") : r.kind === "lesson" ? words().lessons[r.id].title : host.t("l" + C.OLD[r.id] + "_title"), best = r.kind === "test" && saved.tests[r.ch] !== undefined && ui("best_score", { n: saved.tests[r.ch], t: C.TESTS[r.ch].length });
        return h("li", {}, h("button", { type: "button", className: "map__row" + (done ? " is-done" : "") + (r.id === now.id ? " is-now" : ""), disabled: r.off, "aria-current": r.id === now.id ? "true" : null, "data-go": r.id, onclick: () => { el("modal-course").close(); go(r.id); } },
          h("i", {}, done ? icon("i-check") : r.kind === "test" ? icon("i-quiz") : r.id), h("span", {}, name, best && h("small", {}, best)), h("span", { className: "sr-only" }, (done ? ", " + ui("done") : "") + (r.id === now.id ? ", " + ui("here") : ""))));
      };
      box.replaceChildren(...[h("p", {}, ui("map_sub")), h("div", { className: "map__all" }, h("b", {}, ui("count", { n, t: able.length })), h("span", { className: "meter", "aria-hidden": "true" }, h("i", { className: "map__bar" }))),
        due().length > 0 && dueButton("map-due", () => { el("modal-course").close(); again(); }),
        ...C.CHAPTERS.flatMap((c) => { const list = ROW.filter((r) => r.ch === c.n); return [c.n === 10 && h("p", { className: "map__soon" }, ui("soon")), h("section", { className: "map__ch" }, h("h3", {}, h("span", {}, c.n + ". " + words().chapters[c.n].name), h("small", {}, c.full ? list.filter((r) => saved.done[r.id]).length + "/" + list.length : ui("only_tasks"))), list.every((r) => r.off) && h("p", {}, ui("no3d")), h("ol", {}, list.map(row)))]; })].filter(Boolean));
      box.querySelector(".map__bar").style.width = pct(n / able.length);
      el("course-title").textContent = ui("map");
      host.openDialog("modal-course"); box.scrollTop = 0;
      const here = box.querySelector(".is-now"); if (here) { box.scrollTop = here.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - here.offsetHeight) / 2; here.focus({ preventScroll: true }); }       // only the list moves, not the window around it
    }

    /* ---------------- the clock ---------------- */
    const wait = (f) => (bench.ready() ? f() : ui("settle"));
    const pair2 = (a, b, f) => ui("two_now", { a: ui(a[0]), x: bench.notes[a[1]] ? f(bench.notes[a[1]]) : "?", b: ui(b[0]), y: bench.notes[b[1]] ? f(bench.notes[b[1]]) : "?" });
    const NOW = {
      rise: rises, two_wheels: () => pair2(["t_stand", "c_wheel0"], ["t_roll", "c_wheel1"], (o) => minus(num(o.lift, 2))), two_cars: () => pair2(["s_car", "car1"], ["s_racer", "racer1"], (o) => pct(o.wheels)), van: () => (bench.notes["0:0"] ? nowLive("van") : ui("first_box")),
      spin: spins, way: ways, lead: () => { const r = bench.race; return !r ? ui("race") : r.done ? lead() : ui("racing"); }, wing: () => wait(() => "Cl " + minus(num(bench.gauge().lift, 1)) + ", L/D " + minus(num(bench.gauge().lift / bench.gauge().whole, 1))), need: () => SAY.kmh(bench.v.kmh) + ", Cl " + num(C.needs(bench.v.kmh), 2),
      v: () => (bench.spot.solid ? ui("r_inside") : put(ui("r_times"), { x: num(bench.spot.v, 2) })), p: () => (bench.spot.solid ? ui("r_inside") : pct(bench.spot.p)), sum: () => (bench.spot.solid ? ui("r_inside") : pct(bench.spot.sum)),
      both: () => (bench.spot.solid ? ui("r_inside") : put(ui("r_times"), { x: num(bench.spot.v, 2) }) + ", " + ui("r_sum").toLowerCase() + " " + pct(bench.spot.sum)), half: () => bench.v.visc + "%, " + put(ui("r_times"), { x: num(bench.spot.v, 2) }),
      re: () => "Re " + num(bench.re(), 0), res: () => "Re " + num(L.re(bench.v)[1], 0) + " / " + L.re(bench.v)[0], points: () => ui("r_points") + ": " + bench.points.length,
      ratio: () => (bench.ready() && bench.ratio() > 0 ? pct(bench.ratio()) : ui("settle")), times: () => (bench.ready() && bench.ratio() > 0 ? num(bench.ratio(), 1) + " ×" : ui("settle")), rub: () => (bench.ready() && bench.gauge().whole > 0 ? pct(bench.gauge().rub / bench.gauge().whole) : ui("settle")),
    };
    // a number that stands on the bench as well
    function nowLive(key) { const x = L.live(bench).find((q) => q[0] === key); return Number.isNaN(x[1]) ? ui("settle") : written(key, x[1], x[2])[0]; }
    // the best result so far; it counts once it has held as long as a condition
    function record(dt) {
      if (!L.best || host.drawing || !bench.ready() || L.draw && bench.drawn(bench.main) <= 20) { now.better = 0; return; }
      const up = L.best === "up", r = up ? L.record(bench) : bench.ratio(), was = saved.best[now.id];
      const better = up ? r > (was || 0) + 0.002 : r > 0.05 && r < (was || 9) - 0.002;
      now.better = better ? (now.better || 0) + dt : 0;
      if (now.better > HOLD_MS) { saved.best[now.id] = r; save(); now.better = 0; }
    }
    function watch(dt, time) {
      const due = time - (live.said || 0) > 130;
      if (due) { live.said = time; paintDesk(); paintChart(); }
      record(dt);
      if (now.step !== 3) return;
      for (const p of live.parts) {
        if (now.parts[p.k]) continue;
        const part = L.parts[p.k], met = !bench.job && !host.drawing && part.see(bench);
        if (due) { p.row.hidden = false; p.val.textContent = bench.deep && L.probe && bench.part() < 1 ? ui("settle") : NOW[part.now] ? NOW[part.now]() : nowLive(part.now); }
        now.hold[p.k] = met ? (now.hold[p.k] || 0) + dt : 0;
        p.box.classList.toggle("is-near", met); p.bar.style.transform = "scaleX(" + Math.min(1, now.hold[p.k] / HOLD_MS).toFixed(3) + ")";
        if (now.hold[p.k] < HOLD_MS) continue;
        now.parts[p.k] = true; remember(p.k); partDone(p.k);
        return;                                               // the card has just been made anew
      }
    }
    // one picture of a lesson. run: how long the flat tunnels may hurry ahead while the flow settles, in milliseconds; the 3D tunnel has drawn itself already
    function frame(dt, time, run = 13) {
      if (bench.deep) {
        if (bench.points.length) now.points = bench.points;
        now.notes = bench.notes;
        paintTag(); paintDeep();
      } else paintFlat(run);
      if (L && now.step > 0 && !host.paused && !host.busy()) watch(dt, time); else if (L && time - (live.said || 0) > 130) { live.said = time; paintDesk(); }
    }
    function paintFlat(run) {
      let n = 0;
      if (!host.paused && !host.held) {
        n = Math.max(1, Math.round(host.steps * bench.pace * bench.rows / host.rows));
        for (const S of bench.sims) if (S.dirty) { bench.guard(S); S.rebuildBarrierMeta(); }
        bench.step(n);
        if (bench.rush > 0 || bench.job || bench.swift) { const end = performance.now() + run, was = n; while (performance.now() < end && (bench.rush > 0 || bench.job || bench.swift)) { bench.step(10); if (bench.swift) n += 10; } n = Math.min(n, 6 * was); }
        if (bench.points.length) now.points = bench.points;
      }
      host.paint(bench.sims, n, over);
      paintTag();
    }

    return {
      get full() { return !!now && now.kind !== "task"; }, get at() { return now; }, get lesson() { return L; }, get progress() { return saved; }, get bench() { return bench; }, go, step, frame, down, drag, up, key, openMap,
      enter() { go(saved.at, { focus: false }); }, leave() { if (now && now.kind !== "task") closeLab(); el("stage").dataset.lesson = ""; delete el("stage").dataset.step; desk.hidden = true; }, render() { if (now) render(); },
      tick: (dt) => { if (now && now.kind === "task") shorts.tick(dt); }, again, due,
      // Restart on the toolbar
      // after "delete the local data": nothing is remembered, and the course begins anew
      forget() { Object.assign(saved, { done: {}, tests: {}, best: {}, again: {}, at: able[0].id }); seen.clear(); if (now) { now = null; if (host.open()) go(saved.at, { focus: false, quiet: true }); } },
      restart() { bench.restart(); }, wind: () => (L && L.wind) || 0, drawn() { if (bench.deep) return; bench.guard(bench.main); bench.touched(bench.main); },
    };
  }

  window.WindTunnelAcademy = { create };
})();
