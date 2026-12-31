/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Checks the models from files (model3d.js) without a page: reading STL, OBJ and GLB, damaged and odd files, meshes with holes
   and faces inside out, walls thinner than a cell, the size in the tunnel, the picture.
   Run: node tools/verify-model.js            (needs Node, no packages)
        node tools/verify-model.js bodies     (only some parts: bodies ready files damage look) */
"use strict";
const T = require("../sim3d.js"), M = require("../model3d.js"), F = require("./model-files.js");
const near = (a, b, tol) => Math.abs(a - b) <= tol, I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
let failed = 0;
const check = (name, ok, info) => { if (!ok) failed++; console.log((ok ? "PASS  " : "FAIL  ") + name + (info !== undefined && (!ok || typeof info === "string") ? "   " + (typeof info === "string" ? info : JSON.stringify(info)) : "")); };
const dice = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const soup = (list) => ({ kind: "glb", pos: Float32Array.from(list.flat(2)), tri: null });
const stand = (mesh, len = 0.6, floor = false, turn = I) => M.prepare(mesh, { turn, len, floor });
const cells = (p, n, pitch = 0, yaw = 0) => { const g = T.grid(n), s = M.shape(p), solid = T.voxelize(g, T.compile(s), T.pose(s, pitch, yaw)); return { g, solid, ...T.buildMask(g, solid, p.floor), vol: solid.reduce((a, b) => a + b, 0) / n ** 3 / p.k ** 3 }; };
const bytes = (b) => new Uint8Array(b.buffer, b.byteOffset, b.length);
const read = (name, b, ...more) => M.read(name, bytes(b), ...more);
const why = async (fn) => { try { await fn(); return "read"; } catch (e) { return e.why || "?? " + e; } };
const listOf = (s) => F.listOf({ pos: s.pos, tri: s.tri || Uint32Array.from({ length: s.pos.length / 3 }, (v, i) => i) });

