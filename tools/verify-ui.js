/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Opens the page in a real, hidden Chrome and uses it like a visitor:
     node tools/verify-ui.js            (Chrome elsewhere: set CHROME to its path)
     node tools/verify-ui.js life tasks (only these parts)
   Up to four browsers at once. layout: many widths in both languages, without WebGPU. gestures: the 3D tab
   with mouse, touch and keyboard. life: the 3D tab from start to stop. expert: real units and typing by hand.
   course1, course2, course4, course5, course6: every lesson of the Academy, on a computer and on a phone (1: up to 2.3,
   2: up to chapter 3, then a chapter each). course7 to course11: the same with the lessons in the 3D tunnel, with
   their probe, their tests and the way to the workshop and back; the phone plays them on the coarsest grid. course12: the
   projects, the exam and the diploma. start: the first card of the Academy, the real exam, clearing the progress. course0: the other tests, the questions that come back, map, saved progress. tasks: the questions in the 3D tunnel. clay: building own shapes, the list, links.
   draw: boxes and other bodies, drawings pulled out or turned around, files. own: names, the road or the air, drawings
   from three sides, lines of smoke, the same flow in ordinary air. rims: single edges made round. models: files with
   3D models, from the button to the browser's memory. scale: real sizes and speeds, and what turns. No packages needed, Node 22 or newer. */
"use strict";
const { spawn } = require("child_process"), fs = require("fs"), http = require("http"), os = require("os"), path = require("path");
const ROOT = path.join(__dirname, ".."), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json" };

let failed = 0;
function check(name, ok, note) { if (!ok) failed++; console.log((ok ? "PASS  " : "FAIL  ") + name + (ok || note === undefined ? "" : "\n      " + JSON.stringify(note))); }

const server = http.createServer((q, r) => {
  const file = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
  fs.readFile(file.startsWith(ROOT) ? file : "", (e, body) => { r.writeHead(e ? 404 : 200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }); r.end(e ? "" : body); });
});

