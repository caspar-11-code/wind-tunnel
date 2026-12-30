/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Opens the page in a real, hidden Chrome and uses it like a visitor:
     node tools/verify-ui.js            (Chrome elsewhere: set CHROME to its path)
   Three browsers at once: the layout at many widths in both languages without WebGPU, the 3D tab with
   mouse, touch and keyboard, and the life of the 3D tab. No packages needed, Node 22 or newer. */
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
    const open = async (lang) => {
      await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/index.html?lang=${lang}` });
      for (let i = 0; i < 80; i++) { await sleep(100); if (await run("return document.readyState === 'complete' && !!window.__wt").catch(() => false)) return; }
      throw new Error("the page did not open");
    };
    const enter3d = () => run(`document.getElementById("mode-3d").click();
      for (let i = 0; i < 250 && !__wt.three && document.getElementById("msg3-back").hidden; i++) await new Promise((r) => setTimeout(r, 100));
      return !!__wt.three;`);
    await send("Runtime.enable"); await send("Page.enable");
    await before(`try { localStorage.setItem("gt.tunnel.seen", "1"); localStorage.setItem("gt.tunnel.privacyAck", "1"); } catch {}`);
    await job({ send, before, run, size, open, enter3d, errors });
  } finally {
    proc.kill(); await sleep(500);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the system clears its temporary folder */ }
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

async function layout({ before, run, size, open, enter3d, errors }) {
  await before(`Object.defineProperty(Navigator.prototype, "gpu", { get() { return undefined; }, configurable: true })`);
  for (const lang of ["pl", "en"]) {
    await size(375, 812, true); await open(lang);
    check(`${lang}: without WebGPU the 3D tab does not start`, !(await enter3d()));
    const bad = [];
    for (const [w, h] of SIZES) { await size(w, h, w < 1000); await sleep(90); const r = await run(LAYOUT); if (r) bad.push([w, h, r]); }
    check(`${lang}: nothing sticks out or overlaps at ${SIZES.length} screen sizes`, !bad.length, bad);
    const r = await run(`const shown = !document.getElementById("msg3").hidden, off = document.getElementById("controls-3d").inert; document.getElementById("msg3-back").click(); await new Promise((r) => setTimeout(r, 500));
      return [shown, off, __wt.mode, document.getElementById("view").hidden, document.getElementById("msg3").hidden, +document.getElementById("ro-re").textContent > 0].join()`);
    check(`${lang}: the message explains it and leads back to a working 2D tunnel`, r === "true,true,sandbox,false,true,true", r);
  }
  // the language switch has to work after leaving any quiz question
  const langs = await run(`const click = (id) => document.getElementById(id).click(), seen = new Set();
    for (let i = 0; i < 16; i++) { click("mode-quiz"); await new Promise((r) => setTimeout(r, 40)); click("mode-sandbox"); click("btn-lang"); seen.add(document.documentElement.lang + document.querySelector("#mode-sandbox span").textContent); }
    return [...seen].sort().join()`);
  check("the language changes after leaving a quiz question", langs === "enSandbox,plPiaskownica" && !errors.length, [langs, errors]);
}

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

async function life({ run, size, open, enter3d, errors }) {
  const click = (sel) => run(`document.querySelector('${sel}').click()`);
  const state = () => run("const d = __wt.three.debug; return { n: d.stats.n, steps: d.sim.steps, force: d.force && [...d.force], complaint: d.stats.complaint, shape: d.ctl.shape }");
  await size(1280, 860, false); await open("en");
  if (!(await enter3d())) { check("3D starts (this check needs a browser with WebGPU)", false); return; }
  for (const shape of ["ball", "cube", "wing", "car", "racer", "geese", "cow"]) {
    await click(`[data-shape3=${shape}]`); await sleep(2600); const s = await state();
    check(`${shape}: the wind blows and pushes it back`, s.shape === shape && s.steps > 50 && s.force && s.force[0] > 0.1 && s.force[0] < 5 && !s.complaint, s);
  }
  await click('[data-level3="48"]'); await sleep(1500); check("accuracy: the grid changes", (await state()).n === 48);
  await click("#btn-pause"); await sleep(400); const a = (await state()).steps; await sleep(500); check("pause stops the wind", (await state()).steps === a);
  await click("#btn-pause"); await sleep(500); check("and starts it again", (await state()).steps > a);
  await click("#mode-sandbox"); await sleep(300); const b = (await state()).steps; await sleep(500);
  check("outside the tab the 3D tunnel rests", (await state()).steps === b && (await run("return document.getElementById('view3d').hidden")));
  check("the shapes of the 3D tab leave the 2D shape alone", (await run("return __wt.sim.hasShape && __wt.sim.ctl.preset")) === "airfoil");
  await click("#mode-3d"); await sleep(700); check("and goes on when you come back", (await state()).steps > b);
  await click("#btn-lang"); await click("#btn-theme"); await sleep(400);
  check("language and theme change inside the tab", (await run("return document.querySelector('[data-shape3=cow] span').textContent")) === "Krowa" && /^Liczy/.test(await run("return document.getElementById('info3').textContent")));
  check("life: no errors on the page", !errors.length, errors);
}

(async () => {
  if (!CHROME) { console.log("No Chrome found. Set CHROME to the path of the browser."); process.exit(2); }
  const t0 = Date.now();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const results = await Promise.allSettled([layout, gestures, life].map((job) => browser(job)));
  results.forEach((r, i) => { if (r.status === "rejected") check(["layout", "gestures", "life"][i] + " ran to the end", false, String(r.reason)); });
  server.close();
  console.log((failed ? failed + " checks failed, " : "All checks passed, ") + Math.round((Date.now() - t0) / 1000) + " s");
  process.exit(failed ? 1 : 0);
})();
