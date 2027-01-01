/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel, tunnel.gamestheory.org  (view + UI layer)
   Physics: sim.js (Lattice-Boltzmann D2Q9). Texts: i18n.js.
   This file draws the field, the smoke and the body, takes the
   drawing input and runs the three modes and the live readings.

   Honesty note: the Reynolds number is exact for the model.
   Drag and lift are the numbers of this small model tunnel: a
   coarse lattice and close walls read more drag than a textbook,
   but the trends (streamlining lowers drag, angle of attack makes
   lift) are real. See the help panel.
   ============================================================ */
"use strict";

(function () {
  const { STR, HELP } = window.WT_TEXT;
  // Polish typography: one-letter words (a, i, o, u, w, z) never stay alone at the end of a line
  const glue = (x) => x.replace(/(^|[\s(„])([aiouwz]) (?=\S|$)/gi, "$1$2\u00a0");
  const nb = (s) => s.replace(/<[^>]*>|[^<]+/g, (m) => (m[0] === "<" ? m : glue(glue(m))));
  for (const k in STR.pl) STR.pl[k] = nb(STR.pl[k]);
  HELP.pl = nb(HELP.pl);
  const el = (id) => document.getElementById(id);
  const all = (sel) => Array.from(document.querySelectorAll(sel));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage may be blocked */ } },
  };

  /* ---------------- icons ---------------- */
  const SVGNS = "http://www.w3.org/2000/svg";
  function icon(ref, cls) {
    const s = document.createElementNS(SVGNS, "svg"), u = document.createElementNS(SVGNS, "use");
    s.setAttribute("class", cls || "ic"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    u.setAttribute("href", "#" + ref); s.appendChild(u);
    return s;
  }
  const setIcon = (useId, name) => el(useId).setAttribute("href", "#i-" + name);

  /* ---------------- language ---------------- */
  const LKEY = "gt.tunnel.lang";
  function getLang() {
    // Language handed over by gamestheory.org (?lang=pl|en): use it, remember it, drop it from the address bar.
    try {
      const u = new URL(location.href);
      if (u.searchParams.has("lang")) {
        const l = u.searchParams.get("lang");
        u.searchParams.delete("lang");
        history.replaceState(history.state, "", u.pathname + u.search + u.hash);
        if (l === "pl" || l === "en") { store.set(LKEY, l); return l; }
      }
    } catch { /**/ }
    const s = store.get(LKEY);
    if (s === "pl" || s === "en") return s;
    return (navigator.language || "").toLowerCase().startsWith("pl") ? "pl" : "en";
  }
  let lang = getLang();
  const t = (k) => STR[lang][k] || STR.en[k] || k;
  const fill = (k, vals) => t(k).replace(/\{(\w+)\}/g, (m, n) => (n in vals ? vals[n] : m));
  const num = (v, d) => v.toFixed(d).replace(".", lang === "pl" ? "," : ".");

  function applyI18n() {
    document.documentElement.lang = lang;
    document.title = t("doc_title");
    el("btn-lang").textContent = lang.toUpperCase();
    // Links back to the hub carry the language, so gamestheory.org opens in the same one.
    all('a[href^="https://gamestheory.org/"]').forEach((a) => { a.href = "https://gamestheory.org/?lang=" + lang; });
    all("[data-i18n]").forEach((n) => {
      const v = t(n.dataset.i18n);
      if (v.includes("<")) n.innerHTML = v; else n.textContent = v;
    });
    all("[data-i18n-aria]").forEach((n) => n.setAttribute("aria-label", t(n.dataset.i18nAria)));
    all("[data-i18n-title]").forEach((n) => n.setAttribute("title", t(n.dataset.i18nTitle)));
    el("help-body").innerHTML = HELP[lang];
    paintUnits();
    renderThemeButton();
    setPaused(paused);
    renderLegend();
    if (three) three.refresh();
    if (sim) {
      for (const k in sliders) paintSlider(sliders[k], sliders[k].v);           // the decimal comma, names for screen readers
      el("note").textContent = t(space === "3d" ? "disclaimer3" : "disclaimer");
      syncShapeUI();
      if (mode === "quiz" && quiz.scenario) { buildOptions(); renderQuiz(); }      // elsewhere the tunnel holds other shapes
      if (academy.active) renderTask();
      lastRo = 0;
    }
  }

  /* ---------------- colours ---------------- */
  // Every map is two-sided around a calm neutral tone: undisturbed air looks like the page
  // background, and colour appears only where the shape changes something. The hue pairs
  // (blue/amber, teal/pink, violet/orange) stay apart for colour-blind viewers, and the ramps
  // are blended in OKLab, so equal steps look equal. See the legend under the tunnel.
  const PAL = {
    dark: {
      neutral: "#0c1220",
      speed: ["#a9d0ff", "#4a90f7", "#1f4a94", "#7a4d12", "#eb9a26", "#ffe2a6"],
      curl: ["#a5f3ea", "#1fb8a9", "#125f5e", "#7d2350", "#ec5a9b", "#ffc4dd"],
      pressure: ["#d5c8ff", "#8b6cf5", "#43358c", "#7c3218", "#f2703a", "#ffcfb0"],
      smoke: ["rgba(214, 228, 248, 0.13)", "rgba(246, 250, 255, 0.60)", "rgba(214, 228, 248, 0.20)"],
      body: ["#f1f5fa", "#93a4bc"], edge: "#0c1220",
      drag: "#ffb545", lift: "#3fd8ea", halo: "rgba(8, 12, 22, 0.75)", ring: "#ffffff", move: "#6aa1ff", chip: "#101725",
    },
    light: {
      neutral: "#fbfcfe",
      speed: ["#134caa", "#4487ea", "#aecff9", "#fcdca2", "#f3a02c", "#c96a08"],
      curl: ["#08716a", "#1fae9f", "#a2e2da", "#f8c4db", "#e0508f", "#a3225c"],
      pressure: ["#5328ad", "#8c66ee", "#d3c6fa", "#fdceb5", "#ec7038", "#b03e10"],
      smoke: ["rgba(44, 66, 104, 0.12)", "rgba(24, 40, 70, 0.55)", "rgba(44, 66, 104, 0.18)"],
      body: ["#4b5c76", "#1c2738"], edge: "#ffffff",
      drag: "#c96a00", lift: "#0787a0", halo: "rgba(255, 255, 255, 0.85)", ring: "#1c2738", move: "#1d5fe0", chip: "#ffffff",
    },
  };
  const STOPS = [-1, -0.62, -0.28, 0, 0.28, 0.62, 1];
  const LUT_N = 1024;

  const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  function toLab(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = lin((n >> 16) / 255), g = lin(((n >> 8) & 255) / 255), b = lin((n & 255) / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    ];
  }
  function toRgb(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    ].map((v) => Math.round(255 * gam(clamp(v, 0, 1))));
  }
  // LUT_N packed pixels (ABGR), from value -1 to value +1
  function ramp(neutral, six) {
    const labs = [...six.slice(0, 3), neutral, ...six.slice(3)].map(toLab);
    const out = new Uint32Array(LUT_N);
    for (let i = 0, s = 0; i < LUT_N; i++) {
      const p = (i / (LUT_N - 1)) * 2 - 1;
      while (s < STOPS.length - 2 && p > STOPS[s + 1]) s++;
      const f = clamp((p - STOPS[s]) / (STOPS[s + 1] - STOPS[s]), 0, 1), A = labs[s], B = labs[s + 1];
      const [r, g, b] = toRgb(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f);
      out[i] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
    }
    return out;
  }
  const LUT = {};
  function lutFor(th, f) {
    const key = th + f;
    if (!LUT[key]) LUT[key] = ramp(PAL[th].neutral, f === "none" ? Array(6).fill(PAL[th].neutral) : PAL[th][f]);
    return LUT[key];
  }
  function cssRamp(th, f) {
    const lut = lutFor(th, f), parts = [];
    for (let k = 0; k <= 16; k++) {
      const v = lut[Math.round((k / 16) * (LUT_N - 1))];
      parts.push("rgb(" + (v & 255) + "," + ((v >> 8) & 255) + "," + ((v >> 16) & 255) + ")");
    }
    return "linear-gradient(90deg," + parts.join(",") + ")";
  }

  /* ---------------- theme ---------------- */
  const TKEY = "gt.tunnel.theme";
  let theme = document.documentElement.dataset.theme === "light" ? "light" : "dark";   // set early by theme.js
  function renderThemeButton() {
    const label = t(theme === "light" ? "theme_dark" : "theme_light"), b = el("btn-theme");
    b.setAttribute("aria-label", label); b.setAttribute("title", label);
    setIcon("theme-use", theme === "light" ? "moon" : "sun");
  }
  function setTheme(name) {
    const root = document.documentElement;
    theme = name;
    root.classList.add("no-anim");            // the whole page changes at once, without fading piece by piece
    root.dataset.theme = name;
    getComputedStyle(root).color;
    setTimeout(() => root.classList.remove("no-anim"), 60);
    document.querySelector('meta[name="theme-color"]').content = name === "light" ? "#f3f6fb" : "#0a0e16";
    renderThemeButton();
    renderLegend();
    trail.clearRect(0, 0, trailCv.width, trailCv.height);   // old smoke has the other theme's colour
    if (three) three.refresh();
  }

  /* ---------------- state ---------------- */
  let sim = null;                                            // the solver on screen, one of the three:
  let sandboxSim = null, quizSim = null, academySim = null;  // every mode keeps its own air
  let mode = "sandbox";
  let field = "speed", userField = "speed";                  // the quiz picks its own field, then gives back the user's
  let smokeOn = true, forcesOn = true;
  let tool = "draw", brush = 5;
  let paused = false;                                        // the Pause button
  let hold = false;                                          // quiz: the air stands still until you answer
  let stepsPerFrame = 10;
  let lastRo = 0;

  /* ---------------- canvas ---------------- */
  const view = el("view");
  const ctx = view.getContext("2d", { alpha: false });
  const fieldCv = document.createElement("canvas"), fieldCtx = fieldCv.getContext("2d");
  const trailCv = document.createElement("canvas"), trail = trailCv.getContext("2d");
  let fieldImg = null, pix = null, dispW = 1, dispH = 1, dpr = 1;

  function renderField() {
    const { nx, ny, ux, uy, rho, src } = sim, lut = lutFor(theme, field), top = LUT_N - 1, half = top / 2;
    const iu = 1 / sim.u0, curlK = 5 / sim.u0, presK = 0.8 / (sim.u0 * sim.u0);   // presK: 1.2 x pressure coefficient
    let rest = 0;                                                       // mean pressure in the tunnel = "ambient"
    if (field === "pressure") { for (let i = 0; i < rho.length; i++) rest += rho[i]; rest /= rho.length; }
    for (let y = 0; y < ny; y++) {
      let o = (ny - 1 - y) * nx;
      for (let x = 0; x < nx; x++, o++) {
        const i = src[x + y * nx];
        let v = 0;
        if (field === "speed") {
          const q = Math.sqrt(ux[i] * ux[i] + uy[i] * uy[i]) * iu;      // 1 = the wind itself
          v = q < 1 ? q - 1 : 1.6 * (q - 1) / (q - 0.4);                // colour ends at 0 and at 2 x wind
        } else if (field === "curl") {
          const X = i % nx, xm = X > 0 ? i - 1 : i, xp = X < nx - 1 ? i + 1 : i;
          const ym = i >= nx ? i - nx : i, yp = i < nx * (ny - 1) ? i + nx : i;
          v = ((uy[xp] - uy[xm]) - (ux[yp] - ux[ym])) * curlK;
          v /= 1 + Math.abs(v);                                         // soft limit: strong vortices keep their shape
        } else if (field === "pressure") {
          v = (rho[i] - rest) * presK;
          v /= 1 + Math.abs(v);
        }
        let k = ((v + 1) * half) | 0;
        if (k < 0) k = 0; else if (k > top) k = top;
        pix[o] = lut[k];
      }
    }
    fieldCtx.putImageData(fieldImg, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(fieldCv, 0, 0, nx, ny, 0, 0, dispW, dispH);
  }

  /* ---------------- the body: a crisp outline over the lattice ---------------- */
  const NEAR = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx || dy) NEAR.push([dx, dy]);
  NEAR.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]);

  function refreshSrc() {
    const { nx, ny, barrier, src, bbox } = sim;
    // src = the cell whose colour is shown. The outer frame (fixed wind and outlet, not real flow) repeats its neighbour,
    // and solid cells near the surface borrow the nearest air, so no halo shows around the outline.
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) src[x + y * nx] = clamp(x, 2, nx - 6) + clamp(y, 2, ny - 3) * nx;
    if (bbox) {
      for (let y = bbox.miny; y <= bbox.maxy; y++) for (let x = bbox.minx; x <= bbox.maxx; x++) {
        const i = x + y * nx;
        if (!barrier[i]) continue;
        for (const [dx, dy] of NEAR) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= nx || Y >= ny || barrier[X + Y * nx]) continue;
          src[i] = X + Y * nx;
          break;
        }
      }
    }
  }
  function refreshBody() {
    refreshSrc();
    sim.path = !sim.bbox ? null : sim.parts ? presetPath(sim.parts) : tracedPath(sim.barrier, sim.bbox);
    sim.dirty = false;
    mv.pieces = null;
    if (sim === sandboxSim) paintSize2();
  }

  // Ready-made shapes: the exact outline (same geometry as fillMask in sim.js, walls half a cell out).
  function presetPoints(p, cx, cy) {
    const { nx, ny } = sim, E = 0.5, { nacaThickness, nacaCamber } = window.WindTunnelSim;
    const al = p.aoa * Math.PI / 180, ca = Math.cos(al), sa = Math.sin(al);
    let ox = cx;
    const pts = [], add = (x, y) => pts.push([ox + x * ca + y * sa, cy - x * sa + y * ca]);
    const oval = (a, b) => { for (let k = 0; k < 96; k++) add(a * Math.cos(k * Math.PI / 48), b * Math.sin(k * Math.PI / 48)); };
    if (p.shape === "circle") {
      const r = Math.max(5, Math.round(ny * 0.11 * p.scale)) + E;
      oval(r, r);
    } else if (p.shape === "ellipse") {
      oval(Math.max(12, Math.round(ny * 0.26 * p.scale)) + E, Math.max(5, Math.round(ny * 0.10 * p.scale)) + E);
    } else if (p.shape === "square") {
      const h = Math.max(9, Math.round(ny * 0.22 * p.scale)) / 2 + E, w = Math.max(2, Math.round(ny * 0.03 * p.scale)) + E, r = 0.9;
      [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sy, q]) => {
        for (let k = 0; k <= 4; k++) { const a = (q + k / 4) * Math.PI / 2; add(sx * (w - r) + r * Math.cos(a), sy * (h - r) + r * Math.sin(a)); }
      });
    } else {
      const L = Math.max(22, Math.round(nx * 0.22 * p.scale)), N = 48;
      ox = cx - L * 0.5;
      const at = (k) => (1 - Math.cos(Math.PI * k / N)) / 2;
      const raw = [];                 // nose, top, tail, bottom
      for (let k = 0; k <= N; k++) { const c = at(k); raw.push([c * L, (nacaCamber(c) + nacaThickness(c)) * L]); }
      for (let k = N; k > 0; k--) { const c = at(k); raw.push([c * L, (nacaCamber(c) - nacaThickness(c)) * L]); }
      raw.forEach(([x, y], k) => {    // pushed out by half a cell, square to the surface, so the nose stays round
        const u = raw[(k + raw.length - 1) % raw.length], v = raw[(k + 1) % raw.length], dx = v[0] - u[0], dy = v[1] - u[1], d = Math.hypot(dx, dy) || 1;
        add(x - dy / d * E, y + dx / d * E);
      });
    }
    return pts;
  }
  function presetPath(parts) {
    const { nx, ny } = sim, path = new Path2D();
    for (const p of parts) {
      presetPoints(p, Math.round(nx * p.cx), Math.round(ny * p.cy)).forEach(([x, y], k) => (k ? path.lineTo(x, y) : path.moveTo(x, y)));
      path.closePath();
    }
    return path;
  }

  // Hand-drawn shapes: marching squares over the softened mask, then rounded corners.
  function tracedPath(b, box) {
    const { nx, ny } = sim, ISO = 0.47, f = new Float32Array(nx * ny);
    const y0 = Math.max(1, box.miny - 2), y1 = Math.min(ny - 2, box.maxy + 2);
    const x0 = Math.max(1, box.minx - 2), x1 = Math.min(nx - 2, box.maxx + 2);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = x + y * nx;
      f[i] = (4 * b[i] + 2 * (b[i - 1] + b[i + 1] + b[i - nx] + b[i + nx]) + b[i - nx - 1] + b[i - nx + 1] + b[i + nx - 1] + b[i + nx + 1]) / 16;
    }
    // each contour piece runs from one cell edge to another with the solid on its left
    const next = new Map(), pos = new Map();
    const edge = { // B bottom, R right, T top, L left
      B: (x, y) => { const k = 2 * (x + y * nx), a = f[x + y * nx], c = f[x + 1 + y * nx]; pos.set(k, [x + (ISO - a) / (c - a), y]); return k; },
      L: (x, y) => { const k = 2 * (x + y * nx) + 1, a = f[x + y * nx], c = f[x + (y + 1) * nx]; pos.set(k, [x, y + (ISO - a) / (c - a)]); return k; },
      T: (x, y) => edge.B(x, y + 1),
      R: (x, y) => edge.L(x + 1, y),
    };
    const CASES = ["", "BL", "RB", "RL", "TR", "BLTR", "TB", "TL", "LT", "BT", "RBLT", "RT", "LR", "BR", "LB", ""];
    for (let y = y0 - 1; y <= y1; y++) for (let x = x0 - 1; x <= x1; x++) {
      const i = x + y * nx;
      const code = (f[i] > ISO ? 1 : 0) | (f[i + 1] > ISO ? 2 : 0) | (f[i + nx + 1] > ISO ? 4 : 0) | (f[i + nx] > ISO ? 8 : 0);
      const c = CASES[code];
      for (let k = 0; k < c.length; k += 2) next.set(edge[c[k]](x, y), edge[c[k + 1]](x, y));
    }
    const path = new Path2D();
    while (next.size) {
      let pts = [], k = next.keys().next().value;
      while (next.has(k)) { pts.push(pos.get(k)); const n = next.get(k); next.delete(k); k = n; }
      if (pts.length < 4) continue;
      for (let pass = 0; pass < 2 && pts.length > 10; pass++) {
        pts = pts.map((p, j) => {
          const a = pts[(j + pts.length - 1) % pts.length], c = pts[(j + 1) % pts.length];
          return [(a[0] + 2 * p[0] + c[0]) / 4, (a[1] + 2 * p[1] + c[1]) / 4];
        });
      }
      const mid = (a, c) => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      const s = mid(pts[pts.length - 1], pts[0]);
      path.moveTo(s[0], s[1]);
      pts.forEach((p, j) => { const m = mid(p, pts[(j + 1) % pts.length]); path.quadraticCurveTo(p[0], p[1], m[0], m[1]); });
      path.closePath();
    }
    return path;
  }

  function onLattice(x, y, draw) {                                 // cell centres, y up, shifted by (x, y) cells
    const sx = dispW / sim.nx, sy = dispH / sim.ny;
    ctx.save();
    ctx.setTransform(sx, 0, 0, -sy, sx / 2 + x * sx, dispH - sy / 2 - y * sy);
    draw(sx);
    ctx.restore();
  }
  function drawBody() {
    if (!sim.path) return;
    const pal = PAL[theme];
    const paint = (path, bb, x, y) => onLattice(x, y, (sx) => {
      const g = ctx.createLinearGradient(0, bb.maxy + 1, 0, bb.miny - 1);
      g.addColorStop(0, pal.body[0]); g.addColorStop(1, pal.body[1]);
      ctx.fillStyle = g;
      ctx.fill(path, "evenodd");
      ctx.lineWidth = 1.25 * dpr / sx;
      ctx.strokeStyle = pal.edge;
      ctx.stroke(path);
    });
    if (!mv.live) { paint(sim.path, sim.bbox, 0, 0); return; }
    if (mv.restPath) paint(mv.restPath, mv.whole, 0, 0);
    paint(mv.path, mv.whole, mv.at.x + mv.off.x, mv.at.y + mv.off.y);
  }

  /* ---------------- smoke ---------------- */
  // Particles leave short fading trails. Three groups: dense filaments released at the inlet (like the
  // smoke rake of a real tunnel), a few brighter puffs riding on them, so the motion is easy to see,
  // and short-lived tracers everywhere, so the slow air in the wake shows too.
  const smoke = { lanes: 0, ends: [0, 0, 0], x: null, y: null, age: null, tick: 0 };
  function toInlet(k) {
    smoke.x[k] = Math.random() * 2;
    smoke.y[k] = ((k % smoke.lanes) + 0.5) / smoke.lanes * (sim.ny - 3) + 1 + (Math.random() - 0.5) * 0.3;
    smoke.age[k] = 900;
  }
  function scatter(k) {
    smoke.x[k] = Math.random() * (sim.nx - 2);
    smoke.y[k] = 1 + Math.random() * (sim.ny - 3);
    smoke.age[k] = 30 + Math.random() * 110;
  }
  function initSmoke() {
    const { nx, ny } = sim;
    smoke.lanes = Math.round(ny * 0.25);
    const a = smoke.lanes * Math.round(nx * 0.42), b = a + smoke.lanes * 5, n = b + Math.round(nx * ny / 55);
    smoke.ends = [a, b, n];
    smoke.x = new Float32Array(n); smoke.y = new Float32Array(n); smoke.age = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      if (k < b) { toInlet(k); smoke.x[k] = Math.random() * (nx - 2); } else scatter(k);
    }
    trail.clearRect(0, 0, trailCv.width, trailCv.height);
  }
  const SMOKE_W = [1.3, 1.7, 1.1];
  const vel = [0, 0];
  function sampleU(x, y) {
    const { nx, ny, ux, uy } = sim;
    const xi = clamp(Math.floor(x), 0, nx - 2), yi = clamp(Math.floor(y), 0, ny - 2);
    const fx = x - xi, fy = y - yi, i = xi + yi * nx;
    const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
    vel[0] = ux[i] * a + ux[i + 1] * b + ux[i + nx] * c + ux[i + nx + 1] * d;
    vel[1] = uy[i] * a + uy[i + 1] * b + uy[i + nx] * c + uy[i + nx + 1] * d;
  }
  function moveSmoke(dt) {
    const { nx, ny, barrier } = sim, kx = dispW / nx, ky = dispH / ny, pal = PAL[theme];
    if (++smoke.tick & 1) {
      trail.globalCompositeOperation = "destination-in";
      trail.fillStyle = "rgba(0, 0, 0, 0.87)";
      trail.fillRect(0, 0, dispW, dispH);
      trail.globalCompositeOperation = "source-over";
    }
    for (let pass = 0; pass < 3; pass++) {
      const again = pass === 2 ? scatter : toInlet;
      trail.beginPath();
      for (let k = pass ? smoke.ends[pass - 1] : 0; k < smoke.ends[pass]; k++) {
        const x = smoke.x[k], y = smoke.y[k];
        sampleU(x, y);
        sampleU(x + vel[0] * dt * 0.5, y + vel[1] * dt * 0.5);
        const X = x + vel[0] * dt, Y = y + vel[1] * dt;
        if (!(X >= 0 && X < nx - 1 && Y >= 0 && Y < ny - 1) || barrier[Math.round(X) + Math.round(Y) * nx] || --smoke.age[k] < 0) { again(k); continue; }
        smoke.x[k] = X; smoke.y[k] = Y;
        trail.moveTo((x + 0.5) * kx, dispH - (y + 0.5) * ky);
        trail.lineTo((X + 0.5) * kx, dispH - (Y + 0.5) * ky);
      }
      trail.strokeStyle = pal.smoke[pass];
      trail.lineWidth = SMOKE_W[pass] * dpr;
      trail.stroke();
    }
  }

  /* ---------------- arrows and brush ---------------- */
  function arrow(x, y, dx, dy, color) {
    const len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, head = Math.min(11 * dpr, len * 0.6), w = head * 0.52;
    const bx = x + dx - ux * head, by = y + dy - uy * head;
    const shaft = () => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(bx, by); ctx.stroke(); };
    const tip = () => { ctx.beginPath(); ctx.moveTo(x + dx, y + dy); ctx.lineTo(bx - uy * w, by + ux * w); ctx.lineTo(bx + uy * w, by - ux * w); ctx.closePath(); };
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = PAL[theme].halo; ctx.lineWidth = 6.5 * dpr; shaft(); tip(); ctx.lineWidth = 4 * dpr; ctx.stroke();
    ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 3 * dpr; shaft(); tip(); ctx.fill();
  }
  // Two shapes in the quiz: the pressure force on each of them, so that the arrows show who was right.
  const pair = { links: [], side: null, f: null };
  function splitPair() {
    const [a, b] = sim.parts, { nx } = sim;
    pair.f = b ? [[0, 0], [0, 0]] : null;
    pair.links = b ? sim.boundaryLinks : [];
    pair.side = pair.links.map(({ i }) => (a.cy === b.cy ? i % nx > nx * (a.cx + b.cx) / 2 : i / nx < sim.ny * (a.cy + b.cy) / 2) ? 1 : 0);
  }
  function samplePair() {
    const now = [[0, 0], [0, 0]], { EX, EY } = window.WindTunnelSim;
    pair.links.forEach(({ i, d }, k) => {
      const p = (sim.rho[i] - 1) / 3, f = now[pair.side[k]];
      f[0] += p * EX[d]; f[1] += p * EY[d];
    });
    pair.f.forEach((f, k) => { f[0] += 0.06 * (now[k][0] - f[0]); f[1] += 0.06 * (now[k][1] - f[1]); });
  }
  function drawPair() {
    const axis = QTYPES[quiz.scenario.type].arrows;       // 0: drag, 1: lift
    if (!forcesOn || quiz.phase !== "verdict" || axis === undefined) return;
    const most = Math.max(Math.abs(pair.f[0][axis]), Math.abs(pair.f[1][axis])) || 1;
    sim.parts.forEach((p, k) => {
      const len = pair.f[k][axis] / most * dispH * (axis ? 0.22 : 0.26);
      if (Math.abs(len) > 8 * dpr) arrow(p.cx * dispW, (1 - p.cy) * dispH, axis ? 0 : len, axis ? -len : 0, axis ? PAL[theme].lift : PAL[theme].drag);
    });
  }
  function drawForces() {
    if (mode === "quiz" && pair.f) { drawPair(); return; }
    const f = forcesOn && (mode !== "quiz" || (quiz.phase === "verdict" && quiz.scenario.type === "lift")) && forces();
    if (!f) return;
    const bb = sim.bbox, unit = dispH * 0.3;
    const x = ((bb.minx + bb.maxx) / 2 + 0.5) * dispW / sim.nx, y = dispH - ((bb.miny + bb.maxy) / 2 + 0.5) * dispH / sim.ny;
    const d = clamp(f.cd / 9, 0, 1.2) * unit, l = clamp(f.cl / 10, -1.2, 1.2) * unit;
    ctx.globalAlpha = tool === "move" ? 0.45 : 1;          // the arrows for moving come first then
    if (d > 16 * dpr) arrow(x, y, d, 0, PAL[theme].drag);
    if (Math.abs(l) > 16 * dpr) arrow(x, y, 0, -l, PAL[theme].lift);
    ctx.globalAlpha = 1;
  }
  let hover = null;
  function drawBrush() {
    if (!hover || mode === "quiz" || tool === "move") return;
    const k = dispW / sim.nx;
    ctx.beginPath();
    ctx.arc(hover.gx * k, dispH - hover.gy * dispH / sim.ny, Math.max(3 * dpr, (brush + 0.5) * k), 0, 2 * Math.PI);
    ctx.lineWidth = 1.25 * dpr;
    ctx.strokeStyle = PAL[theme].ring;
    ctx.globalAlpha = 0.75;
    if (tool === "erase") ctx.setLineDash([4 * dpr, 3 * dpr]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  /* ---------------- controls ---------------- */
  const u0Of = (s) => 0.03 + (s - 20) / 80 * 0.06;
  const nuOf = (v) => 0.012 + (v / 100) * 0.14;
  const nu3Of = (v) => 1e-5 * Math.pow(100, v / 100), visc3Of = (nu) => 50 * Math.log10(nu / 1e-5);       // the slider of the 3D tunnel, viscosity in heights of it
  const percent = (v) => Math.round(v) + "%";
  const degrees = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v), v % 1 ? 1 : 0) + "°";
  // Real units for the wind and the air. The picture depends only on the Reynolds number, so one size may be chosen
  // freely: the model tunnel is 10 cm high (116 cells; a phone counts 82 of the same cells, so 7 cm) and the strongest
  // wind is 1 m/s. The viscosity in mm²/s follows from that. Real air at 20 °C has about 15 mm²/s.
  const SC = window.WindTunnelScale, AIR_NU = SC.AIR_NU, TUNNEL_MM = 100, CELL_MM = TUNNEL_MM / 116;
  // Two ways to read the same tunnel (scale.js): the thing in it has its real size, or it is a small model. Only where the visitor
  // is free: questions and tasks speak of the model. And two units for the wind.
  let real = store.get("gt.tunnel.scale") !== "model", kmh = store.get("gt.tunnel.wind") !== "ms";
  const realNow = () => real && (mode === "sandbox" || mode === "3d");
  const rows = () => (sim ? sim.ny : 116), model2 = () => ({ top: SC.MODEL.top, h: rows() * CELL_MM / 1000 });
  const S2 = () => (realNow() && sim && sim.ctl.scale) || model2();       // the scale of the 2D tunnel: { top, h }, in m/s and metres
  // from ten thousand up: three digits that count, in groups (190 000)
  const reText = (re) => (re < 9999.5 ? num(re, 0) : Number(re.toPrecision(3)).toLocaleString(lang === "pl" ? "pl-PL" : "en-GB"));
  const brief = (v) => num(v, v < 9.95 ? 1 : 0);
  // What a slider means in real units, there (get) and back (set). The wind is the same in 2D and 3D.
  // wide: how far expert mode goes in the sandbox and in the 3D tab. The wind ends a little above the speed of an airliner.
  // From SLOW on real air starts to compress, and the model does not count that: the page says so (wideNote) and compares
  // nothing with real air any more (sameAir). Faster than sound there would be shock waves, so the range may not go there.
  // 1 mm²/s is water, 10 000 is honey.
  // S: the scale of that tunnel. ms: in m/s, whatever unit the visitor has chosen.
  const WIDE = { ms: [0.1, 278], kmh: [0.5, 1000], fluid: [1, 10000] }, SLOW = 100;
  const windOf = (S) => ({
    swap: true, get unit() { return kmh ? "km/h" : "m/s"; }, get digits() { return kmh ? 1 : 2; }, get wide() { return kmh ? WIDE.kmh : WIDE.ms; }, brief: (v) => percent((v - 20) / 80 * 100),
    like: (r) => windLike(kmh ? r / 3.6 : r), ms: (v) => SC.speed(u0Of(v), S()), get: (v) => SC.speed(u0Of(v), S()) * (kmh ? 3.6 : 1), set: (r) => 20 + (SC.back.speed(kmh ? r / 3.6 : r, S()) - 0.03) / 0.06 * 80,
  });
  // A real car needs air thousands of times thicker than the real one, so there the viscosity is said in airs: 1 is the air
  // outside. nu, back: from the slider to the units of the solver and back; mm: the length they are counted in; plain: that of the model.
  function viscosity(nu, back, S, mm, plain) {
    const inAirs = () => (realNow() ? AIR_NU : 1), far = { key: 0, to: null }, one = () => SC.viscosity(1, S(), mm());
    return {
      get unit() { return realNow() ? t("unit_airs") : "mm²/s"; }, digits: 1, like: (r) => (realNow() ? reText(r * AIR_NU) + " mm²/s" : fluidLike(r)),
      // as thin as real air, and as thick as honey is for the model
      get wide() { if (!realNow()) return WIDE.fluid; const k = one(); if (far.key !== k) { far.key = k; far.to = [1, +(WIDE.fluid[1] * k / SC.viscosity(1, SC.MODEL, plain) / AIR_NU).toPrecision(1)]; } return far.to; },
      mm2: (v) => nu(v) * one(), get: (v) => nu(v) * one() / inAirs(), set: (r) => back(r * inAirs() / one()),
    };
  }
  const WIND = windOf(() => S2());
  const PLAIN = { unit: "%", digits: 0, get: (v) => v, set: (r) => r }, ANGLE = { unit: "°", digits: 1, wide: [-180, 180], get: (v) => v, set: (r) => r };
  // r: m/s
  const inMs = (r) => num(r, r < 9.995 ? 2 : Math.abs(r - Math.round(r)) < 0.05 ? 0 : 1) + "\u00a0m/s", inKmh = (r) => num(3.6 * r, 3.6 * r < 9.95 ? 1 : 0) + "\u00a0km/h";
  const speedText = (r) => (kmh ? inKmh(r) : inMs(r)), windText = (real) => (v) => real.brief(v) + " (" + speedText(real.ms(v)) + ")";
  // a length in metres, in the unit that suits it; a whole one without ",0"
  function lengthText(m) { const u = SC.unit(m); return num(m * u.k, u.digits).replace(/[.,]0$/, "") + "\u00a0" + u.name; }
  // Something to compare with, under the sliders. The wind: km/h and its name on the Beaufort scale (the first speed of
  // each force from 1 to 12, m/s, and last the speed from which airliners fly). The viscosity: real fluids at 20 °C, mm²/s, rounded; honey thick and at 25 °C.
  // Where the numbers come from: docs/analizy/2026-12-31-glina.md.
  const FORCES = [0.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7, 200];
  const FLUIDS = [["water", 1], ["air", 15], ["olive", 90], ["glycerine", 1100], ["honey", 10000]];
  const windLike = (r) => (kmh ? inMs(r) : inKmh(r)) + ", " + t("wind_" + FORCES.filter((f) => r >= f - 0.005).length);
  function fluidLike(r) {
    const k = FLUIDS.findIndex(([, v]) => Math.abs(r / v - 1) < 0.12);
    if (k >= 0) return fill("like_one", { a: t("fluid_" + FLUIDS[k][0]) });
    const j = clamp(FLUIDS.findIndex(([, v]) => v > r), 1, FLUIDS.length - 1), name = ([id, v]) => t("fluid_" + id + "_i") + " (" + reText(v) + ")";
    return fill("like_between", { a: name(FLUIDS[j - 1]), b: name(FLUIDS[j]) });
  }
  const viscText = (real) => (v) => percent(v) + " (" + (realNow() ? airs(real.get(v)) + "\u00a0" : brief(real.get(v)) + " ") + real.unit + ")";
  const airs = (k) => (k < 9.95 ? num(k, 1).replace(/[.,]0$/, "") : reText(+k.toPrecision(k < 1000 ? 2 : 3)));       // how many times real air

  /* Every slider can also be typed in, in expert mode. use(v): what to do with a new value, exact to the last digit;
     the slider itself only shows the nearest step. */
  const typed = new Map();                                    // the text field of a slider, made once
  function slider(id, out, fmt, real, use) {
    const s = { in: el(id), out: el(out), fmt, real, use };
    let f = typed.get(id);
    if (!f) {
      const box = document.createElement("span"), field = document.createElement("input"), unit = document.createElement("i"), ends = document.createElement("small");
      box.className = "type"; ends.className = "type__ends"; ends.setAttribute("aria-hidden", "true");
      Object.assign(field, { type: "text", id: "ty-" + id, autocomplete: "off", spellcheck: false, enterKeyHint: "done" });
      field.inputMode = +s.in.min < 0 ? "text" : "decimal";   // the number pad of a phone has no minus
      const like = real.like ? document.createElement("small") : null;
      box.append(field, unit); s.out.after(box); s.in.after(ends);
      // the speed is a button: one press and it is in the other unit
      let swap = null;
      if (real.swap) {
        swap = document.createElement("button"); const value = document.createElement("b"), what = document.createElement("span");
        Object.assign(swap, { type: "button", className: "swap swap--unit" }); swap.append(value, what, icon("i-swap")); box.after(swap);
        swap.addEventListener("click", (e) => { e.preventDefault(); setUnit(!kmh); });
      }
      if (like) { like.className = "like"; like.id = "like-" + id; ends.after(like); }
      typed.set(id, f = { field, unit, ends, like, swap, owner: s, min: +s.in.min, max: +s.in.max, step: s.in.step, far: null });
      field.addEventListener("focus", () => { box.classList.remove("is-bad"); field.select(); });
      field.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); field.blur(); } else if (e.key === "Escape") { paintTyped(f.owner); field.blur(); } });
      field.addEventListener("change", () => commit(f.owner));
      for (const what of ["click", "pointerdown"]) box.addEventListener(what, (e) => e.stopPropagation());
    }
    f.owner = s; s.typed = f;
    s.min = f.min; s.max = f.max;                             // the ends without expert mode, in the slider's own units
    s.read = () => read(s); s.v = f.far ? s.min : +s.in.value;
    return s;
  }
  // Where expert mode goes further, the slider itself goes as far as the typed value may. From 0.1 to 278 m/s every
  // tenfold gets the same length of the track, so a light breeze is as easy to set as a storm.
  const LONG = 1000, isLog = (w) => w[0] > 0;
  function stretch(s) {
    const far = (wide() && s.real.wide) || null, f = s.typed;
    if (f.far === far) return;
    f.far = far;
    Object.assign(s.in, !far ? { min: f.min, max: f.max, step: f.step } : isLog(far) ? { min: 0, max: LONG, step: "any" } : { min: far[0], max: far[1], step: 1 });
  }
  const along = (w, r) => LONG * Math.log(clamp(r, w[0], w[1]) / w[0]) / Math.log(w[1] / w[0]);
  const back = (w, x) => clamp(+(w[0] * Math.pow(w[1] / w[0], x / LONG)).toPrecision(3), w[0], w[1]);
  const spot = (s, v) => { const w = s.typed.far; return w && isLog(w) ? along(w, s.real.get(v)) : v; };       // where the thumb is for this value
  const read = (s) => { const w = s.typed.far, x = +s.in.value; return w ? s.real.set(isLog(w) ? back(w, x) : x) : x; };       // and the value for a place of the thumb
  // "10 000" is ten thousand, and so is "10,000" in English
  const readNumber = (text) => { const v = text.trim().replace(/[−–]/g, "-").replace(/(\d)\s+(?=\d)/g, "$1").replace(lang === "en" ? /,(?=\d{3}(\D|$))/g : /$^/, "").replace(",", ".").replace(/[^\d.+-].*$/, ""); return v === "" ? NaN : +v; };
  // Expert mode goes far beyond the sliders where the visitor is free. Tasks and questions keep the range they were checked in.
  const wide = () => expert && (mode === "sandbox" || mode === "3d");
  const ends = (s) => (wide() && s.real.wide) || [s.real.get(s.min), s.real.get(s.max)];
  const bounds = (s) => (wide() && s.real.wide ? s.real.wide.map((r) => s.real.set(r)) : [s.min, s.max]);       // the same in the slider's own units
  // as many digits as say something: 0,50 m/s, but 20° and 1456 mm²/s
  function show(s, r) {
    const v = Math.abs(r), d = s.real.unit === "m/s" && v < 9.995 ? 2 : v >= 999.5 || Math.abs(v - Math.round(v)) < 0.05 ? 0 : s.real.digits;
    return (r < 0 && v >= 0.05 ? "−" : "") + (v < 9999.5 ? num(v, d) : reText(v));
  }
  const range = (a, b, unit) => fill("x_range", { a, b, u: unit }).replace(" °", "°").trim();
  function paintTyped(s) {
    const { field, unit, ends: line } = s.typed, name = s.in.closest("label").querySelector("[data-i18n]").textContent, [a, b] = ends(s);
    field.value = show(s, s.real.get(s.v)); field.disabled = s.in.disabled; unit.textContent = s.real.unit;
    line.textContent = range(show(s, a), show(s, b), s.real.unit);
    field.setAttribute("aria-label", name + ", " + line.textContent);
  }
  function commit(s) {
    const { field } = s.typed, r = readNumber(field.value), [a, b] = ends(s), slack = 0.5 * Math.pow(10, -s.real.digits), bad = !Number.isFinite(r) || r < a - slack || r > b + slack;
    if (Number.isFinite(r)) { const v = s.real.set(clamp(r, a, b)); s.use(wide() && s.real.wide ? v : clamp(v, s.min, s.max)); }
    paintTyped(s);
    field.parentNode.classList.remove("is-bad");
    if (bad) refuse(field, s.typed.ends.textContent);
  }
  function refuse(field, why) {                               // out of range: the nearest possible value, and a sign that it is not what was typed
    void field.offsetWidth; field.parentNode.classList.add("is-bad");       // the look at the width lets the shake start again
    announce(why);
  }
  let expert = store.get("gt.tunnel.expert") === "1";
  function setExpert(on) {
    expert = on; store.set("gt.tunnel.expert", on ? "1" : "0");
    document.documentElement.classList.toggle("expert", on);
    all("[data-expert]").forEach((b) => b.setAttribute("aria-pressed", String(on)));
    if (three) three.tame();
    tame();
    for (const k in sliders) paintSlider(sliders[k], sliders[k].v);
  }
  // Without expert mode the sliders are short again, so what was set beyond them comes back to the nearest end.
  function tame() {
    if (expert || mode !== "sandbox" || !sim) return;
    const c = sim.ctl, was = c.aoa, o = {};
    for (const k of ["speed", "visc", "aoa"]) o[k] = clamp(c[k], sliders[k].min, sliders[k].max);
    if (o.speed === c.speed && o.visc === c.visc && o.aoa === was) return;
    setFlow(o);
    if (o.aoa !== was && c.preset) stamp(c.preset, o.aoa);
  }
  // The same Reynolds number in ordinary air: which wind it takes with this model, and which model with this wind. nu: mm²/s
  // u: the wind in m/s, nu: the viscosity in mm²/s. At the real size the line says instead how much thicker the air of the
  // tunnel is than real air, and what the drag would be in that: cd, the measured coefficient, and one, the force at a coefficient of 1.
  function sameAir(id, u, nu, { cd = null, one = 0, per = "" } = {}) {
    const k = AIR_NU / nu, word = (s) => t(/[.,]\d$/.test(s) ? "same_times_part" : "same_times");
    if (realNow()) {
      const thick = airs(1 / k), range = cd && (cd[0] === cd[1] ? num(cd[0], 2) : fill("real_range", { a: num(cd[0], cd[0] * 10 % 1 ? 2 : 1), b: num(cd[1], cd[1] * 10 % 1 ? 2 : 1) }));
      el(id).textContent = (k > 0.95 ? t("real_is") : fill("real_air", { k: thick, times: word(thick) }))
        + (cd && one > 0 && u <= SLOW ? " " + fill("real_cd", { cd: range, f: cd[0] === cd[1] ? newtons(+(cd[0] * one).toPrecision(2), per) : fill("real_range", { a: newtons(+(cd[0] * one).toPrecision(2), per), b: newtons(+(cd[1] * one).toPrecision(2), per) }) }) : "");
      return;
    }
    const size = airs(k > 1 ? k : 1 / k), w = u * k, ways = [];
    if (w >= 0.01 && w <= SLOW) ways.push(fill("same_wind", { u: speedText(w) }));
    if (u <= SLOW) ways.push(fill(k > 1 ? "same_larger" : "same_smaller", { k: size, times: word(size) }));
    el(id).textContent = Math.abs(k - 1) < 0.05 ? t("same_is") : ways.length ? fill("same_air", { what: ways.join(" " + t("same_or") + " ") }) : "";
  }

  /* ---------------- real sizes, or a model ---------------- */
  // The button with the measures of what stands in the tunnel. list: [["long", 4.6], ...] in metres; h: the height of the tunnel in
  // metres; model: the same height when the tunnel is a small model.
  function paintSize(id, list, h, model) {
    const b = el(id), k = h / model, on = !!list && (mode === "sandbox" || mode === "3d");
    b.hidden = !on;
    if (!on) return;
    const ratio = k >= 0.995 ? "1:" + reText(+k.toPrecision(2)) : airs(1 / k) + ":1", small = fill("size_model", { cm: Math.round(model * 100), r: ratio });
    const [what, kind, to] = b.children, say = list.map(([w, m]) => fill("size_" + w, { v: lengthText(real ? m : m / k) })).join(", ");
    what.textContent = say[0].toUpperCase() + say.slice(1); kind.textContent = real ? t("size_real") : small;
    to.lastElementChild.textContent = real ? fill("size_to_model", { r: ratio }) : t("size_to_real");
    b.setAttribute("aria-label", what.textContent + ", " + kind.textContent + ". " + t(real ? "swap_model" : "swap_real")); b.title = t(real ? "swap_model" : "swap_real");
  }
  // How long a shape of one's own is in reality: from 5 cm to 100 m, every tenfold as long on the slider.
  const LENGTH = {
    unit: "m", digits: 2, get: (v) => +(SC.LEAST * Math.pow(SC.MOST / SC.LEAST, v / 100)).toPrecision(3), set: (r) => 100 * Math.log(clamp(r, SC.LEAST, SC.MOST) / SC.LEAST) / Math.log(SC.MOST / SC.LEAST),
  };
  // A length inside the tunnel, on the sliders of the clay: hundredths of its height, which are the millimetres of the model.
  function lengthOf(S) {
    const u = () => { const h = S().h; return !realNow() ? ["mm", 1, 1] : h >= 20 ? ["m", h / 100, 2] : h >= 0.3 ? ["cm", h, h < 3 ? 1 : 0] : ["mm", 10 * h, 1]; };
    return { get unit() { return u()[0]; }, get digits() { return u()[2]; }, get: (v) => v * u()[1], set: (r) => r / u()[1] };
  }
  const lengthSay = (o) => (v) => { const r = o.get(v); return num(r, o.unit === "m" ? 2 : r < 9.95 ? 1 : 0) + "\u00a0" + o.unit; };
  function paintUnits() {
    all("[data-units]").forEach((n) => { n.textContent = realNow() ? t("units_real") : fill("units_hint", { cm: n.dataset.units === "3d" || !sim ? TUNNEL_MM / 10 : Math.round(sim.ny * CELL_MM / 10) }); });
  }
  // What the visitor has drawn in 2D keeps the scale of the last ready shape, until they say how long it is.
  function paintSize2() {
    if (!sim) return;
    const c = sim.ctl, own = !c.preset && !!sim.bbox && mode === "sandbox", h = c.scale ? c.scale.h : S2().h, cell = h / sim.ny, b = sim.bbox;
    paintSize("size2", !c.scale || (!c.preset && !own) ? null : own ? [["long", (b.maxx - b.minx + 1) * cell], ["tall", (b.maxy - b.miny + 1) * cell]] : SC.sizes(c.preset), h, sim.ny * CELL_MM / 1000);
    el("long-row").hidden = !own || !realNow();
    if (own) paintSlider(sliders.long, LENGTH.set((b.maxx - b.minx + 1) * cell));
  }
  // A change of the scale or of the unit: the same flow, other words. What expert mode had set may now lie beyond what air can do.
  function rescale() {
    paintUnits();
    if (three) three.rescale();
    if (sim) { const o = {}; if (expert && mode === "sandbox") for (const k of ["speed", "visc"]) o[k] = clamp(sim.ctl[k], ...bounds(sliders[k])); setFlow(o); paintSize2(); }
    lastRo = 0; calm.one = 0; renderLegend();
  }
  function setUnit(on) { kmh = on; store.set("gt.tunnel.wind", on ? "kmh" : "ms"); rescale(); announce(fill("a_unit", { u: on ? "km/h" : "m/s" })); }
  function setReal(on) { real = on; store.set("gt.tunnel.scale", on ? "real" : "model"); rescale(); announce(t(on ? "a_real" : "a_model_scale")); }
  // What the wide ranges mean, under the sliders. thin: eddies smaller than a cell of the grid are at work.
  function wideNote(id, thin) {
    const n = el(id), on = wide();
    n.hidden = !on;
    n.textContent = on ? t("wide_hint") + (thin ? " " + t("wide_thin") : "") : "";
  }
  // The Reynolds number set by hand, typed or on its slider: the viscosity follows, for the shape and the wind that are there now.
  function reynoldsField(id, o) {
    const field = el(id), line = el(id + "-ends"), bar = el(id + "-bar");
    const f = {
      paint() {
        const re = o.get(), [a, b] = re > 0 ? o.range() : [0, 0];
        field.disabled = !(re > 0);
        if (document.activeElement !== field) field.value = re > 0 ? (re < 99.5 ? num(re, 1) : reText(re)) : "";
        line.textContent = re > 0 ? range(a < 9.95 ? num(a, 1) : reText(a), reText(b), "") : "";
        bar.disabled = field.disabled;
        const x = re > 0 ? along([a, b], re) : 0;
        if (Math.abs(+bar.value - x) > 0.05) bar.value = x;
        fillTrack(bar, x / LONG, -1); bar.setAttribute("aria-valuetext", field.value);
      },
    };
    field.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); field.blur(); } else if (e.key === "Escape") { field.value = ""; field.blur(); } };
    field.onfocus = () => { field.parentNode.classList.remove("is-bad"); field.select(); };
    field.onchange = () => {
      const re = readNumber(field.value), [a, b] = o.range();
      if (re > 0) o.set(clamp(re, a, b));
      field.parentNode.classList.remove("is-bad");
      if (!(re >= a * 0.995 && re <= b * 1.005)) refuse(field, line.textContent);
      field.blur(); f.paint();
    };
    bar.oninput = () => { if (o.get() > 0) { o.set(back(o.range(), +bar.value)); f.paint(); } };
    return f;
  }

  const viscOf = (nu) => (nu - 0.012) / 0.14 * 100, VISC = viscosity(nuOf, viscOf, () => S2(), () => S2().h * 1000 / rows(), CELL_MM);
  const sliders = {
    brush: slider("in-brush", "out-brush", (v) => String(Math.round(v)), { unit: "", digits: 0, get: (v) => v, set: Math.round }, (v) => { brush = v; paintSlider(sliders.brush, v); }),
    speed: slider("in-speed", "out-speed", windText(WIND), WIND, (v) => setFlow({ speed: v })),
    visc: slider("in-visc", "out-visc", viscText(VISC), VISC, (v) => setFlow({ visc: v })),
    long: slider("in-long", "out-long", (v) => lengthText(LENGTH.get(v)), LENGTH, (v) => { const b = sim.bbox; if (!b) return; sim.ctl.scale = { ...S2(), h: LENGTH.get(v) / (b.maxx - b.minx + 1) * sim.ny }; rescale(); }),
    aoa: slider("in-aoa", "out-aoa", degrees, ANGLE, (v) => { setFlow({ aoa: v }); if (sim.ctl.preset) stamp(sim.ctl.preset, sim.ctl.aoa); }),
  };
  const reField = reynoldsField("ty-re", {
    get: () => reNow(),
    range: () => bounds(sliders.visc).map((v) => u0Of(sim.ctl.speed) * sim.charLength() / nuOf(v)).reverse(),
    set: (re) => setFlow({ visc: clamp(viscOf(u0Of(sim.ctl.speed) * sim.charLength() / re), ...bounds(sliders.visc)) }),
  });
  // Where the far end of a slider depends on what it works on.
  function limit(s, max) { const f = s.typed; if (f.max === max) return; s.max = f.max = max; if (!f.far) s.in.max = max; }
  // v: the exact value, when it was typed in or set by the page
  function paintSlider(s, exact) {
    const v = s.v = exact === undefined ? s.read() : exact;
    stretch(s);
    const x = spot(s, v), lo = +s.in.min, hi = +s.in.max;
    if (exact !== undefined) s.in.value = x;
    fillTrack(s.in, clamp((x - lo) / (hi - lo), 0, 1), lo < 0 ? -lo / (hi - lo) : -1);
    s.out.textContent = s.real.brief ? s.real.brief(v) : s.fmt(v);
    if (s.typed.swap) {
      const [value, what] = s.typed.swap.children, other = kmh ? "m/s" : "km/h", r = s.real.ms(v);
      value.textContent = (kmh ? inKmh(r) : inMs(r)).replace(/\u00a0.*/, "\u00a0"); what.textContent = s.real.unit;
      s.typed.swap.title = fill("swap_unit", { u: other }); s.typed.swap.setAttribute("aria-label", speedText(r) + ". " + s.typed.swap.title);
    }
    if (s.typed.like) s.typed.like.textContent = s.real.like(s.real.get(v));
    s.in.setAttribute("aria-valuetext", s.typed.far ? show(s, s.real.get(v)) + " " + s.real.unit : s.fmt(v));
    paintTyped(s);
  }
  // The coloured part of a track, from its start or from the zero in the middle to the thumb.
  function fillTrack(input, p, zero) {
    const at = (q) => "calc(" + (q * 100).toFixed(2) + "% + " + (9 - 18 * q).toFixed(2) + "px)";   // centre of the 18 px thumb
    input.style.setProperty("--a", zero < 0 ? "0%" : at(Math.min(p, zero)));
    input.style.setProperty("--b", at(Math.max(p, zero)));
  }
  // Put a full set of flow settings on the sliders and into the solver on screen.
  function setFlow(c) {
    Object.assign(sim.ctl, c);
    for (const k of ["speed", "visc", "aoa"]) paintSlider(sliders[k], sim.ctl[k]);
    sim.setAir(u0Of(sim.ctl.speed), nuOf(sim.ctl.visc));
    airNote();
    wideNote("wide-note", sim.nu < window.WindTunnelSim.FINE);
    renderLegend();
  }
  function airNote() {
    const p = sim.ctl.preset, things = p && SC.THINGS[p];
    sameAir("same-air", WIND.ms(sim.ctl.speed), VISC.mm2(sim.ctl.visc), { cd: things && (p === "circle" || !sim.ctl.aoa) ? things.cd : null, one: p ? force2() : 0, per: "/m" });
  }
  function stamp(shape, aoa) {
    settle();
    const other = shape !== sim.ctl.preset; sim.ctl.scale = SC.of(shape, sim.lengthOf(shape), sim.ny);
    const at = placeFor(shape, aoa);
    sim.ctl.preset = shape;
    sim.parts = [{ shape, aoa, cx: at.x / sim.nx, cy: at.y / sim.ny, scale: 1 }];
    sim.stampPreset(shape, aoa, at.x, at.y);
    refreshBody();
    syncShapeUI();
    if (other && mode === "sandbox") rescale(); else airNote();
  }
  function wipe() {
    settle();
    sim.ctl.preset = sim.ctl.at = null; sim.ctl.moved = false; sim.parts = null;
    sim.clearShape();
    refreshBody();
    syncShapeUI();
  }
  function syncShapeUI() {
    const p = sim.ctl.preset, tilts = !!p && p !== "circle";
    all(".preset[data-shape]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.shape === p)));
    sliders.aoa.in.disabled = !tilts;
    el("aoa-row").classList.toggle("is-off", !tilts);
    paintTyped(sliders.aoa);
    el("flow-hint").textContent = t(tilts ? "flow_hint" : "aoa_off");
    syncMoveUI();
  }
  function setPaused(v) {
    paused = v;
    const word = t(v ? "resume" : "pause"), b = el("btn-pause"); // on small screens only the icon is visible
    el("pause-t").textContent = b.title = word;
    b.setAttribute("aria-label", word);
    setIcon("pause-use", v ? "play" : "pause");
    el("state-chip").hidden = !v;
  }
  function renderLegend() {
    const key = field === "none" ? null : "lg_" + field;
    el("lg-scale").hidden = !key;
    el("lg-name").textContent = t(key || "lg_none");
    if (!key) return;
    // the speed of the air in m/s, but not in a question, where the wind may be the answer
    const wind = field !== "speed" || mode === "quiz" || !sim ? 0 : space === "3d" ? (three ? three.state().wind : NaN) : WIND.ms(sim.ctl.speed);
    const real = (r) => (wind > 0 ? " (" + speedText(r) + ")" : "");
    el("lg-lo").textContent = t(key + "_lo"); el("lg-mid").textContent = t(key + "_mid") + real(wind); el("lg-hi").textContent = t(key + "_hi") + real(2 * wind);
    el("lg-bar").style.background = cssRamp(theme, field);
  }
  function setField(f, byUser) {
    field = f;
    if (byUser) {
      userField = f;
      all(".field-btn").forEach((b) => press(b, b.dataset.field === f));
    }
    renderLegend();
    if (three) three.refresh();
  }
  function press(b, on) { b.classList.toggle("is-active", on); b.setAttribute("aria-pressed", String(on)); }
  function setTool(name) {
    if (name === "move" && (mode !== "sandbox" || !sim.hasShape)) return;
    if (name !== "move") settle();
    tool = name;
    press(el("tool-draw"), name === "draw"); press(el("tool-erase"), name === "erase");
    syncMoveUI();
    if (name === "move") announce(t("a_move"));
  }
  const showHint = (on) => el("hint-draw").classList.toggle("is-hidden", !on);
  function announce(msg) { const a = el("aria-live"); a.textContent = ""; setTimeout(() => { a.textContent = msg; }, 30); }

  /* ---------------- live readings ---------------- */
  const reNow = () => (sim.hasShape ? sim.u0 * sim.charLength() / sim.nu : 0);
  // relative drag and lift per frontal height, or null while the flow is still settling
  function forces() {
    if (!sim.hasShape || sim.warmup <= 800) return null;
    const q = 0.5 * sim.u0 * sim.u0 * sim.charLength();
    return { cd: sim.Fx / q, cl: sim.Fy / q };
  }
  const relCd = () => { const f = forces(); return f ? f.cd : NaN; };
  const relCl = () => { const f = forces(); return f ? f.cl : 0; };
  const relLD = () => (forces() && sim.Fx > 0.001 ? sim.Fy / sim.Fx : 0);
  const dragWord = (cd) => (!(cd > 0) || cd > 1e5 ? t("dash") : t(cd < 2 ? "drag_low" : cd < 4 ? "drag_mod" : cd < 6.5 ? "drag_high" : "drag_vhigh"));
  const regime = (Re) => (!sim.hasShape ? "none" : Re < 5 ? "creep" : Re < 55 ? "attached" : Re < 220 ? "street" : "turb");

  /* Beside the words: the coefficient and the force on the model, in air of 1.2 kg/m³. Damped, and written twice a second, so
     that they can be read. f: { cd, cl, one }, one = the force in newtons at a coefficient of 1; null = still settling.
     Gives back the values it has written, so that the words, the bars and L/D say the same as the numbers. */
  const AIR = 1.2, calm = { at: 0, one: 0, cd: 0, cl: 0, said: null };
  function newtons(f, per = "") {
    const a = Math.abs(f), [u, k] = a >= 999.5e3 ? ["MN", 1e-6] : a >= 999.5 ? ["kN", 1e-3] : a >= 0.9995 ? ["N", 1] : a >= 0.9995e-3 ? ["mN", 1e3] : ["µN", 1e6], v = a * k;
    return (f < 0 && v >= 0.005 ? "−" : "") + num(v, v >= 99.5 ? 0 : v >= 9.95 ? 1 : 2) + "\u00a0" + u + per;
  }
  function paintForces(now, f) {
    if (!f) { calm.one = 0; el("ro-drag-num").textContent = el("ro-lift-num").textContent = ""; return null; }
    if (calm.one !== f.one) Object.assign(calm, f, { at: 0 });
    else { calm.cd += 0.25 * (f.cd - calm.cd); calm.cl += 0.25 * (f.cl - calm.cl); }
    if (now - calm.at < 480) return calm.said;
    calm.at = now; calm.said = { cd: calm.cd, cl: calm.cl };
    const say = (id, name, c) => {                            // two pieces: on a phone each has a line of its own
      const parts = ["(" + name + "\u00a0" + (c <= -0.005 ? "−" : "") + num(Math.abs(c), Math.abs(c) < 99.95 ? 2 : 0) + ";", newtons(c * f.one, f.per) + ")"];
      el(id).replaceChildren(...parts.flatMap((x, k) => { const s = document.createElement("span"); s.textContent = x; return k ? [" ", s] : [s]; }));
    };
    say("ro-drag-num", "Cd", calm.cd); say("ro-lift-num", "Cl", calm.cl);
    return calm.said;
  }

  // the force on one metre of a flat shape, at a coefficient of 1
  function force2() { const U = WIND.ms(sim.ctl.speed); return 0.5 * AIR * U * U * sim.charLength() * S2().h / rows(); }

  let lastSr = "", fps = 60;
  function updateReadouts(now) {
    if (mode === "quiz" || now - lastRo < 160) return;   // readings would give the answer away
    lastRo = now;
    const Re = reNow(), r = regime(Re), live = forces(), dash = t("dash");
    el("ro-re").textContent = sim.hasShape ? reText(Re) : dash;
    el("ro-regime").textContent = t("reg_" + r);
    el("gauges").dataset.regime = r;
    el("re-mark").style.left = (clamp(Math.log10(Math.max(Re, 1)) / 3, 0, 1) * 100).toFixed(1) + "%";   // 1 … 1000, log scale

    // The 2D gauge counts the pressure on every link between the air and the body, three links for each cell of a wall.
    // A flat shape goes on into the picture. The model does so for 10 cm; of a real thing only the force on one metre can be told.
    const said = paintForces(now, live && { cd: live.cd / 3, cl: live.cl / 3, one: force2() * (realNow() ? 1 : TUNNEL_MM / 1000), per: realNow() ? "/m" : "" });
    const f = said && { cd: said.cd * 3, cl: said.cl * 3 };
    const dw = f ? dragWord(f.cd) : dash;
    const lw = !f ? dash : t(f.cl > 0.4 ? "lift_up" : f.cl < -0.4 ? "lift_down" : "lift_none");
    el("ro-drag-word").textContent = dw;
    el("ro-drag-bar").style.width = (f ? clamp(f.cd / 9, 0.02, 1) * 100 : 0) + "%";
    el("ro-lift-word").textContent = lw;
    const mag = f && Math.abs(f.cl) > 0.4 ? Math.min(1, Math.abs(f.cl) / 10) * 50 : 0;
    el("ro-lift-bar").style.left = (f && f.cl < 0 ? 50 - mag : 50) + "%";
    el("ro-lift-bar").style.width = mag + "%";
    const ld = f ? f.cl / f.cd : 0;
    el("ro-ld").textContent = !f || sim.Fx <= 0.001 || !(f.cd > 0) ? dash : (ld < -0.05 ? "−" : "") + num(Math.abs(ld), 1);
    el("ro-fps").textContent = Math.round(fps);
    if (expert) reField.paint();

    // screen readers: speak only when the words change, not on every tick
    if (f && !paused) {
      const s = fill("sr_status", { r: t("reg_" + r), d: dw, l: lw });
      if (s !== lastSr) { lastSr = s; el("sr-status").textContent = s; }
    }
  }

  /* ---------------- drawing with the pointer ---------------- */
  let drawing = false, lastPt = null;
  function toGrid(ev) {
    const r = view.getBoundingClientRect();
    return { gx: (ev.clientX - r.left) / r.width * sim.nx, gy: (1 - (ev.clientY - r.top) / r.height) * sim.ny };
  }
  function dab(gx, gy) {
    const { nx, ny } = sim, cx = gx - 0.5, cy = gy - 0.5, r = brush;
    for (let y = Math.max(1, Math.floor(cy - r)); y <= Math.min(ny - 2, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(1, Math.floor(cx - r)); x <= Math.min(nx - 2, Math.ceil(cx + r)); x++) {
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy <= r * r) sim.setCell(x + y * nx, tool === "draw");
      }
    }
    sim.dirty = true;
  }
  function onDown(ev) {
    if (mode === "quiz" || ev.button > 0) return;
    ev.preventDefault();
    if (tool === "move") { grab(ev); return; }
    drawing = true;
    sim.ctl.preset = sim.ctl.at = null; sim.parts = null; syncShapeUI();
    try { view.setPointerCapture(ev.pointerId); } catch { /**/ }
    lastPt = hover = toGrid(ev);
    dab(lastPt.gx, lastPt.gy);
    showHint(false);
  }
  function onMove(ev) {
    const p = toGrid(ev);
    if (tool === "move" && mode !== "quiz") { drag(ev, p); return; }
    hover = drawing || ev.pointerType === "mouse" ? p : null;
    if (!drawing) return;
    const dx = p.gx - lastPt.gx, dy = p.gy - lastPt.gy, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (brush * 0.5)));
    for (let s = 1; s <= n; s++) dab(lastPt.gx + dx * s / n, lastPt.gy + dy * s / n);
    lastPt = p;
  }
  function onUp(ev) {
    if (ev.pointerType !== "mouse") hover = null;
    if (mv.hand && mv.hand.id === ev.pointerId) { letGo(); return; }
    if (!drawing) return;
    drawing = false; lastPt = null;
    // the same tiny puff the ready-made shapes get: a perfectly symmetric drawing would never start to shed vortices
    if (sim.dirty) { sim.rebuildBarrierMeta(); refreshBody(); }
    sim.kick();
    wakeBuf = [];                     // in a wake level measure only the current drawing, not an older one
    syncMoveUI();
  }

  /* ---------------- moving the shape (sandbox) ---------------- */
  // The solid really slides through the running air (sim.slide), a jump of whole cells per frame, and the outline is
  // drawn between the cells, so it follows the hand smoothly. What moves is the piece under the pointer; a press on
  // empty air takes the whole drawing. The arrow keys and the four arrows around the shape do the same.
  const EDGE = { l: 5, r: 9, y: 4 };  // cells kept free at the inlet, at the outlet and along the walls
  const WALL = 0.05;                  // the fastest wall the air may feel, in cells per step
  const mv = {
    pieces: null, label: null, sel: -1,                    // pieces of the drawing; the chosen one, -1 = everything
    live: false, hand: null, hot: null, known: false,      // moving now; the pressing pointer; the arrow under the mouse
    at: { x: 0, y: 0 }, to: { x: 0, y: 0 }, off: { x: 0, y: 0 }, v: { x: 0, y: 0 }, pace: 1,
    box: null, whole: null, lim: null, cells: null, rest: null, path: null, restPath: null,
  };
  const boxOf = (cells) => {
    const { nx } = sim, b = { minx: 1e9, maxx: -1e9, miny: 1e9, maxy: -1e9 };
    for (const i of cells) {
      const x = i % nx, y = (i - x) / nx;
      if (x < b.minx) b.minx = x; if (x > b.maxx) b.maxx = x;
      if (y < b.miny) b.miny = y; if (y > b.maxy) b.maxy = y;
    }
    return b;
  };
  function pieces() {                 // solid cells that touch, or miss each other by a single cell, are one piece
    if (mv.pieces) return mv.pieces;
    const { nx, ny, barrier } = sim, label = new Int16Array(nx * ny).fill(-1), list = [];
    for (let i = 0; i < barrier.length; i++) {
      if (!barrier[i] || label[i] >= 0) continue;
      const cells = [i]; label[i] = list.length;
      for (const c of cells) {        // the list grows while we walk along it
        const x = c % nx, y = (c - x) / nx;
        for (const [dx, dy] of NEAR) {
          const X = x + dx, Y = y + dy, j = X + Y * nx;
          if (X >= 0 && Y >= 0 && X < nx && Y < ny && barrier[j] && label[j] < 0) { label[j] = list.length; cells.push(j); }
        }
      }
      list.push({ cells: Int32Array.from(cells), box: boxOf(cells), path: null });
    }
    mv.label = label;
    if (mv.sel >= list.length || list.length < 2) mv.sel = -1;
    return (mv.pieces = list);
  }
  const chosen = () => { const list = pieces(); return mv.sel >= 0 ? list[mv.sel] : null; };
  function piecePath(p) {
    if (p.path) return p.path;
    const mask = new Uint8Array(sim.nx * sim.ny);
    for (const i of p.cells) mask[i] = 1;
    return (p.path = tracedPath(mask, p.box));
  }
  const room = (b) => ({              // how far a box may still go, in cells; never a push back for what already sticks out
    l: Math.min(0, EDGE.l - b.minx), r: Math.max(0, sim.nx - 1 - EDGE.r - b.maxx),
    b: Math.min(0, EDGE.y - b.miny), t: Math.max(0, sim.ny - 1 - EDGE.y - b.maxy),
  });
  function lift() {                   // get the chosen piece ready to move
    if (mv.live || !sim.hasShape) return;
    const list = pieces(), one = chosen();
    mv.whole = { ...sim.bbox };
    mv.box = one ? one.box : mv.whole;
    mv.lim = room(mv.box);
    mv.rest = mv.restPath = null;
    mv.path = sim.path;
    if (one) {
      mv.cells = one.cells;
      mv.path = piecePath(one);
      mv.rest = new Uint8Array(sim.nx * sim.ny);
      list.forEach((p) => { if (p !== one) for (const i of p.cells) mv.rest[i] = 1; });
      mv.restPath = tracedPath(mv.rest, mv.whole);
    } else {
      const all = [];
      for (const p of list) for (const i of p.cells) all.push(i);
      mv.cells = Int32Array.from(all);
    }
    for (const q of [mv.at, mv.to, mv.off, mv.v]) q.x = q.y = 0;
    mv.pace = stepsPerFrame;
    mv.live = true;
  }
  function aim(x, y) { mv.to.x = clamp(x, mv.lim.l, mv.lim.r); mv.to.y = clamp(y, mv.lim.b, mv.lim.t); }
  function nudge(dx, dy) {
    if (mv.hand && !mv.hand.push) return;
    lift();
    if (mv.live) aim(Math.round(mv.to.x) + dx, Math.round(mv.to.y) + dy);
  }
  function slideFrame() {
    const { at, to, off, v, hand } = mv, push = hand && hand.push;
    if (push && ++push.frames > 16) aim(to.x + push.dx * 0.6, to.y + push.dy * 0.6);      // an arrow held down
    const dx = clamp(Math.round(to.x - at.x), -mv.pace, mv.pace), dy = clamp(Math.round(to.y - at.y), -mv.pace, mv.pace);
    if (dx || dy) {
      mv.cells = sim.slide(mv.cells, dx, dy, mv.rest);
      at.x += dx; at.y += dy;
      refreshSrc();
      sim.warmup = 0;                                      // the readings settle again at the new place
      if (!mv.known) { mv.known = true; syncMoveUI(); }
    }
    v.x += (dx / stepsPerFrame - v.x) * 0.4; v.y += (dy / stepsPerFrame - v.y) * 0.4;
    const speed = Math.hypot(v.x, v.y), k = Math.min(1, WALL / (speed || 1));
    sim.wall = paused || speed < 0.002 ? null : { x: v.x * k, y: v.y * k, rest: mv.rest };
    if (hand) { off.x = clamp(to.x - at.x, -0.5, 0.5); off.y = clamp(to.y - at.y, -0.5, 0.5); return; }
    off.x *= 0.6; off.y *= 0.6;                            // released: the outline comes to rest on the lattice
    if (!dx && !dy && speed < 0.002 && Math.hypot(off.x, off.y) < 0.02) settle();
  }
  function settle() {                 // the move is over: the new place becomes the shape's own
    if (!mv.live) return;
    const { at, cells } = mv, { nx, ny, ctl, parts } = sim, piece = mv.sel >= 0;
    mv.live = false; mv.hand = mv.hot = null; sim.wall = null;
    if (at.x || at.y) {
      if (ctl.preset) {
        const p = parts[0], x = Math.round(nx * p.cx) + at.x, y = Math.round(ny * p.cy) + at.y;
        p.cx = x / nx; p.cy = y / ny;
        ctl.at = x === Math.round(nx * 0.34) && y === Math.round(ny * 0.5) ? null : { x, y };
      } else ctl.moved = Math.abs((sim.bbox.minx + sim.bbox.maxx) / 2 - nx * 0.34) > 1.5 || Math.abs((sim.bbox.miny + sim.bbox.maxy) / 2 - ny * 0.5) > 1.5;
      refreshBody();
      if (piece) { pieces(); mv.sel = mv.pieces.length > 1 ? mv.label[cells[0]] : -1; }
    }
    syncMoveUI();
  }
  // Where a ready-made shape goes: the usual place or wherever it was moved to, always inside the tunnel.
  function placeFor(shape, aoa) {
    const { nx, ny } = sim, at = sim.ctl.at;
    if (!at) return { x: Math.round(nx * 0.34), y: Math.round(ny * 0.5) };
    const pts = presetPoints({ shape, aoa, scale: 1 }, 0, 0), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return {
      x: Math.round(clamp(at.x, EDGE.l - Math.min(...xs), nx - 1 - EDGE.r - Math.max(...xs))),
      y: Math.round(clamp(at.y, EDGE.y - Math.min(...ys), ny - 1 - EDGE.y - Math.max(...ys))),
    };
  }
  function goHome() {
    settle(); mv.sel = -1; lift();
    if (!mv.live) return;
    const { nx, ny } = sim, b = mv.box, p = sim.ctl.preset && sim.parts[0];
    const x = p ? Math.round(nx * p.cx) : (b.minx + b.maxx) / 2, y = p ? Math.round(ny * p.cy) : (b.miny + b.maxy) / 2;
    aim(Math.round(Math.round(nx * 0.34) - x), Math.round(Math.round(ny * 0.5) - y));
    mv.pace = 3;
  }

  function boxNow() {                 // the box of what moves, at the place where it is drawn right now
    const one = !mv.live && chosen(), b = mv.live ? mv.box : one ? one.box : sim.bbox, at = mv.live ? mv.at : { x: 0, y: 0 };
    const x = mv.live ? at.x + mv.off.x : 0, y = mv.live ? at.y + mv.off.y : 0;
    return { minx: b.minx + x, maxx: b.maxx + x, miny: b.miny + y, maxy: b.maxy + y, at };
  }

  // The four arrows around the chosen piece, in canvas pixels.
  const HANDLE = 11;
  function handles() {
    const b = boxNow(), { at } = b, lim = mv.live ? mv.lim : room(b), kx = dispW / sim.nx, ky = dispH / sim.ny;
    const l = b.minx * kx, r = (b.maxx + 1) * kx, top = dispH - (b.maxy + 1) * ky, low = dispH - b.miny * ky;
    const gap = (HANDLE + 9) * dpr, pad = (HANDLE + 4) * dpr, X = (x) => clamp(x, pad, dispW - pad), Y = (y) => clamp(y, pad, dispH - pad);
    const mx = X((l + r) / 2), my = Y((top + low) / 2);
    return [
      { x: mx, y: Y(top - gap), dx: 0, dy: 1, off: at.y >= lim.t }, { x: X(r + gap), y: my, dx: 1, dy: 0, off: at.x >= lim.r },
      { x: mx, y: Y(low + gap), dx: 0, dy: -1, off: at.y <= lim.b }, { x: X(l - gap), y: my, dx: -1, dy: 0, off: at.x <= lim.l },
    ];
  }
  function handleAt(ev) {
    const r = view.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * dispW, y = (ev.clientY - r.top) / r.height * dispH;
    const p = toGrid(ev), onShape = sim.barrier[Math.floor(p.gx) + Math.floor(p.gy) * sim.nx];
    const reach = (ev.pointerType === "mouse" || onShape ? HANDLE + 3 : 22) * dpr;      // a finger needs more room, but the shape goes first
    let best = null, near = reach;
    for (const h of handles()) { const d = Math.hypot(h.x - x, h.y - y); if (!h.off && d < near) { near = d; best = h; } }
    return best;
  }
  function choose(ev, p) {            // which piece is under the pointer
    const list = pieces();
    if (list.length < 2) { mv.sel = -1; return; }
    const { nx, ny } = sim, cx = Math.floor(p.gx), cy = Math.floor(p.gy), mouse = ev.pointerType === "mouse", R = mouse ? 1 : 4;
    let hit = -1, near = 1e9;
    for (let y = Math.max(0, cy - R); y <= Math.min(ny - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(nx - 1, cx + R); x++) {
      const k = mv.label[x + y * nx], d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (k >= 0 && d < near) { near = d; hit = k; }
    }
    if (hit < 0 && mouse && mv.sel >= 0) {                 // on the way to an arrow the choice stays
      const b = list[mv.sel].box, m = (2 * HANDLE + 16) * dpr * nx / dispW;
      if (p.gx > b.minx - m && p.gx < b.maxx + 1 + m && p.gy > b.miny - m && p.gy < b.maxy + 1 + m) return;
    }
    mv.sel = hit;
  }
  function look(ev, p) {
    if (!sim.hasShape) return;
    mv.hot = handleAt(ev);
    if (!mv.hot && !mv.live) choose(ev, p);
    view.dataset.cur = mv.hot ? "arrow" : "grab";
  }
  function grab(ev) {
    if (mv.hand || !sim.hasShape) return;
    const p = toGrid(ev);
    if (mv.live && !handleAt(ev)) settle();                // a new grip while the last move is still coming to rest
    look(ev, p);
    try { view.setPointerCapture(ev.pointerId); } catch { /**/ }
    const h = mv.hot;
    lift();
    if (h) { mv.hand = { id: ev.pointerId, push: { dx: h.dx, dy: h.dy, frames: 0 } }; nudge(h.dx, h.dy); return; }
    mv.hand = { id: ev.pointerId, x: p.gx - mv.to.x, y: p.gy - mv.to.y };
    mv.pace = stepsPerFrame;
    syncMoveUI();
  }
  function drag(ev, p) {
    if (!mv.hand) { if (ev.pointerType === "mouse") look(ev, p); return; }
    if (mv.hand.id === ev.pointerId && !mv.hand.push) aim(p.gx - mv.hand.x, p.gy - mv.hand.y);
  }
  function letGo() {
    mv.hand = mv.hot = null;
    aim(Math.round(mv.to.x), Math.round(mv.to.y));
    syncMoveUI();
  }
  function drawMove() {
    if (tool !== "move" || !sim.path) return;
    const pal = PAL[theme], one = mv.live ? null : chosen(), path = mv.live ? mv.path : one ? piecePath(one) : sim.path;
    onLattice(mv.live ? mv.at.x + mv.off.x : 0, mv.live ? mv.at.y + mv.off.y : 0, (sx) => {
      ctx.lineJoin = "round";
      ctx.strokeStyle = pal.halo; ctx.lineWidth = 5 * dpr / sx; ctx.stroke(path);
      ctx.strokeStyle = pal.move; ctx.lineWidth = 2 * dpr / sx; ctx.stroke(path);
    });
    if (mv.hand && !mv.hand.push) return;                  // the hand leads: nothing in the way of the flow
    const push = mv.hand && mv.hand.push;
    for (const h of handles()) {
      if (h.off) continue;                                 // no way further on this side
      const on = push ? push.dx === h.dx && push.dy === h.dy : !!mv.hot && mv.hot.dx === h.dx && mv.hot.dy === h.dy, a = 4 * dpr;
      ctx.beginPath(); ctx.arc(h.x, h.y, HANDLE * dpr, 0, 2 * Math.PI);
      ctx.fillStyle = on ? pal.move : pal.chip; ctx.fill();
      ctx.lineWidth = 1.25 * dpr; ctx.strokeStyle = pal.move; ctx.stroke();
      ctx.beginPath();                                     // a chevron that points along (dx, dy); y goes up in the tunnel
      ctx.moveTo(h.x - h.dx * a * 0.5 - h.dy * a, h.y + h.dy * a * 0.5 - h.dx * a);
      ctx.lineTo(h.x + h.dx * a * 0.6, h.y - h.dy * a * 0.6);
      ctx.lineTo(h.x - h.dx * a * 0.5 + h.dy * a, h.y + h.dy * a * 0.5 + h.dx * a);
      ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 2 * dpr; ctx.strokeStyle = on ? pal.chip : pal.move; ctx.stroke();
    }
  }
  function syncMoveUI() {
    const b = el("btn-move"), away = !!sim.ctl.at || !!sim.ctl.moved;
    if (tool === "move" && !sim.hasShape) { setTool("draw"); return; }
    const on = tool === "move";
    b.disabled = !sim.hasShape;
    b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", String(on));
    b.title = t(sim.hasShape ? "move_t" : "move_none");
    el("move-tip").hidden = mv.known;
    el("move-home").hidden = !away;
    const chip = el("move-chip"), led = !!mv.hand && !mv.hand.push;
    chip.hidden = !on || led || (mv.known && !away);
    view.dataset.cur = on ? (led ? "grabbing" : "grab") : "";
    if (!on) { mv.hot = null; return; }
    const box = boxNow();                                  // never on top of the shape: the shape is up, the chip is down
    chip.classList.toggle("is-low", (box.miny + box.maxy) / 2 > sim.ny * 0.56);
  }

  /* ---------------- quiz: guess the flow ---------------- */
  // Answers are ground truth from the SAME deterministic solver: `node tools/verify-quiz.js`
  // runs every case on both grids. After the answer it runs live, so the player watches it confirm.
  // story: a line that sets the scene. ex: its own explanation, when the usual one does not fit.
  // Cases with win/lose show two shapes at once; win is the right answer. off: how far from the
  // middle of the tunnel the shape stands, as a part of its height (0.2 when left out).
  const QUIZ_BANK = [
    { type: "wake", shape: "circle", speed: 40, visc: 95, aoa: 0, answer: "smooth", story: "syrup" },
    { type: "wake", shape: "circle", speed: 55, visc: 55, aoa: 0, answer: "smooth" },
    { type: "wake", shape: "square", speed: 60, visc: 80, aoa: 0, answer: "smooth" },
    { type: "wake", shape: "circle", speed: 70, visc: 30, aoa: 0, answer: "smooth" },
    { type: "wake", shape: "ellipse", speed: 75, visc: 8, aoa: 0, answer: "smooth", story: "airship", ex: "slim" },
    { type: "wake", shape: "airfoil", speed: 100, visc: 2, aoa: 0, answer: "smooth", story: "gale", ex: "slim" },
    { type: "wake", shape: "circle", speed: 100, visc: 2, aoa: 0, answer: "street", story: "chimney", ex: "chimney" },
    { type: "wake", shape: "circle", speed: 95, visc: 6, aoa: 0, answer: "street", story: "wire", ex: "wire" },
    { type: "wake", shape: "square", speed: 100, visc: 4, aoa: 0, answer: "street", story: "sign" },
    { type: "wake", shape: "square", speed: 100, visc: 4, aoa: 90, answer: "smooth", story: "edge", ex: "slim" },
    { type: "wake", shape: "airfoil", speed: 95, visc: 4, aoa: 22, answer: "street", story: "steep", ex: "steep" },
    { type: "size", win: { shape: "circle", scale: 1.3, off: 0.15, name: "big" }, lose: { shape: "circle", scale: 0.4, off: 0.35, name: "small" }, speed: 100, visc: 8 },

    { type: "lift", shape: "airfoil", speed: 70, visc: 30, aoa: 14, answer: "up" },
    { type: "lift", shape: "airfoil", speed: 70, visc: 30, aoa: 8, answer: "up" },
    { type: "lift", shape: "ellipse", speed: 70, visc: 30, aoa: 20, answer: "up" },
    { type: "lift", shape: "square", speed: 70, visc: 30, aoa: -65, answer: "up", story: "kite", ex: "kite" },
    { type: "lift", shape: "airfoil", speed: 70, visc: 30, aoa: -14, answer: "down", story: "racecar", ex: "racecar" },
    { type: "lift", shape: "airfoil", speed: 70, visc: 25, aoa: -8, answer: "down" },
    { type: "lift", shape: "ellipse", speed: 70, visc: 30, aoa: -20, answer: "down" },
    { type: "lift", shape: "square", speed: 70, visc: 30, aoa: 25, answer: "down", story: "board" },
    { type: "lift", shape: "circle", speed: 70, visc: 30, aoa: 0, answer: "zero", story: "ball", ex: "ball" },
    { type: "lift", shape: "square", speed: 70, visc: 30, aoa: 0, answer: "zero" },
    { type: "lift2", win: { shape: "airfoil", aoa: 12, name: "tilt" }, lose: { shape: "airfoil", aoa: 3, name: "tilt" }, speed: 70, visc: 30 },
    { type: "lift2", win: { shape: "ellipse", aoa: 16, name: "tilt" }, lose: { shape: "ellipse", aoa: 4, name: "tilt" }, speed: 70, visc: 30 },

    { type: "drag2", win: { shape: "ellipse" }, lose: { shape: "square" }, speed: 70, visc: 25 },
    { type: "drag2", win: { shape: "airfoil" }, lose: { shape: "circle" }, speed: 70, visc: 25, story: "strut" },
    { type: "drag2", win: { shape: "airfoil" }, lose: { shape: "square" }, speed: 70, visc: 25 },
    { type: "drag2", win: { shape: "circle" }, lose: { shape: "square" }, speed: 70, visc: 25 },
    { type: "drag2", win: { shape: "airfoil" }, lose: { shape: "ellipse" }, speed: 70, visc: 25 },
    { type: "drag2", win: { shape: "square", aoa: 90, name: "edge" }, lose: { shape: "square", name: "face" }, speed: 70, visc: 25, story: "hand", ex: "turn" },
    { type: "drag2", win: { shape: "ellipse", scale: 0.7, name: "along" }, lose: { shape: "ellipse", aoa: 90, scale: 0.7, name: "across" }, speed: 70, visc: 25, story: "kayak", ex: "turn" },
    { type: "tandem", shape: "circle", speed: 70, visc: 25, answer: "second", story: "cyclists" },
    { type: "tandem", shape: "ellipse", speed: 70, visc: 25, answer: "second", story: "racers" },
    { type: "tandem", shape: "circle", speed: 85, visc: 12, answer: "second", story: "pillars" },

    { type: "fast", shape: "circle", speed: 70, visc: 30, aoa: 0, answer: "side" },
    { type: "fast", shape: "square", speed: 70, visc: 30, aoa: 0, answer: "side", story: "tower" },
    { type: "fast2", shape: "airfoil", speed: 70, visc: 30, aoa: 12, answer: "above" },
    { type: "fast2", shape: "airfoil", speed: 70, visc: 30, aoa: -12, answer: "below", story: "racecar" },
    { type: "press", shape: "circle", speed: 70, visc: 30, aoa: 0, answer: "front" },
    { type: "press", shape: "square", speed: 70, visc: 30, aoa: 0, answer: "front", story: "sail" },
    { type: "low", shape: "circle", speed: 70, visc: 30, aoa: 0, answer: "side", story: "silo", ex: "low" },
    { type: "low", shape: "square", speed: 70, visc: 30, aoa: 0, answer: "side", ex: "low" },
  ];
  // per type: the family (a round mixes them), the colour of the air, how long the wind blows before
  // the verdict (ms), and the answers with their icons. No answers listed: top or bottom shape.
  const SPOTS = [["front", "i-at-front"], ["side", "i-at-side"], ["back", "i-at-back"]];
  const QTYPES = {
    wake: { family: "wake", field: "curl", ms: 4200, opts: [["smooth", "i-calm"], ["street", "i-curl"]] },
    size: { family: "wake", field: "curl", ms: 6600 },
    lift: { family: "lift", field: "speed", ms: 2600, opts: [["up", "i-up"], ["down", "i-down"], ["zero", "i-even"]] },
    lift2: { family: "lift", field: "speed", ms: 3200, arrows: 1 },
    drag2: { family: "drag", field: "speed", ms: 3200, arrows: 0 },
    tandem: { family: "drag", field: "speed", ms: 3600, arrows: 0, opts: [["first", "i-at-front"], ["second", "i-at-back"]] },
    fast: { family: "spot", field: "speed", ms: 3000, opts: SPOTS },
    fast2: { family: "spot", field: "speed", ms: 3000, opts: [["above", "i-at-above"], ["below", "i-at-below"]] },
    press: { family: "spot", field: "pressure", ms: 3000, opts: SPOTS },
    low: { family: "spot", field: "pressure", ms: 3000, opts: SPOTS },
  };
  const QKEY = "gt.tunnel.quiz";
  // The same game in the 3D tunnel. scene: what stands in the tunnel, speed and visc: the sliders. The answers are
  // measured on the graphics card by tools/verify-3d.html#quiz. wait: heights of wind before the verdict.
  // pair: two bodies side by side. turn: the scene turns by itself during the answer, to show both cases.
  const QUIZ3_BANK = [
    { type: "drag3", scene: "ball_cube", speed: 95, visc: 12, answer: "ball" },
    { type: "drag3", scene: "car_cow", speed: 88, visc: 22, answer: "car", story: "cow3", ex: "cow3", view: { yaw: -38, pitch: 20, zoom: 0.98 } },
    { type: "drag3", scene: "drop_disc", speed: 100, visc: 0, answer: "drop", story: "drop3", ex: "drop3" },
    { type: "push3", scene: "cow", speed: 88, visc: 22, answer: "side3", turn: 90, story: "push3" },
    { type: "lead3", scene: "geese", speed: 88, visc: 22, answer: "leader", story: "geese3" },
    { type: "lift3", scene: "wing", pitch: 12, speed: 80, visc: 35, answer: "up" },
    { type: "lift3", scene: "wing", pitch: -12, speed: 80, visc: 35, answer: "down", story: "racecar", ex: "racecar" },
    { type: "lift3", scene: "ball", speed: 60, visc: 70, answer: "zero", story: "ball", ex: "ball3" },
    { type: "tips3", scene: "wing", pitch: 14, speed: 88, visc: 60, answer: "tips", cut: "front", at: 46, view: { yaw: -52, pitch: 16, zoom: 1.15 } },
    { type: "press3", scene: "car", speed: 88, visc: 22, answer: "nose" },
    { type: "wake3", scene: "ball", speed: 30, visc: 92, answer: "calm3", story: "syrup" },
    { type: "wake3", scene: "cow", yaw: 90, speed: 100, visc: 4, answer: "wild3", story: "gale3" },
  ];
  const QTYPES3 = {
    drag3: { family: "drag3", field: "speed", cut: "top", view: { yaw: -38, pitch: 24, zoom: 1.12 }, pair: true },
    push3: { family: "drag3", field: "speed", opts: [["nose3", "i-at-front"], ["side3", "i-at-side"]] },
    lead3: { family: "drag3", field: "speed", cut: "none", view: { yaw: -28, pitch: 38, zoom: 1.15 }, opts: [["leader", "i-at-front"], ["middle", "i-at-side"], ["last", "i-at-back"]] },
    lift3: { family: "flow3", field: "speed", opts: [["up", "i-up"], ["down", "i-down"], ["zero", "i-even"]] },
    tips3: { family: "flow3", field: "curl", opts: [["tips", "i-at-side"], ["middle3", "i-even"]] },
    press3: { family: "flow3", field: "pressure", opts: [["nose", "i-at-front"], ["roof", "i-at-above"], ["tail", "i-at-back"]] },
    wake3: { family: "wake3", field: "curl", opts: [["calm3", "i-calm"], ["wild3", "i-curl"]] },
  };
  const WAIT3 = 3.2;                                     // heights of the tunnel: two for the wake to form, the rest to measure
  const typeOf = (sc) => QTYPES[sc.type] || QTYPES3[sc.type];
  const quiz = { deck: "2d", phase: "idle", order: [], round: 0, total: 6, score: 0, streak: 0, maxStreak: 0, log: [], scenario: null, picked: null, answer: null, revealAt: 0, revealMs: 0 };
  let quizBest = { best: 0, streak: 0, played: 0, seen: [] };
  try { const s = JSON.parse(store.get(QKEY) || "{}"); if (s && typeof s === "object") quizBest = Object.assign(quizBest, s); } catch { /**/ }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // No question comes back until every one has been answered; the browser remembers which ones were.
  // A round takes six new ones, spread over the families as evenly as what is left allows.
  const ROUND = quiz.total;
  const caseId = (sc) => sc.scene ? [sc.type, sc.scene, sc.speed, sc.visc, sc.pitch || 0].join("/") : [sc.type, sc.shape || sc.win.shape, sc.speed, sc.visc, sc.aoa || 0, sc.win ? (sc.win.aoa || 0) + "-" + sc.lose.shape : ""].join("/");
  const seen = new Set(Array.isArray(quizBest.seen) ? quizBest.seen : []);
  const bank = () => (quiz.deck === "3d" ? QUIZ3_BANK : QUIZ_BANK);
  const unseen = () => bank().filter((sc) => !seen.has(caseId(sc)));
  function saveQuiz() { quizBest.seen = [...seen]; store.set(QKEY, JSON.stringify(quizBest)); }
  function dealRound() {
    let deck = unseen();
    if (!deck.length) {                                  // all answered: a new deck, which does not open with the last round
      bank().forEach((sc) => seen.delete(caseId(sc)));
      deck = bank().filter((sc) => !quiz.order.includes(sc));
    }
    const piles = {}, round = [], taken = (f) => round.filter((sc) => typeOf(sc).family === f).length;
    shuffle(deck).forEach((sc) => (piles[typeOf(sc).family] ||= []).push(sc));
    while (round.length < ROUND) {
      const [next] = shuffle(Object.keys(piles).filter((f) => piles[f].length)).sort((a, b) => taken(a) - taken(b) || piles[b].length - piles[a].length);
      if (!next) break;
      round.push(piles[next].pop());
    }
    return shuffle(round);
  }
  // Flat tunnel or the one in space: two decks of questions, each with its own memory of what is already known.
  function setDeck(deck) {
    if (mode !== "quiz") return;
    quiz.deck = deck; store.set("gt.tunnel.quiz.deck", deck);
    all("[data-deck]").forEach((b) => press(b, b.dataset.deck === deck));
    startQuiz();
  }
  function startQuiz() {
    const order = dealRound();
    Object.assign(quiz, { order, total: order.length, round: 0, score: 0, streak: 0, maxStreak: 0, log: [] });
    setSpace(quiz.deck);
    if (space === "2d") { nextQuestion(); return; }
    Object.assign(quiz, { scenario: null, phase: "loading" });
    el("quiz").inert = true;
    open3d(() => { el("quiz").inert = false; nextQuestion(); });
  }
  function nextQuestion() {
    const sc = quiz.order[quiz.round++];
    Object.assign(quiz, { scenario: sc, picked: null, phase: "question", measured: null, late: false });
    if (sc.scene) { nextQuestion3(sc); return; }
    sim.setParams(u0Of(sc.speed), nuOf(sc.visc));
    sim.resetFlow();
    if (sc.win) {                                       // two shapes, one above the other, in a random order
      const flip = Math.random() < 0.5;
      quiz.answer = flip ? "bot" : "top";
      sim.parts = (flip ? [sc.lose, sc.win] : [sc.win, sc.lose]).map((p, k) => ({ aoa: 0, scale: 0.82, ...p, cx: 0.34, cy: 0.5 + (k ? -1 : 1) * (p.off || 0.2) }));
    } else if (sc.type === "tandem") {                  // two shapes, one behind the other
      quiz.answer = sc.answer;
      sim.parts = [0.24, 0.50].map((cx) => ({ shape: sc.shape, aoa: 0, scale: 0.82, cx, cy: 0.5 }));
    } else {
      quiz.answer = sc.answer;
      sim.parts = [{ shape: sc.shape, aoa: sc.aoa, cx: 0.34, cy: 0.5, scale: 1 }];
    }
    if (sim.parts[1]) sim.stampTwo(sim.parts[0], sim.parts[1]); else sim.stampPreset(sc.shape, sc.aoa);
    refreshBody();
    splitPair();
    sim.resetFlow();                                    // the question shows clean, undisturbed air
    trail.clearRect(0, 0, trailCv.width, trailCv.height);
    setField(QTYPES[sc.type].field);                    // the colour that shows the answer best
    hold = true;
    buildOptions();
    renderQuiz();
  }
  function nextQuestion3(sc) {
    const kind = QTYPES3[sc.type];
    quiz.answer = sc.answer;
    if (kind.pair) quiz.pair = shuffle(window.WindTunnel3D.SHAPES[sc.scene].pair.slice());
    hold = true;                                         // the air waits, only the cow cannot
    setField(kind.field);
    three.show({ shape: sc.scene, pitch: sc.pitch || 0, yaw: sc.yaw || 0, speed: sc.speed, visc: sc.visc, cut: "none", push: sc.type === "push3" }, sc.view || kind.view);
    buildOptions();
    renderQuiz();
  }
  // The answer in the 3D tunnel: enough wind for the measurement, and for a scene that turns, the same once more.
  function watch3(now) {
    const sc = quiz.scenario, s = three.state(), slow = now - quiz.revealAt > 20000;       // whatever happens, nobody waits longer
    const ready = !s.busy && s.blown >= (sc.wait || WAIT3);
    if (!slow && !ready) return;
    if (!ready) quiz.late = true;                          // the card could not keep up: the verdict stands, unfinished numbers are not shown
    if (sc.turn && !quiz.first) { quiz.first = s.push; quiz.revealAt = now; three.turnTo(sc.turn); return; }
    const top = (list) => { const m = Math.max(...list.map((x) => x[1])); return list.map(([k, v]) => [k, Math.round(100 * v / m)]); };
    let list = null;
    if (QTYPES3[sc.type].pair) list = window.WindTunnel3D.SHAPES[sc.scene].pair.map((k, i) => ["n3_" + k, s.each[i]]);
    else if (sc.type === "lead3") list = [["opt_leader", s.each[0]], ["opt_middle", (s.each[1] + s.each[2]) / 2], ["opt_last", (s.each[3] + s.each[4]) / 2]];
    else if (sc.turn) list = [["m3_nose", quiz.first], ["m3_side", s.push]];
    quiz.measured = !quiz.late && list && list.every(([, v]) => v > 0) ? top(list) : null;
    showVerdict();
  }
  function buildOptions() {
    const sc = quiz.scenario, box = el("q-opts"), list = typeOf(sc).opts, twins = typeOf(sc).pair && quiz.pair;
    const name = (p) => t("n_" + (p.name === "tilt" ? p.shape : p.name || p.shape)) + (p.name === "tilt" ? ", " + p.aoa + "°" : "");
    const opts = list ? list.map(([val, ic]) => [val, icon(ic), t("opt_" + val)])
      : twins ? twins.map((k) => [k, icon("s-" + ({ ball: "circle", disc: "square" }[k] || k), "shape"), t("n3_" + k)])
      : ["top", "bot"].map((val, k) => {
        const p = sim.parts[k], ic = icon("s-" + p.shape, "shape");
        if (p.aoa) ic.style.transform = "rotate(" + -p.aoa + "deg)";
        else if (sc.type === "size") ic.style.transform = "scale(" + Math.min(p.scale, 1) + ")";
        return [val, ic, fill("opt_" + val, { n: name(p) })];
      });
    box.textContent = "";
    opts.forEach(([val, ic, text]) => {
      const b = document.createElement("button"), label = document.createElement("span");
      b.type = "button"; b.className = "q-opt"; b.dataset.val = val;
      label.textContent = text;
      b.append(ic, label);
      b.addEventListener("click", () => answerQuiz(val));
      box.appendChild(b);
    });
  }
  function renderQuiz() {
    const sc = quiz.scenario, ph = quiz.phase, end = ph === "result";
    el("q-round").textContent = end ? t("mode_quiz") : fill("q_round", { n: quiz.round, t: quiz.total });
    el("q-streak").hidden = end || quiz.streak < 2;
    el("q-streak").textContent = fill("q_streak", { k: quiz.streak });
    const dots = el("q-dots"); dots.textContent = "";
    for (let i = 0; i < quiz.total; i++) {
      const d = document.createElement("i");
      d.className = i < quiz.log.length ? (quiz.log[i] ? "ok" : "no") : i === quiz.round - 1 ? "now" : "";
      dots.appendChild(d);
    }
    el("q-play").hidden = end; el("q-result").hidden = !end;
    const left = unseen().length, all_ = bank().length;
    el("q-pool").textContent = fill("q_pool", { n: all_ - left, t: all_ });
    if (end) {
      el("q-result-score").textContent = quiz.score + " / " + quiz.total;
      el("q-result-sub").textContent = fill("q_result_sub", { b: quizBest.best, t: ROUND, m: quizBest.streak || 0 });
      el("q-known").textContent = fill("q_pool", { n: all_ - left, t: all_ });
      el("q-known-bar").style.width = (100 * (all_ - left) / all_).toFixed(1) + "%";
      el("q-more").textContent = left ? fill("q_more", { n: left }) : t("q_more_none");
      el("q-again-t").textContent = t(left ? "q_again" : "q_restart");
      setIcon("q-again-use", left ? "next" : "reset");
      return;
    }
    el("q-question").textContent = t("q_" + sc.type);
    const info = sc.story ? [t("st_" + sc.story)] : sc.type === "wake" ? [] : [t("q_info_" + (sc.scene ? sc.type : typeOf(sc).family))];
    if (sc.type === "wake") info.push(fill("q_info_re", { re: Math.round(reNow()) }));
    info.push(fill("q_info_air", { u: speedText(WIND.ms(sc.speed)), v: brief(sc.scene ? SC.viscosity(nu3Of(sc.visc), SC.MODEL, TUNNEL_MM) : VISC.mm2(sc.visc)) }));
    el("q-info").textContent = info.join(" ");
    all("#q-opts .q-opt").forEach((b) => {
      const v = b.dataset.val;
      b.disabled = ph !== "question";
      b.classList.toggle("is-picked", v === quiz.picked);
      b.classList.toggle("is-correct", ph === "verdict" && v === quiz.answer);
      b.classList.toggle("is-wrong", ph === "verdict" && v === quiz.picked && v !== quiz.answer);
    });
    el("q-wait").hidden = ph !== "revealing";
    el("q-feedback").hidden = ph !== "verdict";
    if (ph === "verdict") {
      const ok = quiz.picked === quiz.answer;
      el("q-callout").className = "callout " + (ok ? "is-ok" : "is-no");
      setIcon("q-callout-use", ok ? "check" : "x");
      el("q-verdict").textContent = t(ok ? "q_correct" : "q_wrong");
      el("q-explain").textContent = t("ex_" + (sc.ex || (sc.win || sc.type === "tandem" || typeOf(sc).pair || sc.turn || sc.type === "lead3" ? sc.type : quiz.answer)));
      el("q-measured").hidden = !quiz.measured;
      if (quiz.measured) el("q-measured").textContent = fill("q3_measured", { list: quiz.measured.map(([k, v]) => t(k).toLowerCase() + " " + v).join(", ") });
      el("q-next-t").textContent = t(quiz.round < quiz.total ? "q_next" : "q_last");
    }
  }
  function answerQuiz(val) {
    if (quiz.phase !== "question") return;
    Object.assign(quiz, { picked: val, phase: "revealing", revealAt: performance.now(), first: 0, revealMs: typeOf(quiz.scenario).ms + (quiz.answer === "street" ? 2400 : 0) });   // a vortex street needs time to form
    if (quiz.scenario.scene) {
      const sc = quiz.scenario, kind = QTYPES3[sc.type];
      three.slice(sc.cut || kind.cut || "side", sc.at);
      hold = false; three.restart();
      renderQuiz();
      return;
    }
    sim.kick();     // break the symmetry now, so the frozen question shows no trace of it
    hold = false;   // let the air go and watch it confirm the answer
    renderQuiz();
  }
  function showVerdict() {
    const ok = quiz.picked === quiz.answer;
    quiz.phase = "verdict"; quiz.log.push(ok);
    seen.add(caseId(quiz.scenario));                     // only an answered question counts as known
    saveQuiz();
    if (ok) { quiz.score++; quiz.streak++; quiz.maxStreak = Math.max(quiz.maxStreak, quiz.streak); } else quiz.streak = 0;
    renderQuiz();
    el("q-next").focus({ preventScroll: true });
  }
  function onQuizNext() {
    if (quiz.round < quiz.total) { nextQuestion(); return; }
    quiz.phase = "result";
    quizBest.played = (quizBest.played || 0) + 1;
    quizBest.best = Math.max(quizBest.best || 0, quiz.score);
    quizBest.streak = Math.max(quizBest.streak || 0, quiz.maxStreak);
    saveQuiz();
    renderQuiz();
  }
  function shareQuiz() {
    const text = fill("q_share_text", { s: quiz.score, t: quiz.total });
    if (navigator.share) navigator.share({ text }).catch(() => { /* closed by the user */ });
    else if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => { el("q-result-sub").textContent = t("q_shared"); announce(t("q_shared")); }).catch(() => { /**/ });
  }

  /* ---------------- academy: 18 levels in six chapters ---------------- */
  // Wake strength (chapter 5): peak-to-peak sideways velocity at a point downstream,
  // over a rolling window of frames. Counts only once the window is full.
  const WAKE_W = 220;                 // frames, about 1.5 shedding periods on both grids
  let wakeBuf = [];
  function wakeSample() {
    if (!sim.bbox) return;
    const row = Math.round((sim.bbox.miny + sim.bbox.maxy) / 2);
    const col = Math.min(sim.nx - 2, sim.bbox.maxx + Math.round(2 * sim.charLength()));
    const i = col + row * sim.nx;
    if (sim.barrier[i]) return;       // the point fell on a solid cell (shape drawn near the outflow)
    wakeBuf.push(sim.uy[i]);
    if (wakeBuf.length > WAKE_W) wakeBuf.shift();
  }
  const wobble = () => (wakeBuf.length < WAKE_W ? null : Math.max(...wakeBuf) - Math.min(...wakeBuf));

  const nowLift = (cl) => (cl > 0.3 ? "▲ " : cl < -0.3 ? "▼ " : "≈ ") + num(Math.abs(cl), 1);
  const nowDrag = (cd) => t("ro_drag").toLowerCase() + ": " + dragWord(cd);
  const nowWake = (w) => (w == null ? t("wake_wait") : t("ac_strength") + " " + Math.round(w * 1000));
  // levels where the player draws: ready-made or tiny shapes do not count
  function drawingIssue(min, small) {
    if (sim.ctl.preset) return t("l9_now_preset");
    if (!sim.hasShape) return t("l9_now_draw");
    return sim.charLength() < min ? t(small) : null;
  }
  const ACADEMY = [
    // ---- Chapter 1: the basics ----
    { ch: 1, setup: { shape: "circle", speed: 45, visc: 70, aoa: 0 },
      check() { const Re = reNow(); return { met: Re >= 70, now: "Re " + Math.round(Re) }; } },
    { ch: 1, setup: { shape: "square", speed: 70, visc: 25, aoa: 0 },
      check() { const cd = relCd(); return { met: cd > 0 && cd <= 4.5, now: nowDrag(cd) }; } },
    { ch: 1, setup: { shape: "airfoil", speed: 70, visc: 30, aoa: 0 },
      check() { const cl = relCl(); return { met: cl >= 4, now: nowLift(cl) }; } },
    // ---- Chapter 2: pressure, area, downforce ----
    { ch: 2, setup: { shape: "circle", speed: 62, visc: 45, aoa: 0, field: "speed" },
      check() { return { met: field === "pressure", now: "" }; } },
    { ch: 2, setup: { shape: "airfoil", speed: 70, visc: 25, aoa: 0 },
      check() { const cd = relCd(); return { met: cd >= 6, now: nowDrag(cd) }; } },
    { ch: 2, setup: { shape: "airfoil", speed: 70, visc: 30, aoa: 0 },
      check() { const cl = relCl(); return { met: cl <= -4, now: nowLift(cl) }; } },
    // ---- Chapter 3: efficiency & design ----
    { ch: 3, setup: { shape: "airfoil", speed: 70, visc: 30, aoa: 0 },
      check() { const ld = relLD(); return { met: ld >= 2.7, now: "L/D " + num(ld, 1) }; } },
    { ch: 3, setup: { shape: "airfoil", speed: 70, visc: 30, aoa: 10 },
      check() { const cd = relCd(); return { met: cd >= 4.7, now: nowDrag(cd) }; } },
    { ch: 3, setup: { draw: true, speed: 70, visc: 25 },
      check() {
        // the same drawing has a little more relative drag on the phone grid
        const issue = drawingIssue(10, "l9_now_small"), cd = relCd(), max = sim.nx < 200 ? 5.2 : 4.2;
        return issue ? { met: false, now: issue } : { met: cd > 0 && cd <= max, now: nowDrag(cd) };
      } },
    // ---- Chapter 4: aerodynamics in practice (validated on both grids) ----
    { ch: 4, setup: { shape: "airfoil", speed: 70, visc: 30, aoa: 6 },
      // two goals at once: real upward lift AND good efficiency (angle 10..18, both grids)
      check() { const cl = relCl(), ld = relLD(); return { met: cl >= 9 && ld >= 2.4, now: nowLift(cl) + " · L/D " + num(ld, 1) }; } },
    { ch: 4, setup: { shape: "airfoil", speed: 70, visc: 30, aoa: 0 },
      // strong downforce AND drag kept under a cap (angle -13..-16, both grids)
      check() { const cl = relCl(), cd = relCd(); return { met: cl <= -9.6 && cd <= 4.9, now: nowLift(cl) + " · " + nowDrag(cd) }; } },
    { ch: 4, setup: { draw: true, speed: 70, visc: 25 },
      // an asymmetric shape (arched top) lifts itself; a symmetric blob makes about 0
      check() {
        const issue = drawingIssue(10, "l9_now_small"), cl = relCl();
        return issue ? { met: false, now: issue } : { met: cl >= 0.8, now: nowLift(cl) };
      } },
    // ---- Chapter 5: the vortex street (vortices view; validated on both grids) ----
    { ch: 5, wake: true, setup: { shape: "circle", speed: 100, visc: 10, aoa: 0, field: "curl" },
      check() { const w = wobble(); return { met: w != null && w >= 0.015, now: nowWake(w) }; } },
    { ch: 5, wake: true, setup: { shape: "circle", speed: 100, visc: 10, aoa: 0, field: "curl" },
      // the same strong wind: quiet the wake by choosing a streamlined shape
      check() { const w = wobble(); return { met: w != null && w <= 0.007, now: nowWake(w) }; } },
    { ch: 5, wake: true, setup: { draw: true, speed: 100, visc: 10, aoa: 0, field: "curl" },
      // a blunt body of your own that sheds a violent street
      check() {
        const issue = drawingIssue(20, "l15_now_small"), w = wobble();
        return issue ? { met: false, now: issue } : { met: w != null && w >= 0.035, now: nowWake(w) };
      } },
  ];
  // ---- Chapter 6: the third dimension, in the 3D tunnel (measured on the graphics card by tools/verify-3d.html#quiz) ----
  const COW_NOSE = 0.065;             // how hard the wind pushes the cow from the front, on every grid within a tenth
  const need3 = (steps) => { const [first] = steps.filter(([ok]) => !ok); return { met: !first, now: first ? t(first[1]) : "" }; };
  const slice3 = (s, shape, from, to, near) => [[s.shape === shape, "l3_now_" + shape], [s.field === "curl", "l3_now_curl"], [s.cut === "front", "l3_now_cut"], [s.at >= from && s.at <= to, near]];
  ACADEMY.push(
    { ch: 6, d3: { shape: "cow", speed: 88, visc: 22, lock: ["speed", "visc"], push: true }, setup: { field: "speed" },
      check() {
        const s = three.state(), k = s.push / COW_NOSE;
        if (s.shape !== "cow") return { met: false, now: t("l3_now_cow") };
        return k > 0 ? { met: k >= 2, now: num(k, 1) + "×" } : { met: false, now: t("l3_now_wait") };
      } },
    { ch: 6, d3: { shape: "wing", pitch: 0, speed: 88, visc: 60 }, setup: { field: "speed" },
      check() { const s = three.state(); return need3([...slice3(s, "wing", 43, 75, "l17_now_at"), [!Number.isNaN(s.lift), "l3_now_wait"], [s.lift >= 0.3, "l17_now_lift"]]); } },
    { ch: 6, d3: { shape: "geese", speed: 88, visc: 40 }, setup: { field: "speed" }, view: { yaw: -40, pitch: 24, zoom: 1.5, to: [0.68, 0.47, 0.5] },
      check() { return need3(slice3(three.state(), "geese", 22, 32, "l18_now_at")); } },
  );
  if (!navigator.gpu) while (ACADEMY[ACADEMY.length - 1].d3) ACADEMY.pop();     // no 3D in this browser: the course ends with chapter 5
  const inChapter = (ch) => ACADEMY.filter((l) => l.ch === ch).length;
  const placeInChapter = (i) => ACADEMY.slice(0, i + 1).filter((l) => l.ch === ACADEMY[i].ch).length;
  const HOLD_MS = 1100;               // a goal counts once it has held this long
  const AKEY = "gt.tunnel.academy";
  const academy = { active: false, level: 0, passed: false, holdMs: 0, cert: null };
  let academyProgress = 0;
  try { const s = JSON.parse(store.get(AKEY) || "{}"); if (s && typeof s.progress === "number") academyProgress = clamp(s.progress | 0, 0, ACADEMY.length); } catch { /**/ }

  function startLevel(i) {
    const lv = ACADEMY[i], s = lv.setup;
    Object.assign(academy, { level: i, passed: false, holdMs: 0, cert: null });
    setPaused(false);
    setSpace(lv.d3 ? "3d" : "2d");
    if (lv.d3) {
      setField(s.field, true);
      el("ah-hold").style.transform = "scaleX(0)";
      renderTask();
      open3d(() => three.show(lv.d3, lv.view));
      return;
    }
    sim.ctl.preset = null;
    setFlow({ speed: s.speed, visc: s.visc, aoa: s.aoa || 0 });
    sim.resetFlow();
    wakeBuf = [];
    if (s.draw) wipe(); else stamp(s.shape, s.aoa);
    showHint(!!s.draw);
    if (s.draw) setTool("draw");
    if (s.field) setField(s.field, true);
    el("ah-hold").style.transform = "scaleX(0)";
    renderTask();
  }
  function renderTask() {
    const i = academy.level, lv = ACADEMY[i], n = i + 1, cert = academy.cert;
    el("ah-level").textContent = fill("ac_level", { c: lv.ch, n: placeInChapter(i), t: inChapter(lv.ch) });
    el("ah-title").textContent = t("l" + n + "_title");
    el("ah-brief").textContent = t("l" + n + "_brief");
    el("ah-goal-text").textContent = t("l" + n + "_goal");
    el("ah-goal").classList.toggle("is-met", academy.passed);
    setIcon("ah-goal-use", academy.passed ? "check" : "quiz");
    el("ah-now-row").hidden = academy.passed;
    el("ah-brief").hidden = academy.passed;
    el("ah-task").hidden = !!cert;
    el("ah-done").hidden = !academy.passed || !!cert;
    el("ah-lesson").innerHTML = t("l" + n + "_lesson");
    el("ah-next-t").textContent = t(n >= ACADEMY.length ? "ac_finish" : "ac_next");
    el("ah-cert").hidden = !cert;
    if (cert) {
      el("ah-cert-title").textContent = cert.last ? t("ac_final_title") : fill("ac_done_title", { n: lv.ch });
      el("ah-cert-sub").textContent = t(cert.last ? (lv.d3 ? "ac_final_sub" : "ac_final_sub_2d") : "ac_ch" + lv.ch + "_sub");
      el("ah-again").textContent = cert.last ? t("ac_again") : fill("ac_next_chapter", { n: lv.ch + 1 });
    }
    const map = el("ah-map"); map.textContent = "";
    let group = null, ch = 0;
    ACADEMY.forEach((l, k) => {
      if (l.ch !== ch) {
        ch = l.ch; group = document.createElement("span"); group.className = "lvmap__ch"; map.appendChild(group);
      }
      const b = document.createElement("button"), done = k < academyProgress, locked = k > academyProgress;
      b.type = "button";
      b.className = "lv" + (done ? " is-done" : "") + (k === i ? " is-now" : "");
      b.disabled = locked;
      b.title = t("ac_chapter") + " " + l.ch + ": " + t("l" + (k + 1) + "_title") + (locked ? " (" + t("ac_locked") + ")" : "");
      b.setAttribute("aria-label", b.title);
      if (k === i) b.setAttribute("aria-current", "step");
      b.addEventListener("click", () => startLevel(k));
      group.appendChild(b);
    });
  }
  let lastNow = 0;
  function academyUpdate(dt) {
    if (academy.passed || drawing || (space === "3d" && !el("msg3").hidden)) return;
    const lv = ACADEMY[academy.level];
    if (lv.wake) wakeSample();
    const r = lv.check(), time = performance.now();
    if (time - lastNow > 120) {
      lastNow = time;
      el("ah-now-row").hidden = !r.now;
      el("ah-now").textContent = r.now;
    }
    academy.holdMs = r.met ? academy.holdMs + dt : 0;
    el("ah-goal").classList.toggle("is-near", r.met);
    el("ah-hold").style.transform = "scaleX(" + Math.min(1, academy.holdMs / HOLD_MS).toFixed(3) + ")";
    if (academy.holdMs < HOLD_MS) return;
    academy.passed = true;
    academyProgress = Math.max(academyProgress, academy.level + 1);
    store.set(AKEY, JSON.stringify({ progress: academyProgress }));
    renderTask();
    el("academy-hud").scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  function onAcademyNext() {
    const next = academy.level + 1, last = next >= ACADEMY.length;
    if (last || ACADEMY[next].ch !== ACADEMY[academy.level].ch) { academy.cert = { last }; renderTask(); } else startLevel(next);
  }
  const afterCert = () => startLevel(academy.cert && !academy.cert.last ? academy.level + 1 : 0);

  /* ---------------- modes ---------------- */
  // Which tunnel stands on the stage: the flat one or the one in space. The quiz and the academy use both.
  let space = "2d";
  function setSpace(which) {
    const deep = which === "3d";
    if (!deep && three) three.leave();
    space = which; el("stage").dataset.space = which;
    el("view").hidden = deep; el("view3d").hidden = !deep;
    el("controls").hidden = mode === "quiz" || deep; el("controls-3d").hidden = mode === "quiz" || !deep;
    el("msg3").hidden = true; el("hint3").classList.add("is-hidden");
    el("note").textContent = t(deep ? "disclaimer3" : "disclaimer");
    if (deep) showHint(false);
  }
  function enter(m) {
    if (m === mode && m !== "quiz" && (m !== "3d" || three || loading3d)) return;      // a stopped 3D tunnel starts again
    if (tool === "move") setTool("draw");
    settle(); mv.pieces = null; mv.sel = -1;
    if (three) three.leave();
    mode = m; academy.active = m === "academy"; hold = false; hover = null; drawing = false;
    if (paused) setPaused(false);
    el("stage").dataset.mode = m;
    for (const k of ["sandbox", "quiz", "academy", "3d"]) press(el("mode-" + k), k === m);
    el("toolbar").hidden = el("gauges").hidden = m === "quiz";
    setSpace(m === "3d" ? "3d" : "2d");
    el("quiz").hidden = m !== "quiz"; el("quiz").inert = false;
    el("academy-hud").hidden = m !== "academy";
    showHint(false);
    sim = m === "quiz" ? quizSim : m === "academy" ? academySim : sandboxSim;
    initSmoke();
    lastRo = 0; paintUnits(); el("size2").hidden = el("long-row").hidden = true;
    if (m === "quiz") { setDeck(quiz.deck); return; }
    setField(userField, true);
    if (m === "3d") { open3d(); return; }
    if (m === "academy") startLevel(academyProgress >= ACADEMY.length ? 0 : academyProgress);
    else { setFlow({}); tame(); syncShapeUI(); paintSize2(); showHint(!sim.hasShape); }   // exactly where the user left it
  }

  /* ---------------- the 3D tab (sim3d.js + view3d.js, loaded when first opened) ---------------- */
  let three = null, loading3d = null;
  const host3d = {
    el, all, t, fill, num, clamp, store, press, paintSlider, limit, percent, announce, icon,
    slider, reynoldsField, degrees, windOf, windText, viscText, viscosity, lengthOf, lengthSay, lengthText, LENGTH, paintSize, scales: SC, u0Of, nu3Of, visc3Of, PLAIN, ANGLE, TUNNEL_MM, AIR, ends, bounds, sameAir, newtons, wideNote, paintForces, reText, legend: renderLegend, lattice: window.WindTunnelSim.lattice, get expert() { return expert; },
    get real() { return realNow(); }, get lang() { return lang; }, get theme() { return theme; }, get pal() { return PAL[theme]; }, lut: (f) => lutFor(theme, f),
    get field() { return field; }, get smoke() { return smokeOn; }, get forces() { return forcesOn; }, get paused() { return paused; }, get hold() { return hold; }, get quiet() { return mode === "quiz"; },
    touched() { el("hint3").classList.add("is-hidden"); store.set("gt.tunnel.3d.seen", "1"); },
    fail(why) { three = null; loading3d = null; opening++; clear3d(); tell3d(why); },
  };
  const FILES3 = [["WindTunnelShapes", "shapes3d.js?v=7"], ["WindTunnel3D", "sim3d.js?v=14"], ["WindTunnelMove", "move3d.js?v=3"], ["WindTunnelLoose", "loose3d.js?v=4"], ["WindTunnelClay", "clay3d.js?v=8"], ["WindTunnelPad", "pad3d.js?v=6"], ["WindTunnelModel", "model3d.js?v=2"], ["WindTunnelLoad", "load3d.js?v=4"], ["WindTunnelBuild", "build3d.js?v=10"], ["WindTunnel3DView", "view3d.js?v=17"]];
  host3d.mesher = { file: "mesh3d.js?v=4", needs: FILES3.slice(0, 2).map(([, src]) => src) };       // the worker that makes the fine pictures
  host3d.sums = FILES3.find(([name]) => name === "WindTunnelModel")[1];                             // and the one that reads models, in the same file as the sums
  function load(src) {
    return new Promise((ok, no) => {
      const s = document.createElement("script");
      s.async = false;                         // several at once arrive in any order, but run in this one
      s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(Object.assign(new Error(src), { why: "load" })); };
      document.head.appendChild(s);
    });
  }
  function clear3d() {
    if (space !== "3d") return;
    for (const id of ["ro-re", "ro-drag-word", "ro-lift-word", "ro-ld", "ro-fps"]) el(id).textContent = t("dash");
    paintForces(0, null); renderLegend(); el("wide3-note").hidden = true;
    el("ro-regime").textContent = ""; el("gauges").dataset.regime = "none";
    el("ro-drag-bar").style.width = el("ro-lift-bar").style.width = "0%";
  }
  // what to say instead of the picture; why: none (no WebGPU), load, memory, lost
  function tell3d(why) {
    if (space !== "3d") return;
    el("msg3-title").textContent = t(why === "wait" ? "msg3_wait" : why === "none" ? "msg3_none" : "msg3_fail");
    el("msg3-text").textContent = t("msg3_" + why + "_text");
    el("msg3-back").hidden = why === "wait";
    el("msg3").hidden = false;
    el("controls-3d").inert = why !== "wait";
    if (why !== "wait") announce(el("msg3-title").textContent);
  }
  let opening = 0;
  async function open3d(then) {
    const turn = ++opening;                    // of several calls only the last one may go on
    el("controls-3d").inert = false;
    clear3d();                                 // not the numbers of the 2D tunnel
    if (!three) {
      tell3d("wait");
      try {
        loading3d = loading3d || (async () => {
          if (!navigator.gpu) throw Object.assign(new Error("no WebGPU"), { why: "none" });
          if (!window.WindTunnel3DView) {
            for (const [name] of FILES3) delete window[name];             // what is left of an attempt that failed half-way
            await Promise.all(FILES3.map(([, src]) => load(src)));
          }
          return window.WindTunnel3DView.create(host3d);
        })();
        three = await loading3d;
      } catch (e) {
        loading3d = null;
        console.error(e);
        if (turn === opening) tell3d(e.why || "load");
        return;
      }
    }
    if (space !== "3d" || turn !== opening) return;      // the visitor has already gone somewhere else
    el("msg3").hidden = true;
    three.enter();
    el("hint3").classList.toggle("is-hidden", !!store.get("gt.tunnel.3d.seen"));
    if (then) then();
  }

  /* ---------------- wiring ---------------- */
  function wire() {
    const on = (id, fn) => el(id).addEventListener("click", fn);
    const openDialog = (id) => { const d = el(id); if (typeof d.showModal === "function" && !d.open) d.showModal(); };

    on("mode-sandbox", () => enter("sandbox"));
    on("mode-quiz", () => { if (mode !== "quiz") enter("quiz"); });
    on("mode-academy", () => enter("academy"));
    on("mode-3d", () => enter("3d"));
    on("msg3-back", () => {                    // back to what works here: the flat questions, the flat chapters or the sandbox
      if (mode === "quiz") { el("quiz").inert = false; setDeck("2d"); return; }
      if (mode === "academy") { startLevel(ACADEMY.findIndex((l) => l.d3) - 1); return; }
      enter("sandbox"); el("mode-sandbox").focus();
    });
    all("[data-deck]").forEach((b) => b.addEventListener("click", () => { if (b.dataset.deck !== quiz.deck) setDeck(b.dataset.deck); }));

    all('[data-swap="scale"]').forEach((b) => b.addEventListener("click", () => setReal(!real)));
    on("tool-draw", () => setTool("draw"));
    on("tool-erase", () => setTool("erase"));
    on("btn-move", () => setTool(tool === "move" ? "draw" : "move"));
    on("move-home", () => { goHome(); el("btn-move").focus({ preventScroll: true }); });
    all(".preset[data-shape]").forEach((b) => b.addEventListener("click", () => {
      // in the academy a new shape starts from clean air, so no old vortices linger in the measurement
      if (mode === "academy") { sim.resetFlow(); wakeBuf = []; }
      settle();
      if (sim.ctl.preset === b.dataset.shape) sim.ctl.at = null;     // the same shape again: back to the usual place
      stamp(b.dataset.shape, sim.ctl.aoa);
      showHint(false);
    }));
    on("btn-clear", () => { wipe(); wakeBuf = []; showHint(true); });

    for (const k in sliders) sliders[k].in.addEventListener("input", () => sliders[k].use(sliders[k].read()));
    all("[data-expert]").forEach((b) => b.addEventListener("click", () => { setExpert(!expert); announce(t(expert ? "a_expert_on" : "a_expert_off")); }));

    all(".field-btn").forEach((b) => b.addEventListener("click", () => setField(b.dataset.field, true)));
    const toggle = (id, get, set) => on(id, () => { set(!get()); el(id).classList.toggle("is-on", get()); el(id).setAttribute("aria-pressed", String(get())); });
    toggle("btn-smoke", () => smokeOn, (v) => { smokeOn = v; trail.clearRect(0, 0, trailCv.width, trailCv.height); if (three) three.refresh(); });
    toggle("btn-forces", () => forcesOn, (v) => { forcesOn = v; if (three) three.refresh(); });
    const restart = () => {
      if (space === "3d") { if (three) three.restart(); setPaused(false); announce(t("a_reset")); return; }
      sim.resetFlow(); sim.kick(); wakeBuf = []; setPaused(false); announce(t("a_reset"));
    };
    on("btn-pause", () => setPaused(!paused));
    on("btn-reset", restart);

    view.addEventListener("pointerdown", onDown);
    view.addEventListener("pointermove", onMove);
    view.addEventListener("pointerleave", () => { if (!drawing) hover = null; if (!mv.hand) mv.hot = null; });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);

    document.addEventListener("keydown", (e) => {
      if (mode === "quiz" || document.querySelector("dialog[open]")) return;
      const k = e.key.toLowerCase(), tag = e.target.tagName;
      if (tag === "INPUT" && e.target.type === "text") return;                 // a value is being typed in
      const shop = space === "3d" && three && three.shop.on ? three.shop : null;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && shop && (k === "z" || k === "y")) { e.preventDefault(); if (k === "y" || e.shiftKey) shop.redo(); else shop.undo(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (space === "3d") {
        if (tag === "INPUT" ? shop && /^(delete|escape|n|e)$/.test(k) && shop.key(k) : three && three.key(k, e.shiftKey)) { e.preventDefault(); host3d.touched(); return; }
        if ("dem".includes(k)) return;         // the drawing tools belong to the 2D tunnel
      }
      const way = tool === "move" && tag !== "INPUT" && { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] }[k];
      if (way) { e.preventDefault(); nudge(way[0] * (e.shiftKey ? 5 : 1), way[1] * (e.shiftKey ? 5 : 1)); return; }
      if (e.repeat) return;
      if (k === " ") {
        if (tag === "BUTTON" || tag === "A" || tag === "INPUT") return;   // Space already means something there
        e.preventDefault(); setPaused(!paused);
      } else if (k === "d") setTool("draw");
      else if (k === "e") setTool("erase");
      else if (k === "m") setTool(tool === "move" ? "draw" : "move");
      else if (k === "escape" && tool === "move") setTool("draw");
      else if (k === "r") restart();
    });

    on("btn-theme", () => { setTheme(theme === "light" ? "dark" : "light"); store.set(TKEY, theme); });
    on("btn-lang", () => { lang = lang === "pl" ? "en" : "pl"; store.set(LKEY, lang); applyI18n(); });
    on("btn-help", () => openDialog("modal-help"));
    on("btn-how-footer", () => openDialog("modal-help"));
    all("dialog").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d) d.close(); }));   // click outside closes

    // privacy notice (informational: functional storage needs no consent)
    on("btn-privacy-footer", () => openDialog("modal-privacy"));
    on("pb-more", () => openDialog("modal-privacy"));
    on("pb-ok", () => { el("privacy-banner").hidden = true; store.set("gt.tunnel.privacyAck", "1"); });
    on("privacy-clear", () => { if (three) three.shop.forget(); else try { indexedDB.deleteDatabase("gt.tunnel"); } catch { /**/ } try { localStorage.clear(); } catch { /**/ } el("privacy-cleared").hidden = false; });

    // a deeper walk-through of the current chapter
    on("ah-guide", () => {
      const ch = ACADEMY[academy.level].ch;
      el("chapter-title").textContent = t("ac_chapter") + " " + ch + ": " + t("ac_ch" + ch + "_name");
      el("chapter-body").innerHTML = t("ch" + ch + "_guide");
      openDialog("modal-chapter");
    });
    on("ah-next", onAcademyNext);
    on("ah-again", afterCert);
    on("q-next", onQuizNext);
    on("q-again", startQuiz);
    on("q-share", shareQuiz);
  }

  /* ---------------- sizing / grid ---------------- */
  function sizeCanvas() {
    const r = el("canvas-wrap").getBoundingClientRect(), css = document.documentElement.style, bar = el("toolbar").offsetHeight;
    // on small screens the tunnel stays at the top while the controls scroll (see styles.css)
    css.setProperty("--bar-h", bar + "px");
    css.setProperty("--view-h", el("viewport").offsetHeight - bar + "px");
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (w === view.width && h === view.height) return;
    view.width = trailCv.width = dispW = w;
    view.height = trailCv.height = dispH = h;
  }
  function buildSims() {
    const small = Math.min(window.innerWidth, window.innerHeight) < 680;
    const ny = small ? 82 : 116, nx = 2 * ny;      // the tunnel is always 2:1
    stepsPerFrame = small ? 7 : 10;
    const make = () => Object.assign(window.WindTunnelSim.createSim(nx, ny), {
      ctl: { speed: 88, visc: 3, aoa: 20, preset: null, at: null, moved: false }, parts: null, path: null, dirty: false,
      src: Int32Array.from({ length: nx * ny }, (_, i) => i),
    });
    sandboxSim = make(); quizSim = make(); academySim = make();
    sim = sandboxSim;
    fieldCv.width = nx; fieldCv.height = ny;
    fieldImg = fieldCtx.createImageData(nx, ny);
    pix = new Uint32Array(fieldImg.data.buffer);
  }

  /* ---------------- main loop ---------------- */
  function step() {
    if (sim.dirty) { sim.rebuildBarrierMeta(); refreshBody(); }
    if (mv.live) slideFrame();
    if (!paused && !hold) {
      for (let s = 0; s < stepsPerFrame; s++) sim.step();
      sim.warmup += stepsPerFrame;
      if (sim.hasShape) sim.computeForces();
      if (mode === "quiz" && pair.f) samplePair();
      if (sim.unstable()) { sim.resetFlow(); announce(t("a_unstable")); }
    }
    renderField();
    if (smokeOn) {
      if (!paused) moveSmoke(stepsPerFrame);
      ctx.drawImage(trailCv, 0, 0);
    }
    drawBody();
    drawForces();
    drawMove();
    drawBrush();
  }
  let last = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = now - last;
    if (dt < 12.5) return;            // fast screens (120 Hz and more): every second frame is enough
    last = now;
    if (space === "3d") {
      if (!three) return;
      three.frame(now);
      if (mode === "quiz" && quiz.phase === "revealing") watch3(now);
      if (academy.active && !paused) academyUpdate(Math.min(dt, 50));
      return;
    }
    if (dt < 1000) fps += (1000 / dt - fps) * 0.08;
    step();
    if (mode === "quiz" && quiz.phase === "revealing" && now - quiz.revealAt > quiz.revealMs) showVerdict();
    // the goal counts only while the air moves; a long (background) frame must not finish it
    if (academy.active && !paused) academyUpdate(Math.min(dt, 50));
    updateReadouts(now);
  }

  /* ---------------- boot ---------------- */
  function boot() {
    sizeCanvas();
    buildSims();
    wire();
    paintSlider(sliders.brush);
    setExpert(expert);
    if (store.get("gt.tunnel.quiz.deck") === "3d" && navigator.gpu) quiz.deck = "3d";
    setFlow({});
    sim.resetFlow();
    stamp("airfoil", sim.ctl.aoa);
    initSmoke();
    applyI18n();

    // The tunnel keeps a 2:1 shape and the field is scaled to the screen, so a resize only
    // changes the canvas. The grid (and any hand-drawn shape) stays.
    let timer = 0;
    new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(sizeCanvas, 120); }).observe(el("viewport"));

    // test hook (harmless): lets a hidden tab be driven by hand
    window.__wt = {
      get sim() { return sim; }, get three() { return three; }, get mode() { return mode; }, get space() { return space; }, bank3: QUIZ3_BANK, setDeck, get theme() { return theme; },
      tick(n) { for (let i = 0; i < (n || 1); i++) step(); lastRo = 0; updateReadouts(performance.now()); },
      readouts: () => ({ re: el("ro-re").textContent, regime: el("ro-regime").textContent, drag: el("ro-drag-word").textContent, lift: el("ro-lift-word").textContent, ld: el("ro-ld").textContent }),
      quiz, academy, enter, setTheme, setTool, move: mv, pieces, handles, academyTick: academyUpdate, forces, wobble,
      qAnswer: answerQuiz, qReveal: showVerdict, qNext: onQuizNext, startLevel,
    };

    // A link with a shape of clay: #3d=... Browsers do not send this part of an address anywhere.
    const linked = () => {
      const code = /^#3d=([\w-]+)(?:&n=([^&]*))?(?:&s=([\d.]+)(?:,([\d.]+))?)?/.exec(location.hash);          // n: the name its maker gave it; s: its scale
      if (!code) return false;
      enter("3d");
      const take = () => { history.replaceState(history.state, "", location.pathname + location.search); three.shop.receive(...code.slice(1, 5)); };
      if (three) take(); else open3d(take);
      return true;
    };
    window.addEventListener("hashchange", linked);

    // first-time visitors get the instructions automatically (once) and a small privacy note; who follows a link sees the shape first
    if (!linked() && !store.get("gt.tunnel.seen")) {
      store.set("gt.tunnel.seen", "1");
      setTimeout(() => { const d = el("modal-help"); if (typeof d.showModal === "function" && !d.open) d.showModal(); }, 400);
    }
    if (!store.get("gt.tunnel.privacyAck")) el("privacy-banner").hidden = false;

    requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