// A hidden browser with its own empty profile, driven over the DevTools protocol.
async function browser(job) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "wt-ui-"));
  const proc = spawn(CHROME, ["--headless=new", "--no-first-run", "--hide-scrollbars", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore" });
  try {
    let port = 0, tab = null;
    for (let i = 0; i < 100 && !tab; i++) {
      await sleep(150);
      try {
        port = port || +fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
        tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page");
      } catch { /* still starting */ }
    }
    if (!tab) throw new Error("the browser did not start");
    const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map(), errors = [];
    let id = 0;
    await new Promise((r) => { ws.onopen = r; });
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id) { waiting.get(d.id)(d); waiting.delete(d.id); }
      else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    };
    const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const before = (source) => send("Page.addScriptToEvaluateOnNewDocument", { source });
    const run = async (js) => {
      const { result } = await send("Runtime.evaluate", { expression: `(async () => { ${js} })()`, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || "script failed");
      return result.result.value;
    };
    const size = async (width, height, mobile) => {
      await send("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 });
      await send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    };
    const open = async (lang, hash = "") => {
      await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/index.html?lang=${lang}${hash}` });
      for (let i = 0; i < 80; i++) { await sleep(100); if (await run("return document.readyState === 'complete' && !!window.__wt").catch(() => false)) return; }
      throw new Error("the page did not open");
    };
    const enter3d = () => run(`document.getElementById("mode-3d").click();
      for (let i = 0; i < 250 && !__wt.three && document.getElementById("msg3-back").hidden; i++) await new Promise((r) => setTimeout(r, 100));
      return !!__wt.three;`);
    const academy = () => run(`document.getElementById("mode-academy").click(); for (let i = 0; i < 100 && !__wt.course; i++) await new Promise((r) => setTimeout(r, 60)); return !!__wt.course;`);
    await send("Runtime.enable"); await send("Page.enable");
    await before(`try { localStorage.setItem("gt.tunnel.seen", "1"); localStorage.setItem("gt.tunnel.privacyAck", "1"); } catch {}`);
    await job({ send, before, run, size, open, enter3d, academy, errors });
  } finally {
    proc.kill(); await sleep(500);
    for (let k = 0; k < 8 && fs.existsSync(profile); k++) { try { fs.rmSync(profile, { recursive: true, force: true }); } catch { await sleep(400); } }       // the browser lets go of its files a moment later
  }
}

const SIZES = [[320, 640], [351, 700], [360, 740], [375, 812], [412, 915], [430, 932], [481, 900], [600, 960], [641, 960], [768, 1024], [900, 1000], [901, 900], [960, 900], [1024, 768], [1080, 800], [1280, 800], [1920, 1080],
  [568, 320], [640, 360], [667, 375], [740, 360], [812, 375], [844, 390], [891, 412], [915, 412], [932, 430], [960, 480]];
const LAYOUT = `
  const W = document.documentElement.clientWidth, R = (e) => e.getBoundingClientRect(), seen = (e) => e.offsetParent && getComputedStyle(e).visibility !== "hidden", all = (s) => [...document.querySelectorAll(s)].filter(seen);
  const out = all("header *, main *").filter((e) => !e.closest("svg") && (R(e).right > W + 1 || R(e).left < -1)).map((e) => e.id || e.className);
  const cut = all(".tab, .seg__btn, .preset, .slider__top").filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim());
  const tabs = R(document.querySelector(".tabs")), brand = document.querySelector(".brand"), edge = Math.max(0, ...[...brand.querySelectorAll("*")].filter(seen).map((e) => R(e).right));
  const clash = tabs.top < R(brand).bottom - 4 && edge > tabs.left + 0.5, wide = R(document.querySelector(".tabs").lastElementChild).right > tabs.right + 0.5;
  return out.length || cut.length || clash || wide || document.documentElement.scrollWidth > W ? { out: out.slice(0, 3), cut, clash, wide } : null;`;

const layout = (lang) => async ({ before, run, size, open, enter3d, academy, errors }) => {
  await before(`Object.defineProperty(Navigator.prototype, "gpu", { get() { return undefined; }, configurable: true })`);
  {
    await size(375, 812, true); await open(lang);
    check(`${lang}: without WebGPU the 3D tab does not start`, !(await enter3d()));
    const bad = [];
    for (const [w, h] of SIZES) { await size(w, h, w < 1000); await sleep(90); const r = await run(LAYOUT); if (r) bad.push([w, h, r]); }
    check(`${lang}: nothing sticks out or overlaps at ${SIZES.length} screen sizes`, !bad.length, bad);
    const r = await run(`const shown = !document.getElementById("msg3").hidden, off = document.getElementById("controls-3d").inert; document.getElementById("msg3-back").click(); await new Promise((r) => setTimeout(r, 500));
      return [shown, off, __wt.mode, document.getElementById("view").hidden, document.getElementById("msg3").hidden, +document.getElementById("ro-re").textContent > 0].join()`);
    // every other screen in the same widths: the sandbox and the 3D controls with the fields of expert mode, the quiz, the academy
    const worse = [], look = async (what) => { for (const [w, h] of SIZES) { await size(w, h, w < 1000); await sleep(60); const r = await run(LAYOUT); if (r) worse.push([what, w, h, r]); } };
    await run(`document.querySelector("#controls [data-expert]").click()`); await look("sandbox, expert");
    await run(`document.getElementById("mode-3d").click()`); await sleep(200); await look("3D, expert");
    await run(`document.querySelector("#controls [data-expert]").click(); document.getElementById("mode-quiz").click()`); await look("quiz");
    check(`${lang}: the course loads`, await academy());
    // the steps of lessons with the most on the card and on the bench, a test, the exam
    for (const [id, step] of [["1.1", 0], ["1.5", 3], ["2.1", 1], ["2.2", 3], ["2.3", 3], ["2.4", 3], ["3.2", 3], ["3.5", 4], ["3.6", 3], ["3.T", 0], ["4.2", 3], ["4.5", 3], ["5.2", 3], ["5.3", 3], ["5.5", 3], ["6.1", 3], ["6.4", 3], ["10.1", 3], ["11.1", 3], ["11.2", 3], ["11.4", 3], ["12.E", 0]]) {
      await run(`const c = __wt.course; c.go("${id}"); const o = c.lesson && c.lesson.chart; c.bench.points = o ? [[o.ticks.at(-2), 0.01], [o.ticks.at(-1), 0.7]] : []; if (${step}) { c.at.pick = 0; for (let k = 1; k <= ${step}; k++) c.step(k); } else if (c.at.kind === "test") document.querySelector(".q-opt").click(); else if (c.at.kind === "exam") document.getElementById("ah-next").click(); return 1`); await look("academy " + id);
    }
    const asks = await run(`const c = __wt.course, W = WindTunnelLessons[document.documentElement.lang], from = (id) => { const [n, k] = id.split("."); return (n === "E" ? W.exam[k] : W.tests[n][k]).from; }, bad = []; for (let k = 0; k < 30; k++) { c.go("12.E", { anew: true }); document.getElementById("ah-next").click(); const ids = c.at.set.map((x) => x.id); if (new Set(ids).size !== 20 || ids.some((id) => WindTunnelCourse.lesson(from(id)).d3)) bad.push(ids); } return bad.length`);
    check(`${lang}: without WebGPU the exam asks only about lessons that open here`, asks === 0, asks);
    // the first card with both questions before the progress is cleared, the exam that waits for the lessons, and the diploma of somebody without the 3D tunnel
    await run(`const c = __wt.course; c.progress.done["4.5"] = 1; c.progress.at = "4.5"; localStorage.setItem("gt.tunnel.course", JSON.stringify(c.progress))`); await open(lang); await academy(); await look("academy, the first card");
    for (const k of [1, 2]) { await run(`document.querySelector("${k === 1 ? ".wipe__ask" : ".wipe__yes"}").click()`); await look("academy, clearing, question " + k); }
    await run(`document.getElementById("ah-real").click(); __wt.course.go("1.3"); for (let k = 1; k < 4; k++) __wt.course.step(k)`); await look("a lesson that cannot be skipped"); await run(`__wt.course.go("12.E")`); await look("the exam that waits");
    const flat = await run(`const g = (x) => document.getElementById(x), c = __wt.course, C = WindTunnelCourse, out = [], left = () => +/\\d+/.exec(g("ah-lacks").textContent)[0]; out.push(left()); for (const l of C.LESSONS) if (!l.d3) c.progress.done[l.id] = 1; c.go("1.1"); c.openMap(); for (const r of document.querySelectorAll(".map__row:not(:disabled)")) if (/T$/.test(r.dataset.go)) c.progress.done[r.dataset.go] = 1; g("modal-course").close(); c.go("12.E"); out.push(!!g("ah-lacks")); g("ah-next").click();
      for (let q = 0; q < 20; q++) { const it = c.at.set[q], [n, k] = it.id.split("."), key = n === "E" ? C.EXAM.keys[k] : C.TESTS[n][k]; document.querySelectorAll(".q-opt")[it.mix.indexOf(key)].click(); g("ah-next").click(); } const say = WindTunnelLessons[document.documentElement.lang].ui, draw = WindTunnelDiploma.draw; let got; WindTunnelDiploma.draw = (cv, name, x) => { got = x; draw(cv, name, x); }; g("ah-diploma").click(); WindTunnelDiploma.draw = draw; out.push(c.progress.top.flat, got.real.replace(/\\u00a0/g, " ") === say.dip_real_flat, /^44\\D+44$/.test(got.done[1])); g("modal-diploma").close(); g("ah-again").click(); return out.join()`);
    check(`${lang}: without WebGPU the real exam waits for what can be done here, and its diploma says so`, flat === "42,false,true,true,true", flat);
    await run(`const c = __wt.course; c.progress.again["1.0"] = { d: 0, g: 1 }; c.go("1.2"); c.openMap(); return 1`); await look("map, with a question to repeat"); await run(`document.getElementById("modal-course").close()`);
    await run(`document.getElementById("mode-sandbox").click()`); await look("sandbox");
    check(`${lang}: expert mode, quiz, academy and sandbox fit too`, !worse.length, worse);
    const q = await run(`const id = (x) => document.getElementById(x), nap = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; id("mode-quiz").click(); document.querySelector('[data-deck="3d"]').click(); await nap(300);
      out.push(!id("msg3").hidden, id("quiz").inert); id("msg3-back").click(); await nap(300);
      out.push(id("msg3").hidden, id("quiz").inert, __wt.mode, __wt.space, __wt.quiz.phase, !id("view").hidden); id("mode-academy").click(); await nap(200); id("ah-map").click(); out.push(document.querySelectorAll(".map__row:disabled").length, document.querySelectorAll(".map__row").length); id("modal-course").close(); id("mode-sandbox").click(); return out.join()`);
    check(`${lang}: without WebGPU the 3D questions lead back to the flat ones and the lessons in the 3D tunnel are closed`, q === "true,true,true,false,quiz,2d,question,true,24,68", q);
    check(`${lang}: the message explains it and leads back to a working 2D tunnel`, r === "true,true,sandbox,false,true,true", r);
  }
  // the language switch has to work after leaving any quiz question
  const langs = await run(`const click = (id) => document.getElementById(id).click(), seen = new Set();
    for (let i = 0; i < 16; i++) { click("mode-quiz"); await new Promise((r) => setTimeout(r, 40)); click("mode-sandbox"); click("btn-lang"); seen.add(document.documentElement.lang + document.querySelector("#mode-sandbox span").textContent); }
    return [...seen].sort().join()`);
  check(`${lang}: the language changes after leaving a quiz question`, langs === "enSandbox,plPiaskownica" && !errors.length, [langs, errors]);
};

async function gestures({ send, run, size, open, enter3d, errors }) {
  const cam = () => run("const { yaw, pitch, zoom, to } = __wt.three.debug.cam; return { yaw, pitch, zoom, to: to && [...to] }");
  const mouse = (type, x, y, o = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1, ...o });
  const touch = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const key = async (k) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code: k }); };
  const drag = async (o) => { await mouse("mousePressed", 400, 300, o); for (let i = 1; i <= 6; i++) await mouse("mouseMoved", 400 + i * 15, 300 + i * 5, o); await mouse("mouseReleased", 490, 330, o); await sleep(150); };
  await size(1280, 860, false); await open("pl");
  if (!(await enter3d())) { check("3D starts (this check needs a browser with WebGPU)", false, await run("return document.getElementById('msg3').innerText")); return; }
  const home = await cam();
  await drag(); let c = await cam();
  check("mouse: dragging turns the view", c.yaw !== home.yaw && c.pitch !== home.pitch && !c.to, c);
  await drag({ button: "right", buttons: 2 }); c = await cam(); check("mouse: the right button moves the picture", !!c.to, c);
  await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 400, y: 300, deltaX: 0, deltaY: -300 }); await sleep(250); c = await cam();
  check("mouse: the wheel zooms and the page stays", c.zoom > 1.1 && (await run("return scrollY")) === 0, c);
  for (const n of [1, 2]) { await mouse("mousePressed", 400, 300, { clickCount: n }); await mouse("mouseReleased", 400, 300, { clickCount: n }); }
  await sleep(500); c = await cam(); check("mouse: a double click brings the view back", JSON.stringify(c) === JSON.stringify(home), c);
  await run("document.getElementById('view3d').focus()"); await key("ArrowRight"); await key("+"); await sleep(200); c = await cam();
  check("keys: arrows turn, plus zooms", c.yaw !== home.yaw && c.zoom > 1, c);
  await key("0"); await sleep(500); check("keys: zero brings the view back", JSON.stringify(await cam()) === JSON.stringify(home));
  const pick = async (s) => { await run(`document.querySelector("[data-shape3=${s}]").click()`); await sleep(150); return cam(); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const above = await pick("geese"); check("the geese are shown from above", above.pitch > 35 && !!above.to, above);
  await run("document.getElementById('view3d').focus()"); await key("ArrowRight"); await sleep(150); const moved = await cam();
  check("picking the geese again keeps the visitor's view, zero goes back above them", !same(moved, above) && same(await pick("geese"), moved) && (await run("document.getElementById('view3d').focus()"), await key("0"), await sleep(300), same(await cam(), above)));
  check("another shape brings the usual view back", same(await pick("car"), home), await cam());
  await run("document.getElementById('view3d').focus()"); await key("ArrowRight"); await sleep(150); const kept = await cam();
  check("between the other shapes the visitor's view stays", !same(kept, home) && same(await pick("racer"), kept)); await pick("car");
  await run("document.getElementById('view3d').focus()"); await key("0"); await sleep(300);
  await size(375, 812, true); await sleep(300);
  await touch("touchStart", [[150, 320]]); for (let i = 1; i <= 6; i++) await touch("touchMove", [[150 + i * 12, 320 + i * 4]]); await touch("touchEnd", []); await sleep(150); c = await cam();
  check("touch: one finger turns", c.yaw !== home.yaw && c.zoom === 1, c);
  await touch("touchStart", [[150, 340], [210, 340]]); for (let i = 1; i <= 6; i++) await touch("touchMove", [[150 - i * 6, 340], [210 + i * 6, 340]]); await touch("touchEnd", []); await sleep(150); const z = await cam();
  check("touch: two fingers zoom without turning", z.zoom > 1.5 && z.yaw === c.yaw, z);
  check("touch: the page does not scroll under the picture", (await run("return scrollY")) === 0);
  await touch("touchStart", [[180, 750]]); for (let i = 1; i <= 8; i++) await touch("touchMove", [[180, 750 - i * 30]]); await touch("touchEnd", []); await sleep(400);
  check("touch: below the picture the page scrolls", (await run("return scrollY")) > 50);
  check("gestures: no errors on the page", !errors.length, errors);
}

// Own shapes of clay: with a mouse, by keyboard, with fingers, in the browser's memory and in a link.
// Checks that count in millimetres and m/s look at the tunnel as a small model; the real sizes have a part of their own, scale.
const SMALL = 'try { if (!localStorage.getItem("gt.tunnel.scale")) { localStorage.setItem("gt.tunnel.scale", "model"); localStorage.setItem("gt.tunnel.wind", "ms"); } } catch {}';
async function clay({ before, send, run, size, open, enter3d, errors }) {
  await before(SMALL);
  const mouse = (type, [x, y], o = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1, ...o });
  const touch = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const key = async (k, modifiers = 0) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code: k, modifiers }); await sleep(60); };
  const drag = async (a, b, o) => { await mouse("mousePressed", a, o); for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", [a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8], o); await sleep(12); } await mouse("mouseReleased", b, { ...o, buttons: 0 }); await sleep(120); };
  const click = (id) => run(`document.getElementById("${id}").click(); await new Promise((r) => setTimeout(r, 60))`);
  // a place of the shape, in its own measure, as a place on the screen; and the middle of a knob
  const at = (q) => run(`const r = document.getElementById("view3d").getBoundingClientRect(), s = __wt.three.debug.toScreen(${JSON.stringify(q)}); return [r.x + s[0], r.y + s[1]]`);
  const knob = (id) => run(`const r = document.querySelector('[data-knob="${id}"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`);
  const now = () => run(`const s = __wt.three.shop, c = __wt.three.debug.cam, id = (x) => document.getElementById(x); return { on: s.on, sel: s.sel, parts: s.lump ? s.lump.parts.map((p) => ({ at: [...p.at], size: [...p.size], pair: p.pair })) : [], knobs: id("knobs").hidden ? 0 : document.querySelectorAll(".knob:not([hidden])").length,
    undo: !id("clay-undo").disabled, redo: !id("clay-redo").disabled, saved: (JSON.parse(localStorage.getItem("gt.tunnel.clay")) || { list: [] }).list, tiles: document.querySelectorAll("#mine3 [data-shape3]").length, shape: __wt.three.debug.ctl.shape, note: id("clay-note").hidden ? "" : id("clay-note").textContent, cam: [c.yaw, c.pitch, c.zoom], bad: __wt.three.debug.stats.complaint, hash: location.hash }`);
  const near = (a, b, tol = 1e-4) => Math.abs(a - b) <= tol, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const like = (a, b) => a.length === b.length && a.every((q, i) => q.pair === b[i].pair && [0, 1, 2].every((k) => near(q.at[k], b[i].at[k]) && near(q.size[k], b[i].size[k])));       // undo goes through the text of the shape, exact to 0.005 mm
  await size(1280, 860, false); await open("pl");
  if (!(await enter3d())) { check("3D starts (this check needs a browser with WebGPU)", false); return; }

  // ---- a new lump, with the mouse
  await click("clay-new"); await sleep(600); let a = await now(), b;
  check("clay: a new lump, the bar and a tip", a.on && a.parts.length === 1 && a.sel === 0 && a.knobs >= 6 && !a.undo && (await run(`return !document.getElementById("claybar").hidden && !document.getElementById("clay-tip").classList.contains("is-hidden") && document.getElementById("clay-pick").hidden`)), a);
  await key("Escape"); let p = await at([0, 0, 0.09]); await mouse("mousePressed", p); await mouse("mouseReleased", p); await sleep(200); b = await now();
  check("clay: a click chooses the part and shows its knobs, nothing to undo yet", b.sel === 0 && b.knobs >= 6 && !b.undo && same(b.parts, a.parts), b);
  p = await at([-0.08, 0.03, 0.07]); await drag(p, [p[0] - 70, p[1] - 40]); b = await now();
  check("clay: dragging moves the part in its plane, not the camera", b.parts[0].at[0] < -0.02 && b.parts[0].at[1] > 0.01 && b.parts[0].at[2] === 0 && same(b.cam, a.cam) && b.undo && b.saved.length === 1, b);
  a = b; p = await knob("x+"); await drag(p, [p[0] + 90, p[1]]); b = await now();
  check("clay: a knob stretches one side, the other stays", b.parts[0].size[0] > a.parts[0].size[0] + 0.02 && near(b.parts[0].at[0] - b.parts[0].size[0], a.parts[0].at[0] - a.parts[0].size[0]) && near(b.parts[0].size[1], a.parts[0].size[1]), [a.parts, b.parts]);
  const cells = () => run(`await new Promise((r) => setTimeout(r, 250)); return __wt.three.debug.body.area`), empty = await cells();
  a = b; p = await run(`const r = document.getElementById("clay-add").getBoundingClientRect(); return [r.x + 9, r.y + 9]`); await mouse("mousePressed", p); await mouse("mouseReleased", p); await sleep(80);
  const armed = await run(`return __wt.three.shop.adding && document.getElementById("clay-add").getAttribute("aria-pressed") === "true" && !document.getElementById("clay-tip").classList.contains("is-hidden")`);
  const inWay = await run(`const r = document.querySelector('[data-knob="c"]').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).id`); check("clay: the knobs step aside when a ball is to be added", inWay === "view3d", inWay);
  const c0 = a.parts[0]; p = await at([c0.at[0], c0.at[1] + c0.size[1] * 0.8, c0.size[2] * 0.6]); await drag(p, [p[0], p[1] - 60]); b = await now();
  check("clay: Add, then one press on the clay grows a ball and carries it", armed && b.parts.length === 2 && b.sel === 1 && b.parts[1].at[1] > c0.at[1] + c0.size[1] * 0.8 && !(await run("return __wt.three.shop.adding")), b);
  check("clay: the air sees the new part", (await cells()) > empty * 1.02);
  a = b; await click("clay-mirror"); b = await now(); check("clay: the mirror goes off and on", a.parts[1].pair && !b.parts[1].pair && (await click("clay-mirror"), (await now()).parts[1].pair), b);
  // beside the clay
  p = await run(`const r = document.getElementById("view3d").getBoundingClientRect(); return [r.x + 40, r.bottom - 60]`); await drag(p, [p[0] + 60, p[1] - 20]); a = await now();
  check("clay: beside it the finger turns the camera", a.cam[0] !== b.cam[0] && same(a.parts, (await now()).parts) && a.sel === 1, a);
  await mouse("mousePressed", p); await mouse("mouseReleased", p); await sleep(80); b = await now(); check("clay: a click beside it lets the part go", b.sel === -1 && !b.knobs, b);
  p = await at([0, 0, 0]); await drag(p, [p[0] + 30, p[1] + 10], { button: "right", buttons: 2 }); a = await now(); check("clay: the right button moves the picture, not the clay", same(a.parts, b.parts) && a.sel === -1);

  // ---- a part so big that its skin cannot follow the finger
  await run("__wt.three.debug.mold.limit = 0"); p = await at([b.parts[0].at[0], b.parts[0].at[1], b.parts[0].size[2]]); await mouse("mousePressed", p); for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", [p[0] + 3 * i, p[1] - 2 * i]); await sleep(30); }
  const draft = await run("const m = __wt.three.debug.mold; return m.skin === m.draft && m.draft.h > 1.5 * m.fine.h && m.mesh.n === m.draft.used"); await mouse("mouseReleased", [p[0] + 24, p[1] - 16], { buttons: 0 }); await sleep(250);
  const exact = await run(`const m = __wt.three.debug.mold, K = WindTunnelClay, T = WindTunnel3D, s = T.SHAPES[__wt.three.debug.ctl.shape], f = K.skin(m.fine.h); f.update(T.compile(s, true), !!s.floor); m.limit = 20; return m.skin === m.fine && !m.left && !m.rough && m.mesh.n === m.fine.used && f.used === m.fine.used`);
  check("clay: a slow part is drawn coarser while it moves, and exactly when it is let go", draft && exact, [draft, exact]);
  await key("Escape"); b = await now();

  // ---- keyboard and sliders
  await run(`document.getElementById("view3d").focus()`); await key("."); a = await now(); const focus = await run("return document.activeElement.dataset.knob");
  await key("ArrowRight"); await key("ArrowRight"); await key("ArrowUp"); b = await now();
  check("keys: a full stop chooses, arrows move by a millimetre", a.sel === 0 && focus === "c" && near(b.parts[0].at[0], a.parts[0].at[0] + 0.02) && near(b.parts[0].at[1], a.parts[0].at[1] + 0.01), [a.parts[0], b.parts[0], focus]);
  await sleep(500); await key("z", 2); a = await now(); check("keys: a series of arrows is one step back", near(a.parts[0].at[0], b.parts[0].at[0] - 0.02) && a.redo, a.parts[0]);
  await key("Z", 10); check("keys: Ctrl Shift Z and Ctrl Y do it again", like((await now()).parts, b.parts) && (await key("z", 2), await key("y", 2), like((await now()).parts, b.parts)));
  await run(`document.querySelector('[data-knob="y+"]').focus()`); a = await now(); await key("ArrowUp"); b = await now(); check("keys: a knob is a slider", near(b.parts[0].size[1], a.parts[0].size[1] + 0.005) && (await run(`return +document.querySelector('[data-knob="y+"]').getAttribute("aria-valuenow")`)) > 1);
  await run(`const s = document.getElementById("in3-wid"); s.value = 30; s.dispatchEvent(new Event("input"))`); a = await now();
  check("sliders: the width in millimetres", near(a.parts[0].size[2], 0.15) && (await run(`return document.getElementById("out3-wid").textContent`)).startsWith("30"), a.parts[0]);
  const typed = await run(`document.querySelector("#controls-3d [data-expert]").click(); const f = document.getElementById("ty-in3-len"); f.focus(); f.value = "33,3"; f.dispatchEvent(new Event("change")); f.blur(); const v = __wt.three.shop.lump.parts[0].size[0]; document.querySelector("#controls-3d [data-expert]").click(); return [v, f.value]`);
  check("expert mode: the length typed in", near(typed[0], 0.1665, 1e-3) && typed[1] === "33,3", typed);
  await sleep(450); await run(`document.getElementById("view3d").focus()`); await key("n"); a = await now(); await key("Delete"); b = await now();
  check("keys: N grows a ball, Delete takes it away", a.parts.length === 3 && a.sel === 2 && b.parts.length === 2 && b.sel === -1, [a.parts.length, b.parts.length]);
  await key("."); await key("Escape"); a = await now(); await key("Escape"); await sleep(500); b = await now();
  check("keys: Escape lets go, once more and the shape is ready", a.sel === -1 && a.on && !b.on && b.tiles === 1 && !b.knobs, [a, b]);
  check("the drag of the own shape shows up", await run(`for (let i = 0; i < 80; i++) { if (/[a-z]/.test(document.getElementById("ro-drag-word").textContent)) return true; await new Promise((r) => setTimeout(r, 100)); } return false`));

  // ---- the list, the memory, links
  await click("clay-edit"); let steps = 0; while ((await now()).undo && steps < 60) { await key("z", 2); steps++; } await click("clay-done"); await sleep(300); a = await now();
  check("opened again it is the same shape, with a history of its own", a.tiles === 1 && steps === 0 && same(a.saved, b.saved), steps);
  await run(`document.querySelector("[data-shape3=car]").click()`); await click("clay-edit"); await sleep(300); a = await now(); await click("clay-done"); await sleep(300); b = await now();
  check("a ready-made shape opened and left as it was makes no copy", a.shape === "my2" && a.parts.length === 10 && b.tiles === 1 && b.shape === "car" && b.saved.length === 1, [a.shape, b]);
  await click("clay-edit"); await sleep(500); p = await at([-0.2, 0.1, 0.1]); await drag(p, [p[0] - 20, p[1] - 30]); a = await now(); await run(`document.getElementById("mode-quiz").click()`); await sleep(300); await run(`document.getElementById("mode-3d").click()`); await sleep(400); b = await now();
  check("leaving the tab keeps the work and closes the workshop", a.on && a.undo && !b.on && b.tiles === 2 && b.shape === "my2" && !(await run(`return document.getElementById("stage").hasAttribute("data-build")`)), [a.undo, b]);
  await open("pl"); await enter3d(); a = await now(); check("after a new start of the page the shapes are there", a.tiles === 2 && same(a.saved, b.saved) && (await run(`return document.querySelectorAll("#mine3 .shape--clay ellipse, #mine3 .shape--clay rect").length`)) > 8, a);
  await run(`document.querySelectorAll("#mine3 [data-shape3]")[1].click(); Object.defineProperty(navigator, "clipboard", { value: { writeText: (x) => { window.__copied = x; return Promise.resolve(); } }, configurable: true })`); await click("clay-share"); await sleep(100);
  const link = await run("return window.__copied"); check("the link holds the shape after the # sign", /#3d=[\w-]{60,}&s=[\d.]+,[\d.]+$/.test(link) && link.includes("#3d=" + a.saved[1].code + "&"), link);
  await run(`location.hash = ${JSON.stringify(link.split("#")[1])}`); await sleep(400); b = await now(); check("a link to a shape that is already here makes no second one", b.tiles === 2 && b.shape === "my2" && !b.hash, b);
  // someone else opens it: a browser that has never been here
  await run("localStorage.clear()"); const { result: first } = await send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.removeItem("gt.tunnel.seen"); } catch {}` });
  await send("Page.navigate", { url: "about:blank" }); await sleep(200); await send("Page.navigate", { url: link });
  const came = await run(`for (let i = 0; i < 250 && !(window.__wt && __wt.three && document.querySelector("#mine3 [data-shape3]")); i++) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 500)); return [__wt.mode, document.getElementById("modal-help").open, document.querySelectorAll("#mine3 [data-shape3]").length, location.hash].join()`).catch(String); a = await now();
  await send("Page.removeScriptToEvaluateOnNewDocument", first);
  check("a link opens the 3D tab with the shape, without the first-visit window", came === "3d,false,1," && a.saved[0].code === /#3d=([\w-]+)/.exec(link)[1] && a.note.length > 20, [came, a.note]);
  await run(`location.hash = "3d=AQABrokenbrokenbrokenbroken"`); await sleep(300); a = await now(); check("a damaged link says so", a.tiles === 1 && /uszkodzony/.test(a.note) && !a.hash, a);
  await run(`const one = JSON.parse(localStorage.getItem("gt.tunnel.clay")); one.list.push({ id: 7, code: one.list[0].code }); localStorage.setItem("gt.tunnel.clay", JSON.stringify(one)); window.dispatchEvent(new StorageEvent("storage", { key: "gt.tunnel.clay" }))`); check("a shape made in another tab of the browser shows up", (await now()).tiles === 2);
  await run(`for (let i = 0; i < 14; i++) { __wt.three.shop.make(); __wt.three.shop.lump.parts[0].at[0] = i * 0.001; const k = document.querySelector('[data-knob="c"]'); __wt.three.shop.key("."); k.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" })); __wt.three.shop.stop(); }`); await sleep(400); a = await now();
  check("twelve own shapes, then a word that the list is full", a.tiles === 12 && a.saved.length === 12 && /12/.test(a.note), [a.tiles, a.note]);
  await run(`document.querySelector("#mine3 [data-shape3]").click()`); await click("clay-drop"); a = await now(); await click("clay-drop"); await sleep(200); b = await now();
  check("deleting asks once more, then the car comes back", a.tiles === 12 && b.tiles === 11 && b.shape === "car" && b.saved.length === 11, [a.tiles, b.tiles, b.shape]);
  check("in the academy there is no clay", await run(`document.getElementById("mode-academy").click(); for (let i = 0; i < 100 && !__wt.course; i++) await new Promise((r) => setTimeout(r, 60)); __wt.course.go("7.1"); await new Promise((r) => setTimeout(r, 400)); const seen = !!document.getElementById("clay-new").offsetParent, deep = __wt.space; document.getElementById("mode-3d").click(); await new Promise((r) => setTimeout(r, 200)); return !seen && deep === "3d" && !!document.getElementById("clay-new").offsetParent`));

  // ---- fingers, and the workshop at every width
  await size(375, 812, true); await run("scrollTo(0, 0)"); await run(`document.querySelector("[data-shape3=ball]").click()`); await click("clay-edit"); await run("scrollTo(0, 0)"); await sleep(700);
  a = await now(); p = await at([0, 0, 0.12]); await touch("touchStart", [p]); for (let i = 1; i <= 8; i++) { await touch("touchMove", [[p[0] - i * 5, p[1] - i * 4]]); await sleep(15); } await touch("touchEnd", []); await sleep(150); b = await now();
  check("touch: a finger moves the clay, the camera and the page stay", b.parts[0].at[0] < -0.03 && same(a.cam, b.cam) && (await run("return scrollY")) === 0, b);
  a = b; p = await at([b.parts[0].at[0], b.parts[0].at[1], 0.12]); await touch("touchStart", [p]); await touch("touchStart", [p, [p[0] + 60, p[1] + 90]]); for (let i = 1; i <= 6; i++) { await touch("touchMove", [[p[0] - i * 5, p[1] - i * 5], [p[0] + 60 + i * 5, p[1] + 90 + i * 5]]); await sleep(15); } await touch("touchEnd", []); await sleep(150); b = await now();
  check("touch: two fingers on the clay zoom, the clay stays", b.cam[2] > a.cam[2] * 1.1 && same(a.parts, b.parts), [a.cam, b.cam]);
  await run(`document.getElementById("view3d").focus(); __wt.three.goHome()`); await sleep(500); p = await knob("y+"); const wide = await run(`const r = document.querySelector('[data-knob="y+"]').getBoundingClientRect(); return Math.min(r.width, r.height)`);
  await touch("touchStart", [p]); for (let i = 1; i <= 8; i++) { await touch("touchMove", [[p[0], p[1] - i * 5]]); await sleep(15); } await touch("touchEnd", []); await sleep(150); b = await now();
  check("touch: a knob is wide enough for a finger and stretches", wide >= 44 && b.parts[0].size[1] > a.parts[0].size[1] + 0.02 && (await run("return scrollY")) === 0, [wide, b.parts[0]]);
  for (const lang of ["pl", "en"]) {
    const bad = []; if (lang === "en") await click("btn-lang");
    for (const [w, h] of SIZES) { await size(w, h, w < 1000); await sleep(70); const r = await run(LAYOUT + ` `); if (r) bad.push([w, h, r]); }
    check(`${lang}: the workshop fits at ${SIZES.length} screen sizes`, !bad.length, bad.slice(0, 4));
  }
  await click("clay-done"); const list = []; for (const [w, h] of SIZES) { await size(w, h, w < 1000); await sleep(50); const r = await run(LAYOUT); if (r) list.push([w, h, r]); }
  check(`the list with twelve shapes fits too`, !list.length, list.slice(0, 4));
  await size(1280, 860, false); await run(`document.getElementById("privacy-clear").click()`); a = await now(); check("clearing the local data takes the shapes away", a.tiles === 0 && a.saved.length === 0 && a.shape === "car", a);
  check("clay: no errors on the page or on the card", !errors.length && !a.bad, [errors, a.bad]);
}

// Boxes and other bodies, drawings, files.
async function draw({ before, send, run, size, open, enter3d, errors }) {
  await before(SMALL);
  const mouse = (type, [x, y], o = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1, ...o });
  const touch = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const key = async (k, modifiers = 0) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code: k, modifiers }); await sleep(60); };
  const click = (sel, wait = 80) => run(`document.querySelector('${sel}').dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); await new Promise((r) => setTimeout(r, ${wait}))`);
  const at = (q) => run(`const r = document.getElementById("view3d").getBoundingClientRect(), s = __wt.three.debug.toScreen(${JSON.stringify(q)}); return [r.x + s[0], r.y + s[1]]`);
  const on = (q) => run(`const r = document.getElementById("pad").getBoundingClientRect(), s = __wt.three.shop.sheet.toPage(${JSON.stringify(q)}); return [r.x + s[0], r.y + s[1]]`);
  const stroke = async (pts) => { const p = []; for (const q of pts) p.push(await on(q)); await mouse("mousePressed", p[0]); for (const q of p.slice(1)) { await mouse("mouseMoved", q); await sleep(4); } await mouse("mouseReleased", p[p.length - 1], { buttons: 0 }); await sleep(60); };
  const tap = async (q) => { const p = await on(q); await mouse("mousePressed", p); await mouse("mouseReleased", p, { buttons: 0 }); await sleep(50); };
  const now = () => run(`const s = __wt.three.shop, id = (x) => document.getElementById(x), P = s.sheet; return { on: s.on, sel: s.sel, adding: s.adding, parts: s.lump ? s.lump.parts.map((p) => ({ k: p.k, at: [...p.at], size: [...p.size], turn: [...p.turn], edge: p.edge, soft: p.soft, points: p.draw ? p.draw.map((l) => l.length) : null })) : [],
    body: (document.querySelector("[data-body].is-on") || { dataset: {} }).dataset.body || "", word: id("clay-body").textContent, bars: ["claybar", "clay-bodies", "padbar"].map((x) => (id(x).hidden ? 0 : 1)).join(""), pad: P.on && { loops: P.loops, corners: P.corners.length, spin: P.spin }, tip: id("pad-tip").textContent.trim(), note: id("clay-note").hidden ? "" : id("clay-note").textContent,
    saved: (JSON.parse(localStorage.getItem("gt.tunnel.clay")) || { list: [] }).list, tiles: document.querySelectorAll("#mine3 [data-shape3]").length, shape: __wt.three.debug.ctl.shape, undo: !id("clay-undo").disabled, cam: [__wt.three.debug.cam.yaw, __wt.three.debug.cam.pitch], bad: __wt.three.debug.stats.complaint }`);
  const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol, slide = (id, v) => run(`const s = document.getElementById("${id}"); s.value = ${v}; s.dispatchEvent(new Event("input", { bubbles: true }))`);
  const boxOf = (l) => [0, 1].map((a) => [Math.min(...l.map((q) => q[a])), Math.max(...l.map((q) => q[a]))]);
  await size(1280, 860, false); await open("pl");
  if (!(await enter3d())) { check("3D starts (this check needs a browser with WebGPU)", false); return; }

  // ---- bodies
  await click("#clay-new", 500); let a = await now(), b, p;
  check("bodies: a new lump is a ball, already chosen", a.sel === 0 && a.body === "ball" && a.word === "Ta część" && a.bars === "110", a);
  const seen = []; for (const k of ["box", "tube", "cone", "wedge", "wing", "ball", "box"]) { await click(`[data-body="${k}"]`); b = await now(); seen.push([k, b.body, b.parts[0].k, b.parts.length]); }
  check("bodies: the chosen part becomes each of them", seen.every(([k, body, kind, n]) => k === body && n === 1 && kind === { ball: "ball", box: "box", tube: "disc", cone: "spin", wedge: "cut", wing: "wing" }[k]) && b.undo, seen);
  await slide("in3-tilt", 30); a = await now(); check("bodies: turned by the slider", a.parts[0].turn[2] === 30 && (await run(`return document.getElementById("in3-swivel").offsetParent === null && document.getElementById("in3-soft").offsetParent === null`)), a.parts);
  const cells = () => run(`await new Promise((r) => setTimeout(r, 300)); return __wt.three.debug.body.area`), area = await cells(); await slide("in3-tilt", 0); check("bodies: the air sees the turn", near(area, 4 * 0.09 * (0.09 * Math.cos(Math.PI / 6) + 0.14 * Math.sin(Math.PI / 6)), 0.006) && near(await cells(), 4 * 0.09 * 0.09, 0.004), area);
  await click("#clay-add"); await click('[data-body="cone"]'); a = await now(); check("bodies: while adding, the row chooses what grows", a.adding && a.body === "cone" && a.word === "Dolepiasz" && a.parts.length === 1, a);
  p = await at([0, 0.09, 0.03]); await mouse("mousePressed", p); await mouse("mouseReleased", p, { buttons: 0 }); await sleep(150); b = await now(); check("bodies: a cone grows on the box", b.parts.length === 2 && b.parts[1].k === "spin" && b.sel === 1 && !b.adding && b.parts[1].soft < 0.02, b.parts);
  await click("#controls-3d [data-expert]"); await slide("in3-roll", 45); await slide("in3-swivel", -90); await slide("in3-soft", 3); await run(`const f = document.getElementById("ty-in3-tilt"); f.focus(); f.value = "-12,5"; f.dispatchEvent(new Event("change")); f.blur()`); await sleep(450); b = await now();
  check("expert: all three turns and the joint, by slider and typed in", b.parts[1].turn.join() === "45,-90,-12.5" && near(b.parts[1].soft, 0.03) && !(await run(`return document.getElementById("in3-edge").disabled`)), b.parts[1]);
  await key("."); await slide("in3-edge", 5); b = await now(); check("expert: rounder edges of the box", b.sel === 0 && near(b.parts[0].edge, 0.05), b.parts[0]);
  await click("#controls-3d [data-expert]"); await click("#clay-done", 300); a = await now(); check("bodies: saved with everything", a.saved.length === 1 && (await run(`const l = WindTunnelClay.decode(${JSON.stringify(a.saved[0].code)}); return l.parts.length === 2 && l.parts[1].turn[1] === -90 && Math.abs(l.parts[0].edge - 0.05) < 0.001`)), a.saved);

  // ---- a drawing in one go, pulled out
  await click("#clay-sketch", 600); a = await now(); check("drawing: the pad opens and the camera looks straight from the side", a.bars === "001" && a.pad && !a.pad.loops.length && near(a.cam[0], 0, 0.01) && near(a.cam[1], 0, 0.01) && (await run(`return document.getElementById("pad-done").disabled && document.getElementById("clay-form").hidden`)), a);
  p = [[-0.2, 0.05], [0.1, -0.03]]; const q = []; for (const v of p) q.push([await on(v), await at([...v, 0])]); check("drawing: the glass lies exactly over the tunnel", q.every(([x, y]) => near(x[0], y[0], 0.6) && near(x[1], y[1], 0.6)), q);
  const oval = (cx, cy, rx, ry, n = 48) => Array.from({ length: n }, (v, i) => { const t = 2 * Math.PI * i / n; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
  await stroke(oval(-0.05, 0.04, 0.2, 0.1)); a = await now(); let r = a.pad.loops.length === 1 && boxOf(a.pad.loops[0]);
  check("drawing: one stroke is a closed outline, its size is said", r && near(r[0][0], -0.25, 0.008) && near(r[0][1], 0.15, 0.008) && near(r[1][1], 0.14, 0.008) && /^\d+\smm × \d+\smm$/.test(a.tip), [r, a.tip]);
  await stroke(oval(-0.05, 0.04, 0.08, 0.05)); b = await now(); check("drawing: without expert mode the next stroke takes its place", b.pad.loops.length === 1 && near(boxOf(b.pad.loops[0])[0][1], 0.03, 0.008), boxOf(b.pad.loops[0]));
  await key("z", 2); b = await now(); check("drawing: one step back", b.pad.loops.length === 1 && near(boxOf(b.pad.loops[0])[0][0], r[0][0], 1e-6));
  await click("#pad-done", 700); b = await now(); check("drawing: it becomes a body in the same place, the lump nobody touched is gone, the camera turns aside", b.bars === "110" && b.parts.length === 1 && b.parts[0].k === "cut" && b.body === "draw" && near(b.parts[0].at[0], -0.05, 0.006) && near(b.parts[0].size[0], 0.2, 0.008) && b.sel === 0 && Math.abs(b.cam[0]) > 20 && b.undo, b);
  p = await run(`const k = document.querySelector('[data-knob="z+"]').getBoundingClientRect(), D = __wt.three.debug, c = D.toScreen([-0.05, 0.04, 0]), z = D.toScreen([-0.05, 0.04, 0.1]); return [[k.x + k.width / 2, k.y + k.height / 2], [z[0] - c[0], z[1] - c[1]]]`); await mouse("mousePressed", p[0]); for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", [p[0][0] + p[1][0] * i / 8, p[0][1] + p[1][1] * i / 8]); await sleep(15); } await mouse("mouseReleased", [p[0][0] + p[1][0], p[0][1] + p[1][1]], { buttons: 0 }); await sleep(150); a = await now();
  check("drawing: the knob pulls it into the third dimension", a.parts[0].size[2] > b.parts[0].size[2] + 0.06 && near(a.parts[0].size[0], b.parts[0].size[0], 1e-9), [b.parts[0].size, a.parts[0].size]);
  // ---- opened again, turned around, a part of the shape
  await click('[data-body="draw"]', 600); b = await now(); check("drawing: its button opens it again as it was", b.pad && b.pad.loops.length === 1 && !b.pad.spin && near(boxOf(b.pad.loops[0])[0][0], -0.25, 0.008), b.pad);
  await click('[data-pad-way="spin"]'); await key("Enter"); await sleep(500); b = await now(); check("drawing: turned around its middle instead", !b.pad && b.parts.length === 1 && b.parts[0].k === "spin" && near(b.parts[0].size[1], b.parts[0].size[2], 1e-9), b.parts);
  await click("#clay-add"); await click('[data-body="draw"]', 600); await click('[data-pad="star"]'); a = await now(); check("drawing: a ready-made outline lies in the middle at once", a.pad.loops.length === 1 && near(boxOf(a.pad.loops[0])[1][1], 0.14, 0.002), a.pad);
  await stroke([[-0.3, -0.3], [-0.2, -0.2], [-0.1, -0.1]]); a = await now(); r = boxOf(a.pad.loops[0]); check("drawing: or stretched from corner to corner", a.pad.loops.length === 1 && near(r[0][0], -0.3, 0.004) && near(r[0][1], -0.1, 0.004) && near(r[1][0], -0.3, 0.004), r);
  await stroke([[-0.2, -0.1], [-0.1, 0.05], [0, 0.2]]); b = await now(); check("drawing: taken by its line the outline moves", b.pad.loops.length === 1 && near(boxOf(b.pad.loops[0])[0][0], r[0][0] + 0.2, 0.01) && near(boxOf(b.pad.loops[0])[1][0], r[1][0] + 0.3, 0.01), [r, boxOf(b.pad.loops[0])]);
  await click("#pad-cancel", 500); b = await now(); check("drawing: cancelled, everything is as before", !b.pad && b.sel === 0 && b.parts.length === 1 && b.bars === "110", b);

  // ---- expert mode: corners, holes, several outlines
  await click("#controls-3d [data-expert]"); await key("Escape"); await click('[data-body="draw"]', 600);
  for (const c of [[-0.201, -0.099], [0.2, -0.1], [0.2, 0.1], [-0.2, 0.1]]) await tap(c); a = await now(); await tap([-0.2, -0.1]); b = await now();
  check("expert: tapped corners sit on whole millimetres and close at the first one", a.pad.corners === 4 && !a.pad.loops.length && b.pad.corners === 0 && b.pad.loops.length === 1 && b.pad.loops[0].map((c) => c.map((v) => Math.round(v * 1e4) / 100).join()).join(" ") === "-20,-10 20,-10 20,10 -20,10", [a.pad, b.pad]);
  await click('[data-pad="circle"]'); a = await now(); r = boxOf(a.pad.loops[1] || [[0, 0]]); check("expert: a ready-made outline goes inside the last one as a hole", a.pad.loops.length === 2 && near(r[1][1], 0.05, 0.002), r);
  await click('[data-pad="pen"]'); await stroke([[0.2, 0.1], [0.25, 0.12], [0.3, 0.15]]); a = await now(); check("expert: a corner can be moved", near(a.pad.loops[0][2][0], 0.3, 1e-6) && near(a.pad.loops[0][2][1], 0.15, 1e-6), a.pad.loops[0]);
  await stroke(oval(-0.3, 0.25, 0.06, 0.04)); a = await now(); check("expert: a stroke adds one more outline", a.pad.loops.length === 3, a.pad.loops.length);
  await tap([0.1, -0.3]); await tap([0.2, -0.3]); await key("Escape"); a = await now(); check("expert: Escape drops corners that are not closed yet", a.pad && a.pad.corners === 0 && a.pad.loops.length === 3);
  await click("#pad-done", 600); a = await now(); const solid = await run(`const s = __wt.three.shop, c = WindTunnel3D.compile(WindTunnelClay.toShape({ ...s.lump, parts: s.lump.parts.slice(-1) }), true); return [[0, 0], [0.12, 0], [-0.3, 0.25], [-0.3, 0], [0.05, 0.25]].map(([x, y]) => c.dist(x, y, 0) < 0).join()`);
  check("expert: the body has the hole and the second island", a.parts.length === 2 && a.parts[1].points.length === 3 && solid === "false,true,true,false,false", [a.parts, solid]);
  await slide("in3-tilt", 40); a = await now(); check("a part too long to stand up turns as far as it can and says so", a.parts[1].turn[2] > 25 && a.parts[1].turn[2] < 40 && /nie ma miejsca/.test(a.note), [a.parts[1].turn, a.note]);
  await slide("in3-tilt", 20); await sleep(450); a = await now(); await click('[data-body="draw"]', 600); p = await run(`const P = __wt.three.shop.sheet, l = __wt.three.shop.lump, m = WindTunnel3D.rotation(l.parts[1].turn), q = P.loops[0][1], c = l.parts[1].at, s = WindTunnelClay.sheet(l, 1), d = [q[0] - s.c[0], q[1] - s.c[1]], w = [0, 1, 2].map((r) => c[r] + m[3 * r] * d[0] + m[3 * r + 1] * d[1]); return [P.toPage(q), __wt.three.debug.toScreen(w)]`);
  await key("Enter"); await sleep(400); b = await now(); check("expert: a turned drawing is opened in its own plane and stays where it is", near(p[0][0], p[1][0], 0.6) && near(p[0][1], p[1][1], 0.6) && a.parts[1].at.every((v, i) => near(v, b.parts[1].at[i], 2e-3)) && b.parts[1].turn[2] === 20 && !a.note && b.parts[1].points.join() === a.parts[1].points.join(), [p, a.parts[1], b.parts[1]]);
  await click('[data-body="draw"]', 500); await run(`document.getElementById("mode-quiz").click()`); await sleep(300); await run(`document.getElementById("mode-3d").click()`); await sleep(400); b = await now(); check("leaving the tab in the middle of a drawing closes the pad, the shape stays", !b.on && !b.pad && b.bars === "000" && b.tiles === 2, b);
  await click("#controls-3d [data-expert]");

  // ---- files
  await run(`window.__files = []; URL.createObjectURL = (b) => { __files.push(b); return "blob:test"; }; HTMLAnchorElement.prototype.click = function () { __files[__files.length - 1].called = this.download; }`);
  await run(`document.querySelectorAll("#mine3 [data-shape3]")[1].click()`); await click("#clay-file"); await click("#clay-all"); a = await now();
  const files = await run("return Promise.all(__files.map(async (f) => [f.called, f.type, JSON.parse(await f.text())]))");
  check("files: one shape and the whole list", files.length === 2 && files[0][0] === "wind-tunnel-ksztalt-2.json" && files[0][2].shapes.join() === a.saved[1].code && files[1][0] === "wind-tunnel-ksztalty.json" && files[1][2].shapes.join() === a.saved.map((e) => e.code).join() && files[0][2].format === "wind-tunnel-clay" && a.note.includes("wind-tunnel-ksztalty.json"), files.map((f) => f.slice(0, 2)));
  const give = async (...texts) => { await run(`const d = new DataTransfer(); ${JSON.stringify(texts)}.forEach((t, i) => d.items.add(new File([t], "f" + i + ".json"))); const n = document.getElementById("clay-input"); n.files = d.files; n.dispatchEvent(new Event("change")); await new Promise((r) => setTimeout(r, 300))`); return now(); };
  const both = JSON.stringify(files[1][2]); b = await give(both); check("files: what is already on the list is not doubled", b.tiles === 2 && /Już były na liście: 2/.test(b.note), b.note);
  await click("#clay-drop"); await click("#clay-drop"); await run(`document.querySelector("#mine3 [data-shape3]").click()`); await click("#clay-drop"); await click("#clay-drop"); b = await now(); a = await give(both); check("files: an empty list gets them back", b.tiles === 0 && a.tiles === 2 && a.saved.map((e) => e.code).join() === files[1][2].shapes.join() && /Wczytane kształty: 2/.test(a.note) && a.shape === "my1", [b.tiles, a.tiles, a.note]);
  b = await give("not a shape", "{}", "[1, null]", '{"shapes":["AQABbrokenbrokenbroken"]}'); check("files: nonsense is refused with a word", b.tiles === 2 && b.note.length > 10, b.note);
  const old = require("./clay-links.json").slice(-9);                    // the newest ones: the list holds twelve
  b = await give("see https://tunnel.gamestheory.org/#3d=" + old[0].code + " and more", JSON.stringify(old)); check("files: a text with links and a plain list of shapes open too", b.tiles === 2 + old.length, [b.tiles, b.note]);
  b = await give(JSON.stringify({ shapes: await run(`const out = []; for (let i = 0; i < 9; i++) { const l = WindTunnelClay.fresh(); l.parts[0].at[0] = 0.01 * i; out.push(WindTunnelClay.encode(l)); } return out`) })); check("files: a full list says how many did not fit", b.tiles === 12 && /Nie zmieściły się: \d/.test(b.note), [b.tiles, b.note]);
  await run(`localStorage.removeItem("gt.tunnel.clay"); window.dispatchEvent(new StorageEvent("storage", { key: "gt.tunnel.clay" }))`);
  await run(`const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(both)}], "x.json")); for (const type of ["dragover", "drop"]) document.getElementById("view3d").dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: d })); await new Promise((r) => setTimeout(r, 300))`); b = await now(); check("files: dropped on the picture", b.tiles === 2, b.note);

  // ---- a finger, and the pad at every width
  await size(375, 812, true); await run("scrollTo(0, 0)"); await click("#clay-sketch", 700); await run("scrollTo(0, 0)"); p = []; for (const c of oval(0, 0, 0.2, 0.15, 24)) p.push(await on(c));
  await touch("touchStart", [p[0]]); for (const c of p.slice(1)) { await touch("touchMove", [c]); await sleep(6); } await touch("touchEnd", []); await sleep(100); a = await now(); check("touch: a finger draws, the page stays", a.pad.loops.length === 1 && near(boxOf(a.pad.loops[0])[0][1], 0.2, 0.015) && (await run("return scrollY")) === 0, a.pad);
  await touch("touchStart", [p[3]]); await touch("touchMove", [[p[3][0] - 40, p[3][1] + 30]]); await touch("touchStart", [[p[3][0] - 40, p[3][1] + 30], [p[3][0] - 90, p[3][1] + 80]]); await touch("touchEnd", []); await sleep(100); b = await now(); check("touch: a second finger takes the stroke back", JSON.stringify(b.pad.loops) === JSON.stringify(a.pad.loops), [b.pad.loops.length, a.pad.loops[0].slice(0, 3), (b.pad.loops[0] || []).slice(0, 3)]);
  const all = async (what) => { for (const lang of ["pl", "en"]) { const bad = []; if (lang === "en") await run(`document.getElementById("btn-lang").click()`); for (const [w, h] of SIZES) { await size(w, h, w < 1000); await sleep(50); const x = await run(LAYOUT); if (x) bad.push([w, h, x]); } check(`${lang}: ${what} fits at ${SIZES.length} screen sizes`, !bad.length, bad.slice(0, 4)); } await run(`document.getElementById("btn-lang").click()`); };
  await all("the drawing pad"); await size(1280, 860, false); await sleep(100); await click("#pad-done", 500); await click("#controls-3d [data-expert]"); await all("the workshop in expert mode"); await size(1280, 860, false);
  await click("#clay-done", 300); a = await now(); check("draw: no errors on the page or on the card", !errors.length && !a.bad, [errors, a.bad]);
}

// The visitor's own things of version 2.7: names, the road or the air, drawings from above and from the front, lines of smoke, the same flow in ordinary air.
async function own({ before, send, run, size, open, enter3d, errors }) {
  await before(SMALL);
  const mouse = (type, [x, y], o = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1, ...o });
  const key = async (k, modifiers = 0) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code: k, modifiers }); await sleep(60); };
  const click = (sel, wait = 80) => run(`document.querySelector('${sel}').dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); await new Promise((r) => setTimeout(r, ${wait}))`);
  const on = (q) => run(`const r = document.getElementById("pad").getBoundingClientRect(), s = __wt.three.shop.sheet.toPage(${JSON.stringify(q)}); return [r.x + s[0], r.y + s[1]]`);
  const stroke = async (pts) => { const p = []; for (const q of pts) p.push(await on(q)); await mouse("mousePressed", p[0]); for (const q of p.slice(1)) { await mouse("mouseMoved", q); await sleep(4); } await mouse("mouseReleased", p[p.length - 1], { buttons: 0 }); await sleep(60); };
  const slide = (id, v) => run(`const s = document.getElementById("${id}"); s.value = ${v}; s.dispatchEvent(new Event("input", { bubbles: true }))`);
  const type = (id, text, done = true) => run(`const f = document.getElementById("${id}"); f.focus(); f.value = ${JSON.stringify(text)}; f.dispatchEvent(new Event("input", { bubbles: true })); if (${done}) { f.dispatchEvent(new Event("change", { bubbles: true })); f.blur(); } scrollTo(0, 0); await new Promise((r) => setTimeout(r, 60))`);
  const now = () => run(`const s = __wt.three.shop, D = __wt.three.debug, id = (x) => document.getElementById(x), P = s.sheet, seen = (x) => !!id(x).offsetParent; return { on: s.on, sel: s.sel, floor: s.lump && s.lump.floor, parts: s.lump ? s.lump.parts.map((p) => ({ k: p.k, at: [...p.at], size: [...p.size], turn: p.turn.join(), pair: p.pair })) : [], pad: P.on && P.loops, from: seen("pad-from") ? document.querySelector("[data-pad-from].is-active").dataset.padFrom : "", ground: seen("clay-ground") ? document.querySelector("[data-ground].is-active").dataset.ground : "",
    named: seen("clay-named") ? [id("clay-name").value, id("clay-name").placeholder] : null, tiles: [...document.querySelectorAll("#mine3 [data-shape3]")].map((b) => b.textContent), saved: (JSON.parse(localStorage.getItem("gt.tunnel.clay")) || { list: [] }).list, shape: D.ctl.shape, road: !!WindTunnel3D.SHAPES[D.ctl.shape].floor, tilt: id("in3-pitch").disabled, cam: [D.cam.yaw, D.cam.pitch], hint: id("clay-hint").textContent.replace(/\\s/g, " "), note: id("clay-note").hidden ? "" : id("clay-note").textContent, bad: D.stats.complaint, hash: location.hash }`);
  const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol, boxOf = (l) => [0, 1].map((a) => [Math.min(...l.map((q) => q[a])), Math.max(...l.map((q) => q[a]))]);
  const wing = [[-0.12, 0], [0.14, 0.34], [0.22, 0.34], [0.12, 0], [0.22, -0.34], [0.14, -0.34]].flatMap((q, i, a) => { const n = a[(i + 1) % a.length]; return [0, 1, 2, 3, 4].map((k) => [q[0] + (n[0] - q[0]) * k / 5, q[1] + (n[1] - q[1]) * k / 5]); });
  await size(1280, 860, false); await open("pl");
  if (!(await enter3d())) { check("3D starts (this check needs a browser with WebGPU)", false); return; }
  let a, b;

  // ---- lines of smoke
  const smoke = () => run(`return { n: __wt.three.debug.ctl.lines, word: document.getElementById("out3-lines").textContent, saved: (JSON.parse(localStorage.getItem("gt.tunnel.3d")) || {}).lines, off: document.getElementById("in3-lines").disabled, bad: __wt.three.debug.stats.complaint }`);
  a = await smoke(); check("smoke: 72 lines at first", a.word === "72" && !a.off, a);
  const got = []; for (const v of [0, 60, 100]) { await slide("in3-lines", v); await sleep(250); got.push(await smoke()); } check("smoke: the slider goes from 36 to 1152 lines and is remembered", got.map((g) => g.word.replace(/\D/g, "")).join() === "36,288,1152" && got.every((g) => !g.bad) && got[2].saved === 1152, got);
  await click("#controls-3d [data-expert]"); await type("ty-in3-lines", "3000"); await sleep(400); a = await smoke(); check("smoke: typed in by an expert, up to 3000", a.saved === 3000 && !a.bad, a);
  await type("ty-in3-lines", "9999"); a = await smoke(); check("smoke: more than that is brought back to it", a.saved === 3000 && !a.bad, a);
  await click("#controls-3d [data-expert]"); a = await smoke(); check("smoke: without expert mode the slider ends where it ends", a.word.replace(/\D/g, "") === "1152", a);
  await click("#btn-smoke"); a = await smoke(); await click("#btn-smoke"); b = await smoke(); check("smoke: switched off, the slider waits", a.off && !b.off, [a, b]); await slide("in3-lines", 20);

  // ---- the same flow in ordinary air
  const air = (id) => run(`return document.getElementById("${id}").textContent.replace(/\\s/g, " ")`), says = [];
  await click("#controls-3d [data-expert]"); for (const [u, nu] of [[10, 1], [2, 1], [1, 15], [1, 45], [3, 10], [50, 9000]]) { await type("ty-in3-speed", String(u)); await type("ty-in3-visc", String(nu)); says.push((await air("same3-air")).replace(/^Ten sam przepływ w zwykłym powietrzu: /, "")); }
  check("air: another wind or another size with the same Reynolds number", says.join(" ") === "model 15 razy większy. wiatr 30 m/s albo model 15 razy większy. Taką lepkość ma zwykłe powietrze. wiatr 0,33 m/s albo model 3 razy mniejszy. wiatr 4,50 m/s albo model 1,5 raza większy. wiatr 0,08 m/s albo model 600 razy mniejszy.", says);
  await click("#controls-3d [data-expert]"); await click("#btn-lang"); a = await air("same3-air"); check("air: in English too", /^The same flow in ordinary air: .*a model [\d.]+ times (smaller|larger)\.$/.test(a), a); await click("#btn-lang");
  await run(`document.getElementById("mode-sandbox").click()`); await slide("in-visc", 50); a = await air("same-air"); await run(`document.getElementById("mode-3d").click()`); await sleep(300); check("air: the flat tunnel says it as well", /^Ten sam przepływ .*wiatr .* albo model .* mniejszy\.$/.test(a), a);

  // ---- a drawing from above
  await click("#clay-sketch", 700); a = await now(); check("three sides: the pad begins from the side", a.from === "side" && /z boku/.test(a.hint) && !a.named && !a.ground, a);
  await click('[data-pad-from="top"]', 700); a = await now(); check("three sides: from above the camera stands over the shape", a.from === "top" && a.cam[1] > 88 && near(a.cam[0], 0, 0.1) && /z góry/.test(a.hint), [a.from, a.cam, a.hint]);
  await stroke(wing); a = await now(); await click("#pad-done", 700); b = await now();
  check("three sides: a wing drawn from above lies flat, thin, and is seen from aside", a.pad.length === 1 && b.parts.length === 1 && b.parts[0].k === "cut" && b.parts[0].turn === "-90,0,0" && !b.parts[0].pair && near(b.parts[0].size[1], 0.34, 0.01) && b.parts[0].size[2] <= 0.05 && Math.abs(b.cam[1]) < 45, [b.parts, b.cam]);
  check("three sides: the sliders say what is long, high and wide", await run(`const v = ["len", "hgt", "wid"].map((k) => parseFloat(document.getElementById("out3-" + k).textContent)); return Math.abs(v[0] - 34) < 2 && v[1] <= 10 && Math.abs(v[2] - 68) < 2`));
  const solid = await run(`const c = WindTunnel3D.compile(WindTunnel3D.SHAPES[__wt.three.debug.ctl.shape], true); return [[0, 0, 0], [0.17, 0, 0.3], [0.17, 0, -0.3], [0, 0, 0.3], [0, 0.2, 0]].map((q) => c.dist(...q) < 0).join()`); check("three sides: it reaches to both walls, where it was drawn", solid === "true,true,true,false,false", solid);
  await click('[data-body="draw"]', 700); a = await now(); check("three sides: opened again it is seen from above, and stays in its plane", a.pad && a.pad.length === 1 && a.from === "" && a.cam[1] > 88 && /z góry/.test(a.hint), [a.from, a.cam, a.hint]); await click("#pad-cancel", 500);
  // ---- from the front, and what is drawn goes along
  await click("#clay-add"); await click('[data-body="draw"]', 600); await click('[data-pad="square"]'); a = await now(); await click('[data-pad-from="front"]', 700); b = await now();
  check("three sides: what is drawn goes along to the next side", b.from === "front" && near(b.cam[0], -90, 0.1) && /z przodu/.test(b.hint) && b.pad.length === 1 && JSON.stringify(boxOf(a.pad[0]).map((v) => v.map((x) => +x.toFixed(3)))) === JSON.stringify(boxOf(b.pad[0]).map((v) => v.map((x) => +x.toFixed(3)))), [a.pad && boxOf(a.pad[0]), b.pad && boxOf(b.pad[0]), b.cam]);
  await key("z", 2); a = await now(); check("three sides: and can still be taken back", a.pad && a.pad.length === 0, a.pad); await click('[data-pad="circle"]'); await click('[data-pad-way="spin"]'); await click('[data-pad="square"]'); await key("Enter"); await sleep(500); a = await now();
  check("three sides: a wheel around the line across the tunnel", a.parts.length === 2 && a.parts[1].k === "spin" && a.parts[1].turn === "0,-90,0", a.parts);

  // ---- on the road, in the air
  check("road: a new shape is in the air", a.ground === "air" && !a.floor && !a.road && !a.tilt, a); await slide("in3-pitch", 10); await sleep(100);
  await click('[data-ground="road"]', 700); b = await now(); const skin = await run(`const s = WindTunnelClay.skin(0.0105); s.update(WindTunnel3D.compile(WindTunnel3D.SHAPES[__wt.three.debug.ctl.shape], true), true); return s.span()`);
  check("road: it stands on the road, straight, and still in one piece", b.ground === "road" && b.floor && b.road && b.tilt && near(skin[0], 0, 0.003) && near(b.parts[0].at[1] - b.parts[1].at[1], a.parts[0].at[1] - a.parts[1].at[1], 1e-6) && (await run("return __wt.three.debug.ctl.pitch")) === 0 && /na drodze/i.test(await run(`return document.getElementById("hint3-shape").textContent`)), [b, skin]);
  await key("z", 2); a = await now(); await key("y", 2); b = await now(); check("road: one step back and forth again", a.ground === "air" && !a.road && b.ground === "road" && b.road, [a.ground, b.ground]);
  check("road: the air runs on", await run(`await __wt.three.debug.tick(20); return !__wt.three.debug.stats.complaint && Number.isFinite(__wt.three.debug.stats.cd === undefined ? 0 : __wt.three.debug.stats.cd)`));

  // ---- names
  check("names: a new shape has only its number", b.named && b.named[0] === "" && b.named[1] === "Kształt 1" && b.saved[0].name === undefined, [b.named, b.saved]);
  await type("clay-name", "Żół", false); a = await now(); check("names: the memory follows every letter", a.saved[0].name === "Żół", [a.tiles, a.saved]);
  await key("z", 2); b = await now(); check("names: Ctrl+Z in the field does not touch the clay", b.on && b.ground === "road", b.ground);
  await type("clay-name", "  <img src=x onerror=alert(1)>\u202e tak  "); a = await now(); check("names: signs of a page are only signs, spaces and hidden signs go", a.named[0] === "<img src=x onerror=alert" && a.saved[0].name === a.named[0], a.named);
  await click("#clay-done", 300); a = await now(); await type("clay-name", "<b>Ż", false); b = await now(); check("names: on the tile as they are written, letter by letter", a.tiles.join() === "<img src=x onerror=alert" && b.tiles.join() === "<b>Ż" && !(await run(`return document.querySelectorAll("#mine3 img, #mine3 b").length`)), [a.tiles, b.tiles]); await click("#clay-edit", 300);
  await type("clay-name", "Żółta łódź (2.0)"); await click("#clay-done", 400); a = await now(); check("names: after the work the name stands by the list", !a.on && a.named[0] === "Żółta łódź (2.0)" && a.saved.length === 1 && a.saved[0].name === "Żółta łódź (2.0)", [a.named, a.saved]);
  await run(`Object.defineProperty(navigator, "clipboard", { value: { writeText: (x) => { window.__copied = x; return Promise.resolve(); } }, configurable: true }); window.__files = []; URL.createObjectURL = (b) => { __files.push(b); return "blob:test"; }; HTMLAnchorElement.prototype.click = function () { __files[__files.length - 1].called = this.download; }`);
  await click("#clay-share"); await click("#clay-file"); const link = await run("return window.__copied"), file = await run("return __files[0].text().then((x) => [__files[0].called, x])");
  check("names: in the link, without a sign a program could cut off", /^[^#]+#3d=[\w-]{40,}&n=[\w%]+$/.test(link) && decodeURIComponent(link.split("&n=")[1]) === "Żółta łódź (2.0)", link);
  check("names: in the file and in its name", file[0] === "wind-tunnel-zolta-lodz-2-0.json" && JSON.parse(file[1]).shapes[0].name === "Żółta łódź (2.0)" && JSON.parse(file[1]).shapes[0].code === a.saved[0].code, file);
  const drop = async () => { await click("#clay-drop"); await click("#clay-drop"); }; const give = (text) => run(`const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(text)}], "f.json")); const n = document.getElementById("clay-input"); n.files = d.files; n.dispatchEvent(new Event("change")); await new Promise((r) => setTimeout(r, 300))`);
  await drop(); await give(file[1]); a = await now(); await drop(); await run(`location.hash = ${JSON.stringify(link.split("#")[1])}`); await sleep(400); b = await now();
  check("names: both bring the name back", a.tiles.join() === "Żółta łódź (2.0)" && b.tiles.join() === "Żółta łódź (2.0)" && !b.hash && b.saved[0].name === "Żółta łódź (2.0)" && b.road, [a.tiles, b.tiles]);
  await type("clay-name", ""); a = await now(); await give("look: " + link + " !"); b = await now(); check("names: taken away it is a number again; a shape without a name takes the one that comes with it", a.tiles[0] === "Kształt 1" && a.saved[0].name === undefined && b.tiles.join() === "Żółta łódź (2.0)" && b.saved.length === 1, [a.tiles, b.tiles]);
  await type("clay-name", "Moja"); await run(`location.hash = ${JSON.stringify(link.split("#")[1])}`); await sleep(300); a = await now(); check("names: but nobody's link changes a name that is there", a.tiles.join() === "Moja", a.tiles);
  await drop(); await run(`location.hash = ${JSON.stringify(link.split("#")[1].split("&n=")[0] + "&n=%E0%A4%A")}`); await sleep(300); a = await now(); check("names: a broken name does not stop a good shape", a.tiles.join() === "Kształt 1" && a.saved.length === 1, a.tiles);
  await run(`document.querySelector("[data-shape3=ball]").click()`); a = await now(); await click("#clay-edit", 400); await type("clay-name", "Kula Ali"); await click("#clay-done", 300); b = await now(); check("names: ready shapes have no field; a copy that got a name is kept", !a.named && b.tiles.join() === "Kształt 1,Kula Ali" && b.shape !== "ball", [a.named, b.tiles]);
  await run(`const one = JSON.parse(localStorage.getItem("gt.tunnel.clay")); one.list[1].name = "Z innej karty"; localStorage.setItem("gt.tunnel.clay", JSON.stringify(one)); window.dispatchEvent(new StorageEvent("storage", { key: "gt.tunnel.clay" }))`); a = await now(); check("names: given in another tab of the browser", a.tiles[1] === "Z innej karty" && a.named[0] === "Z innej karty", a.tiles);
  await open("pl"); await enter3d(); a = await now(); check("names: there after a new start of the page", a.tiles.join() === "Kształt 1,Z innej karty", a.tiles);

  // ---- every width
  await run(`document.querySelectorAll("#mine3 [data-shape3]")[1].click()`); await type("clay-name", "WWWWWWWWWWWWWWWWWWWWWWWW");
  const all = async (what) => { for (const lang of ["pl", "en"]) { const bad = []; if (lang === "en") await click("#btn-lang"); for (const [w, h] of SIZES) { await size(w, h, w < 1000); await sleep(50); const x = await run(LAYOUT); if (x) bad.push([w, h, x]); } check(`${lang}: ${what} fits at ${SIZES.length} screen sizes`, !bad.length, bad.slice(0, 4)); } await click("#btn-lang"); };
  await all("the list with a wide name"); await size(1280, 860, false); await click("#clay-edit", 300); await all("the workshop with the road and the name"); await size(1280, 860, false);
  await click("#clay-done", 300); a = await now(); check("own: no errors on the page or on the card", !errors.length && !a.bad, [errors, a.bad]);
}

// Remembers every call to the graphics card that has not answered yet, so a tunnel that stands still can say what it waits for.
const WAITING = `window.__waits = new Map(); { let id = 0; const watch = (o, m) => { if (!o) return; const f = o.prototype[m]; o.prototype[m] = function (...a) { const k = ++id, r = f.apply(this, a), done = () => __waits.delete(k); __waits.set(k, [m, performance.now()]); r.then(done, done); return r; }; };
  watch(self.GPU, "requestAdapter"); watch(self.GPUAdapter, "requestDevice"); watch(self.GPUQueue, "onSubmittedWorkDone"); watch(self.GPUBuffer, "mapAsync");
  for (const m of ["createComputePipelineAsync", "createRenderPipelineAsync", "popErrorScope"]) watch(self.GPUDevice, m); }`;

// Single edges: with the mouse, by keyboard, with a finger, with the buttons and the slider.
async function rims({ before, send, run, size, open, enter3d, errors }) {
  await before(SMALL);
  const mouse = (type, [x, y], o = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1, ...o });
  const touch = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const key = async (k, modifiers = 0) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code: k, modifiers }); await sleep(70); };
  const press = async (q) => { await mouse("mouseMoved", q, { button: "none", buttons: 0 }); await mouse("mousePressed", q); await mouse("mouseReleased", q, { buttons: 0 }); await sleep(120); };
  const drag = async (a, b) => { await mouse("mousePressed", a); for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", [a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8]); await sleep(12); } await mouse("mouseReleased", b, { buttons: 0 }); await sleep(150); };
  const click = (sel) => run(`document.querySelector(${JSON.stringify(sel)}).click(); await new Promise((r) => setTimeout(r, 80))`);
  const now = () => run(`const s = __wt.three.shop, p = s.lump && s.lump.parts[s.sel], K = WindTunnelClay, c = __wt.three.debug.cam, id = (x) => document.getElementById(x), shown = (e) => !!e.offsetParent; return { on: s.on, rimming: s.rimming, rim: s.rim, sel: s.sel, both: s.both, r: p ? K.rimIds(p).map((i) => +K.rimOf(p, i).r.toFixed(4)) : [], size: p && [...p.size], at: p && [...p.at],
    cam: [c.yaw, c.pitch], knobs: [...document.querySelectorAll(".knob:not([hidden])")].filter(shown).map((b) => b.dataset.knob).join(), bars: [shown(id("clay-bodies")), shown(id("clay-rims"))].join(), label: id("clay-rims-lbl").textContent, slider: [id("out3-edge").textContent, +id("in3-edge").max, shown(id("in3-edge")), id("clay-edge-name").textContent], tip: id("clay-tip").classList.contains("is-hidden") ? "" : id("clay-tip").textContent, undo: !id("clay-undo").disabled, on2: id("clay-rim").getAttribute("aria-pressed") }`);
  // the middle of an edge on the screen, and a step out of the clay there
  const edge = (i) => run(`const s = __wt.three.shop, D = __wt.three.debug, r = document.getElementById("view3d").getBoundingClientRect(), g = WindTunnelClay.rimLines(s.lump.parts[s.sel]).find((l) => l.id === ${i}).segs, [a, b, u, v] = g[g.length >> 1], m = a.map((x, k) => (x + b[k]) / 2), p = D.toScreen(m), q = D.toScreen(m.map((x, k) => x + 0.04 * (u[k] + v[k]))); return [r.x + p[0], r.y + p[1], q[0] - p[0], q[1] - p[1]]`);
  await size(1280, 860, false); await open("pl");
  if (!(await enter3d())) { check("3D starts (this check needs a browser with WebGPU)", false); return; }
  await click("#clay-new"); await click('[data-body="box"]'); await sleep(200); let a = await now(), b;
  check("rims: before the button there are the bodies, the knobs and one slider for all edges, without expert mode too", a.bars === "true,false" && a.slider[2] && a.r.length === 12 && !a.rimming, a);
  const button = await run(`const r = document.getElementById("clay-rim").getBoundingClientRect(); return [r.x + 9, r.y + 9]`); await press(button); a = await now();
  check("rims: the button shows the edges, their bar and a tip, the other knobs step aside", a.rimming && a.rim === -1 && a.bars === "false,true" && a.knobs === "" && a.tip.length > 10 && a.on2 === "true" && (await run(`return document.querySelector(".edges__near").getAttribute("d").length > 100 && getComputedStyle(document.querySelector(".edges")).display !== "none"`)), a);
  let e = await edge(3); await mouse("mouseMoved", e, { button: "none", buttons: 0 }); await sleep(80); check("rims: under the mouse an edge lights up", (await run(`return document.querySelector(".edges__hot").getAttribute("d").length > 5 && document.getElementById("view3d").dataset.cur`)) === "rim");
  await press(e); b = await now(); check("rims: a click chooses an edge with its partner and shows its knob, nothing has changed", b.rim === 3 && b.knobs === "e" && b.label.startsWith("Obie") && String(b.r) === String(a.r) && String(b.at) === String(a.at) && b.slider[3].includes("obu"), b);
  await drag(e, [e[0] - e[2], e[1] - e[3]]); a = await now();
  check("rims: pulled inwards it gets round, on both sides, and nothing else moves", a.r[3] > 0.03 && a.r[1] === a.r[3] && a.r.filter((v) => v !== b.r[0]).length === 2 && String(a.size) === String(b.size) && String(a.at) === String(b.at) && String(a.cam) === String(b.cam) && a.tip === "", a);
  await key("z", 2); b = await now(); check("rims: undo makes it sharp again and the edge stays chosen", b.r[3] === b.r[0] && b.rim === 3 && b.rimming, b); await key("y", 2); b = await now(); check("rims: and redo round", String(b.r) === String(a.r), b);
  let k = await run(`const r = document.querySelector('[data-knob="e"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`); await drag(k, [k[0] + e[2] / 2, k[1] + e[3] / 2]); b = await now(); check("rims: its knob pulled outwards makes it sharper", b.r[3] < a.r[3] - 0.01, b);
  await click('[data-rim="sharp"]'); a = await now(); check("rims: Sharp", a.r[3] === 0 && a.r[1] === 0 && a.r[0] > 0, a); await click('[data-rim="both"]'); await click('[data-rim="round"]'); b = await now(); check("rims: Round, on this side only", b.r[3] > 0.04 && b.r[1] === 0 && !b.both && b.label.startsWith("Ta"), b);
  await run(`const s = document.getElementById("in3-edge"); s.value = 2; s.dispatchEvent(new Event("input", { bubbles: true }))`); a = await now(); check("rims: the slider works on the chosen edge, up to what the body allows", Math.abs(a.r[3] - 0.02) < 1e-4 && a.r[1] === 0 && a.slider[1] > 8 && a.slider[0].startsWith("2"), a);
  await click('[data-rim="both"]'); await click('[data-rim="all"]'); await click('[data-rim="round"]'); b = await now(); check("rims: all edges at once", b.rim === -1 && b.r.every((v) => v === b.r[0] && v > 0.04) && b.label.startsWith("Wszystkie"), b);
  // beside an edge
  const face = await run(`const s = __wt.three.shop, p = s.lump.parts[0], r = document.getElementById("view3d").getBoundingClientRect(), q = __wt.three.debug.toScreen([p.at[0], p.at[1], p.at[2] + p.size[2]]); return [r.x + q[0], r.y + q[1]]`);
  await drag(face, [face[0] + 60, face[1] + 10]); a = await now(); check("rims: beside the edges the finger turns the camera, on the clay too", a.cam[0] !== b.cam[0] && String(a.at) === String(b.at) && a.rimming, a);
  await run(`document.getElementById("view3d").focus()`); await key("."); await key("."); a = await now(); const step = await run("return document.activeElement.dataset.knob"); await key("ArrowUp"); await key("ArrowUp"); b = await now();
  check("rims: by keyboard, a full stop goes to the next edge and the arrows make it rounder", a.rim === 1 && step === "e" && Math.abs(b.r[1] - a.r[1] - 0.01) < 2e-4 && b.r[3] === b.r[1], [a, b, step]);
  await key("Escape"); a = await now(); await key("Escape"); b = await now(); check("rims: Escape lets the edge go, then the edges", a.rimming && a.rim === -1 && !b.rimming && b.on && b.sel === 0 && b.bars === "true,false" && b.knobs.includes("x+"), [a, b]);
  await click('[data-body="ball"]'); await key("e"); b = await now(); check("rims: a ball has none and says so", b.rimming && b.tip.includes("nie ma") && (await run(`return [...document.querySelectorAll("[data-rim]")].every((x) => x.disabled) && document.getElementById("in3-edge").disabled`)), b); await click("#clay-rim");
  await click("#clay-done"); await click('[data-shape3="car"]'); await click("#clay-edit"); await sleep(300); await click("#clay-rim"); const roof = await run(`const s = __wt.three.shop, p = s.lump.parts[1], r = document.getElementById("view3d").getBoundingClientRect(), q = __wt.three.debug.toScreen([p.at[0], p.at[1] + 0.6 * p.size[1], p.size[2]]); return [r.x + q[0], r.y + q[1]]`);
  await press(roof); b = await now(); check("rims: a touch on another part shows its edges, the hull of a car has two", b.rimming && b.r.length === 2 && b.sel >= 0, b); await click("#clay-done"); check("rims: Done ends it", !(await now()).rimming);
  // ---- with a finger
  await size(390, 844, true); await run(`document.getElementById("clay-new").click(); await new Promise((r) => setTimeout(r, 200)); document.querySelector('[data-body="box"]').click(); document.getElementById("clay-rim").click()`); await run("scrollTo(0, 0)"); await sleep(400);
  const fit = await run(`const b = document.getElementById("clay-rims").getBoundingClientRect(), t = [...document.querySelectorAll("[data-rim]")].map((x) => [x.scrollWidth <= x.clientWidth + 1, x.getBoundingClientRect().height >= 34, x.querySelector("span").offsetWidth > 10, x.getBoundingClientRect().right <= innerWidth]); return [b.width <= innerWidth, document.documentElement.scrollWidth <= innerWidth, t.flat().every(Boolean)]`); check("rims: on a phone the four buttons fit, with their names", fit.every(Boolean), fit);
  e = await edge(3); a = await now(); await touch("touchStart", [[e[0], e[1] - 9]]); for (let i = 1; i <= 8; i++) { await touch("touchMove", [[e[0] - e[2] * i / 6, e[1] - 9 - e[3] * i / 6]]); await sleep(16); } await touch("touchEnd", []); await sleep(200); b = await now();
  check("rims: a finger takes an edge a little beside it and makes it round", b.rim === 3 && b.r[3] > a.r[3] + 0.02 && b.r[1] === b.r[3] && String(a.cam) === String(b.cam), [a.r, b]);
  const text = await run(`const s = __wt.three.shop, l = s.lump, c = WindTunnelClay.encode(l); s.stop(); return c`); await open("en"); await run(`location.hash = "#3d=${text}"`); for (let i = 0; i < 60 && !(await run("return !!(__wt.three && __wt.three.debug.ctl.shape.startsWith('my'))")); i++) await sleep(150);
  check("rims: in a link the edges stay round", await run(`const s = WindTunnel3D.SHAPES[__wt.three.debug.ctl.shape]; return !!s && Object.values(s.parts[0].rims || {}).filter((v) => v > 0.02).length === 2`));
  check("rims: no errors on the page", !errors.length, errors);
}

