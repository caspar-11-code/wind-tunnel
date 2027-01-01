/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Checks the 3D solver on this device's graphics card (open tools/verify-3d.html over http://localhost).
   #auto starts at once. #quiz checks the 3D questions instead, #quiz,48,64,96 on these grids.
   #limits checks the wide ranges of expert mode, from honey to 1000 km/h in water, #limits,48 on this grid.
   #moves checks what turns and blows: wheels, propeller, jet engines, #moves,48,96 on these grids, #moves,96,jet only this part (wheels, plane, jet). */
"use strict";
(function () {
  const T = window.WindTunnel3D, M = window.WindTunnelMove, out = document.getElementById("out"), clays = {};
  const clayOf = (k) => clays[k] || (clays[k] = T.compile(T.SHAPES[k]));
  // still: wheels, propeller and engines stand; otherwise they work, as on the page
  function setup(name, n, pitch, yaw, still) {
    const g = T.grid(n), s = T.SHAPES[name], pose = T.pose(s, pitch === undefined ? s.pitch : pitch, yaw);
    return { g, built: M.drive(g, T.buildMask(g, T.voxelize(g, clayOf(name), pose), !!s.floor, T.middles(s, pose)), s, pose, !still) };
  }
  async function device(pref) {
    const ad = await navigator.gpu.requestAdapter({ powerPreference: pref || "high-performance" }), half = ad.features.has("shader-f16");
    const dev = await ad.requestDevice({ requiredFeatures: half ? ["shader-f16"] : [], requiredLimits: { maxStorageBufferBindingSize: ad.limits.maxStorageBufferBindingSize, maxBufferSize: ad.limits.maxBufferSize } });
    dev.addEventListener("uncapturederror", (e) => { out.textContent += "GPU ERROR " + e.error.message.slice(0, 400) + "\n"; T.gpuError = e.error.message; });
    return { dev, half, name: [ad.info.vendor, ad.info.architecture].join(" ") };
  }
  // runs `heights` tunnel heights of wind and averages the coefficients over the last part
  async function measure(D, name, o) {
    const { g, built } = setup(name, o.n, o.pitch, o.yaw, o.still), S = await T.createGpu(D.dev, g, o.half === undefined ? D.half : o.half), u0 = o.u0 || 0.08;
    S.setFlow(u0, o.nu || u0 * built.size * g.n / o.Re); S.setShape(built, true);
    const total = Math.round(o.heights * g.n / u0), chunk = Math.max(2, Math.round(3e7 / g.N)), F = new Array(3 + 2 * built.ends.length).fill(0), t0 = performance.now();
    let k = 0, peak = 0;
    while (S.steps < total) {
      const enc = D.dev.createCommandEncoder();
      S.advance(enc, chunk);
      const read = S.measure(enc);
      D.dev.queue.submit([enc.finish()]);
      const c = await read();
      if (S.steps > total * 0.7) { k++; for (let a = 0; a < c.length; a++) F[a] += c[a]; peak = Math.max(peak, ...c.map(Math.abs)); }
    }
    const secs = (performance.now() - t0) / 1000;
    S.destroy();
    return { cd: F[0] / k, cl: F[1] / k, cz: F[2] / k, each: F.slice(3).map((v) => v / k), area: built.area, thrust: built.thrust, jet: built.jet, wheels: built.wheels, peak, D: built.size * g.n, mlups: g.N * S.steps / secs / 1e6, secs };
  }
  // the same start on both sides, compared number by number
  async function compare(D, name, n, steps, half) {
    const { g, built } = setup(name, n), u0 = 0.08, nu = 0.002, S = await T.createGpu(D.dev, g, half), ref = T.createCpu(g, built, { u0, nu });
    S.setFlow(u0, nu);
    S.setShape(built, true);
    const bytes = T.Q * g.N * (half ? 2 : 4), rb = D.dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    // the picture-friendly waviness of the start is taken over from the card, so both begin alike
    const read = async () => {
      const enc = D.dev.createCommandEncoder(); enc.copyBufferToBuffer(S.pops(), 0, rb, 0, bytes); D.dev.queue.submit([enc.finish()]);
      await rb.mapAsync(GPUMapMode.READ);
      const raw = rb.getMappedRange().slice(0); rb.unmap();
      return half ? Float32Array.from(new Float16Array(raw), (v) => v / T.SCALE) : new Float32Array(raw);
    };
    ref.pops().set(await read());
    const enc = D.dev.createCommandEncoder(); S.advance(enc, steps); D.dev.queue.submit([enc.finish()]);
    for (let s = 0; s < steps; s++) ref.step();
    const a = await read(), b = ref.pops();
    let worst = 0, sum = 0, cells = 0;
    for (let i = 0; i < g.N; i++) {
      if (built.mask[i] & (T.SOLID | T.EDGE | T.OUT)) continue;
      let du = 0;
      for (let k = 0; k < 3; k++) { let x = 0, y = 0; for (let d = 1; d < T.Q; d++) { x += a[d * g.N + i] * T.C[d][k]; y += b[d * g.N + i] * T.C[d][k]; } du = Math.max(du, Math.abs(x - y)); }
      worst = Math.max(worst, du / u0); sum += du / u0; cells++;
    }
    S.destroy(); rb.destroy();
    return { worst, mean: sum / cells };
  }

  /* ---------------- the checks ---------------- */
  const f3 = (v) => +v.toPrecision(3);
  async function all(say) {
    const D = await device(), names = Object.keys(T.SHAPES).filter((k) => !T.SHAPES[k].hidden), t0 = performance.now(), info = {};
    let failed = 0;
    const test = (ok, name, what) => { if (!ok) failed++; say((ok ? "PASS  " : "FAIL  ") + name + "   " + JSON.stringify(what)); };
    say("Card: " + D.name + (D.half ? ", 16-bit storage" : ", 32-bit storage"));

    for (const name of ["cow", "wing", "racer"]) {
      const a = await compare(D, name, 24, 20, false);
      test(a.worst < 1e-4, name + ": card and processor agree (32-bit)", { worst: f3(a.worst) });
      if (D.half) { const b = await compare(D, name, 24, 20, true); test(b.worst < 5e-3, name + ": card and processor agree (16-bit)", { worst: f3(b.worst) }); }
    }
    // Drag of the ball against the textbook. The error shrinks with the size of a cell, so two grids point at the limit.
    const c48 = await measure(D, "ball", { n: 48, Re: 100, heights: 3.5 }), c64 = await measure(D, "ball", { n: 64, Re: 100, heights: 3.5 }), c80 = await measure(D, "ball", { n: 80, Re: 100, heights: 3 });
    const limit = c80.cd + (c80.cd - c48.cd) * (1 / c80.D) / (1 / c48.D - 1 / c80.D);
    test(c48.cd > c64.cd && c64.cd > c80.cd && Math.abs(limit / 1.09 - 1) < 0.12, "ball, Re 100: drag closes in on the textbook 1.09", { n48: f3(c48.cd), n64: f3(c64.cd), n80: f3(c80.cd), limit: f3(limit) });
    info.speed = f3(c64.mlups);

    // Every shape in the strongest wind and the thinnest air the page allows: the flow must not blow up.
    for (const n of [48, 64]) for (const name of names) {
      const r = await measure(D, name, { n, nu: 1e-5 * n, u0: 0.09, heights: 4 });
      // the geese are small for the grid and their frontal area is tiny, so their coefficient is high by nature; the plane flies in the wind of its propeller
      test(r.cd > 0.2 && r.cd < (name === "geese" ? 2.6 : name === "plane" ? 2.1 : 1.8) && r.peak < (name === "geese" ? 2.8 : 2.3), name + ", n = " + n + ": calm in the strongest wind", { cd: f3(r.cd), cl: f3(r.cl), side: f3(r.cz), peak: f3(r.peak) });
      info[name + n] = r.cd;
    }
    for (const [name, o] of [["wing", { pitch: 25 }], ["wing", { pitch: -25 }], ["car", { yaw: 90 }], ["racer", { yaw: 180 }], ["cow", { yaw: 45 }], ["cube", { pitch: 25, yaw: 30 }], ["truck", { yaw: 90 }], ["plane", { pitch: 25 }], ["jet", { pitch: 25, yaw: 45 }], ["geese", { pitch: 25 }], ["geese", { yaw: 90 }]]) {
      const r = await measure(D, name, { n: 48, nu: 48e-5, u0: 0.09, heights: 4, ...o });
      test(r.cd > 0.2 && r.cd < 2.6 && r.peak < 3.5, name + " " + JSON.stringify(o) + ": calm when turned", { cd: f3(r.cd), cl: f3(r.cl), side: f3(r.cz), peak: f3(r.peak) });
    }
    const lift = []; for (const pitch of [0, 6, 12]) lift.push((await measure(D, "wing", { n: 64, nu: 128e-5, heights: 3, pitch })).cl);
    test(lift[0] < lift[1] && lift[1] < lift[2], "wing: lift grows with the angle (0, 6, 12 degrees)", lift.map(f3));

    // The shape is turned while the wind blows: no jump, no blow-up.
    {
      const a = setup("car", 48, 0, 0), S = await T.createGpu(D.dev, a.g, D.half), peak = [];
      S.setFlow(0.08, 48e-5); S.setShape(a.built, true);
      const calm = D.dev.createCommandEncoder(); S.advance(calm, 1500); D.dev.queue.submit([calm.finish()]);
      for (let yaw = 0; yaw <= 60; yaw += 3) {
        S.setShape(setup("car", 48, 0, yaw).built, false);
        const enc = D.dev.createCommandEncoder(); S.advance(enc, 30); const read = S.measure(enc); D.dev.queue.submit([enc.finish()]);
        peak.push(Math.max(...(await read()).map(Math.abs)));
      }
      S.destroy();
      test(peak.every((v) => v < 4), "car turned in the wind: the air follows", { peak: f3(Math.max(...peak)) });
    }
    test(!T.gpuError, "no complaints from the card", { error: T.gpuError || "none" });
    say((failed ? failed + " FAILED" : "All checks passed") + ", " + ((performance.now() - t0) / 1000).toFixed(0) + " s, speed at n = 64: " + info.speed + " million cells a second");
    return failed;
  }
  /* ---------------- the questions in the 3D tunnel, and what two lessons stand on ---------------- */
  // The bank is read from app.js, so the page and the check can never disagree. Each question gets as much wind as in
  // the game (see WAIT3 there): two heights to settle, then the measurement.
  const u0Of = (s) => 0.03 + (s - 20) / 80 * 0.06, nuOf = (v) => 1e-5 * Math.pow(100, v / 100);
  async function bank() {
    const src = await (await fetch("../app.js")).text(), from = src.indexOf("const QUIZ3_BANK = ["), to = src.indexOf("];", from);
    if (from < 0) throw new Error("QUIZ3_BANK not found in app.js");
    return { cases: new Function("return " + src.slice(src.indexOf("[", from), to + 1))(), wait: +/const WAIT3 = ([\d.]+)/.exec(src)[1] };
  }
  async function scene(D, sc, n, wait, look) {
    const { g, built } = setup(sc.scene, n, sc.pitch || 0, sc.yaw || 0), S = await T.createGpu(D.dev, g, D.half), u0 = u0Of(sc.speed);
    S.setFlow(u0, nuOf(sc.visc) * n); S.setShape(built, true);
    const chunk = 3 * Math.round(n * 3 / 16), mean = new Array(3 + 2 * built.ends.length).fill(0), wake = [];     // the force as often as on the page: every third frame
    let k = 0;
    const air = async () => {                                 // the state of the air: speed over the wind, pressure coefficient
      const bytes = T.Q * g.N * (D.half ? 2 : 4), rb = D.dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), enc = D.dev.createCommandEncoder();
      enc.copyBufferToBuffer(S.pops(), 0, rb, 0, bytes); D.dev.queue.submit([enc.finish()]);
      await rb.mapAsync(GPUMapMode.READ);
      const raw = D.half ? new Float16Array(rb.getMappedRange()) : new Float32Array(rb.getMappedRange()), f = raw.slice(), one = D.half ? T.SCALE : 1; rb.destroy();
      return (x, y, z) => { const i = x + g.nx * (y + g.ny * z), o = [0, 0, 0, 0]; if (built.mask[i] & T.SOLID) return null; for (let d = 0; d < T.Q; d++) { const v = f[d * g.N + i] / one; o[3] += v; for (let a = 0; a < 3; a++) o[a] += v * T.C[d][a]; } return [o[0] / u0, o[1] / u0, o[2] / u0, o[3] / 3 / (0.5 * u0 * u0)]; };
    };
    const b = built.box, spot = [Math.min(g.nx - 4, b.x1 + Math.round(0.25 * n)), Math.round((b.y0 + b.y1) / 2), Math.round((b.z0 + b.z1) / 2)];
    while (S.steps * u0 / n < wait) {
      const enc = D.dev.createCommandEncoder(); S.advance(enc, chunk);
      const read = S.measure(enc); D.dev.queue.submit([enc.finish()]);
      const f = await read();
      if (S.steps * u0 / n > 2) { k++; f.forEach((v, i) => { mean[i] += v; }); }
      if (look === "wake" && S.steps * u0 / n > 2 && wake.length < 12 && k % 3 === 0) wake.push((await air())(...spot));
    }
    const out = { cd: mean[0] / k, cl: mean[1] / k, push: mean[0] / k * built.area, each: mean.slice(3).filter((v, i) => i % 2 === 0).map((v) => v / k), box: b, g, wake };
    if (look === "air") out.air = await air();
    S.destroy();
    return out;
  }
  // [holds?, numbers] for one question on one grid
  async function judge(D, sc, n, wait) {
    if (sc.type === "drag3") { const r = await scene(D, sc, n, wait), names = T.SHAPES[sc.scene].pair, less = names[r.each[0] < r.each[1] ? 0 : 1], gap = 1 - Math.min(...r.each) / Math.max(...r.each); return [less === sc.answer && gap > 0.08, { [names[0]]: f3(r.each[0]), [names[1]]: f3(r.each[1]) }]; }
    if (sc.type === "push3") { const a = await scene(D, sc, n, wait), b = await scene(D, { ...sc, yaw: sc.turn }, n, wait); return [(b.push > a.push ? "side3" : "nose3") === sc.answer && b.push > 2 * a.push, { nose: f3(a.push), side: f3(b.push) }]; }
    if (sc.type === "lead3") { const r = await scene(D, sc, n, wait), [a, ...others] = r.each; return [sc.answer === "leader" && others.every((v) => v < a * 0.97), r.each.map(f3)]; }
    if (sc.type === "lift3") { const r = await scene(D, sc, n, wait); return [(r.cl > 0.3 ? "up" : r.cl < -0.3 ? "down" : Math.abs(r.cl) < 0.05 ? "zero" : "?") === sc.answer, { cl: f3(r.cl) }]; }
    if (sc.type === "tips3") {                                // turning of the air around the axis of the wind, on the slice that is shown
      const { box, g, air } = await scene(D, sc, n, wait, "air"), x = Math.round(sc.at / 100 * 2 * n), sum = { left: 0, middle: 0, right: 0 }, k = { ...sum };
      for (let z = 4; z < g.nz - 4; z++) for (let y = Math.max(2, box.y0 - 8); y < box.y1 + Math.round(0.15 * n); y++) {
        const [p, q, r, s] = [air(x, y + 1, z), air(x, y - 1, z), air(x, y, z + 1), air(x, y, z - 1)], w = (p[2] - q[2] - r[1] + s[1]) / 2 * n, at = z / n;
        const where = Math.abs(at - box.z0 / n) < 0.08 ? "left" : Math.abs(at - box.z1 / n) < 0.08 ? "right" : Math.abs(at - 0.5) < 0.15 ? "middle" : null;
        if (where) { sum[where] += where === "middle" ? Math.abs(w) : w; k[where]++; }
      }
      for (const i in sum) sum[i] /= k[i];
      return [(Math.min(Math.abs(sum.left), Math.abs(sum.right)) > 2 * sum.middle ? "tips" : "middle3") === sc.answer && sum.left * sum.right < 0, { left: f3(sum.left), middle: f3(sum.middle), right: f3(sum.right) }];
    }
    if (sc.type === "press3") {
      const { box, g, air } = await scene(D, sc, n, wait, "air"), z = Math.round(g.nz / 2), y = Math.round(box.y0 + (box.y1 - box.y0) * 0.35), top = { nose: -9, roof: -9, tail: -9 };
      for (let d = 1; d <= 3; d++) for (let e = -2; e <= 2; e++) { const put = (k, p) => { if (p) top[k] = Math.max(top[k], p[3]); }; put("nose", air(box.x0 - d, y + e, z)); put("tail", air(box.x1 + d, y + e, z)); put("roof", air(Math.round((box.x0 + box.x1) / 2) + e, box.y1 + d, z)); }
      const best = Object.keys(top).sort((a, b) => top[b] - top[a]); return [best[0] === sc.answer && top[best[0]] > top[best[1]] + 0.2, { nose: f3(top.nose), roof: f3(top.roof), tail: f3(top.tail) }];
    }
    if (sc.type === "wake3") { const { wake } = await scene(D, sc, n, wait + 0.6, "wake"), swing = Math.max(...[1, 2].map((a) => Math.max(...wake.map((v) => v[a])) - Math.min(...wake.map((v) => v[a])))); return [(swing < 0.02 ? "calm3" : swing > 0.15 ? "wild3" : "?") === sc.answer, { swing: f3(swing) }]; }
    return [false, "unknown type " + sc.type];
  }
  async function quiz(say, grids) {
    const D = await device(), { cases, wait } = await bank(), t0 = performance.now();
    let failed = 0;
    const test = (ok, name, what) => { if (!ok) failed++; say((ok ? "PASS  " : "FAIL  ") + name + "   " + JSON.stringify(what)); };
    say("Card: " + D.name + ", " + cases.length + " questions, grids " + grids.join(", "));
    for (const n of grids) {
      for (const sc of cases) { const [ok, what] = await judge(D, sc, n, wait); test(ok, n + "  " + sc.type + " " + sc.scene + (sc.pitch ? " " + sc.pitch + "°" : "") + ": " + sc.answer, what); }
      // what lessons 7.1 and 7.2 stand on: reachable, and not met at the start
      const nose = (await scene(D, { scene: "cow", speed: 88, visc: 22 }, n, wait)).push / 0.065, side = (await scene(D, { scene: "cow", yaw: 90, speed: 88, visc: 22 }, n, wait)).push / 0.065;
      test(nose < 1.3 && side > 2.1, n + "  lesson 7.1: the cow, nose and side", { nose: f3(nose), side: f3(side) });
      const flat = (await scene(D, { scene: "wing", pitch: 0, speed: 88, visc: 60 }, n, wait)).cl, up = (await scene(D, { scene: "wing", pitch: 10, speed: 88, visc: 60 }, n, wait)).cl;
      test(flat < 0.2 && up > 0.4, n + "  lesson 7.2: the wing lifts once it is tilted", { flat: f3(flat), at10: f3(up) });
    }
    say((failed ? failed + " FAILED" : "All checks passed") + ", " + ((performance.now() - t0) / 1000).toFixed(0) + " s");
  }

  // Which way the air pushes every ready shape, on every grid a visitor may get. A coarse grid turns a wing into steps, and one cell
  // of still air under a car lifts it, so a wrong direction is easy to miss. The page says "none" below 0.2.
  const PUSH = { car: [0, 0.7], racer: [-1.1, -0.22], truck: [-0.2, 0.45], cow: [0, 0.5], geese: [0.22, 1.2], plane: [0.22, 1.2], jet: [0.22, 1.2], wing: [0.3, 1.5], cube: [-0.15, 0.15], ball: [-0.2, 0.2] };
  async function forces(say, grids) {
    const D = await device(), t0 = performance.now(); let failed = 0;
    const test = (ok, name, what) => { if (!ok) failed++; say((ok ? "PASS  " : "FAIL  ") + name + "   " + JSON.stringify(what)); };
    say("Card: " + D.name);
    for (const n of grids) {
      const wind = { n, u0: 0.081, nu: 2.76e-5 * n, heights: n < 96 ? 7 : 4 }, run = (name, o) => measure(D, name, { ...wind, ...o }), told = (r) => ({ cl: f3(r.cl), cd: f3(r.cd), side: f3(r.cz) });
      for (const name of Object.keys(T.SHAPES).filter((k) => !T.SHAPES[k].hidden)) {
        const r = await run(name), [a, b] = PUSH[name] || [NaN, NaN];
        test(r.cl >= a && r.cl <= b && Math.abs(r.cz) < 0.3, n + "  " + name + ": pushed the right way", told(r));
      }
      const back = await run("racer", { yaw: 180 }), down = await run("wing", { pitch: -10 });
      test(back.cl > 0.22, n + "  the racing car turned backwards: its wings lift it", told(back));
      test(down.cl < -0.22, n + "  a wing with its nose down: pushed down", told(down));
      const side = await run("cow", { yaw: 90 }), nose = await run("cow", { yaw: 0 });
      test(side.cd * side.area > 2 * nose.cd * nose.area, n + "  the cow side on: more than twice the force", { times: f3(side.cd * side.area / nose.cd / nose.area) });
    }
    say((failed ? failed + " FAILED" : "All checks passed") + ", " + ((performance.now() - t0) / 1000).toFixed(0) + " s");
  }

  // The wind around a shape, averaged over the last of `heights` tunnel heights, asked for at points in the measure of the shape:
  // [along the shape, across it, around its axis at `hub`], in winds.
  async function wake(D, name, o, spots, hub) {
    const { g, built } = setup(name, o.n, o.pitch, o.yaw, o.still), S = await T.createGpu(D.dev, g, D.half), bytes = T.Q * g.N * (D.half ? 2 : 4), s = T.SHAPES[name];
    const ps = T.pose(s, o.pitch === undefined ? s.pitch : o.pitch, o.yaw), m = ps.m, at = [ps.at[0], ps.at[1] === null ? T.groundOf(g) : ps.at[1], ps.at[2]], sum = spots.map(() => [0, 0, 0]), rb = D.dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    S.setFlow(o.u0, o.nu); S.setShape(built, true);
    let looks = 0; const total = Math.round(o.heights * g.n / o.u0), chunk = Math.max(2, Math.round(total / 60));
    while (S.steps < total) {
      const enc = D.dev.createCommandEncoder(), look = S.steps > 0.6 * total; S.advance(enc, chunk); if (look) enc.copyBufferToBuffer(S.pops(), 0, rb, 0, bytes); D.dev.queue.submit([enc.finish()]);
      if (!look) { await D.dev.queue.onSubmittedWorkDone(); continue; }
      await rb.mapAsync(GPUMapMode.READ); const raw = rb.getMappedRange(), f = D.half ? new Float16Array(raw) : new Float32Array(raw), k = D.half ? T.SCALE : 1; looks++;
      spots.forEach((q, i) => {
        const c = [0, 1, 2].map((a) => Math.floor((m[3 * a] * q[0] + m[3 * a + 1] * q[1] + m[3 * a + 2] * q[2] + at[a]) * g.n)), j = c[0] + g.nx * (c[1] + g.ny * c[2]), v = [0, 0, 0];
        for (let d = 1; d < T.Q; d++) for (let a = 0; a < 3; a++) v[a] += f[d * g.N + j] / k * T.C[d][a];
        const own = [0, 1, 2].map((a) => (m[a] * v[0] + m[3 + a] * v[1] + m[6 + a] * v[2]) / o.u0), y = q[1] - hub[1], z = q[2] - hub[2], r = Math.hypot(y, z) || 1;
        sum[i][0] += own[0]; sum[i][1] += (own[1] * y + own[2] * z) / r; sum[i][2] += (own[2] * y - own[1] * z) / r;
      });
      rb.unmap();
    }
    S.destroy(); rb.destroy();
    return sum.map((v) => v.map((x) => x / looks));
  }

  // What turns and what blows: wheels, propeller, engines, each against the same shape with everything at rest.
  async function moves(say, asked) {
    const parts = asked.filter((v) => !+v), grids = asked.filter((v) => +v).map(Number), does = (k) => !parts.length || parts.includes(k); if (!grids.length) grids.push(48, 64);
    const D = await device(), t0 = performance.now(); let failed = 0;
    const test = (ok, name, what) => { if (!ok) failed++; say((ok ? "PASS  " : "FAIL  ") + name + "   " + JSON.stringify(what)); };
    const mean = (l, a) => l.reduce((s, v) => s + v[a], 0) / l.length;
    say("Card: " + D.name);
    T.SHAPES.wheel1 = { floor: true, hidden: true, color: "#ffffff", parts: [{ k: "disc", at: [0, 0.12, 0], size: [0.12, 0.12, 0.05], edge: 0.012 }] };
    for (const n of grids) {
      const wind = { n, u0: 0.081, nu: 2.76e-5 * n, heights: n < 96 ? 7 : 5 }, told = (r) => ({ cd: f3(r.cd), cl: f3(r.cl), side: f3(r.cz), each: r.each.map(f3), thrust: f3(r.thrust), jet: r.jet && r.jet.map(f3) });
      const both = async (name) => [await measure(D, name, { ...wind, still: true }), await measure(D, name, wind)];
      if (does("wheels")) { const [a, b] = await both("wheel1"); test(b.cl < a.cl - 0.05 && Math.abs(b.cd / a.cd - 1) < 0.3, n + "  a wheel alone: rolling it is lifted less than standing (Fackrell and Harvey)", [told(a), told(b)]); }
      if (does("wheels")) for (const name of ["car", "racer", "truck"]) {
        const [a, b] = await both(name), part = b.each[0] / b.cd;      // each: the drag of the wheels, then their lift
        test(b.wheels && part > 0.02 && part < 0.5 && Math.abs(b.cd / a.cd - 1) < 0.3 && Math.abs(b.cz) < 0.12, n + "  " + name + ": the wheels make their part of the drag, rolling them blows nothing up", [{ part: f3(part) }, told(a), told(b)]);
      }
      if (does("plane")) { const [a, b] = await both("plane"); test(a.thrust === 0 && b.thrust > 0.3 && b.cd > a.cd && Math.abs(b.cz) < 0.35, n + "  plane: the propeller pulls, and its wind makes the drag of the plane larger", [told(a), told(b)]); }
      if (does("jet")) { const [a, b] = await both("jet"); test(a.thrust === 0 && b.thrust > 0.1 && b.jet[1] > 1.2 && Number.isFinite(b.cd) && Math.abs(b.cl) < 3, n + "  jet: the engines push", [told(a), told(b)]); }

      // the wind of the propeller: quicker behind the disc and turned one way, without it neither
      if (does("plane")) {
      const [e] = M.engines(T.SHAPES.plane), ring = (x, r) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const w = Math.PI * (k + 0.5) / 4; return [e.at[0] + x, e.at[1] + r * e.r * Math.cos(w), e.at[2] + r * e.r * Math.sin(w)]; });
      const spots = [...ring(-0.05, 0.7), ...ring(0.035, 0.7)], [on, off] = [await wake(D, "plane", wind, spots, e.at), await wake(D, "plane", { ...wind, still: true }, spots, e.at)], got = (l) => ({ before: f3(mean(l.slice(0, 8), 0)), behind: f3(mean(l.slice(8), 0)), turnBefore: f3(mean(l.slice(0, 8), 2)), turn: f3(mean(l.slice(8), 2)) }), p = got(on), q = got(off);
      test(p.behind > q.behind + 0.12 && p.behind > p.before && Math.sign(p.turn) === Math.sign(e.way || 1) && Math.abs(p.turn) > 0.05 && Math.abs(q.turn) < 0.4 * Math.abs(p.turn) && Math.abs(p.turnBefore) < 0.4 * Math.abs(p.turn), n + "  propeller: quicker air behind it, and turning", [p, q]); }

      // the wind of an engine: swallowed in front, blown out behind
      if (does("jet")) {
      // level, so that the ends of the engine lie along the cells; each number is the mean of a whole circle, one cell from its end or 0.05 behind
      const [j] = M.engines(T.SHAPES.jet), circle = (x, r) => [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].map(([a, b]) => [x, j.at[1] + a * r, j.at[2] + b * r]), line = [...circle(j.front - 0.4 / n, j.in), ...circle(j.back + 1.2 / n, j.out), ...circle(j.back + 0.05, j.out)], flat = { ...wind, pitch: 0 };
      const [run, still] = [await wake(D, "jet", flat, line, j.at), await wake(D, "jet", { ...flat, still: true }, line, j.at)].map((l) => [0, 1, 2].map((k) => f3(mean(l.slice(5 * k, 5 * k + 5), 0))));
      test(run[0] > still[0] + 0.3 && run[0] > 1 && still[1] < 0.3 && run[1] > 1.3 && run[2] > still[2] + 0.3, n + "  jet engine: air goes in at the front and comes out quicker behind", { run, still }); }

      // many poses, thin air: no pocket of air may be blown up without end
      const poses = [[0, 0], [0, 90], [0, 180], [25, 45], [-25, -45], [90, 0], [-90, 30], [180, 0], [10, 135], [-40, 100]], thin = { ...wind, nu: 2e-6 * n, heights: 2.5 };
      for (const name of ["plane", "jet"].filter(does)) { const row = []; for (const [pitch, yaw] of poses) { const r = await measure(D, name, { ...thin, pitch, yaw }); row.push(f3(r.cd)); if (!(r.peak * r.area < 60)) row.push("BAD at " + [pitch, yaw]); } test(row.every((v) => typeof v === "number" && Number.isFinite(v)), n + "  " + name + ": thin air in ten poses", row); }
    }
    delete T.SHAPES.wheel1;
    say((failed ? failed + " FAILED" : "All checks passed") + ", " + ((performance.now() - t0) / 1000).toFixed(0) + " s");
  }

  // Expert mode: far beyond the sliders nothing may blow up, and the wind may change from one end to the other at once.
  async function limits(say, grids) {
    const D = await device(), t0 = performance.now(), { lattice } = window.WindTunnelSim;
    const src = await (await fetch("../view3d.js")).text(), WARM = +/\bWARM = ([\d.]+)/.exec(src)[1];
    let failed = 0;
    const test = (ok, name, what) => { if (!ok) failed++; say((ok ? "PASS  " : "FAIL  ") + name + "   " + JSON.stringify(what)); };
    // real units to the grid, as in app.js and view3d.js: 1 m/s is 0.09 cells a step, the tunnel is 100 mm high
    const air = (wind, visc, n) => lattice(wind * 0.09, visc * 0.09 / 100 / 1000 * n, 0.09);
    // the fastest air anywhere, in winds
    async function fast(S, g, mask) {
      const bytes = T.Q * g.N * (D.half ? 2 : 4), rb = D.dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), enc = D.dev.createCommandEncoder();
      enc.copyBufferToBuffer(S.pops(), 0, rb, 0, bytes); D.dev.queue.submit([enc.finish()]); await rb.mapAsync(GPUMapMode.READ);
      const raw = rb.getMappedRange(), f = D.half ? new Float16Array(raw) : new Float32Array(raw), k = D.half ? T.SCALE : 1; let top = 0;
      for (let i = 0; i < g.N; i++) { if (mask[i] & T.SOLID) continue; let x = 0, y = 0, z = 0; for (let d = 1; d < T.Q; d++) { const v = f[d * g.N + i] / k; x += v * T.C[d][0]; y += v * T.C[d][1]; z += v * T.C[d][2]; } const v = Math.hypot(x, y, z) / S.u0; if (!(v <= top)) top = v; }
      rb.destroy(); return top;
    }
    // blows for a while (heights of the tunnel; in honey the change spreads by friction, see blown() in view3d.js)
    async function blow(S, g, heights) {
      const from = S.steps, all = [];
      while ((S.steps - from) * Math.max(S.u0, 10 * S.nu / g.n) / g.n < heights) { const enc = D.dev.createCommandEncoder(); S.advance(enc, 30); const r = S.measure(enc); D.dev.queue.submit([enc.finish()]); all.push(await r()); if (!all[all.length - 1].every(Number.isFinite)) break; }
      return all;
    }
    const cd = (all) => { const late = all.slice(all.length >> 1); return late.reduce((a, f) => a + f[0], 0) / late.length; };
    say("Card: " + D.name + (D.half ? ", f16" : ", f32") + ", grids " + grids.join(", "));
    for (const n of grids) {
      for (const [name, pitch, yaw] of [["ball", 0, 0], ["cube", 30, 30], ["wing", 90, 0], ["wing", -155, 0], ["wing", 25, 45], ["car", 0, 0], ["racer", 0, 90], ["truck", 0, 90], ["plane", 25, 0], ["jet", 25, 45], ["cow", 0, 90], ["geese", 90, 0], ["geese", 0, 0]]) {
        const { g, built } = setup(name, n, pitch, yaw), S = await T.createGpu(D.dev, g, D.half), row = [], bad = []; let last = null;
        S.setFlow(...air(0.9, 30, n)); S.setShape(built, true);
        // one tunnel, one after another, without a rest: a common wind, 1000 km/h, the same around an airliner of the real size
        // (0.03 in a tunnel 10 cm high is real air in one 50 m high), honey, 1000 km/h in water
        for (const [wind, visc, heights] of [[0.9, 30, 1], [278, 15, 2.5], [278, 0.03, 2.5], [1, 10000, 1.2], [0.1, 10000, 1.2], [278, 1, 2.5]]) {
          S.setFlow(...air(wind, visc, n)); const all = await blow(S, g, heights), c = cd(all), top = await fast(S, g, built.mask);
          if (!(top < 3.5 && Math.abs(c) < 1e5)) bad.push([wind, visc, f3(c), f3(top)]); row.push(wind + "/" + visc + " cd " + f3(c) + " top " + f3(top)); last = c;
        }
        test(!bad.length && last > 0 && last < 6, n + "  " + name + " " + pitch + "/" + yaw, bad.length ? bad : row); S.destroy();
      }
      // the racer from the side has gaps one cell wide behind its wheels: what was there before may not stay in the drag
      { const { g, built } = setup("racer", n, 0, 90), said = [];
        for (const [wind, odd] of [[1, 0], [1, 1], [0.1, 0]]) { const S = await T.createGpu(D.dev, g, D.half); S.setFlow(...air(wind, 10000, n)); S.setShape(built, true); S.setFlow(...air(0.1, 10000, n)); await blow(S, g, 4); const enc = D.dev.createCommandEncoder(); S.advance(enc, 1 + odd); const r = S.measure(enc); D.dev.queue.submit([enc.finish()]); said.push(f3((await r())[0])); S.destroy(); }
        test(Math.max(...said) / Math.min(...said) < 1.02, n + "  a gap one cell wide keeps no memory of the wind before", said); }
      // honey: what the gauges say once they start is what they say much later
      const { g, built } = setup("ball", n), S = await T.createGpu(D.dev, g, D.half); S.setShape(built, true); S.setFlow(...air(0.1, 10000, n));
      const first = cd((await blow(S, g, WARM)).slice(-2)), later = cd((await blow(S, g, 3 * WARM)).slice(-2)), slow = later * S.u0 * S.u0; S.setFlow(...air(0.2, 10000, n));
      const twice = cd((await blow(S, g, 3 * WARM)).slice(-2)); S.destroy();
      test(Math.abs(first / later - 1) < 0.1, n + "  honey: the drag has settled when the gauges start", { first: f3(first), later: f3(later) });
      test(Math.abs(twice / later - 0.5) < 0.05 && slow > 0, n + "  honey: twice the wind, half the coefficient (Stokes)", { slow: f3(later), twice: f3(twice) });
    }
    say((failed ? failed + " FAILED" : "All checks passed") + ", " + ((performance.now() - t0) / 1000).toFixed(0) + " s");
  }

  const btn = document.getElementById("start"), hash = location.hash.slice(1).split(",");
  async function go() {
    if (btn) btn.disabled = true;
    out.textContent = "";
    const say = (line) => { out.textContent += line + "\n"; console.log(line); };
    try { if (!navigator.gpu) throw new Error("this browser has no WebGPU"); if (hash[0] === "quiz") await quiz(say, hash.length > 1 ? hash.slice(1).map(Number) : [48, 64]); else if (hash[0] === "limits") await limits(say, hash.length > 1 ? hash.slice(1).map(Number) : [64]); else if (hash[0] === "forces") await forces(say, hash.length > 1 ? hash.slice(1).map(Number) : [48, 64]); else if (hash[0] === "moves") await moves(say, hash.slice(1)); else await all(say); } catch (e) { say("FAIL  " + (e.stack || e)); }
    console.log("END"); if (btn) btn.disabled = false;
  }
  if (btn) btn.addEventListener("click", go);
  if (["auto", "quiz", "limits", "forces", "moves"].includes(hash[0])) go();      // for a run from the command line, the lines go to the console
  window.verify3d = { T, device, measure, wake, compare, setup, go };
})();