const parts = {
  bodies() {
    const r = dice(3), flip = (l) => l.map(([a, b, c]) => [a, c, b]), ball = F.ball(48), round = 4 / 3 * Math.PI, brick = F.box(3, 1, 2);
    const cases = {
      "a ball": [ball, round], "a box": [brick, 6], "a ball turned inside out": [flip(ball), round], "a ball with every twentieth face missing": [ball.filter(() => r() > 0.05), round],
      "a ball with faces turned at random": [ball.map((t) => (r() > 0.5 ? t : flip([t])[0])), round], "a box without its back": [brick.slice(2), 6], "a box without its floor": [brick.filter((t) => !t.every((p) => p[1] < 0)), 6],
      "two boxes stuck into each other": [[...F.box(2, 1, 1), ...F.box(2, 1, 1, [1, 0.2, 0.3])], 4 - 0.8 * 0.7], "a hollow ball": [[...ball, ...flip(F.ball(48, 0.8))], round], "a ball of sheets with two sides": [[...F.ball(32), ...flip(F.ball(32))], round],
    };
    for (const [name, [list, want]] of Object.entries(cases)) {
      const p = stand(M.build(soup(list))), got = [[48, 17, 33], [64, 17, 33], [96, -9, 60], [128, 0, 0]].map((a) => cells(p, ...a).vol / want);
      check(name + ": as much of it as there should be, on every grid", got.slice(0, 3).every((v) => near(v, 1, 0.025)) && near(got[3], 1, 0.05), got);
    }
    // nothing falls between the cells
    const sheet = [[[0, 0, 0], [0, 3, 0], [0, 3, 2]], [[0, 0, 0], [0, 3, 2], [0, 0, 2]]];
    // the same sheet cut into long slivers, as CAD programs do it around holes
    const slivers = (h) => Array.from({ length: Math.round(2 / h) }, (v, i) => { const z = -1 + i * h, p = (a, b) => [0, 1.5 * a, z + b * h]; return [[p(-1, 0), p(1, 0), p(0, 1)], [p(-1, 0), p(0, 1), p(-1, 1)], [p(1, 0), p(1, 1), p(0, 1)]]; }).flat();
    for (const [name, list, deep] of [["a sheet without thickness", sheet, 0], ["a sheet of slivers", slivers(0.1), 0], ["a sheet of very thin slivers", slivers(0.005), 0], ["a plate of 0.4 mm", F.box(0.02, 3, 2), 0.02], ["a plate of 1 mm", F.box(0.05, 3, 2), 0.05]]) {
      const p = stand(M.build(soup(list))), gaps = [], thick = [];
      for (const n of M.GRIDS) for (const yaw of [0, 25]) {
        const { solid, g, box } = cells(p, n, 0, yaw); let empty = 0;
        for (let z = box.z0 + 1; z < box.z1; z++) for (let y = box.y0 + 1; y < box.y1; y++) { let any = false; for (let x = box.x0; x <= box.x1; x++) any = any || solid[x + g.nx * (y + g.ny * z)]; if (!any) empty++; }
        gaps.push(empty); if (!yaw) thick.push(box.x1 - box.x0 + 1);
      }
      check(name + " across the wind stops it on every grid, without gaps", gaps.every((v) => !v) && thick.every((v, i) => v >= 1 && v <= Math.max(2, Math.ceil(deep * p.k * M.GRIDS[i]) + 1)), { gaps, thick });
    }
    { const p = stand(M.build(soup(F.box(3, 0.03, 0.03)))), got = M.GRIDS.map((n) => { const { box, count } = cells(p, n); return box && count >= box.x1 - box.x0 && near((box.x1 - box.x0 + 1) / n, 0.6, 2.5 / n); }); check("a wire of half a millimetre is there from end to end", got.every(Boolean), got); }
    { const lathe = [[0, 0], [1, 0], [1, 2], [0.8, 2], [0.8, 0.2], [0, 0.2]], turn = ([r, y], j) => [y, r * Math.cos(j * Math.PI / 24), r * Math.sin(j * Math.PI / 24)], pot = lathe.slice(1).flatMap((q, i) => Array.from({ length: 48 }, (v, j) => [[turn(lathe[i], j), turn(q, j), turn(q, j + 1)], [turn(lathe[i], j), turn(q, j + 1), turn(lathe[i], j + 1)]]).flat()), p = stand(M.build(soup(pot))), { solid, g, vol } = cells(p, 96), at = (x) => solid[Math.floor((0.62 + x) * 96) + g.nx * (48 + g.ny * 48)]; const whole = Math.PI * (2 - 0.64 * 1.8);
      check("a round pot in one piece: its walls and its floor are there, the inside is free", near(vol / whole, 1, 0.05) && at(-0.28) && !at(0) && !at(0.25), [vol / whole, at(-0.28), at(0), at(0.25)]); }
    { const cup = F.box(3, 2, 2).filter((t) => !t.every((p) => p[0] < 0)), deep = [...cup, ...flip(F.box(2.6, 1.6, 1.6, [-0.2, 0, 0]).filter((t) => !t.every((p) => p[0] < -1)))], p = stand(M.build(soup(deep))), { solid, g } = cells(p, 64), at = (x) => solid[Math.floor((0.62 + x) * 64) + g.nx * (32 + g.ny * 32)];
      check("a pot of two bowls without a rim stays open", !at(-0.25) && !at(0) && at(0.29), [at(-0.25), at(0), at(0.29)]); }
    { const list = F.box(3, 1, 2).concat(F.ball(24, 0.5, [0, 0.8, 0])), { solid, g, box } = cells(stand(M.build(soup(list))), 96); let odd = 0; for (let z = 1; z < 48; z++) for (let i = 0; i < g.nx * g.ny; i++) odd += solid[i + g.nx * g.ny * z] !== solid[i + g.nx * g.ny * (95 - z)]; check("an even model stays even to the last cell", !odd && box.z0 + box.z1 === 95, odd); }
    { const big = F.ball(420), t0 = performance.now(), mesh = M.build(soup(big)), v = cells(stand(mesh), 64, 5, 5).vol / round; check("seven hundred thousand triangles are melted together, the ball stays a ball", mesh.tris === big.length && mesh.kept <= M.LIMITS.show && mesh.kept > 1e5 && near(v, 1, 0.01), `${mesh.tris} -> ${mesh.kept}, ${((performance.now() - t0) / 1000).toFixed(1)} s`); }
  },

  // Our own shapes, sent through each kind of file, are the same shapes in the wind.
  async ready() {
    for (const name of ["car", "racer", "cow", "jet", "truck"]) {
      const m = F.ready(name), list = F.listOf(m), up = [[2, 1], [0, 1], [1, 1]], floor = !!T.SHAPES[name].floor, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; m.pos.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
      const files = { "a.stl": F.stl(F.axes(list, up)), "b.STL": F.stlText(F.axes(list, up)), "c.obj": F.obj({ ...m, pos: Float32Array.from({ length: m.pos.length }, (v, i) => (i % 3 === 0 ? m.pos[i + 2] : i % 3 === 1 ? m.pos[i] : -m.pos[i - 2])) }), "d.glb": F.meshGlb(m, { rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] }) };
      const own = { ...T.SHAPES[name], parts: T.SHAPES[name].parts.filter((p) => !p.flow && !p.bird) }, g = T.grid(96), ps = T.pose(own, 0, 0); ps.at[0] -= (lo[0] + hi[0]) / 2; if (!floor) ps.at[1] -= (lo[1] + hi[1]) / 2;
      const want = T.voxelize(g, T.compile(own, true), ps), got = [];
      for (const [file, b] of Object.entries(files)) {
        const mesh = M.build(await read(file, b)), st = M.stance(mesh), p = stand(mesh, hi[0] - lo[0], floor, st.turn), { solid } = cells(p, 96); let both = 0, either = 0;
        for (let i = 0; i < want.length; i++) { both += want[i] & solid[i]; either += want[i] | solid[i]; }
        got.push({ file, same: +(both / either).toFixed(4), floor: st.floor === floor, tris: mesh.tris, size: st.len, open: mesh.open });
      }
      const least = ["car", "truck"].includes(name) ? 0.97 : 0.85;      // thin wings and legs are made a cell thick here
      check(name + ": out of STL, STL as text, OBJ and GLB it fills the same cells, stands upright and looks into the wind", got.every((o) => o.same > least && o.floor && o.tris === list.length && o.open < 1e-3), got);
    }
  },

  async files() {
    const brick = F.box(3, 1, 2), same = (s, list = brick) => { const a = listOf(s); return a.length === list.length && a.every((t, i) => t.every((p, j) => p.every((v, k) => near(v, list[i][j][k], 1e-5)))); }, vol = (s) => F.volume(listOf(s));
    // ---- STL
    check("STL: a binary file whose first word is solid", same(await read("a.stl", F.stl(brick, "solid facet by someone"))));
    check("STL: a few bytes too many at the end", same(await read("a.stl", Buffer.concat([F.stl(brick), Buffer.from("abc")]))));
    check("STL: text with Windows line ends, in capitals, with tabs", same(await read("a.stl", Buffer.from(F.stlText(brick, "\r\n").toString().toUpperCase().replace(/ {4}/g, "\t")))));
    check("STL: text that ends in the middle keeps the whole triangles", listOf(await read("a.stl", F.stlText(brick).subarray(0, 700))).length === Math.floor((F.stlText(brick).subarray(0, 700).toString().match(/endloop\n/g) || []).length));
    // ---- OBJ
    const o = (text, beside) => read("a.obj", Buffer.from(text), beside), cube = "v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nv 0 0 1\nv 1 0 1\nv 1 1 1\nv 0 1 1\n", quads = ["1 4 3 2", "5 6 7 8", "1 2 6 5", "4 8 7 3", "1 5 8 4", "2 3 7 6"];
    check("OBJ: faces with four corners", near(vol(await o(cube + quads.map((q) => "f " + q).join("\n"))), 1, 1e-9));
    check("OBJ: corners counted from the end, with places in a picture and normals", near(vol(await o(cube + quads.map((q) => "f " + q.split(" ").map((v) => v - 9 + "/1/" + v).join(" ")).join("\r\n"))), 1, 1e-9));
    check("OBJ: a line that goes on in the next one, comments and unknown words", near(vol(await o("# x\nmtllib a.mtl\no Cube\ns off\n" + cube + quads.map((q) => "  f " + q.replace(" ", " \\\n ")).join("\ng x\n") + "\nl 1 2\n")), 1, 1e-9));
    { const L = await o("v 0 0 0\nv 3 0 0\nv 3 1 0\nv 1 1 0\nv 1 3 0\nv 0 3 0\nf 1 2 3 4 5 6\n"), a = listOf(L).map(([p, q, r]) => ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2); check("OBJ: a face with a notch is cut without covering the notch", a.length === 4 && a.every((v) => v >= -1e-9) && near(a.reduce((s, v) => s + v, 0), 5, 1e-6), a); }
    { const s = await o("v 0 0 0 1 0 0\nv 1 0 0 0 1 0\nv 0 1 0 0 0 1\nf 1 2 3"); check("OBJ: colours of the points", s.tint.join() === "255,0,0,0,255,0,0,0,255", s.tint); }
    { const paint = { name: "a.mtl", bytes: Buffer.from("newmtl red one\nKa 0 0 0\nKd 1 0 0\n\nnewmtl blue\nKd 0.0 0.0 1.0\n") }, s = await o(cube + "usemtl red one\nf 1 4 3 2\nusemtl blue\nf 5 6 7 8\nusemtl nobody\nf 1 2 6 5\n", [{ ...paint, bytes: bytes(paint.bytes) }]); check("OBJ: colours from the MTL file beside it", [0, 18, 36].map((i) => [...s.tint.subarray(i, i + 3)].join("/")).join(" ") === "255/0/0 0/0/255 168/182/200", [...s.tint]); check("OBJ: without it one plain colour", (await o(cube + "usemtl x\nf 1 4 3 2")).tint === null); }
    { const s = await o("v 1e-1 -.5 +2.\nv 1.5E+0 0.25e1 3\nv 0.000001234567890123456789 7 8\nf 1 2 3"); check("numbers in every spelling", [0.1, -0.5, 2, 1.5, 2.5, 3, 1.2345679e-6, 7, 8].every((v, i) => near(s.pos[i], v, 1e-6 * Math.max(1e-3, Math.abs(v)))), [...s.pos]); }
    // ---- GLB
    const P = Float32Array.from(brick.flat(2)), acc = (view, type, count, componentType = 5126, more) => ({ bufferView: view, componentType, count, type, ...more }), one = (json, arrays, more) => read("a.glb", F.glb({ scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [acc(0, "VEC3", 36)], ...json }, arrays, more));
    check("GLB: triangles without a list of corners", same(await one({}, [P])));
    { const s = await one({ scenes: [{ nodes: [1] }], nodes: [{ mesh: 0, translation: [1, 0, 0], scale: [2, 2, 2] }, { children: [0, 2], matrix: [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1] }, { mesh: 0, scale: [-1, 1, 1] }, { mesh: 0 }] }, [P]), l = listOf(s), y = l.slice(0, 12).flat().map((p) => p[1]);
      check("GLB: nodes inside nodes, a mirror image, and what is not in the scene stays out", l.length === 24 && near(Math.min(...y), 1 - 3, 1e-5) && near(Math.max(...y), 1 + 3, 1e-5) && near(vol(s), 6 * 8 + 6, 1e-3), [l.length, vol(s)]); }
    { const pts = Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 2, 0]), up = (s) => listOf(s).map(([a, b, c]) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2);
      const strip = up(await one({ meshes: [{ primitives: [{ mode: 5, attributes: { POSITION: 0 } }] }], accessors: [acc(0, "VEC3", 5)] }, [pts])), fan = up(await one({ meshes: [{ primitives: [{ mode: 6, attributes: { POSITION: 0 }, indices: 1 }, { mode: 1, attributes: { POSITION: 0 } }] }], accessors: [acc(0, "VEC3", 5), acc(1, "SCALAR", 4, 5121)] }, [pts, Uint8Array.from([0, 1, 3, 2])]));
      check("GLB: strips and fans, all looking the same way; lines are left out", strip.length === 3 && strip.every((v) => near(v, 0.5, 1e-6)) && fan.length === 2 && fan.every((v) => near(v, 0.5, 1e-6)), [strip, fan]); }
    { const mixed = new Float32Array(36 * 6); for (let i = 0; i < 36; i++) mixed.set(P.subarray(3 * i, 3 * i + 3), 6 * i); mixed.stride = 24; check("GLB: points and normals mixed in one block", same(await one({}, [mixed]))); }
    { const q = Int16Array.from({ length: 36 * 4 }, (v, i) => (i % 4 === 3 ? 0 : Math.round(P[3 * (i >> 2) + i % 4] / 2 * 32767))); q.stride = 8; check("GLB: points packed into short numbers", (listOf(await one({ nodes: [{ mesh: 0, scale: [2, 2, 2] }], accessors: [acc(0, "VEC3", 36, 5122, { normalized: true })] }, [q], { extensionsRequired: ["KHR_mesh_quantization"] }))).every((t, i) => t.every((p, j) => p.every((v, k) => near(v, brick[i][j][k], 1e-4))))); }
    { const s = await one({ accessors: [{ componentType: 5126, count: 36, type: "VEC3", bufferView: 0, sparse: { count: 2, indices: { bufferView: 1, componentType: 5123 }, values: { bufferView: 2 } } }] }, [P, Uint16Array.from([0, 35]), Float32Array.from([9, 8, 7, 6, 5, 4])]); check("GLB: single points put in place of others", [...s.pos.subarray(0, 3)].join() === "9,8,7" && [...s.pos.subarray(105)].join() === "6,5,4" && s.pos[3] === P[3]); }
    { const J = new Uint8Array(36 * 4).fill(1), W = Float32Array.from({ length: 144 }, (v, i) => (i % 4 ? 0 : 1)), B = Float32Array.from([...I.flatMap((v, i) => (i % 3 === 2 ? [v, 0] : [v])), 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -1, 0, 1]);
      const s = await one({ scenes: [{ nodes: [0, 1] }], nodes: [{ mesh: 0, skin: 0, translation: [50, 0, 0] }, { children: [2] }, { translation: [0, 3, 0] }], skins: [{ joints: [1, 2], inverseBindMatrices: 3 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, JOINTS_0: 1, WEIGHTS_0: 2 } }] }], accessors: [acc(0, "VEC3", 36), acc(1, "VEC4", 36, 5121), acc(2, "VEC4", 36), acc(3, "MAT4", 2)] }, [P, J, W, B]);
      check("GLB: a body on bones stands where its bones are", same(s, brick.map((t) => t.map((p) => [p[0], p[1] + 2, p[2]])))); }
    { const s = await one({ meshes: [{ weights: [0.5], primitives: [{ attributes: { POSITION: 0 }, targets: [{ POSITION: 1 }] }] }], accessors: [acc(0, "VEC3", 36), acc(1, "VEC3", 36)] }, [P, new Float32Array(108).fill(2)]); check("GLB: a shape key that is half on", same(s, brick.map((t) => t.map((p) => p.map((v) => v + 1))))); }
    { const uv = Float32Array.from({ length: 72 }, (v, i) => (i % 2 ? 0.25 : i < 36 ? 0.25 : 1.75)), png = Uint8Array.from([1, 2, 3]), decode = async (b, type) => (b.join() === "1,2,3" && type === "image/png" ? { w: 2, h: 1, data: Uint8Array.from([255, 0, 0, 255, 0, 255, 0, 255]) } : null), json = { meshes: [{ primitives: [{ material: 0, attributes: { POSITION: 0, TEXCOORD_0: 1 } }] }], accessors: [acc(0, "VEC3", 36), acc(1, "VEC2", 36)], materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], textures: [{ source: 0 }], images: [{ bufferView: 2, mimeType: "image/png" }] };
      const file = F.glb({ scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], ...json }, [P, uv, png]), s = await read("a.glb", file, [], decode), bare = await read("a.glb", file); check("GLB: colours out of a picture, and without it the plain colour", [...s.tint.subarray(0, 3)].join() === "255,0,0" && [...s.tint.subarray(105)].join() === "0,255,0" && [...bare.tint.subarray(0, 3)].join() === "255,255,255", [...s.tint]); }
    { const s = await one({ meshes: [{ primitives: [{ material: 0, attributes: { POSITION: 0 } }] }], materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.2140411, 0, 1, 1] } }] }, [P]); check("GLB: the colour of a material, from light to screen", [...s.tint.subarray(0, 3)].join() === "127,0,255" || [...s.tint.subarray(0, 3)].join() === "128,0,255", [...s.tint.subarray(0, 3)]); }
    { const small = F.meshGlb({ pos: P, tri: Uint32Array.from({ length: 36 }, (v, i) => i) }), len = small.readUInt32LE(12), json = JSON.parse(small.subarray(20, 20 + len).toString()), bin = small.subarray(28 + len); json.buffers[0].uri = "data:application/octet-stream;base64," + bin.toString("base64"); const t = Buffer.from(JSON.stringify(json).padEnd(4 * Math.ceil(JSON.stringify(json).length / 4))), h = Buffer.alloc(20); h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(20 + t.length, 8); h.writeUInt32LE(t.length, 12); h.writeUInt32LE(0x4E4F534A, 16);
      check("GLB: numbers written inside the text", same(await read("a.glb", Buffer.concat([h, t]))));
      json.buffers[0].uri = "scene.bin"; const u = Buffer.from(JSON.stringify(json).padEnd(4 * Math.ceil(JSON.stringify(json).length / 4))); h.writeUInt32LE(20 + u.length, 8); h.writeUInt32LE(u.length, 12); check("GLB: numbers in another file are refused with a reason", (await why(() => read("a.glb", Buffer.concat([h, u])))) === "apart"); }
  },

  async damage() {
    const good = F.stl(F.box(3, 1, 2)), g = F.meshGlb(F.ready("ball", 0.03));
    check("a file cut off in the middle", (await why(() => read("a.stl", good.subarray(0, 300)))) === "broken" && (await why(() => read("a.glb", g.subarray(0, 400)))) === "broken" && (await why(() => read("a.glb", Buffer.concat([g.subarray(0, 4), Buffer.from([1]), g.subarray(5)])))) === "broken");
    check("kinds that are not read here say so", (await Promise.all(["a.step", "b.fbx", "c.3mf", "d.gltf", "e", "f.mtl"].map((n) => why(() => read(n, Buffer.from("something else")))))).every((w) => w === "other"));
    check("a compressed GLB says so", (await why(() => read("a.glb", F.glb({ extensionsRequired: ["KHR_draco_mesh_compression"] }, [new Float32Array(3)])))) === "packed" && (await why(() => read("a.glb", F.glb({ extensionsRequired: ["EXT_meshopt_compression"] }, [new Float32Array(3)])))) === "packed");
    check("a GLB is known by its first bytes, whatever its name", listOf(await read("model.bin", g)).length > 100);
    { const many = Buffer.alloc(84 + 50 * (M.LIMITS.tris + 1)); many.writeUInt32LE(M.LIMITS.tris + 1, 80); const e = await M.read("a.stl", bytes(many)).catch((x) => x); check("too many triangles: refused, and it says how many there were", e.why === "many" && e.n === M.LIMITS.tris + 1); }
    check("a file that is too large is not even looked at", (await why(() => M.read("a.stl", { length: M.LIMITS.bytes + 1 }))) === "big");
    const build = async (name, b) => why(async () => { const mesh = M.build(await read(name, b)), st = M.stance(mesh); return stand(mesh, Math.min(0.1, st.len), st.floor, st.turn); });
    check("no triangles, or triangles without a surface", (await build("a.stl", F.stl([]))) === "empty" && (await build("a.obj", Buffer.from("hello\nworld\n"))) === "empty" && (await build("a.stl", F.stl([[[1, 1, 1], [1, 1, 1], [1, 1, 1]]]))) === "empty" && (await build("a.stl", F.stl([[[1, 1, 1], [2, 2, 2], [3, 3, 3]]]))) !== "?? ");
    { const odd = F.box(3, 1, 2).map((t) => t.map((p) => p.slice())); odd[3][1][0] = NaN; odd[5][0][2] = Infinity; const mesh = M.build(await read("a.stl", F.stl(odd))); check("points that are no numbers go, the rest stays", mesh.tris === 10 && near(cells(stand(mesh), 64, 9, 20).vol, 6, 0.25), mesh.tris); }
    { const far = F.box(3, 1, 2, [1e5, -2e5, 3e5]), mesh = M.build(await read("a.obj", Buffer.from(far.flat().map((p) => "v " + p.join(" ")).join("\n") + "\n" + far.map((t, i) => `f ${3 * i + 1} ${3 * i + 2} ${3 * i + 3}`).join("\n")))); check("a model far from the middle of its own world", near(cells(stand(mesh), 64, 9, 20).vol, 6, 0.15)); }
    const r = dice(11), files = [["a.stl", good], ["b.stl", F.stlText(F.box(3, 1, 2))], ["c.obj", F.obj(F.ready("ball", 0.03))], ["d.glb", g]], seen = {}; let odd = [], t0 = performance.now(), slow = 0;
    for (let k = 0; k < 400; k++) {
      const [name, from] = files[k % 4], b = Buffer.from(from); for (let q = 0; q < 1 + Math.floor(r() * 12); q++) b[Math.floor(r() * (r() < 0.5 ? Math.min(b.length, 900) : b.length))] = Math.floor(256 * r());
      const t1 = performance.now(), w = await build(name, r() < 0.2 ? b.subarray(0, Math.floor(r() * b.length)) : b); slow = Math.max(slow, performance.now() - t1); seen[w] = (seen[w] || 0) + 1; if (w.startsWith("??")) odd.push(name + " " + w);
    }
    check("four hundred damaged files: each is read or refused with a reason, none hangs", !odd.length && slow < 4000, odd.length ? odd.slice(0, 4) : `${JSON.stringify(seen)}, the slowest ${slow.toFixed(0)} ms, together ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  },

  look() {
    // ---- size and stance
    for (const [name, list, floor] of [["a wing", F.box(1, 0.12, 5), false], ["a tower", F.box(1, 6, 1), true], ["a car", F.box(4.5, 1.4, 1.8), true], ["a plane as wide as long", F.box(4, 1.1, 4), false], ["a needle", F.box(9, 0.1, 0.1), false]]) {
      const mesh = M.build(soup(list)), st = M.stance(mesh), f = M.fit(mesh, st.turn), at = [[0, 0], [0, 90], [0, 45]].map(([a, b]) => cells(stand(mesh, f.most, st.floor, st.turn), 48, a, b)), good = cells(stand(mesh, st.len, st.floor, st.turn), 96);
      check(name + ": it fits into the tunnel at every turn, and by itself it shuts no more than a tenth of it", at.every(({ box }) => box.x0 > 2 && box.x1 < 90 && box.y1 < 46 && box.z0 > 0 && box.z1 < 47) && st.floor === floor && good.area < 0.1 && st.len <= f.most + 1e-9, { st, area: good.area, box: at.map((a) => a.box) });
    }
    { const mesh = M.build(soup(F.box(3, 1, 2))), a = M.stance(mesh); let m = a.turn; for (let i = 0; i < 4; i++) m = M.quarter(1, m); const det = (t) => t[0] * (t[4] * t[8] - t[5] * t[7]) - t[1] * (t[3] * t[8] - t[5] * t[6]) + t[2] * (t[3] * t[7] - t[4] * t[6]); check("four quarter turns lead back, and no turn makes a mirror image", m.join() === a.turn.join() && [0, 1, 2].every((x) => det(M.quarter(x, a.turn)) === 1)); }
    { const mesh = M.build(soup(F.box(3, 1, 2))), at = [0, 1, 2].map((a) => stand(mesh, 0.6, false, M.quarter(a, I)).raw.map((v) => +v.toFixed(3)).join()); check("a turn seen from the front, from above and from the side", at.join(" ") === "3,2,1 2,1,3 1,3,2", at); }
    // ---- the picture
    const ball = F.ball(32), p = stand(M.build(soup(ball))), { data, index, count } = p.picture; let in_ = 0, off = 0;
    for (let i = 0; i < count; i++) { const v = data.subarray(9 * i, 9 * i + 6), l = Math.hypot(v[0], v[1], v[2]); if (!near(Math.hypot(v[3], v[4], v[5]), 0.5, 1e-4)) off++; if ((v[0] * v[3] + v[1] * v[4] + v[2] * v[5]) / l / 0.5 < 0.99) in_++; }
    check("a ball looks round: its normals point outwards, and its points are shared", !off && !in_ && count === 2 + 31 * 64 && index.length === 3 * ball.length, { off, in_, count });
    { const b = stand(M.build(soup(F.box(3, 1, 2)))).picture; check("a box keeps its edges", b.count === 24 && Array.from({ length: 24 }, (v, i) => [3, 4, 5].filter((a) => Math.abs(b.data[9 * i + a]) > 0.499).length).every((n) => n === 1), b.count); }
    { const red = F.box(3, 1, 2), tint = Uint8Array.from({ length: 9 * red.length }, (v, i) => (i < 54 ? [250, 10, 20] : [20, 40, 240])[i % 3]), q = stand(M.build({ ...soup(red), tint })), c = new Set(Array.from({ length: q.picture.count }, (v, i) => [6, 7, 8].map((a) => Math.round(255 * q.picture.data[9 * i + a])).join("/"))); check("the colours of the file are in the picture and in the small one", [...c].sort().join(" ") === "20/40/240 250/10/20" && q.thumb.data.some((v) => v > 200)); }
    check("the small picture shows the ball in the middle", p.thumb.data[4 * (60 + 120 * 36) + 3] === 255 && !p.thumb.data[3] && !p.thumb.data[4 * (119 + 120 * 36) + 3]);
    { const s = M.shape(stand(M.build(soup(F.box(3, 1, 2))), 0.6, true)), c = T.compile(s, true); check("on the road it stands on the road, in the air it hangs in the middle", near(c.dist(0, -0.004, 0), 0.004, 0.002) && c.dist(0, 0.01, 0) < 0 && c.dist(0, 0.19, 0) < 0 && c.dist(0, 0.21, 0) > 0 && T.portrait(s).count === 24 && T.pose(s, 9, 0).at[1] === null && T.compile(M.shape(p)).dist(0, 0, 0) < 0); }
  },
};

(async () => {
  const t0 = Date.now(), wanted = process.argv.slice(2);
  for (const [name, run] of Object.entries(parts)) if (!wanted.length || wanted.includes(name)) await run();
  console.log((failed ? failed + " FAILED" : "all passed") + ", " + ((Date.now() - t0) / 1000).toFixed(0) + " s");
  process.exit(failed ? 1 : 0);
})();