async function life({ before, run, size, open, enter3d, errors }) {
  await before(WAITING);
  const click = (sel) => run(`document.querySelector('${sel}').click()`);
  const state = () => run("const d = __wt.three.debug; return { n: d.stats.n, steps: d.sim.steps, force: d.force && [...d.force], complaint: d.stats.complaint, shape: d.ctl.shape, level: d.ctl.level, waits: [...__waits.values()].map(([m, t]) => m + ' ' + Math.round(performance.now() - t) + ' ms') }");
  // Waits for the wind, not for the clock: other programs may keep the card busy. Twenty seconds without an answer is a fault.
  const blows = async (from) => { for (let i = 0; i < 200; i++) { if ((await state()).steps !== from) return true; await sleep(100); } return false; };
  await size(1280, 860, false); await open("en");
  if (!(await enter3d())) { check("3D starts (this check needs a browser with WebGPU)", false); return; }
  for (const shape of ["ball", "cube", "wing", "car", "racer", "truck", "geese", "plane", "jet", "cow"]) {
    await click(`[data-shape3=${shape}]`); await sleep(300);    // then until the wind has really blown past it, however busy the computer is
    await run("const t0 = performance.now(), d = __wt.three.debug; while (performance.now() - t0 < 20000 && !(d.stats.settled && d.force)) await new Promise((r) => setTimeout(r, 60))"); const s = await state();
    check(`${shape}: the wind blows and pushes it back`, s.shape === shape && s.steps > 50 && s.force && s.force[0] > 0.1 && s.force[0] < 5 && !s.complaint, s);
  }
  // the plain picture is there at once, the fine one comes from a worker; without the worker the plain one stays
  const fine = (shape, ms) => run(`document.querySelector("[data-shape3=${shape}]").click(); const d = __wt.three.debug, t0 = performance.now(); await new Promise((r) => setTimeout(r, 300)); while (performance.now() - t0 < ${ms} && !(d.ctl.shape === "${shape}" && d.mesh.fine)) await new Promise((r) => setTimeout(r, 40)); return [!!d.mesh.fine, d.mesh.n / 3, d.maker.broken]`);
  const made = []; for (const shape of ["cube", "geese", "jet"]) made.push(await fine(shape, 20000)); check("the fine pictures come from the worker", made.every((m) => m[0] && !m[2]) && made[2][1] > 60000, made);
  await run("__wt.three.debug.maker.worker.onerror(new Event('error')); WindTunnel3D.SHAPES.racer = { ...WindTunnel3D.SHAPES.racer }");       // a new object, so its picture is made anew
  const lone = await fine("racer", 1500), goes = (await state()).steps;
  check("without the worker the plain picture stays and the wind blows", !lone[0] && lone[1] > 3000 && lone[2] === true && await blows(goes), lone);
  const grid = (n) => run(`const t0 = performance.now(); while (performance.now() - t0 < 20000) { if (__wt.three.debug.stats.n === ${n}) return true; await new Promise((r) => setTimeout(r, 50)); } return false`);
  await click('[data-level3="48"]'); check("accuracy: the grid changes", await grid(48), await state());
  await run(`for (const n of [96, 48, 64]) document.querySelector('[data-level3="' + n + '"]').click()`); await sleep(100);
  await run("const t0 = performance.now(); while (performance.now() - t0 < 20000 && __wt.three.state().busy) await new Promise((r) => setTimeout(r, 50))");
  check("accuracy: of a few quick clicks the last one counts", await grid(64) && (await run("return document.querySelector('[data-level3][aria-pressed=true]').dataset.level3")) === "64", await state());
  await click("#btn-pause"); await sleep(400); const a = (await state()).steps; await sleep(500); check("pause stops the wind", (await state()).steps === a);
  await click("#btn-pause"); check("and starts it again", await blows(a), await state());
  await click("#mode-sandbox"); await sleep(300); const b = (await state()).steps; await sleep(500);
  check("outside the tab the 3D tunnel rests", (await state()).steps === b && (await run("return document.getElementById('view3d').hidden")));
  check("the shapes of the 3D tab leave the 2D shape alone", (await run("return __wt.sim.hasShape && __wt.sim.ctl.preset")) === "airfoil");
  await click("#mode-3d"); check("and goes on when you come back", await blows(b), await state());
  await click("#btn-lang"); await click("#btn-theme"); await sleep(400);
  check("language and theme change inside the tab", (await run("return document.querySelector('[data-shape3=cow] span').textContent")) === "Krowa*" && /^Liczy/.test(await run("return document.getElementById('info3').textContent")));
  check("life: no errors on the page", !errors.length, errors);
}

// Real sizes and speeds: what the buttons say, that the flow stays the same, and that own shapes keep their size.
async function scale({ run, size, open, enter3d, click, errors, academy }) {
  const say = (id) => run(`const e = document.getElementById("${id}"); return (e.closest("[hidden]") ? "" : e.innerText || "").replace(/\\u00a0/g, " ").replace(/\\n/g, " | ")`), wind = () => run('return [...document.querySelectorAll(".swap--unit")].find((b) => b.offsetParent).innerText.replace(/[\\u00a0\\s]+/g, " ").trim()');
  const swap = () => run('[...document.querySelectorAll(".swap--unit")].find((b) => b.offsetParent).click()');
  const push = (q) => run(`document.querySelector('${q}').click()`), slide = (id, v) => run(`const i = document.getElementById("${id}"); i.value = ${v}; i.dispatchEvent(new Event("input", { bubbles: true }))`);
  const flow2 = () => run("const s = __wt.sim; return [s.u0, s.nu]"), flow3 = () => run("const s = __wt.three.debug.sim; return [s.u0, s.nu]"), same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-12);
  await size(1280, 900, false); await open("pl"); await sleep(300);

  // ---- 2D
  let a = await say("size2"), was = await flow2(); check("scale: the wing says how long it really is", a.startsWith("1,6 m od przodu do tyłu | prawdziwa wielkość") && a.includes("model 1:"), a);
  check("scale: the wind is in km/h from the start", (await wind()) === "180 km/h" && (await say("lg-mid")) === "wiatr (180 km/h)", [await wind(), await say("lg-mid")]);
  await swap(); check("scale: one press and it is in m/s, everywhere", (await wind()) === "50 m/s" && (await say("lg-mid")) === "wiatr (50 m/s)" && same(await flow2(), was), [await wind(), await say("lg-mid")]);
  await push("#size2"); a = [await say("size2"), await wind()]; check("scale: the same tunnel as a small model", /^4[45] mm od przodu do tyłu \| model w tunelu 10 cm, skala 1:36/.test(a[0]) && a[1] === "0,90 m/s" && same(await flow2(), was), a);
  await open("pl"); check("scale: both choices are remembered", (await wind()) === "0,90 m/s" && (await say("size2")).includes("model w tunelu"), await wind());
  await push("#size2"); await swap();
  const flat = {}; for (const s of ["circle", "square", "ellipse"]) { await push(`[data-shape=${s}]`); flat[s] = (await say("size2")).split(" | ")[0]; }
  check("scale: cylinder, plate and ellipse", flat.circle === "Średnica 22 cm" && flat.square === "Wysokość 1 m" && flat.ellipse === "Długość 2 m", flat);
  await run('const s = __wt.sim; s.clearShape(); s.ctl.preset = null; s.parts = null; for (let y = 50; y < 60; y++) for (let x = 60; x < 100; x++) s.setCell(x + y * s.nx, true); s.dirty = true; __wt.tick(1)');
  a = await say("size2"); await slide("in-long", 50); await run("__wt.tick(1)"); const b = await say("size2");
  check("scale: what is drawn in 2D has a length, and it can be set", /^Długość [\d,]+ \w+, wysokość/.test(a) && /^Długość 2,2 m, wysokość 5[56] cm/.test(b), [a, b]);
  await push("#mode-quiz"); check("scale: questions keep the small model", !/prawdziw/i.test(await say("q-info")), await say("q-info")); await academy(); await run(`__wt.course.go("10.1")`); await sleep(200); check("scale: and so do the lessons", (await say("size2")) === "", await say("size2")); await push("#mode-sandbox");

  // ---- 3D
  await enter3d(); await sleep(600); was = await flow3(); a = await say("size3");
  check("scale: the car is as large as a car", a.startsWith("Długość 4,6 m, szerokość 1,9 m, wysokość 1,5 m | prawdziwa wielkość"), a);
  check("scale: and drives as fast as a car", (await wind()) === "117 km/h", await wind());
  a = await say("same3-air"); check("scale: the page says how thick the air is, and what the drag of a real car is", /5\d{3} razy bardziej lepkie/.test(a) && /Cd wynosi od 0,25 do 0,35/.test(a) && /od 3\d0 N do [45]\d0 N/.test(a), a);
  await push("#size3"); await swap(); a = [await say("size3"), await wind()]; check("scale: the car as a model, the flow stays the same", a[0].startsWith("Długość 66 mm") && a[0].includes("skala 1:70") && a[1] === "0,90 m/s" && same(await flow3(), was), a); await push("#size3"); await swap();
  const all = {}; for (const s of ["racer", "truck", "plane", "jet", "geese", "cow", "ball", "cube", "wing"]) { await push(`[data-shape3=${s}]`); await sleep(120); all[s] = (await say("size3")).split(" | ")[0] + ", " + (await wind()); }
  check("scale: every ready shape has its own size and speed", all.racer === "Długość 5,6 m, szerokość 2 m, 270 km/h" && all.jet === "Długość 39,5 m, rozpiętość 36,6 m, 261 km/h" && all.plane.startsWith("Długość 8,3 m, rozpiętość 11,1 m") && all.geese.startsWith("Jedna gęś ma 85 cm") && all.cow.startsWith("Długość 2,4 m, wysokość 1,7 m") && all.ball.startsWith("Średnica 22 cm") && all.cube.startsWith("Bok 1 m") && all.wing.startsWith("1,6 m"), all);

  // ---- expert mode: the limits are those of real air, whatever the size
  await push("[data-expert]"); await sleep(150); a = await run('return ["ty-in3-speed-ends"].map(() => [...document.querySelectorAll("#in3-speed ~ .type__ends, #in3-visc ~ .type__ends")].map((e) => e.textContent.replace(/\\u00a0/g, " ")))[0]');
  check("scale: expert mode goes to 1000 km/h and down to real air", /do 1000 km\/h/.test(a[0]) && /^od 1 do/.test(a[1]) && a[1].endsWith("× powietrze"), a);
  await run('const f = document.getElementById("ty-in3-visc"); f.focus(); f.value = "1"; f.dispatchEvent(new Event("change"))'); await sleep(900); a = [await say("same3-air"), await say("ro-re"), await flow3()];
  check("scale: real air can be set, and the page says what is only estimated", a[0].startsWith("To jest prawdziwe powietrze") && a[2].every(Number.isFinite), a);
  // faster than 360 km/h real air compresses: nothing is compared with it any more, and the engines say what is not real
  const at3 = async (shape, kmh) => { await push(`[data-shape3="${shape}"]`); await run(`const f = document.getElementById("ty-in3-speed"); f.focus(); f.value = "${kmh}"; f.dispatchEvent(new Event("change"))`); await sleep(900); return run("return document.getElementById('ty-in3-speed').value"); };
  await at3("car", 300); a = [await say("same3-air")]; a.push(await at3("car", 1000), await say("same3-air"), await say("like-in3-speed"));
  check("scale: a car at 300 km/h is compared with a real one, at 1000 km/h it is not", /Cd wynosi/.test(a[0]) && a[1] === "1000" && a[2].length > 5 && !/Cd/.test(a[2]) && a[3] === "277,8 m/s, mniej więcej tak lecą samoloty pasażerskie", a);
  const pushes = async (kmh) => { await at3("jet", kmh); for (let i = 0; i < 40 && !/siłą/.test(await say("move3-note")); i++) await sleep(200); await sleep(900); return say("move3-note"); };
  a = [await pushes(250), await pushes(1000)]; check("scale: at 1000 km/h the engines push with meganewtons, and the page says that real ones would not", /kN/.test(a[0]) && !/Prawdziwe/.test(a[0]) && /MN/.test(a[1]) && /Prawdziwe przy tej prędkości/.test(a[1]), a);
  await push('[data-shape3="jet"]'); await sleep(600); a = await run("const c = __wt.three.debug.ctl; return [c.speed, c.visc]"); await push('[data-shape3="ball"]'); await sleep(300); const inside = await run('return document.getElementById("ty-in3-visc").value'); check("scale: another shape, and nothing is thinner than air", parseFloat(inside.replace(/\s/g, "").replace(",", ".")) >= 0.99, [a, inside]);
  await push("[data-expert]"); await sleep(150);

  // ---- own shapes: the size comes along, can be set, and goes with the link
  await push('[data-shape3="car"]'); await sleep(500); await push("#clay-edit"); await sleep(1200); a = [await say("out3-long"), await run('return document.getElementById("long3-row").hidden')]; check("scale: a copy of the car is as long as the car", a[0] === "4,6 m" && !a[1], a);
  await run("const s = __wt.three.shop; s.lump && document.querySelector('#clay-add')"); await slide("in3-long", 40); await sleep(250); a = [await say("out3-long"), await run("return __wt.three.shop.list.at(-1).h")]; check("scale: its length can be set", /^1,0? ?m$|^1,1 m$|^1 m$/.test(a[0]) && a[1] > 1 && a[1] < 2, a);
  await push("#clay-done"); a = await run('for (let i = 0; i < 60 && !(__wt.three.debug.mesh.turns || []).length; i++) await new Promise((r) => setTimeout(r, 100)); return [document.querySelector("#mine3 .preset").getAttribute("aria-pressed"), (__wt.three.debug.mesh.turns || []).length, JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /clay$/.test(k)) )).list[0]]');
  check("scale: it is kept in the browser, and the wheels still turn", a[0] === "true" && a[1] === 2 && a[2].h > 1 && a[2].top > 30, a);
  const code = a[2]; await open("pl", "#3d=" + code.code + "&n=Test&s=2.5,20"); await sleep(2500); a = [await say("size3"), await wind()]; check("scale: a link brings its size and its speed", /^Długość 1,7 m/.test(a[0]) || /^Długość 1,6 m/.test(a[0]), a);

  // ---- what turns can be stopped
  await push('[data-shape3="plane"]'); await sleep(400); a = [await say("lbl3-move"), await run("return __wt.three.debug.body.thrust")]; await push('[data-works3="0"]'); await sleep(400); const b2 = [await say("move3-note"), await run("return __wt.three.debug.body.thrust")];
  check("scale: the propeller works, and can be stopped", a[0] === "Śmigło" && a[1] > 0 && b2[1] === 0 && b2[0].startsWith("Teraz wszystko stoi"), [a, b2]); await push('[data-works3="1"]'); await push('[data-shape3="cow"]'); await sleep(300); check("scale: a cow has nothing that turns", await run('return document.getElementById("move3").hidden'));
  await size(390, 844, true); await sleep(200); check("scale: the buttons fit on a phone", await run("return document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.swap')].filter((b) => b.offsetParent).every((b) => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().height >= 34)"));
  check("scale: no errors on the page", !errors.length, errors);
}

async function expert({ before, send, run, size, open, enter3d, errors, academy }) {
  await before(SMALL);
  await size(1280, 900, false); await open("pl");
  const type = async (id, text) => {                          // a real click, real keys
    const at = await run(`const e = document.getElementById("${id}"); e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }`);
    for (const t of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type: t, ...at, button: "left", clickCount: 1 });
    await send("Input.insertText", { text });
    for (const t of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type: t, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await sleep(120);
    return run(`const e = document.getElementById("${id}"); return { v: e.value, bad: e.parentNode.classList.contains("is-bad") }`);
  };
  const text = (id) => run(`return document.getElementById("${id}").textContent.replace(/\\u00a0/g, " ")`), near = (a, b, e) => Math.abs(a - b) < e;
  check("units beside the percentages in 2D", (await text("out-speed")) === "85%" && (await run('return [...document.querySelectorAll(".swap--unit")].find((b) => b.offsetParent).innerText.replace(/[\\u00a0\\s]+/g, " ").trim()')) === "0,90 m/s" && (await text("out-visc")) === "3% (155 mm²/s)", [await text("out-speed"), await text("out-visc")]);
  check("fields are hidden until expert mode is on", await run(`return !document.getElementById("ty-in-speed").offsetParent`));
  await run(`document.querySelector("#controls [data-expert]").click()`);
  let a = await type("ty-in-speed", "0,5"), c = await run("return __wt.sim.ctl");
  check("2D: wind typed with a comma", a.v === "0,50" && !a.bad && near(c.speed, 40, 0.01) && (await run("return __wt.sim.u0")) > 0.0449, [a, c]);
  a = await type("ty-in-visc", "500"); check("2D: viscosity typed in", !a.bad && near((await run("return __wt.sim.nu")) / 0.0522, 1, 0.01), a);
  a = await type("ty-in-aoa", "-12.5"); check("2D: a negative angle with a decimal turns the shape", a.v === "−12,5" && (await run("return __wt.sim.parts[0].aoa")) === -12.5, a);
  // the wide ranges: any wind up to 278 m/s (1000 km/h), the same Reynolds number on the grid
  a = await type("ty-in-speed", "5000"); check("too much: the nearest possible value and a red frame", a.v === "278" && a.bad, a);
  a = await type("ty-in-speed", "abc"); check("not a number: nothing changes", a.v === "278" && a.bad, a);
  a = await type("ty-in-visc", "15"); c = await run("return { u: __wt.sim.u0, nu: __wt.sim.nu, note: document.getElementById('wide-note').textContent, hidden: document.getElementById('wide-note').hidden }");
  check("2D: 278 m/s in real air, in small steps of the grid", a.v === "15" && !a.bad && near(c.u, 0.06, 1e-9) && near(c.u / c.nu / (278 * (0.1 / 116) / 15e-6), 1, 0.001), [a, c]);
  check("2D: a note says where the limit is and that the smallest eddies are estimated", !c.hidden && /do 1000.km\/h/.test(c.note) && /360.km\/h/.test(c.note) && c.note.includes("szacuje"), c);
  a = await type("ty-in-aoa", "170"); check("2D: any angle", a.v === "170" && !a.bad && (await run("return __wt.sim.parts[0].aoa")) === 170, a);
  await type("ty-in-aoa", "12"); await run(`const t0 = performance.now(); while (performance.now() - t0 < 15000 && !document.getElementById("ro-drag-num").textContent) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 1500))`);
  c = await run(`const g = (i) => document.getElementById(i).textContent.replace(/\\u00a0/g, " "), S = __wt.sim; return { drag: g("ro-drag-num"), lift: g("ro-lift-num"), re: g("ro-re"), legend: g("lg-mid"), L: S.charLength(), bad: S.unstable() }`);
  const read = (x) => { const m = /^\((C[dl]) (−?)([\d,]+); (−?)([\d,]+) (MN|kN|N|mN|µN)\)$/.exec(x) || []; return { c: +(m[3] || "x").replace(",", "."), f: +(m[5] || "x").replace(",", ".") * { MN: 1e6, kN: 1e3, N: 1, mN: 1e-3, "µN": 1e-6 }[m[6]] }; };
  const d = read(c.drag), l = read(c.lift), one = 0.5 * 1.2 * 278 * 278 * c.L * 0.1 / 116 * 0.1;
  check("2D: drag and lift as a coefficient and a force that belong together", near(d.f / (d.c * one), 1, 0.05) && near(l.f / (l.c * one), 1, 0.05) && d.c > 0.05 && !c.bad, [c, d, l]);
  check("2D: big numbers in groups, the wind on the colour scale", /^\d+ \d{3}$/.test(c.re) && c.legend === "wiatr (278 m/s)", c);
  // what the numbers are like
  const like = async (u, v) => { await type("ty-in-speed", String(u)); await type("ty-in-visc", String(v)); return [await text("like-in-speed"), await text("like-in-visc")].join(" | "); };
  a = [await like(0.2, 1), await like(5, 15), await like(12, 31), await like(20, 95), await like(100, 5000), await like(250, 15)].join(" / ");
  check("a comparison with real winds and fluids under the sliders", a === "0,7 km/h, cisza | jak woda / 18 km/h, łagodny wiatr | jak powietrze / 43 km/h, silny wiatr | między powietrzem (15) a oliwą (90) / 72 km/h, sztorm | jak oliwa / 360 km/h, huragan | między gliceryną (1100) a gęstym miodem (10 000) / 900 km/h, mniej więcej tak lecą samoloty pasażerskie | jak powietrze".replace(/ (?=000\))/g, " "), a);
  // the sliders reach as far as the typed values
  const slide = (id, v) => run(`const s = document.getElementById("${id}"); s.value = ${v}; s.dispatchEvent(new Event("input", { bubbles: true })); await new Promise((r) => setTimeout(r, 60)); const f = document.getElementById("ty-${id}"); return [f ? f.value : "", +s.value, s.getAttribute("aria-valuetext")]`);
  a = [await slide("in-speed", 1000), await slide("in-speed", 0), await slide("in-speed", 500)]; check("2D: the slider of the wind goes from 0.1 to 278 m/s, each tenfold as long as the next", a[0][0] === "278" && a[1][0] === "0,10" && a[2][0] === "5,27" && a[2][2] === "5,27 m/s", a);
  a = [await slide("in-visc", 0), await slide("in-visc", 1000)]; check("2D: the slider of the viscosity goes from water to honey", a[0][0] === "1" && /^10.000$/.test(a[1][0]) && (await run("return __wt.sim.nu")) > 0, a);
  a = await slide("in-aoa", -170); check("2D: the slider of the angle goes all the way round", a[0] === "−170" && (await run("return __wt.sim.parts[0].aoa")) === -170, a); await slide("in-aoa", 12);
  await type("ty-in-visc", "15"); await type("ty-in-speed", "1"); a = [await run("return +document.getElementById('in-speed').value"), await slide("ty-re-bar", 700), await run("return document.getElementById('ty-re').value"), await run("return document.getElementById('ro-re').textContent")];
  check("2D: a typed value moves the slider, and the Reynolds number has one too", near(a[0], 1000 * Math.log(10) / Math.log(2780), 0.5) && parseFloat(a[2].replace(/\s/g, "").replace(",", ".")) > 10, a);
  await type("ty-in-speed", "100"); await type("ty-in-visc", "15"); await type("ty-in-aoa", "12");
  // the wind behind a cylinder pushes it up and down in turns: the word and the number have to say the same at every moment
  c = await run(`document.querySelector('[data-shape="circle"]').click(); const seen = new Set(), wrong = [], g = (i) => document.getElementById(i).textContent;
    for (let i = 0; i < 160; i++) { await new Promise((r) => setTimeout(r, 40)); const n = g("ro-lift-num"), w = g("ro-lift-word"); if (!n) continue; const v = +n.replace("−", "-").replace(",", ".").replace(/^\\(Cl\\s*(-?[\\d.]+).*$/, "$1") * 3; seen.add(w); if ((w === "w górę" && !(v > 0.38)) || (w === "w dół" && !(v < -0.38))) wrong.push(w + " " + n); }
    document.querySelector('[data-shape="airfoil"]').click(); return { seen: [...seen], wrong: wrong.slice(0, 5) }`);
  check("2D: the word and the number never disagree", c.seen.length > 1 && !c.wrong.length, c);
  a = await type("ty-in-visc", "10 000"); check("2D: honey, ten thousand typed with a space", /^10.000$/.test(a.v) && !a.bad && (await run("return __wt.sim.nu")) < 0.6001, a);
  await academy(); await run(`__wt.course.go("10.1")`); a = await run("const g = (x) => document.getElementById(x); return [!g('controls').offsetParent, !g('academy-hud').hidden].join()"); check("a lesson puts the sliders and the fields of the sandbox away", a === "true,true", a);
  await run(`document.getElementById("mode-quiz").click()`); check("a question does not show the wind on the colour scale", !(await text("lg-mid") + await text("lg-hi")).includes("m/s"), await text("lg-mid"));
  await run(`document.getElementById("mode-sandbox").click()`); c = await run("return [document.getElementById('ty-in-speed').value, document.getElementById('ty-in-visc').value]"); check("back in the sandbox everything is as it was typed", c[0] === "100" && /^10.000$/.test(c[1]), c);
  await run(`document.querySelector("#controls [data-expert]").click()`); c = await run("return { ...__wt.sim.ctl, u: __wt.sim.u0, out: document.getElementById('out-speed').textContent.replace(/\\u00a0/g, ' ') }"); check("without expert mode the sliders tell the truth again, and are short", (await run("const s = document.getElementById('in-speed'); return [s.min, s.max, s.value, s.step].join()")) === "20,100,100,1" && c.speed === 100 && c.visc === 100 && c.u === 0.09 && c.out === "100%", c);
  await run(`document.querySelector("#controls [data-expert]").click()`); await type("ty-in-visc", "300");
  a = await type("ty-re", "50"); await run(`const t0 = performance.now(); while (performance.now() - t0 < 5000 && Math.abs(+document.getElementById("ro-re").textContent - 50) > 1) await new Promise((r) => setTimeout(r, 50))`); check("2D: a Reynolds number sets the viscosity", !a.bad && near(+(await text("ro-re")), 50, 1.1), [a, await text("ro-re")]);
  a = await run("const k = __wt.sim.ctl.preset; return [k, document.getElementById('tool-draw').getAttribute('aria-pressed')].join()");
  await run(`document.getElementById("ty-in-speed").focus()`); await send("Input.dispatchKeyEvent", { type: "keyDown", key: "e", code: "KeyE", text: "e" });
  check("letters typed into a field are not shortcuts", (await run("const k = __wt.sim.ctl.preset; return [k, document.getElementById('tool-draw').getAttribute('aria-pressed')].join()")) === a);
  if (!(await enter3d())) { check("3D starts (this check needs a browser with WebGPU)", false); return; }
  a = await type("ty-in3-visc", "15,1"); c = await run("return __wt.three.debug.ctl"); check("3D: the viscosity of real air", a.v === "15,1" && near(c.visc, 6.66, 0.02), [a, c.visc]);
  a = await type("ty-in3-yaw", "−37,5"); check("3D: turned by typing", (await run("return __wt.three.debug.ctl.yaw")) === -37.5, a);
  a = await type("ty-in3-at", "62"); check("3D: the slice moves by typing", (await run("return __wt.three.debug.ctl.at")) === 62, a);
  a = await type("ty3-re", "400"); check("3D: a Reynolds number sets the viscosity", near(await run("return __wt.three.debug.stats.Re"), 400, 1), a);
  a = [await type("ty-in3-speed", "278"), await type("ty-in3-visc", "15")];
  await run(`const t0 = performance.now(); while (performance.now() - t0 < 25000 && !(__wt.three.debug.stats.settled && document.getElementById("ro-drag-num").textContent)) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 900))`);
  c = await run(`const g = (i) => document.getElementById(i).textContent.replace(/\\u00a0/g, " "), D = __wt.three.debug; return { drag: g("ro-drag-num"), area: D.body.area, Re: D.stats.Re, u: D.sim.u0, force: [...D.force], note: g("wide3-note"), hidden: document.getElementById("wide3-note").hidden }`);
  check("3D: 278 m/s in real air", a.every((x) => !x.bad) && near(c.u, 0.09, 1e-6) && c.Re > 1e5 && c.force.every(Number.isFinite) && !c.hidden && c.note.includes("szacuje"), [a, c]);
  const t3 = read(c.drag); check("3D: the drag as a coefficient and a force that belong together", near(t3.f / (t3.c * 0.5 * 1.2 * 278 * 278 * c.area * 0.01), 1, 0.05), [c, t3]);
  a = [await slide("in3-speed", 0), await slide("in3-speed", 1000), await slide("in3-visc", 500), await slide("in3-yaw", 45)]; check("3D: the sliders go as far as the typed values", a[0][0] === "0,10" && a[1][0] === "278" && a[2][0] === "100" && a[3][0] === "45" && (await run("return document.getElementById('ty3-re-bar').value")) > 0, a);
  await run(`document.querySelector('[data-shape3="wing"]').click()`); a = await type("ty-in3-pitch", "−120"); check("3D: any tilt", a.v === "−120" && !a.bad && (await run("return __wt.three.debug.ctl.pitch")) === -120, a);
  await run(`document.querySelector("#controls3 [data-expert], .controls--3d [data-expert]").click()`); c = await run("const c = __wt.three.debug.ctl; return [c.speed, c.visc, c.pitch, document.getElementById('wide3-note').hidden]");
  check("3D: without expert mode everything comes back to the sliders", c[0] === 100 && c[1] >= 0 && c[2] === -25 && c[3], c);
  await run(`document.querySelector("#controls3 [data-expert], .controls--3d [data-expert]").click(); document.getElementById("mode-sandbox").click()`);
  await open("en"); check("expert mode is remembered", (await run("return document.documentElement.classList.contains('expert') && !!document.getElementById('ty-in-speed').offsetParent")) && (await run("return document.getElementById('ty-in-speed').value")) === "0.90");
  check("expert: no errors on the page", !errors.length, errors);
}

// The course, lesson after lesson, with the controls a visitor has. The tunnel may hurry (longer frames), nothing else is different.
// from, to: which lessons (none: everything around them); the ones in the 3D tunnel have their own player
const place = (id) => { const [c, n] = id.split("."); return +c * 100 + (+n || 0); };
const course = (phone, from, to) => async ({ send, run, size, open, academy, errors }) => {
  const at = phone ? "phone" : "computer", ok = (what, good, more) => check(`course on a ${at}: ${what}`, good, more);
  await size(phone ? 375 : 1280, phone ? 812 : 900, phone); await open(phone ? "en" : "pl");
  // somebody who had done twelve of the old tasks
  await run(`localStorage.setItem("gt.tunnel.academy", '{"progress":12}'); localStorage.removeItem("gt.tunnel.course")`); await open(phone ? "en" : "pl"); await academy();
  let a;
  if (!from) {
  a = await run("const c = __wt.course, was = Object.keys(c.progress.done).sort().join(' '), first = c.at.id; document.getElementById('ah-start').click(); return [was, first, c.at.id]");
  ok("progress of the old Academy is taken over, and the course starts with lesson 1", a[0] === "1.4 2.2 3.1 3.3 5.1 5.5 5.6 6.1 6.2 6.4 10.1".split(" ").sort().join(" ") && a[1] === "start" && a[2] === "1.1", a);
  }
  await run(`localStorage.removeItem("gt.tunnel.academy"); localStorage.removeItem("gt.tunnel.course")`); await open(phone ? "en" : "pl"); await academy();
  await run(`
    const id = (x) => document.getElementById(x), view = id("view"), nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const finger = (type, x, y) => view.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: "${phone ? "touch" : "mouse"}", button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y }));
    // where a place of the visitor's tunnel (x and y from 0 to 1) is on the screen
    const spot = (x, y) => { const r = view.getBoundingClientRect(), two = __wt.course.bench.sims.length > 1, n = id("canvas-wrap").clientHeight / id("canvas-wrap").clientWidth;
      if (!two) return [r.left + x * r.width, r.top + (1 - y) * r.height];
      const h = r.width / 2 / r.height; return [r.left + x * r.width, r.top + r.height * (0.75 + (0.5 - y) * Math.min(1, h))]; };
    window.hand = {
      nap,
      tap(x, y) { finger("pointerdown", ...spot(x, y)); finger("pointerup", ...spot(x, y)); },
      line(list) { finger("pointerdown", ...spot(...list[0])); for (const p of list.slice(1)) finger("pointermove", ...spot(...p)); finger("pointerup", ...spot(...list.at(-1))); },
      // the sample solutions of course.js, done with the controls on the page
      bench: new Proxy({}, { get: (o, k) => (k === "set" ? (key, v) => { if (key === "shape") document.querySelector('[data-lab="' + v + '"]').click(); else { const i = id("knob-" + key); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); } } : k === "look" ? (x, y) => hand.tap(x, y) : k === "go" ? () => id("race").click() : Reflect.get(__wt.course.bench, k)) }),
      async until(what, ms) { const t = performance.now(); while (performance.now() - t < ms) { if (what()) return true; if (__wt.course.full) __wt.course.frame(40, performance.now(), 40); await nap(0); } return !!what(); },
    };`);
  const ids = await run("return WindTunnelCourse.LESSONS.filter((l) => !l.d3).map((l) => l.id)");
  for (const id of ids.filter((id) => from && place(id) >= place(from) && place(id) < place(to))) {
    // the picture covers the whole tunnel: in an even wind, without smoke, all its corners have one colour (the middle one of a small square, so a thin ring of sound that passes there in 11.4 does not count)
    const even = await run(`const c = __wt.course, g = (x) => document.getElementById(x), v = g("view"), smoke = document.querySelector("#btn-smoke"); c.go("${id}", { anew: true }); document.querySelector(".lesson__skip").click(); document.querySelector("[data-field=speed]").click(); await hand.nap(250);
      smoke.click(); g("btn-pause").click(); c.bench.restart(); for (const S of c.bench.sims) S.resetFlow(); c.frame(16, performance.now(), 0); const x = v.getContext("2d"), at = [[0.03, 0.04], [0.97, 0.04], [0.97, 0.46], [0.75, 0.55], [0.03, 0.96], [0.72, 0.97], [0.97, 0.96]].map(([a, b]) => { const d = x.getImageData(Math.round(a * v.width) - 5, Math.round(b * v.height) - 5, 11, 11).data; return [0, 1, 2].map((k) => d.filter((_, i) => i % 4 === k).sort()[60]); });
      smoke.click(); g("btn-pause").click(); c.go("${id}", { anew: true }); return at.every((p) => p.every((q, k) => Math.abs(q - at[0][k]) < 12)) ? "" : JSON.stringify(at);`);
    ok(`lesson ${id}: the picture fills the tunnel`, !even, even);
    const r = await run(`
      const c = __wt.course, L = WindTunnelCourse.lesson("${id}"), g = (x) => document.getElementById(x), bad = [], need = (what, yes) => { if (!yes) bad.push(what); };
      if (c.at.id !== "${id}") c.go("${id}");
      need("starts with the guess", c.at.step === 0 && g("bench").hidden && document.querySelectorAll(".q-opt").length === L.guess[0]);
      document.querySelectorAll(".q-opt")[L.guess[1]].click(); need("the guess opens the tunnel", c.at.step === 1 && !g("bench").hidden);
      await hand.nap(60); need("the probe has its number", !L.probe || (!g("probe-tag").hidden && (["spin", "way"].includes(L.show[0]) ? /\\S/ : /\\d/).test(g("probe-tag").textContent)));
      g("ah-next").click(); need("a good guess is praised", c.at.step === 2 && !!document.querySelector(".callout.is-ok")); g("ah-next").click(); need("the task", c.at.step === 3 && !c.at.parts.some(Boolean) && !g("ah-next"));
      for (let k = 0; k < L.parts.length; k++) {
        const p = L.parts[k];
        if (p.num) {
          const say = (v) => { const i = g("sum-" + k); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); i.form.requestSubmit(); return document.querySelector(".sum__say").textContent; };
          need("no number", say("abc").length > 4); const trap = say(String(p.num.traps[0][0])); need("a known mistake gets a hint", trap.length > 12 && !c.at.parts[k]);
          say(String(L.solve[k]).replace(".", ",")); need("the right number", !!c.at.parts[k]); continue;
        }
        if (L.measure) { for (const x of L.solve[0](c.bench)) { hand.bench.set(Object.keys(L.knobs)[0], x); g("measure").click(); await hand.until(() => !c.bench.job, 20000); } await hand.until(() => document.querySelectorAll(".ch-dot").length === c.bench.points.length, 1500);
          need("the points are on the chart", document.querySelectorAll(".ch-dot").length === c.bench.points.length && c.bench.points.length >= 2); }
        const line = (x0, y0, x1, y1) => hand.line(Array.from({ length: 13 }, (v, q) => [x0 + (x1 - x0) * q / 12, y0 + (y1 - y0) * q / 12]));
        if (L.id === "4.3") line(0.28, 0.5, 0.67, 0.5);       // a long fin
        else if (L.id === "4.6") line(0.25, 0.34, 0.25, 0.66);   // a wall across the wind
        else if (L.id === "5.5" && k === 1) { const [X, Y] = WindTunnelLab.onWing({ a: 5 }, 0.95, 0); line(X / 2, Y, X / 2 + 0.065, Y - 0.09); }       // a flap
        else if (L.id === "3.6") {                            // a cover drawn by hand: a round nose, a long tail, and the inside filled
          const cells = (X, Y) => [X / 2, 0.5 + Y], top = [], low = []; for (let q = 0; q <= 26; q++) { const X = 0.48 + q * 0.026, Y = X < 0.58 ? 0.11 * Math.sqrt(Math.max(0, 1 - ((0.58 - X) / 0.1) ** 2)) : X < 0.74 ? 0.11 : Math.max(0, 0.11 * (1 - ((X - 0.74) / 0.4) ** 1.6)); top.push(cells(X, Y)); low.push(cells(X, -Y)); }
          hand.line(top); hand.line(low); for (let f = 0.75; f > 0; f -= 0.25) { hand.line(top.map(([x, y]) => [x, 0.5 + (y - 0.5) * f])); hand.line(low.map(([x, y]) => [x, 0.5 + (y - 0.5) * f])); } hand.line(top.map(([x]) => [x, 0.5]));
        }
        else if (!L.measure) { const act = L.solve[k], seek = act(hand.bench); if (seek) for (let t = 0; t < 24 && !c.at.parts[k]; t++) { await hand.until(() => c.at.parts[k], 500); if (!c.at.parts[k]) seek(hand.bench); } }
        if (!(await hand.until(() => c.at.parts[k], L.scene(c.bench.v).swift ? 60000 : 30000))) need("part " + (k + 1) + " is done: " + document.querySelector(".goal__now").textContent + ", samples " + c.bench.main.lab.n + " of " + c.bench.need, false);
      }
      const all = L.parts.every((p, k) => c.at.parts[k]);
      if (!all) return { bad, at: JSON.stringify(c.bench.v) };
      const words = document.querySelector("#ah-done .callout").textContent; need("the words after the task have their numbers: " + words, !/[{}]|NaN|undefined/.test(words)); if (L.tone) {                                           // the tone: the pitch the sum gives, with a little of the octave above, and it ends by itself
        const AC = window.AudioContext, heard = []; window.AudioContext = class extends AC { createOscillator() { const q = super.createOscillator(), start = q.start.bind(q), stop = q.stop.bind(q); q.frequency.linearRampToValueAtTime = (v, t) => { heard.push(Math.round(v)); return AudioParam.prototype.linearRampToValueAtTime.call(q.frequency, v, t); }; q.start = (t) => { heard.push("start"); start(t); }; q.stop = (t) => { heard.push("stop"); stop(t); }; return q; } };
        need("a button for the tone", !!g("listen")); g("listen").click(); await hand.nap(200); need("the tone sounds: " + heard, heard.join() === "400,start,stop,800,start,stop"); window.AudioContext = AC;
      }
      need("remembered", JSON.parse(localStorage.getItem("gt.tunnel.course")).done["${id}"] === 1);
      g("ah-next").click(); need("what to take home", c.at.step === 4 && !!document.querySelector(".keep") && document.querySelectorAll(".more a").length >= 1 && !/[{}]/.test(g("academy-hud").textContent));
      const ratio = c.bench.sims.length > 1 ? c.bench.ratio() : undefined; g("ah-next").click(); return { bad, ratio, next: c.at.id };`).catch((e) => ({ bad: [String(e)] }));
    ok(`lesson ${id}`, !r.bad.length, r);
  }
  if (from) { check(`course on a ${at}: no errors on the page`, !errors.length, errors); return; }
  // ---- tests: too few right answers, then enough
  a = await run(`const c = __wt.course, g = (x) => document.getElementById(x), out = [];
    const take = (n, miss) => { c.go(n + ".T", { anew: true }); const keys = WindTunnelCourse.TESTS[n]; keys.forEach((k, q) => { document.querySelectorAll(".q-opt")[q < miss ? (k + 1) % 3 : k].click(); g("ah-next").click(); }); };
    for (const n of [1, 2, 3, 4, 5, 6, 10, 11]) { take(n, 2); const again = document.querySelectorAll(".cert__again .btn").length; out.push([c.at.passed, c.at.score, again >= 1, !!c.progress.done[n + ".T"]].join()); g("ah-again").click(); out.push(c.at.q); take(n, 1); out.push([c.at.passed, c.at.score, !!c.progress.done[n + ".T"], c.progress.tests[n]].join()); }
    take(1, 5); out.push(c.at.passed, c.progress.tests[1]); return out.join(" ")`);
  ok("tests need four of five, name the lessons to go over, and keep the best score", a === Array(8).fill("false,3,true,false 0 true,4,true,4").join(" ") + " false 4", a);
  // ---- what was answered wrong comes back the next day, then after three days, then after seven
  a = await run(`const c = __wt.course, g = (x) => document.getElementById(x), days = (n) => { for (const k in c.progress.again) c.progress.again[k].d -= n; }, out = [], all = () => Object.values(c.progress.again), day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
    const answer = (wrong) => { const list = c.at.list; list.forEach((id, q) => { const [n, k] = id.split("."), key = WindTunnelCourse.TESTS[n][k]; document.querySelectorAll(".q-opt")[wrong.includes(q) ? (key + 1) % 3 : key].click(); g("ah-next").click(); }); return list.length; };
    c.go("1.1"); out.push(all().length, !g("ah-due"), all().every((o) => o.g === 1 && o.d === day + 1)); days(1); c.go("1.1"); out.push(/19/.test(g("ah-due").textContent)); g("ah-due").click(); out.push(answer([9]), c.at.score, !!g("ah-more"), all().filter((o) => o.g === 3 && o.d === day + 3).length, all().filter((o) => o.g === 1 && o.d === day + 1).length);
    g("ah-more").click(); out.push(answer([]), !g("ah-more"), c.due().length); g("ah-again").click(); out.push(c.at.id); days(3); c.go("1.1"); g("ah-due").click(); answer([]); g("ah-more").click(); answer([]); out.push(all().filter((o) => o.g === 7).length); days(7); c.go("1.1"); g("ah-map").click(); out.push(!!g("map-due")); g("map-due").click(); answer([]); if (g("ah-more")) { g("ah-more").click(); answer([]); } out.push(all().length, JSON.stringify(JSON.parse(localStorage.getItem("gt.tunnel.course")).again)); return out.join()`);
  ok("questions answered wrong come back after 1, 3 and 7 days, ten at a time, and then stay away", /^19,true,true,true,10,9,true,9,1,9,true,0,1\.1,18,true,1,\{"\d+\.\d":\{"d":\d+,"g":7\}\}$/.test(a), a);
  // ---- coming back, languages, colours, the keyboard, the toolbar
  a = await run(`const c = __wt.course, g = (x) => document.getElementById(x); c.go("2.1", { anew: true }); document.querySelector(".lesson__skip").click(); hand.bench.set("visc", 20); await hand.nap(80); g("mode-sandbox").click(); await hand.nap(150); const sandbox = [__wt.sim.bbox !== null, g("bench").hidden, !!g("gauges").offsetParent, g("strip-a").hidden, g("probe-tag").hidden].join();
    g("mode-academy").click(); await hand.nap(150); return [sandbox, c.at.id, c.at.step, c.bench.v.visc, g("knob-visc").value].join()`);
  ok("leaving and coming back keeps the step and the slider", a === "true,true,true,true,true,2.1,1,20,20", a);
  await open(phone ? "en" : "pl"); await academy(); await run("document.getElementById('ah-start').click()"); ok("after a reload the course goes on where it was", (await run("return [__wt.course.at.id, Object.keys(__wt.course.progress.done).length].join()")) === "2.1,8", await run("return [__wt.course.at.id, Object.keys(__wt.course.progress.done).length].join()"));
  a = await run(`const g = (x) => document.getElementById(x), nap = (ms) => new Promise((r) => setTimeout(r, ms)), c = __wt.course, out = []; c.go("3.5"); document.querySelector(".lesson__skip").click(); const was = g("ah-title").textContent; g("btn-lang").click(); await nap(80); out.push(c.at.step === 1, g("ah-title").textContent !== was); g("btn-lang").click(); await nap(80); out.push(g("ah-title").textContent === was); g("btn-theme").click(); await nap(80); g("btn-theme").click();
    g("btn-pause").click(); await nap(80); const s = c.bench.main.steps || 0, k = c.bench.main.ux.slice(4000, 4200).join(); await nap(150); out.push(c.bench.main.ux.slice(4000, 4200).join() === k); g("btn-pause").click(); await nap(200); out.push(c.bench.main.ux.slice(4000, 4200).join() !== k); g("btn-reset").click(); return out.join()`);
  ok("both languages, both colours, pause and restart work inside a lesson", a === "true,true,true,true,true", a);
  await run(`const c = __wt.course; c.go("1.4", { anew: true }); document.querySelector(".lesson__skip").click(); document.activeElement.blur()`); const was = await run("return [__wt.course.bench.spot.x, __wt.course.bench.spot.y]");
  for (const k of ["ArrowRight", "ArrowDown"]) for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code: k });
  a = await run("return [__wt.course.bench.spot.x, __wt.course.bench.spot.y]"); ok("the arrows move the probe", a[0] > was[0] && a[1] < was[1], [was, a]);
  await run(`document.getElementById("ah-map").click()`); await sleep(150); a = await run(`const r = document.querySelector(".map__row.is-now"), m = document.getElementById("modal-course"), b = r.getBoundingClientRect(), v = document.getElementById("course-body").getBoundingClientRect(); const good = [m.open, r.dataset.go, m.scrollTop, b.top >= v.top && b.bottom <= v.bottom + 1]; document.querySelector('[data-go="3.2"]').click(); return [...good, m.open, __wt.course.at.id].join()`);
  ok("the map shows where you are and takes you elsewhere", a === "true,1.4,0,true,false,3.2", a);
  // ---- a file of the course does not come: a word about it, and a button that helps
  await send("Network.enable"); await send("Network.setCacheDisabled", { cacheDisabled: true }); await send("Network.setBlockedURLs", { urls: ["*lessons.js*"] }); await open(phone ? "en" : "pl");
  a = await run(`const g = (x) => document.getElementById(x), nap = (ms) => new Promise((r) => setTimeout(r, ms)); g("mode-academy").click(); for (let i = 0; i < 80 && !g("ah-retry"); i++) await nap(60); return [!!g("ah-retry"), !__wt.course, !/ac_/.test(g("academy-hud").textContent), g("academy-hud").textContent.length > 30].join()`);
  await send("Network.setBlockedURLs", { urls: [] });
  a += "," + await run(`const g = (x) => document.getElementById(x); g("ah-retry").click(); for (let i = 0; i < 80 && !__wt.course; i++) await new Promise((r) => setTimeout(r, 60)); return [!!__wt.course, __wt.course && __wt.course.progress.at].join()`);
  ok("without the network: a message, and trying again helps", a === "true,true,true,true,true,3.2", a);
  a = await run(`const c = __wt.course; c.progress.done["1.1"] = 1; document.getElementById("privacy-clear").click(); await new Promise((r) => setTimeout(r, 200)); return [localStorage.getItem("gt.tunnel.course"), Object.keys(c.progress.done).length, c.at.id, c.at.step].join()`);
  ok("deleting the local data deletes the progress too, and the course begins anew", a === ",0,start,0", a);
  check(`course on a ${at}: no errors on the page`, !errors.length, errors);
};

// The first card of the Academy: the switch of the real exam and what it changes, the better diploma, clearing the progress.
const starts = (phone) => async ({ run, size, open, academy, errors }) => {
  const at = phone ? "phone" : "computer", lang = phone ? "en" : "pl", ok = (what, good, more) => check(`first card on a ${at}: ${what}`, good, more), G = "const g = (x) => document.getElementById(x), c = __wt.course, nap = (ms) => new Promise((r) => setTimeout(r, ms)), kept = () => JSON.parse(localStorage.getItem('gt.tunnel.course')); ";
  await size(phone ? 375 : 1280, phone ? 812 : 900, phone); await open(lang); await run("localStorage.removeItem('gt.tunnel.course')"); await open(lang); await academy();
  let a = await run(G + `await nap(400); const out = [c.at.id, g("ah-real").getAttribute("aria-pressed"), !document.querySelector(".wipe"), !!g("view").offsetParent, c.bench.main.steps > 0 || __wt.fps !== 0, g("bench").hidden]; g("ah-start").click(); out.push(c.at.id, c.at.step); g("mode-sandbox").click(); await nap(150); g("mode-academy").click(); await nap(150); out.push(c.at.id); return out.join()`);
  ok("a newcomer starts with lesson 1.1, and later comes back right to the lesson", a === "start,false,true,true,true,true,1.1,0,1.1", a);
  // ---- the switch
  a = await run(G + `const skip = () => document.querySelector(".lesson__nav .linkish"), out = []; c.go("1.2"); c.at.pick = 0; for (let k = 1; k < 4; k++) c.step(k); out.push(!!skip()); skip().click(); out.push(c.at.step); c.openMap(); g("map-real").click(); await nap(50); out.push(g("map-real").getAttribute("aria-pressed"), document.activeElement.id, c.at.step, c.at.reach, !skip(), !!document.querySelector(".no-skip")); g("modal-course").close(); c.step(4); out.push(c.at.step, document.querySelectorAll(".steps button")[4].disabled, kept().real); return out.join()`);
  ok("switched on from the map it takes back a skipped task, and no task can be skipped any more", a === "true,4,true,map-real,3,3,true,true,3,true,true", a);
  await open(lang); await academy();
  a = await run(G + `const out = [g("ah-real").getAttribute("aria-pressed")]; g("ah-real").click(); out.push(document.activeElement.id, kept().real); g("ah-real").click(); out.push(kept().real); const words = g("ah-real-say").textContent; g("btn-lang").click(); await nap(80); out.push(g("ah-real-say").textContent !== words, c.at.id); g("btn-lang").click(); await nap(80); c.progress.done["1.1"] = 1; c.go("1.1", { anew: true }); c.at.pick = 0; for (let k = 1; k < 4; k++) c.step(k); document.querySelector(".lesson__nav .linkish").click(); out.push(c.at.step); return out.join()`);
  ok("it is remembered, can be switched both ways, and a task that is done does not stop anybody", a === "true,ah-real,false,true,true,start,4", a);
  // ---- the exam
  await run(`window.exam = (wrong) => { const g = (x) => document.getElementById(x), c = __wt.course; c.go("12.E", { anew: true }); g("ah-next").click(); for (let q = 0; q < 20; q++) { const it = c.at.set[q], [n, k] = it.id.split("."), key = n === "E" ? WindTunnelCourse.EXAM.keys[k] : WindTunnelCourse.TESTS[n][k]; document.querySelectorAll(".q-opt")[it.mix.indexOf(q < wrong ? (key + 1) % 3 : key)].click(); g("ah-next").click(); } return [c.at.score, c.at.passed, c.progress.top ? c.progress.top.n : 0, c.progress.exam.n].join(" "); }`);
  a = await run(G + `const out = []; c.go("12.E"); out.push(/66/.test(g("ah-lacks").textContent), document.querySelectorAll(".cert__again .btn").length); g("ah-next").click(); out.push(c.at.id); c.go("12.E"); g("ah-real").click(); g("ah-next").click(); document.querySelectorAll(".q-opt")[0].click(); c.openMap(); g("map-real").click(); g("modal-course").close(); out.push(!!g("ah-lacks"), !document.querySelector(".q-opt")); g("ah-real").click(); out.push(document.querySelectorAll(".q-opt").length); return out.join()`);
  ok("the real exam waits for every lesson and test and shows the first ones missing, the ordinary one goes on where it was", a === "true,3,1.2,true,true,3", a);
  a = await run(G + `const out = [exam(1), !!g("ah-better")]; for (const l of WindTunnelCourse.LESSONS) c.progress.done[l.id] = 1; for (const n in WindTunnelCourse.TESTS) c.progress.done[n + ".T"] = 1; c.go("12.E", { anew: true }); g("ah-real").click(); out.push(!g("ah-lacks"), exam(5), exam(4), !g("ah-better"), exam(2)); g("ah-again").click(); g("ah-real").click(); out.push(exam(0)); return out.join()`);
  ok("only a real exam that is passed earns the better diploma, and its best result stays", a === "19 true 0 19,true,true,15 false 0 19,16 true 16 19,true,18 true 18 19,20 true 18 20", a);
  await open(lang); await academy();
  a = await run(G + `const out = []; c.go("12.E"); g("ah-diploma").click(); await nap(200); const say = WindTunnelLessons[document.documentElement.lang].ui, cv = document.querySelector("canvas.diploma"), px = (x, y) => [...cv.getContext("2d").getImageData(x, y, 1, 1).data.slice(0, 3)].join(" "), plain = (s) => s.replace(/\u00a0/g, " "); out.push(px(cv.width / 2, 36), px(1546, 566) !== "255 255 255", plain(g("diploma-kind").textContent) === say.diploma_real, say.dip_real[0] + say.dip_real.slice(-1));
    const name = g("diploma-name"); name.value = "W".repeat(40); name.dispatchEvent(new Event("input", { bubbles: true })); out.push([...cv.getContext("2d").getImageData(1400, 600, 30, 140).data].every((v) => v === 255)); let got = ""; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { got = this.download; }; g("diploma-get").click(); for (let i = 0; i < 60 && !got; i++) await nap(50); HTMLAnchorElement.prototype.click = click; out.push(got === say.diploma_file_real); g("modal-diploma").close(); c.openMap(); out.push(/18.*20/.test(document.querySelector('[data-go="12.E"]').textContent)); g("modal-course").close(); return out.join()`);
  ok("the better diploma has a gold frame, a seal and a note in brackets, also after a reload", a === "199 138 26,true,true,(),true,true,true", a);
  // ---- clearing the progress
  a = await run(G + `localStorage.setItem("gt.tunnel.academy", '{"progress":12}'); localStorage.setItem("gt.tunnel.own.test", "1"); c.progress.real = true; c.openMap(); const q = (s) => document.querySelector("#course-body " + s), out = [], mid = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }; q(".wipe__ask").click(); await nap(60); out.push(q(".wipe__box").dataset.ask, document.activeElement.className.includes("wipe__no"), c.progress.exam.n); q(".wipe__no").click(); out.push(!q(".wipe__box"), c.progress.exam.n);
    q(".wipe__ask").click(); await nap(400); const spot = mid(q(".wipe__yes")), hit = document.elementFromPoint(...spot).closest("button"); out.push(hit === q(".wipe__yes")); hit.click(); await nap(400); out.push(q(".wipe__box").dataset.ask, c.progress.exam.n, document.activeElement.className.includes("wipe__no")); const box = q(".wipe__two").getBoundingClientRect(), two = [q(".wipe__yes"), q(".wipe__no")].map((e) => e.getBoundingClientRect().left < box.left + box.width / 2); out.push(two.join(" ")); q(".wipe__yes").click(); await nap(100); const s = kept(); out.push(g("modal-course").open, c.at.id, Object.keys(s.done).length, Object.keys(s.tests).length, Object.keys(s.again).length, s.exam, s.top, s.at, s.real, !document.querySelector("#academy-hud .wipe"), !!document.querySelector("#academy-hud .callout.is-ok"), localStorage.getItem("gt.tunnel.own.test")); return out.join()`);
  ok("the progress goes only after two questions, whose buttons change places, and nothing else goes with it", a === "1,true,20,true,20,true,2,20,true,true false,false,start,0,0,0,,,1.1,true,true,true,1", a);
  await open(lang); await academy(); a = await run(G + `return [Object.keys(c.progress.done).length, c.progress.real, !document.querySelector(".wipe"), !!document.querySelector("#academy-hud .callout")].join()`);
  ok("and it is still gone after a reload", a === "0,true,true,false", a);
  await run(G + `localStorage.setItem("gt.tunnel.course", '{"v":1,"done":{"1.1":1},"exam":{"n":99,"d":"x"},"top":{"n":3,"d":"2027-01-01"},"real":"yes","at":"1.2"}')`); await open(lang); await academy();
  a = await run(G + `return [c.progress.exam, c.progress.top, c.progress.real, c.at.id, !!document.querySelector(".wipe__ask")].join()`); ok("a damaged record gives no diploma", a === ",,false,start,true", a);
  ok("no errors on the page", !errors.length, errors);
};

// what a visitor does in the 3D tunnel of a lesson: the sliders, the tiles, a click on the slice
const grip = (phone) => `
  const g = (x) => document.getElementById(x), nap = (ms) => new Promise((r) => setTimeout(r, ms)), view = g("view3d"), b = () => __wt.course.bench;
  const finger = (type, x, y) => view.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: "${phone ? "touch" : "mouse"}", button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y }));
  window.hand = {
    nap, async until(what, ms) { const t = performance.now(); while (performance.now() - t < ms) { if (what()) return true; await nap(40); } return !!what(); },
    set(k, v) { const i = g("knob-" + k); if (i) { i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); } else document.querySelector(k === "shape" ? '[data-lab="' + v + '"]' : '[data-set="' + k + v + '"]').click(); },
    where(at) { const r = view.getBoundingClientRect(), [x, y] = __wt.three.onPage(at); return [r.left + x, r.top + y]; },
    // the probe is put down with a click on the slice; where it lands has to be where it was meant to
    far: 0, look(at) { finger("pointerdown", ...hand.where(at)); finger("pointerup", ...hand.where(at)); hand.far = Math.max(hand.far, ...b().spot.at.map((v, k) => Math.abs(v - at[k]))); },
    bench: new Proxy({}, { get: (o, k) => (k === "set" ? hand.set : k === "look" ? hand.look : Reflect.get(b(), k)) }),
    // the values of a list are set one after another, and each is measured
    async tour(list) { const L = __wt.course.lesson, keys = [...Object.keys(L.knobs || {}), ...(L.shapes ? ["shape"] : []), ...Object.keys(L.toggle || {})]; for (let round = 0; round < 3; round++) {       // a busy card makes the page take a lighter grid, the measurements begin anew there, and so does a visitor
        const names = []; for (const x of list) { [].concat(x).forEach((v, k) => hand.set(keys[k], v)); await nap(150); names.push(L.note(b().v)); await hand.until(() => b().ready() && b().notes[L.note(b().v)], 20000); }
        if (names.every((n) => b().notes[n])) return;
      } },
  };`;
// The lessons in the 3D tunnel, with the controls a visitor has. On a phone they run on the coarsest grid, on a computer on the one the card gets.
const deep = (phone, chapter) => async ({ before, send, run, size, open, academy, errors }) => {
  const at = phone ? "phone" : "computer", ok = (what, good, more) => check(`course on a ${at}: ${what}`, good, more), grid = phone ? 48 : 0;
  if (grid) await before(`try { const k = "gt.tunnel.3d", s = JSON.parse(localStorage.getItem(k) || "{}"); s.level = ${grid}; localStorage.setItem(k, JSON.stringify(s)); } catch {}`);
  await size(phone ? 375 : 1280, phone ? 812 : 900, phone); await open(phone ? "en" : "pl"); await academy();
  await run(grip(phone));
  const until = (what, ms) => run(`return hand.until(() => ${what}, ${ms})`);
  for (const id of await run(`return WindTunnelCourse.LESSONS.map((l) => l.id).filter((id) => id.startsWith("${chapter}.") && WindTunnelCourse.lesson(id).d3)`)) {
    await run(`document.activeElement && document.activeElement.blur(); __wt.course.go("${id}", { anew: true })`);
    if (!(await until("__wt.three && __wt.three.debug.sim && !__wt.three.state().busy", 30000))) { ok("the 3D tunnel starts (this check needs a browser with WebGPU)", false); return; }
    const r = await run(`
      const c = __wt.course, L = WindTunnelCourse.lesson("${id}"), g = (x) => document.getElementById(x), bad = [], need = (what, yes) => { if (!yes) bad.push(what); }, tips = () => [...document.querySelectorAll("#tips3:not([hidden]) span:not([hidden])")].map((n) => n.textContent);
      await hand.nap(150); const still = __wt.three.debug.sim.steps; await hand.nap(200);
      need("starts with the guess, and the air waits", c.at.step === 0 && g("bench").hidden && g("probe-ring").hidden && !tips().length && document.querySelectorAll(".q-opt").length === L.guess[0] && __wt.three.debug.sim.steps === still);
      need("the controls of the 3D tab are put away", !g("controls-3d").offsetParent && !g("gauges").offsetParent && !g("btn-forces").offsetParent);
      document.querySelectorAll(".q-opt")[L.guess[1]].click(); need("the guess opens the tunnel", c.at.step === 1 && !g("bench").hidden); await hand.nap(300); const first = __wt.three.debug.sim.steps;       // a new scene counts its steps from zero
      await hand.until(() => __wt.three.debug.sim.steps > first, 4000); await hand.nap(100); need("the air flows", __wt.three.debug.sim.steps > first); need("the probe has its ring and its number", !L.probe || (!g("probe-ring").hidden && /\\d/.test(g("probe-tag").textContent)));
      g("ah-next").click(); need("a good guess is praised", c.at.step === 2 && !!document.querySelector(".callout.is-ok")); g("ah-next").click(); need("the task", c.at.step === 3 && !c.at.parts.some(Boolean) && !g("ah-next"));
      if (L.note) await hand.until(() => b0().ready(), 20000); function b0() { return c.bench; }
      const named = new Set();                                  // a stopped propeller has no arrow, so the names are gathered on the way
      for (let k = 0; k < L.parts.length; k++) {
        const p = L.parts[k]; tips().forEach((x) => named.add(x));
        if (p.num) {
          const say = (v) => { const i = g("sum-" + k); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); i.form.requestSubmit(); return document.querySelector(".sum__say").textContent; };
          const wrong = p.num.traps.map(([v]) => say(String(v).replace(".", ","))); need("every trap has its own word: " + wrong, wrong.every((w, q) => w.length > 15 && wrong.indexOf(w) === q)); need("still open", !c.at.parts[k]);
          say(String(L.solve[k]).replace(".", ",")); need("the right number", !!c.at.parts[k]); continue;
        }
        const list = L.solve[k](hand.bench); if (Array.isArray(list)) await hand.tour(list);
        if (!(await hand.until(() => c.at.parts[k], 25000))) need("part " + (k + 1) + " is done: " + document.querySelector(".goal__now").textContent, false);
      }
      need("the ring lands where it is put: " + hand.far, hand.far < 0.012); hand.far = 0;
      if (!(L.parts.every((p, k) => c.at.parts[k]))) return { bad, at: JSON.stringify(c.bench.v) };
      const words = document.querySelector("#ah-done .callout").textContent; need("the words after the task have their numbers: " + words, !/[{}]|NaN|undefined|\\?/.test(words.replace(/\\?$/, "")));
      tips().forEach((x) => named.add(x)); need("the arrows have their names: " + [...named], !L.arrows || (named.size >= 1 && [...named].every((x) => x.length > 2 && !/_/.test(x)))); need("the chart has its points", !L.chart || document.querySelectorAll(".ch-dot").length === c.bench.points.length && c.bench.points.length >= 2);
      need("no name of a word is left over", !/\\b[a-z]_[a-z]|undefined|NaN/.test(g("bench").textContent + g("academy-hud").textContent)); need("remembered", JSON.parse(localStorage.getItem("gt.tunnel.course")).done["${id}"] === 1); return { bad };`).catch((e) => ({ bad: [String(e)] }));
    ok(`lesson ${id}`, !r.bad.length, r);
    // it fits, in both languages
    const tight = []; for (const lang of [0, 1]) { for (const [w, h] of phone ? [[320, 640], [375, 812], [740, 360]] : [[1280, 900], [1024, 768], [1920, 1080]]) { await size(w, h, phone); await sleep(120); const x = await run(LAYOUT); if (x) tight.push([lang, w, x]); } await run(`document.getElementById("btn-lang").click()`); }
    await size(phone ? 375 : 1280, phone ? 812 : 900, phone); ok(`lesson ${id} fits at every width, in both languages`, !tight.length, tight);
    const end = await run(`const c = __wt.course, g = (x) => document.getElementById(x); g("ah-next").click(); const good = c.at.step === 4 && !!document.querySelector(".keep") && document.querySelectorAll(".more a").length >= 2; g("ah-next").click(); return [good, c.at.id].join()`);
    ok(`after lesson ${id} there is something to take home, and the next one`, /^true,\d+\.[\dTE]$/.test(end) && !end.endsWith(id), end);
  }
  if (chapter > 9) { check(`course on a ${at}: no errors on the page`, !errors.length, errors); return; }       // behind the tests of these chapters stands the flat tunnel, course0 takes them
  // ---- the test of the chapter, with the tunnel running behind it
  const a = await run(`const c = __wt.course, g = (x) => document.getElementById(x), keys = WindTunnelCourse.TESTS[${chapter}]; c.go("${chapter}.T", { anew: true }); await hand.until(() => __wt.space === "3d" && !__wt.three.state().busy, 8000); const was = __wt.three.debug.sim.steps; await hand.nap(400);
    const calm = [__wt.three.debug.sim.steps > was, g("probe-ring").hidden, g("probe-tag").hidden, g("tips3").hidden, g("bench").hidden].join(); keys.forEach((k, q) => { document.querySelectorAll(".q-opt")[q < 1 ? (k + 1) % 3 : k].click(); g("ah-next").click(); }); const out = [calm, c.at.passed, c.at.score, document.querySelectorAll(".cert__again .btn").length]; g("ah-again").click(); await hand.nap(300); return [...out, c.at.ch, __wt.space].join()`);
  ok(`the test of chapter ${chapter}`, a === "true,true,true,true,true,true,4,1," + (chapter < 9 ? chapter + 1 + ",3d" : "10,2d"), a);
  if (chapter === 7) await around({ send, run, size, open, academy, until, ok, phone });
  check(`course on a ${at}: no errors on the page`, !errors.length, errors);
};
// The last chapter: three shapes built in the clay workshop and measured in the course, the exam and the diploma.
const finals = (phone) => async ({ before, send, run, size, open, academy, errors }) => {
  const at = phone ? "phone" : "computer", ok = (what, good, more) => check(`course on a ${at}: ${what}`, good, more);
  if (phone) await before(`try { const k = "gt.tunnel.3d", s = JSON.parse(localStorage.getItem(k) || "{}"); s.level = 48; localStorage.setItem(k, JSON.stringify(s)); } catch {}`);
  const shape = [phone ? 375 : 1280, phone ? 812 : 900, phone]; await size(...shape); await open(phone ? "en" : "pl"); await academy(); await run(grip(phone));
  const until = (what, ms) => run(`return hand.until(() => ${what}, ${ms})`), widths = phone ? [[320, 640], [375, 812], [740, 360]] : [[1280, 900], [1024, 768], [1920, 1080]];
  // it fits, in both languages
  const fits = async (what) => { const bad = []; for (const lang of [0, 1]) { for (const [w, h] of widths) { await size(w, h, phone); await sleep(120); const x = await run(LAYOUT); if (x) bad.push([lang, w, x]); } await run(`document.getElementById("btn-lang").click()`); } await size(...shape); ok(`${what} fits at every width, in both languages`, !bad.length, bad); };
  const ids = await run(`return WindTunnelCourse.LESSONS.filter((l) => l.own).map((l) => l.id)`); ok("three projects", ids.join() === "12.1,12.2,12.3", ids);
  for (const id of ids) {
    const first = id === ids[0];
    await run(`document.activeElement && document.activeElement.blur(); __wt.course.go("${id}", { anew: true })`);
    if (!(await until("__wt.three && __wt.three.debug.sim && !__wt.three.state().busy", 30000))) { ok("the 3D tunnel starts (this check needs a browser with WebGPU)", false); return; }
    const a = await run(`const c = __wt.course, L = c.lesson, g = (x) => document.getElementById(x), bad = [], need = (what, yes) => { if (!yes) bad.push(what); };
      need("starts with the guess", c.at.step === 0 && document.querySelectorAll(".q-opt").length === L.guess[0]); document.querySelectorAll(".q-opt")[L.guess[1]].click(); g("ah-next").click(); need("a good guess is praised", !!document.querySelector(".callout.is-ok")); g("ah-next").click();
      await hand.until(() => c.bench.notes[L.own.start], 25000); need("the start gets measured, and is not the answer yet", !!c.bench.notes[L.own.start] && !c.at.parts[0]); need("the start stands first on the list: " + document.querySelectorAll(".presets--own [data-lab]").length, document.querySelector(".presets--own [data-lab]").dataset.lab === L.own.start);
      need("no name of a word is left over", !/\\b[a-z]_[a-z]|undefined|NaN/.test(g("bench").textContent + g("academy-hud").textContent)); return bad;`);
    ok(`project ${id} begins with a measurement`, !a.length, a); await fits(`project ${id}`);
    const b = await run(`const c = __wt.course, g = (x) => document.getElementById(x), n = __wt.three.shop ? __wt.three.shop.list.length : 0; g("to-clay").click(); await hand.until(() => __wt.three.shop && __wt.three.shop.on, 6000); await hand.nap(400); const s = __wt.three.shop;
      return [__wt.mode, s.on, s.list.length - n, /^my/.test(__wt.three.state().shape), s.scaleOf(__wt.three.state().shape).h === WindTunnelCourse.lesson("${id}").own.h, !g("academy-hud").hidden && !!g("academy-hud").offsetParent, !!g("project-back"), g("ah-title").textContent.length > 5, g("controls-3d").offsetParent !== null].join()`);
    ok(`project ${id} opens in the workshop, its card stays`, b === "3d,true,1,true,true,true,true,true,true", b); if (first) await fits("the card of a project beside the workshop");
    if (first) {
      // a ready shape is not an answer; the card can be put away, and the Academy still knows where it was
      const x = await run(`const c = __wt.course, g = (x) => document.getElementById(x), out = [], title = g("ah-title").textContent; g("btn-lang").click(); await hand.nap(150); out.push(g("ah-title").textContent !== title, __wt.three.shop.on); g("btn-lang").click(); await hand.nap(100);
        const mine = __wt.three.state().shape; __wt.three.shop.stop(true); document.querySelector("[data-shape3=car]").click(); await hand.nap(200); g("project-back").click(); await hand.nap(100); out.push(__wt.mode, g("project-say").textContent.length > 15);
        g("project-off").click(); await hand.nap(80); out.push(g("academy-hud").hidden); g("mode-academy").click(); await hand.nap(300); out.push(c.at.id, c.at.step, !!c.bench.v.shape); g("to-clay").click(); await hand.until(() => __wt.three.shop.on, 6000); await hand.nap(300); out.push(__wt.three.shop.on, __wt.three.shop.list.length); return out.join()`);
      ok("the card of a project speaks both languages, asks for a shape of one's own and can be hidden", x === "true,true,3d,true,true,12.1,3,true,true,1", x);
      // the first one by hand, with the sliders of the workshop: the body long, low and narrow
      const [px, py] = await run(`const r = document.getElementById("view3d").getBoundingClientRect(), p = __wt.three.shop.lump.parts[0], q = __wt.three.debug.toScreen([p.at[0], p.at[1], p.at[2] + p.size[2]]); return [r.x + q[0], r.y + q[1]]`);
      if (phone) { await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: px, y: py }] }); await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); } else for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: px, y: py, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
      await sleep(250);
      const z = await run(`const s = __wt.three.shop, put = async (k, v) => { const i = document.getElementById("in3-" + k); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); await hand.nap(120); }; const was = s.lump.parts[0].size.join(); await put("len", 60); await put("hgt", 14); await put("wid", 14); await hand.nap(600); return [was, s.lump.parts[0].size.join()]`);
      ok("the sliders of the workshop reshape the body", z[0] !== z[1], z);
    } else await run(`const s = __wt.three.shop, K = WindTunnelClay, l = K.decode(K.encode(s.lump)); WindTunnelCourse.lesson("${id}").solve[0].clay(l); s.receive(K.encode(l), ""); await hand.until(() => !__wt.three.state().busy, 4000); await hand.nap(400)`);
    const d = await run(`const c = __wt.course, L = WindTunnelCourse.lesson("${id}"), g = (x) => document.getElementById(x), bad = [], need = (what, yes) => { if (!yes) bad.push(what); }, mine = __wt.three.state().shape; g("project-back").click();
      await hand.until(() => __wt.mode === "academy" && c.at.id === "${id}", 4000); await hand.nap(300); need("back in the lesson with the shape: " + [c.at.step, c.bench.v.shape, mine], c.at.step === 3 && c.bench.v.shape === mine && /^my/.test(mine)); need("the start stays measured", !!c.bench.notes[L.own.start]);
      const good = await hand.until(() => c.at.parts[0], 25000); need("the shape is good: " + document.querySelector(".goal__now").textContent, good); const say = (v) => { const i = g("sum-1"); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); i.form.requestSubmit(); return document.querySelector(".sum__say").textContent; };
      const wrong = L.parts[1].num.traps.map(([v]) => say(String(v).replace(".", ","))); need("every trap has its own word: " + wrong, wrong.every((w, q) => w.length > 15 && wrong.indexOf(w) === q)); say(String(L.solve[1]).replace(".", ",")); need("the right number", !!c.at.parts[1]);
      if (!c.at.parts[0] || !c.at.parts[1]) return bad; await hand.nap(300); const words = document.querySelector("#ah-done .callout").textContent; need("the words after the task have their numbers: " + words, !/[{}]|NaN|undefined/.test(words)); need("no name of a word is left over", !/\\b[a-z]_[a-z]|undefined|NaN/.test(g("bench").textContent + g("academy-hud").textContent));
      const kept = JSON.parse(localStorage.getItem("gt.tunnel.course")); need("remembered, with the record: " + JSON.stringify(kept.best), kept.done["${id}"] === 1 && Object.values(kept.best).some((v) => v > 0)); g("ah-next").click(); need("what to take home", c.at.step === 4 && !!document.querySelector(".keep") && document.querySelectorAll(".more a").length >= 2); g("ah-next").click(); need("the next one: " + c.at.id, c.at.id === "${id === "12.3" ? "12.E" : "12." + (+id.slice(3) + 1)}"); return bad;`).catch((e) => [String(e)]);
    ok(`project ${id}: back from the workshop, measured against the start`, !d.length, d);
  }
  // a shape that is gone is not looked for
  const gone = await run(`const c = __wt.course; c.go("12.1"); await hand.nap(300); const was = c.bench.v.shape; document.getElementById("mode-3d").click(); await hand.nap(300); __wt.three.shop.forget(); document.getElementById("mode-academy").click(); await hand.nap(500); return [/^my/.test(was), c.at.id, c.bench.v.shape, document.querySelectorAll(".presets--own [data-lab]").length].join()`);
  ok("a deleted shape makes room for the start", gone === "true,12.1,c_cabin,1", gone);
  // ---- the exam
  await run(`const g = (x) => document.getElementById(x), c = __wt.course; window.paper = {
    key(id) { const [n, k] = id.split("."); return n === "E" ? WindTunnelCourse.EXAM.keys[k] : WindTunnelCourse.TESTS[n][k]; },
    pick(q, right) { const { id, mix } = c.at.set[q], key = paper.key(id); document.querySelectorAll(".q-opt")[mix.indexOf(right ? key : (key + 1) % 3)].click(); },
    fill(wrong) { for (let q = 0; q < 20; q++) { paper.pick(q, q >= wrong); g("ah-next").click(); } },
  }; c.go("12.E", { anew: true })`);
  const e1 = await run(`const g = (x) => document.getElementById(x), c = __wt.course, out = [], W = WindTunnelLessons[document.documentElement.lang]; g("ah-next").click(); const ids = c.at.set.map((x) => x.id), E = ids.filter((x) => x.startsWith("E."));
    out.push(ids.length, new Set(ids).size, E.length, new Set(E.map((x) => W.exam[x.slice(2)].from.split(".")[0])).size, document.querySelectorAll(".dots--go button").length);
    paper.pick(0, true); out.push(document.querySelectorAll(".q-opt.is-picked").length, !document.querySelector("#academy-hud .callout")); g("ah-next").click(); paper.pick(1, true); document.querySelectorAll(".dots--go button")[0].click(); out.push(c.at.q, document.querySelectorAll(".q-opt.is-picked").length, document.querySelectorAll(".dots--go .has").length);
    document.querySelectorAll(".dots--go button")[19].click(); paper.pick(19, true); const left = document.querySelector("#academy-hud [role=status]").textContent; out.push(/17/.test(left)); g("ah-next").click(); out.push(c.at.q, c.at.over || false); return out.join()`);
  ok("the exam draws twenty questions from every chapter, answers can be changed, and it does not end with gaps", e1 === "20,20,11,11,20,1,true,0,1,2,true,2,false", e1); await fits("a question of the exam");
  const e2 = await run(`const g = (x) => document.getElementById(x), c = __wt.course, out = [], today = new Date(), day = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((v) => String(v).padStart(2, "0")).join("-"); const again = () => { c.go("12.E", { anew: true }); g("ah-next").click(); };
    again(); c.progress.again = {}; paper.fill(5); out.push(c.at.score, c.at.passed, !!c.progress.done["12.E"], !!g("ah-diploma"), document.querySelectorAll(".missed").length, Object.keys(c.progress.again).length, c.progress.exam.n);
    again(); paper.fill(4); out.push(c.at.score, c.at.passed, c.progress.done["12.E"], !!g("ah-diploma"), c.progress.exam.n, c.progress.exam.d === day); again(); paper.fill(20); out.push(c.at.score, c.progress.exam.n, c.progress.done["12.E"]); return out.join()`);
  ok("sixteen right answers pass, fifteen do not, and the best result stays", e2 === "15,false,false,false,5,5,15,16,true,1,true,16,true,0,16,1", e2); await fits("the end of the exam");
  const e3 = await run(`const g = (x) => document.getElementById(x), c = __wt.course, all = c.progress.again, n = Object.keys(all).length, own = Object.keys(all).filter((k) => k.startsWith("E.")).length; for (const k in all) all[k].d -= 1; c.go("1.1"); g("ah-due").click(); const list = c.at.list.slice(); let good = 0; list.forEach((id) => { document.querySelectorAll(".q-opt")[paper.key(id)].click(); if (document.querySelector(".callout.is-ok")) good++; g("ah-next").click(); }); return [n >= 20, own >= 11, list.length, good, c.at.score].join()`);
  ok("wrong answers of the exam come back too", e3 === "true,true,10,10,10", e3);
  // ---- the diploma, after a reload
  await open(phone ? "en" : "pl"); await academy(); await run(grip(phone));
  const dip = await run(`const g = (x) => document.getElementById(x), c = __wt.course, out = []; c.go("12.E", { anew: true }); out.push(c.progress.exam.n, !!g("ah-diploma")); g("ah-diploma").click(); await hand.nap(200); const box = g("modal-diploma"), cv = box.querySelector("canvas"), name = g("diploma-name"), pic = () => cv.toDataURL("image/png"), bare = pic(); out.push(box.open, cv.width, cv.height);
    name.value = "  Zażółć   Gęślą Jaźń "; name.dispatchEvent(new Event("input", { bubbles: true })); const signed = pic(); out.push(signed !== bare); name.value = "W".repeat(40); name.dispatchEvent(new Event("input", { bubbles: true })); const long = pic(), px = cv.getContext("2d").getImageData(cv.width - 108, 600, 20, 140).data; out.push(long !== signed, px.every((v) => v === 255));
    const click = HTMLAnchorElement.prototype.click; make = URL.createObjectURL; let got = null, blob = null; URL.createObjectURL = (b) => { blob = b; return make.call(URL, b); }; HTMLAnchorElement.prototype.click = function () { got = [this.download]; }; g("diploma-get").click(); await hand.until(() => got, 4000); HTMLAnchorElement.prototype.click = click; URL.createObjectURL = make; const bmp = await createImageBitmap(blob); out.push(got[0], blob.type, bmp.width, bmp.height, blob.size > 50000);
    out.push(!JSON.stringify(localStorage).includes("WWWW"), cv.getBoundingClientRect().right <= box.getBoundingClientRect().right, box.scrollWidth <= box.clientWidth); box.close(); return out.join()`);
  ok("the diploma is drawn here, takes any name, is saved as a picture, and the name is not kept", new RegExp("^16,true,true,1754,1240,true,true,true,[a-z-]+\\.png,image/png,1754,1240,true,true,true,true$").test(dip), dip);
  const end = await run(`const g = (x) => document.getElementById(x), c = __wt.course; c.openMap(); const rows = [...document.querySelectorAll(".map__row")], out = [rows.length, rows.filter((r) => r.disabled).length, rows.at(-1).dataset.go, /16/.test(rows.at(-1).textContent)]; g("modal-course").close(); g("privacy-clear").click(); await hand.nap(200); return [...out, c.progress.exam, c.at.id].join()`);
  ok("the map has every lesson and the result of the exam, and clearing the data takes it away", end === "68,0,12.E,true,,start", end);
  check(`course on a ${at}: no errors on the page`, !errors.length, errors);
};
// Around the lessons in the 3D tunnel: the ring in the hand, the keys, going away and coming back, the workshop.
async function around({ send, run, until, ok, phone }) {
  const spot = () => run("return __wt.course.bench.spot.at.slice()"), cam = () => run("const c = __wt.three.debug.cam; return [c.yaw, c.pitch]"), lesson = (id, n) => run(`const c = __wt.course; c.go("${id}", { anew: true }); document.querySelector(".lesson__skip").click(); for (let k = 2; k <= ${n}; k++) c.step(k); await hand.until(() => !document.getElementById("probe-ring").hidden, 4000); await hand.nap(300)`);
  const mouse = (type, x, y) => (phone ? send("Input.dispatchTouchEvent", { type: { mousePressed: "touchStart", mouseMoved: "touchMove", mouseReleased: "touchEnd" }[type], touchPoints: type === "mouseReleased" ? [] : [{ x, y }] }) : send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1 }));
  const drag = async (x, y, dx, dy) => { await mouse("mousePressed", x, y); for (let k = 1; k <= 6; k++) await mouse("mouseMoved", x + dx * k / 6, y + dy * k / 6); await mouse("mouseReleased", x + dx, y + dy); await sleep(150); };
  await lesson("7.2", 3);
  const ring = (still) => run(`const r = document.getElementById("probe-ring"); if (${!still}) r.scrollIntoView({ block: "center" }); await hand.nap(80); const b = r.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.width]`);
  let [x, y, w] = await ring(), was = await spot(), eye = await cam(); await drag(x + 6, y + 4, 30, 24); let now = await spot(), [x2, y2] = await ring(true);
  ok("the ring follows the hand and stays on the slice, the view does not turn", w >= 44 && now[0] === was[0] && now[1] < was[1] && now[2] !== was[2] && Math.abs(x2 - x - 30) < 2 && Math.abs(y2 - y - 24) < 2 && (await cam()).join() === eye.join(), [was, now, x2 - x, y2 - y]);
  const box = await run(`const r = document.getElementById("view3d").getBoundingClientRect(); return [r.left + r.width * 0.2, r.top + r.height * 0.85]`); was = await spot(); await drag(...box, 60, 0);
  ok("a pull at the background turns the view and leaves the probe where it was", (await cam())[0] !== eye[0] && (await spot()).join() === was.join(), [eye, await cam()]);
  await run("__wt.three.goHome(); await hand.nap(100)"); ok("the view of the lesson comes back", (await cam()).join() === "-48,14", await cam());
  if (!phone) {
    const press = async (k) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code: k }); };
    await run("document.activeElement.blur()"); was = await spot(); await press("ArrowUp"); await press("ArrowRight"); now = await spot(); ok("the arrows move the probe over the slice", now[0] === was[0] && now[1] > was[1] && now[2] !== was[2], [was, now]);
    await run(`document.getElementById("view3d").focus()`); await press("ArrowLeft"); ok("and on the picture they turn the view", (await spot()).join() === now.join() && (await cam())[0] !== -48, await cam());
  }
  await run("hand.set('at', 72); await hand.nap(100)"); ok("the probe goes along with the slice", Math.abs((await spot())[0] - 1.44) < 1e-6, await spot());
  // ---- away and back
  await run("hand.set('angle', 4); await hand.nap(100); document.getElementById('mode-sandbox').click(); await hand.nap(200)"); const sandbox = await run("const g = (x) => document.getElementById(x); return [__wt.space, g('bench').hidden, g('probe-ring').hidden, g('tips3').hidden, g('probe-tag').hidden].join()"); was = now;
  await run("document.getElementById('mode-academy').click(); await hand.until(() => !document.getElementById('probe-ring').hidden, 5000)"); const back = await run("const c = __wt.course; return [c.at.id, c.at.step, c.bench.v.angle, c.bench.v.at, document.getElementById('knob-angle').value, __wt.three.state().pitch].join()");
  ok("leaving and coming back keeps the step, the sliders and the probe", sandbox === "2d,true,true,true,true" && back === "7.2,3,4,72,4,4" && Math.abs((await spot())[0] - 1.44) < 1e-6, [sandbox, back, await spot()]);
  // ---- the 3D tab stays the visitor's own
  await run(`document.getElementById("mode-3d").click(); await hand.nap(400); document.querySelector("[data-shape3=ball]").click(); await hand.nap(200); document.getElementById("mode-academy").click(); await hand.nap(200)`); await lesson("7.2", 1); await run(`document.getElementById("mode-3d").click(); await hand.nap(400)`);
  ok("a lesson leaves the 3D tab as the visitor had it", (await run("const s = __wt.three.state(); return [s.shape, s.cut, s.pitch, document.getElementById('controls-3d').offsetParent !== null, document.getElementById('tips3').hidden].join()")) === "ball,side,0,true,true", await run("return __wt.three.state()"));
  // ---- the wing of 7.3 goes to the workshop
  await run(`const c = __wt.course; document.getElementById("mode-academy").click(); await hand.nap(300); c.go("7.3", { anew: true }); document.querySelector(".lesson__skip").click(); await hand.nap(300); hand.set("span", 2); await hand.nap(300); document.getElementById("to-clay").click(); await hand.until(() => __wt.three.shop.on, 5000); await hand.nap(600)`);
  const clay = await run("const s = __wt.three.shop, l = s.list.at(-1); return { mode: __wt.mode, on: s.on, mine: /^my/.test(__wt.three.state().shape), h: s.scaleOf(__wt.three.state().shape).h, parts: s.lump.parts.length, pitch: __wt.three.state().pitch }");
  ok("the wing can be reshaped in the workshop, as large and as tilted as it was", clay.mode === "3d" && clay.on && clay.mine && clay.h === 4 && clay.parts === 1 && clay.pitch === 16, clay);
  // the largest van, and the wing from wall to wall, which has to get smaller there
  await run(`const c = __wt.course; document.getElementById("mode-academy").click(); await hand.nap(300); c.go("9.2", { anew: true }); document.querySelector(".lesson__skip").click(); await hand.nap(300); hand.set("nose", 4); hand.set("tail", 2); await hand.nap(300); document.getElementById("to-clay").click(); await hand.until(() => __wt.three.shop.on, 5000); await hand.nap(600)`);
  const van = await run("const s = __wt.three.shop, k = __wt.three.state().shape; return { on: s.on, h: s.scaleOf(k).h, parts: s.lump.parts.length, mine: /^my/.test(k), drag: __wt.three.state().drag !== null, note: /mniej miejsca|less room/.test(document.getElementById('controls-3d').textContent) }");
  ok("so can the van with the longest nose and tail", van.on && van.mine && van.h === 10 && van.parts === 5 && !van.note, van);
  await run(`const c = __wt.course; document.getElementById("mode-academy").click(); await hand.nap(300); c.go("7.3", { anew: true }); document.querySelector(".lesson__skip").click(); await hand.nap(300); hand.set("span", 4); await hand.nap(300); document.getElementById("to-clay").click(); await hand.until(() => __wt.three.shop.on, 5000); await hand.nap(600)`);
  const wide = await run("const s = __wt.three.shop; return [s.on, s.lump.parts[0].size[2], /mniej miejsca|less room/.test(document.getElementById('controls-3d').textContent)].join()");
  ok("the wing from wall to wall gets smaller there, and the page says so", wide === "true,0.4,true", wide);
  // ---- languages and the toolbar
  await run("document.getElementById('mode-academy').click(); await hand.nap(200)"); await lesson("7.4", 3); await until("__wt.course.bench.ready()", 15000);
  const more = await run(`const g = (x) => document.getElementById(x), c = __wt.course, out = [], was = g("ah-title").textContent, ring = g("probe-ring").getAttribute("aria-label"); g("btn-lang").click(); await hand.nap(250); out.push(c.at.step === 3, g("ah-title").textContent !== was, g("probe-ring").getAttribute("aria-label").split(":")[0] !== ring.split(":")[0]); g("btn-lang").click(); g("btn-theme").click(); await hand.nap(150); g("btn-theme").click();
    g("btn-pause").click(); await hand.nap(100); const s = __wt.three.debug.sim.steps; await hand.nap(200); out.push(__wt.three.debug.sim.steps === s); g("btn-pause").click(); await hand.nap(200); out.push(__wt.three.debug.sim.steps > s, c.bench.ready()); g("btn-reset").click(); await hand.nap(60); out.push(c.bench.ready(), Number.isNaN(c.bench.gauge().cd)); return out.join()`);
  ok("both languages, both colours, pause and restart work in a 3D lesson", more === "true,true,true,true,true,true,false,true", more);
}

async function tasks({ before, run, size, open, academy, errors }) {
  await before(SMALL);
  await size(1280, 900, false); await open("en"); await run(`localStorage.setItem("gt.tunnel.course", '{"v":1,"done":{"6.1":1},"at":"7.1"}')`); await open("en");
  const click = (sel) => run(`document.querySelector('${sel}').click()`), slide = (id, v) => run(`const s = document.getElementById("${id}"); s.value = ${v}; s.dispatchEvent(new Event("input", { bubbles: true }))`);
  const until = (what, ms) => run(`const t0 = performance.now(); while (performance.now() - t0 < ${ms}) { if (${what}) return true; await new Promise((r) => setTimeout(r, 60)); } return false`);
  // ---- the cow dangles, and rests while paused
  await click("#mode-3d"); if (!(await until("__wt.three && __wt.three.debug.sim", 25000))) { check("3D starts (this check needs a browser with WebGPU)", false); return; }
  await click("[data-shape3=cow]"); await until("__wt.three.debug.loose", 3000);
  const tail = () => run("return __wt.three.debug.loose.ropes.map((r) => r.p[r.n - 1]).flat()"), far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  await sleep(600); const t0 = await tail(); await sleep(300); const t1 = await tail(); check("the cow's tail, udder and tongue swing", far(t0, t1) > 0.003, far(t0, t1));
  await click("#btn-pause"); await sleep(300); const t2 = await tail(); await sleep(300); check("and rest while the tunnel is paused", far(t2, await tail()) === 0); await click("#btn-pause");
  const wear = async (v) => { await slide("in3-speed", v); await sleep(1100); return [await run("return document.getElementById('like-in3-speed').textContent + document.getElementById('out3-speed').parentNode.textContent"), await run("return __wt.three.debug.loose.worn[0].t")]; };
  const g3 = await wear(100); await click('[data-swap="scale"]'); const g1 = await wear(51), g2 = await wear(52), g4 = await wear(100); await click('[data-swap="scale"]');      // the checks begin with the small model
  check("the cow puts her goggles on at 60 km/h, not before, and never in the small model", g1[1] === 0 && g2[1] === 1 && g3[1] === 0 && g4[1] === 1, [g1, g2, g3, g4]);
  await slide("in3-yaw", 60); await slide("in3-visc", 40); await sleep(300);
  // ---- a round of questions
  await click("#mode-quiz"); await click('[data-deck="3d"]'); check("3D questions open", await until('__wt.quiz.phase === "question" && __wt.quiz.scenario.scene && __wt.three && !__wt.three.state().busy', 9000));
  const still = await run("return __wt.three.debug.sim.steps"); await sleep(300); check("the air waits for the answer", (await run("return __wt.three.debug.sim.steps")) === still);
  check("a question says what blows in the tunnel", /In the tunnel: wind [\d.]+\sm\/s, viscosity [\d.]+\smm²\/s/.test(await run("return document.getElementById('q-info').textContent")), await run("return document.getElementById('q-info').textContent"));
  check("the readings do not give the answer away", await run("return document.getElementById('gauges').hidden && document.getElementById('toolbar').hidden && document.getElementById('controls-3d').hidden"));
  await click("#btn-lang"); check("the language changes inside a question", (await run("return document.getElementById('q-round').textContent.replace(/\\s/g, ' ')")) === "Pytanie 1 z 6"); await click("#btn-lang");
  const bad = [];
  for (let k = 0; k < 6; k++) {
    await run("const q = __wt.quiz; [...document.querySelectorAll('.q-opt')].find((b) => b.dataset.val === q.answer).click()");
    // on a busy card a verdict falls after 20 s, and a scene that turns is measured twice
    const done = await until('__wt.quiz.phase === "verdict"', 45000), r = await run(`const q = __wt.quiz, x = document.getElementById("q-explain").textContent, m = q.measured && q.measured.map((v) => v[1]);
      const top = q.measured && q.measured.find((v) => v[1] === 100)[0], want = { drag3: (k) => k !== "n3_" + q.answer, push3: (k) => k === "m3_side", lead3: (k) => k === "opt_leader" }[q.scenario.type];
      return { type: q.scenario.type, ok: q.log.at(-1), text: x.length > 30 && !/^ex_/.test(x) && !document.querySelector("#quiz").innerText.match(/(^|\\s)(q|st|opt|n3|m3|ex)3?_/), measured: !want || (m ? want(top) : q.late), numbers: q.measured, late: q.late }`);     // late: the card was too busy, then no numbers are shown
    if (!done || !r.ok || !r.text || !r.measured) bad.push(r);
    await click("#q-next");
  }
  check("a round of six: answered, explained and measured alike", !bad.length, bad);
  check("the result counts the 3D questions on their own", /6 \/ 6/.test(await run("return document.getElementById('q-result').innerText")) && /6.*12/.test(await run("return document.getElementById('q-known').textContent")), await run("return document.getElementById('q-result').innerText"));
  await click('[data-deck="2d"]'); await sleep(300); check("back to the flat questions", (await run("return [__wt.space, __wt.quiz.phase, document.getElementById('view').hidden, document.getElementById('view3d').hidden].join()")) === "2d,question,false,true");
  await click("#mode-3d"); await sleep(500); const own = await run("const c = __wt.three.debug.ctl; return [c.shape, c.yaw, c.visc].join()"); check("the 3D tab is as the visitor left it", own === "cow,60,40", own);
  // ---- somebody who stopped at one of the three old tasks finds a lesson there
  await academy(); await click("#ah-start"); await until('__wt.space === "3d" && __wt.course.at.id === "7.1" && __wt.three.state().shape === "cow"', 9000);
  check("an old task is a lesson now, and what was done before is still done", (await run("return [__wt.course.at.kind, __wt.course.at.step, Object.keys(__wt.course.progress.done)].join()")) === "lesson,0,6.1");
  await run("__wt.course.go('1.1')"); await sleep(300); check("and the first lesson is flat again", (await run("return [__wt.space, document.getElementById('bench').hidden, document.getElementById('controls-3d').hidden, document.getElementById('view3d').hidden].join()")) === "2d,true,true,true");
  // ---- the card is taken away in the middle of a question
  await click("#mode-quiz"); await click('[data-deck="3d"]'); await until('__wt.quiz.phase === "question"', 5000); await run("__wt.three.debug.dev.destroy()"); await sleep(700);
  check("a lost card: the message, and a way back to the flat questions", (await run("const m = !document.getElementById('msg3').hidden; document.getElementById('msg3-back').click(); await new Promise((r) => setTimeout(r, 300)); return [m, __wt.space, __wt.quiz.phase, document.getElementById('quiz').inert].join()")) === "true,2d,question,false");
  await click('[data-deck="3d"]'); check("and the 3D tunnel starts again", await until('__wt.quiz.phase === "question" && __wt.space === "3d"', 25000));
  // ---- twenty seconds are over before the air has settled
  await run(`const q = __wt.quiz; q.order = [__wt.bank3.find((c) => c.type === "drag3")]; q.total = 1; q.round = 0; __wt.qNext(); await new Promise((r) => setTimeout(r, 200)); __wt.qAnswer(q.scenario.answer); q.revealAt -= 21000`);
  check("a card that cannot keep up: a verdict with the explanation, without numbers", (await until('__wt.quiz.phase === "verdict"', 3000)) && (await run("return __wt.quiz.late && document.getElementById('q-measured').hidden && document.getElementById('q-explain').textContent.length > 30")));
  check("tasks: no errors on the page", !errors.length, errors);
}

// Models from files: the button, a drop, the panel, the browser's memory, everything that can go wrong.
async function models({ before, run, size, open, enter3d, errors }) {
  await before(SMALL);
  const F = require("./model-files.js"), b64 = (b) => Buffer.from(b).toString("base64");
  const click = (sel) => run(`document.querySelector(${JSON.stringify(sel)}).click(); await new Promise((r) => setTimeout(r, 60))`);
  const idle = () => run(`const m = __wt.three.shop.models; await new Promise((r) => setTimeout(r, 60)); for (let i = 0; i < 300 && m.busy; i++) await new Promise((r) => setTimeout(r, 40)); await new Promise((r) => setTimeout(r, 350)); return !m.busy`);
  const list = (files) => `const d = new DataTransfer(); for (const [name, b] of ${JSON.stringify(files.map(([n, b]) => [n, b64(b)]))}) d.items.add(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], name));`;
  const give = async (...files) => { await run(list(files) + `const n = document.getElementById("clay-input"); n.files = d.files; n.dispatchEvent(new Event("change", { bubbles: true }))`); return idle(); };
  const slide = async (v) => { await run(`const s = document.getElementById("in3-big"); s.value = ${v}; s.dispatchEvent(new Event("input", { bubbles: true })); await new Promise((r) => setTimeout(r, 450))`); await idle(); };
  const now = () => run(`const D = __wt.three.debug, m = __wt.three.shop.models, e = m.entry(D.ctl.shape), id = (x) => document.getElementById(x), on = (s) => [...document.querySelectorAll(s)].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => Object.values(b.dataset)[0]).join();
    return { shape: D.ctl.shape, n: m.list.length, tiles: [...document.querySelectorAll(".preset--model")].map((b) => b.textContent.trim()), lit: on(".preset--model").length > 0, box: !!id("model-box").offsetParent, edit: !!id("clay-acts").offsetParent, name: id("model-name").value, len: id("out3-big").textContent, info: id("model-info").textContent.replace(/\\s/g, " "),
      unit: on("[data-munit]"), units: !!id("model-units").offsetParent, ground: on("[data-mground]"), note: id("clay-note").textContent, area: D.body.area, pitch: id("in3-pitch").disabled, floor: e && e.stand.floor, turn: e && e.stand.turn.join(" ") }`);
  // the area a box shows to the wind when its longest side has so many millimetres
  const shows = (a, b, len, top = 60) => (a / top * len / 100) * (b / top * len / 100), near = (a, b, d = 0.18) => Math.abs(a / b - 1) < d;
  await size(1280, 900, false); await open("pl");
  if (!(await enter3d())) { check("3D starts (this check needs a browser with WebGPU)", false); return; }
  let a = await now(); check("models: at first there is no panel and no tile", !a.box && !a.n && !a.tiles.length, a);

  // ---- a brick of 60 x 20 x 10, so that every turn can be counted on the fingers
  const brick = F.stl(F.box(60, 20, 10)); await give(["klocek_testowy-1.STL", brick]); a = await now();
  const len = parseFloat(a.len); check("models: an STL file comes into the tunnel, longest side along the wind, in millimetres", a.n === 1 && a.lit && a.box && !a.edit && a.name === "klocek testowy-1" && a.unit === "mm" && a.units && (a.ground === "road") === a.floor && a.note.includes("klocek"), a);
  check("models: the air meets the brick as large as it is", near(a.area, shows(20, 10, len)), [a.area, shows(20, 10, len)]);
  check("models: the panel tells its real size and how many triangles", a.info.includes("60 × 10 × 20 mm") && a.info.includes("Trójkąty: 12.") && /mniejszy|większy|tak samo/.test(a.info), a.info);
  await slide(50); a = await now(); check("models: the slider sets its longest side", a.len.startsWith("50") && near(a.area, shows(20, 10, 50)) && a.info.includes("1,2 razy mniejszy"), a);
  await click('[data-mturn="1"]'); await idle(); a = await now(); check("models: turned from above it stands sideways to the wind, just as large", near(a.area, shows(60, 10, 50)) && a.len.startsWith("50"), a);
  const was = a.turn; await click('[data-mturn="0"]'); await idle(); a = await now(); check("models: turned from the front it stands on end", near(a.area, shows(60, 10, 50)) && a.info.includes("20 × 60 × 10 mm") && a.turn !== was, a);
  for (let i = 0; i < 3; i++) { await click('[data-mturn="0"]'); await idle(); } a = await now(); check("models: four quarter turns are none", a.turn === was && a.info.includes("20 × 10 × 60 mm"), a);
  for (const g of ["road", "air"]) { await click(`[data-mground="${g}"]`); await idle(); } a = await now(); check("models: into the air, where it can be tilted", a.ground === "air" && !a.floor && !a.pitch, a);
  await run('const s = document.getElementById("in3-pitch"); s.value = 10; s.dispatchEvent(new Event("input", { bubbles: true }))'); await click('[data-mground="road"]'); await idle(); a = await now();
  check("models: and back on the road, flat again", a.ground === "road" && a.floor && a.pitch && (await run("return __wt.three.debug.ctl.pitch")) === 0, a);
  await click('[data-munit="cm"]'); a = await now(); check("models: another unit changes only what is said", a.unit === "cm" && /600/.test(a.info) && a.info.includes("12 razy mniejszy") && near(a.area, shows(60, 10, 50)), a);
  // several quick wishes: the last one counts
  await run('for (const v of [30, 70, 40]) { const s = document.getElementById("in3-big"); s.value = v; s.dispatchEvent(new Event("input", { bubbles: true })); await new Promise((r) => setTimeout(r, 380)); } document.querySelector(\'[data-mturn="1"]\').click(); document.querySelector(\'[data-mturn="1"]\').click()'); await sleep(400); await idle(); a = await now();
  check("models: of several quick wishes the last one counts", a.len.startsWith("40") && a.turn.split(" ").length === 9 && near(a.area, shows(60, 10, 40)), a);
  const t0 = a.turn; await run('for (let i = 0; i < 6; i++) document.querySelector(\'[data-mturn="1"]\').click()'); await idle(); const t2 = (await now()).turn; await run('for (let i = 0; i < 6; i++) document.querySelector(\'[data-mturn="1"]\').click()'); await idle(); a = await now();
  check("models: six quick quarter turns are a half turn, twelve none", a.turn === t0 && t2 !== t0, [t0, t2, a.turn]);

  // ---- the name, the memory
  await run('const f = document.getElementById("model-name"); f.focus(); f.value = "Cegła <b>"; f.dispatchEvent(new Event("input", { bubbles: true }))'); await sleep(700); a = await now(); check("models: a new name shows on the tile at once, as plain text", a.tiles[0].startsWith("Cegła") && !(await run('return !!document.querySelector(".preset--model b")')), a.tiles);
  const obj = F.obj(F.ready("car")), glb = F.meshGlb(F.ready("jet"));
  await run(list([["auto.obj", obj]]) + `for (const type of ["dragover", "drop"]) document.getElementById("view3d").dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: d }))`); await idle(); a = await now();
  check("models: a file dropped on the tunnel, an OBJ in metres", a.n === 2 && a.name === "auto" && a.unit === "m" && a.floor, a);
  await give(["samolot.glb", glb]); a = await now(); check("models: a GLB is always in metres, the airliner stays in the air", a.n === 3 && a.name === "samolot" && !a.units && !a.floor && /\d mm/.test(a.info), a);
  await open("en"); await enter3d(); await sleep(500); a = await now(); check("models: after a new visit all three are still in the list, none in the tunnel", a.n === 3 && a.tiles[0].startsWith("Cegła") && a.shape === "car" && !a.box, a);
  await click(".preset--model"); await idle(); a = await now(); check("models: and come back as they were left", a.len.startsWith("40") && a.unit === "cm" && a.ground === "road" && near(a.area, shows(60, 10, 40)) && a.info.includes("Triangles: 12."), a);
  await click("#btn-lang"); a = await now(); check("models: the panel follows the language", a.info.includes("Trójkąty: 12."), a.info); await click("#btn-lang");
  await click('[data-shape3="car"]'); a = await now(); check("models: a ready shape puts the panel away", !a.box && a.edit && !a.lit, a);

  // ---- files that cannot be read
  const bad = async (name, bytes, word) => { await give([name, bytes]); const r = await now(); return r.n === 3 && r.note.includes(name) && r.note.includes(word) && !r.box ? null : [name, r.note, r.n]; };
  const json = (o) => F.glb(o, []), wrong = [await bad("a.step", Buffer.from("ISO-10303-21;"), "STL, OBJ or GLB"), await bad("b.stl", brick.subarray(0, 40), "damaged"), await bad("c.obj", Buffer.from("hello"), "no surface"), await bad("d.glb", brick, "damaged"),
    await bad("e.glb", json({ asset: { version: "2.0" }, extensionsRequired: ["KHR_draco_mesh_compression"] }), "compress")].filter(Boolean);
  check("models: a file that cannot be read is refused with a reason, and nothing else changes", !wrong.length, wrong);
  await give(["farby.mtl", Buffer.from("newmtl a\nKd 1 0 0\n")]); a = await now(); check("models: colours alone are not a model", a.note.includes("OBJ") && a.n === 3, a.note);
  await give(["x.stl", brick.subarray(0, 30)], ["dobry.stl", brick]); a = await now(); check("models: a good file beside a bad one is still taken", a.n === 4 && a.name === "dobry" && a.note.includes("x.stl"), a);
  await give(["f.stl", brick], ["g.stl", brick], ["h.stl", brick], ["i.stl", brick], ["j.stl", brick]); a = await now(); check("models: the list ends at eight and says so", a.n === 8 && a.note.includes("8"), a);

  // ---- the layout with the longest texts, then deleting
  const worse = []; for (const [w, h] of [[320, 640], [360, 740], [412, 915], [768, 1024], [901, 900], [1280, 800], [640, 360], [844, 390]]) { await size(w, h, w < 1000); await sleep(90); const r = await run(LAYOUT + ""); if (r) worse.push([w, h, r]); }
  check("models: the panel fits on every screen", !worse.length, worse); await size(1280, 900, false);
  const key = (await now()).shape; await click("#model-drop"); a = await now(); check("models: Delete asks once more", a.n === 8 && (await run('return document.getElementById("model-drop").classList.contains("is-sure")')), a); await click("#model-drop"); await sleep(200); a = await now();
  check("models: and then takes it away, the car is in the tunnel", a.n === 7 && a.shape === "car" && !a.box && (await run(`return !WindTunnel3D.SHAPES[${JSON.stringify(key)}]`)), a);
  await run('document.querySelector(\'[data-mturn="1"]\').click(); [...document.querySelectorAll(".preset--model")].at(-1).click(); document.querySelector(".preset--model").click()'); await idle(); a = await now(); check("models: two tiles pressed quickly, the second one is shown", a.tiles[0].startsWith(a.name) && a.name.startsWith("Cegła"), a);
  await run('document.getElementById("privacy-clear").click()'); await sleep(400); a = await now(); check("models: clearing the local data takes the models too", a.n === 0 && a.shape === "car" && !a.tiles.length, a);
  await open("en"); await enter3d(); await sleep(400); check("models: for good", (await now()).n === 0);

  // ---- a browser without a memory and without workers
  await before('Object.defineProperty(window, "indexedDB", { get() { throw new Error("blocked"); } }); window.Worker = function () { throw new Error("blocked"); };');
  await open("en"); await enter3d(); await give(["klocek.stl", brick]); a = await now(); check("models: without a memory and without workers the model still flies, and the page says it will not be kept", a.n === 1 && a.box && near(a.area, shows(20, 10, parseFloat(a.len))), a);
  await click('[data-shape3="car"]'); await click(".preset--model"); await idle(); await click('[data-mturn="1"]'); await idle(); a = await now(); check("models: and can be turned and chosen again", a.box && near(a.area, shows(60, 10, parseFloat(a.len))), a);
  check("models: no errors on the page", !errors.length, errors);
}

(async () => {
  if (!CHROME) { console.log("No Chrome found. Set CHROME to the path of the browser."); process.exit(2); }
  const t0 = Date.now();
  // what a run that was stopped halfway has left behind (browser profiles of this tool, older than three hours)
  for (const d of fs.readdirSync(os.tmpdir())) if (d.startsWith("wt-ui-")) { const at = path.join(os.tmpdir(), d); try { if (t0 - fs.statSync(at).mtimeMs > 108e5) fs.rmSync(at, { recursive: true, force: true }); } catch { /* still in use */ } }
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const wanted = process.argv.slice(2), pick = (parts) => Object.entries(parts).filter(([k]) => !wanted.length || wanted.includes(k.split(" ")[0]));
  const one = ([name, job]) => browser(job).catch((e) => check(name + " ran to the end", false, String(e)));
  // The layout needs no graphics card, so both languages run beside the rest. The other parts go two at a time, or the pictures get too slow to measure
  // (tried with six browsers: some flat lessons did not gather their samples in time).
  const queue = pick({ "course1 computer": course(false, "1", "2.4"), "course1 phone": course(true, "1", "2.4"), "course2 computer": course(false, "2.4", "4"), "course2 phone": course(true, "2.4", "4"), "course4 computer": course(false, "4", "5"), "course4 phone": course(true, "4", "5"),
    "course5 computer": course(false, "5", "6"), "course5 phone": course(true, "5", "6"), "course6 computer": course(false, "6", "7"), "course6 phone": course(true, "6", "7"), "course0 computer": course(false), "course0 phone": course(true), "start computer": starts(false), "start phone": starts(true), "course7 computer": deep(false, 7), "course7 phone": deep(true, 7), "course8 computer": deep(false, 8), "course8 phone": deep(true, 8), "course9 computer": deep(false, 9), "course9 phone": deep(true, 9),
    "course10 computer": course(false, "10", "11"), "course10 phone": course(true, "10", "11"), "course10 computer 3d": deep(false, 10), "course10 phone 3d": deep(true, 10), "course11 computer": course(false, "11", "12"), "course11 phone": course(true, "11", "12"), "course11 computer 3d": deep(false, 11), "course11 phone 3d": deep(true, 11), "course12 computer": finals(false), "course12 phone": finals(true), tasks, life, clay, draw, own, rims, models, gestures, expert, scale }), flat = pick({ "layout pl": layout("pl"), "layout en": layout("en") }), worker = async () => { while (queue.length) await one(queue.shift()); };
  if (!queue.length && !flat.length) { console.log("There is no part called " + wanted.join(" or ") + ". Nothing was checked."); process.exit(1); }
  await Promise.all([...flat.map(one), worker(), worker()]);
  server.close();
  console.log((failed ? failed + " checks failed, " : "All checks passed, ") + Math.round((Date.now() - t0) / 1000) + " s");
  process.exit(failed ? 1 : 0);
})();
