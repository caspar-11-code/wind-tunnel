/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* Makes 3D files for the tests: bodies whose volume is known, the ready-made shapes of the tunnel, and writers for STL (both
   kinds), OBJ and GLB. Used by verify-model.js and verify-ui.js.
   Run: node tools/model-files.js car out.stl      writes one of the ready-made shapes to a file, to try things by hand */
"use strict";
const T = require("../sim3d.js");

// Triangles as [[x, y, z], [x, y, z], [x, y, z]], seen from outside against the clock.
function ball(n, r = 1, at = [0, 0, 0]) {
  const out = [], p = (i, j) => { const a = Math.PI * i / n, b = Math.PI * (j % (2 * n)) / n; return [at[0] + r * Math.sin(a) * Math.cos(b), at[1] + r * Math.cos(a), at[2] + r * Math.sin(a) * Math.sin(b)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < 2 * n; j++) { const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1); if (i < n - 1) out.push([a, c, b]); if (i > 0) out.push([a, d, c]); }
  return out;
}
function box(a, b, c, at = [0, 0, 0]) {
  const v = Array.from({ length: 8 }, (x, i) => [(i & 1 ? a : -a) / 2 + at[0], (i & 2 ? b : -b) / 2 + at[1], (i & 4 ? c : -c) / 2 + at[2]]);
  return [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]].flatMap(([p, q, r, s]) => [[v[p], v[q], v[r]], [v[p], v[r], v[s]]]);
}
const volume = (list) => list.reduce((s, [A, B, D]) => s + (A[0] * (B[1] * D[2] - B[2] * D[1]) + A[1] * (B[2] * D[0] - B[0] * D[2]) + A[2] * (B[0] * D[1] - B[1] * D[0])) / 6, 0);
// a ready-made shape as a mesh: { pos, tri, tint }, colours from 0 to 255 at every point
function ready(name, h = 0.0095) {
  const s = T.SHAPES[name], m = T.portrait(s.flock ? { ...s, flock: undefined, parts: s.parts.filter((p) => !p.bird) } : s, h, 0), n = m.count, pos = new Float32Array(3 * n), tint = new Uint8Array(3 * n);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { pos[3 * i + a] = m.data[9 * i + a]; tint[3 * i + a] = Math.round(255 * Math.min(1, m.data[9 * i + 6 + a])); }
  return { pos, tri: m.index, tint };
}
const listOf = ({ pos, tri }) => { const out = []; for (let t = 0; t < tri.length; t += 3) out.push([0, 1, 2].map((j) => [0, 1, 2].map((a) => pos[3 * tri[t + j] + a]))); return out; };
// the same points under other axes: out[a] = s * in[from]
const axes = (list, way) => list.map((t) => t.map((p) => way.map(([from, s]) => s * p[from])));

function stl(list, head = "wind tunnel test") {
  const b = Buffer.alloc(84 + 50 * list.length); b.write(head, 0, 80, "latin1"); b.writeUInt32LE(list.length, 80);
  list.forEach((t, i) => t.forEach((p, k) => p.forEach((v, a) => b.writeFloatLE(v, 84 + 50 * i + 12 + 12 * k + 4 * a))));
  return b;
}
const stlText = (list, eol = "\n") => Buffer.from(["solid test", ...list.flatMap((t) => ["  facet normal 0 0 0", "    outer loop", ...t.map((p) => "      vertex " + p.map((v) => v.toExponential(8)).join("   ")), "    endloop", "  endfacet"]), "endsolid test", ""].join(eol));
const obj = ({ pos, tri, tint }) => {
  const out = ["# a test"]; for (let i = 0; i < pos.length; i += 3) out.push("v " + [...pos.subarray(i, i + 3), ...(tint ? [...tint.subarray(i, i + 3)].map((c) => c / 255) : [])].map((v) => +v.toFixed(6)).join(" "));
  for (let t = 0; t < tri.length; t += 3) out.push("f " + [0, 1, 2].map((j) => tri[t + j] + 1 + "//" + (t / 3 + 1)).join(" "));
  return Buffer.from(out.join("\n") + "\n");
};
// A GLB from its JSON part and a list of typed arrays, one bufferView for each.
function glb(json, arrays, more = {}) {
  let at = 0; const pieces = [], views = arrays.map((a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), v = { buffer: 0, byteOffset: at, byteLength: b.length, ...(a.stride ? { byteStride: a.stride } : {}) }; const pad = (4 - b.length % 4) % 4; pieces.push(b, Buffer.alloc(pad)); at += b.length + pad; return v; });
  const bin = Buffer.concat(pieces); let text = JSON.stringify({ asset: { version: "2.0" }, buffers: [{ byteLength: bin.length }], bufferViews: views, ...json, ...more }); while (Buffer.byteLength(text) % 4) text += " ";
  const head = Buffer.alloc(12), one = Buffer.alloc(8), two = Buffer.alloc(8), t = Buffer.from(text);
  head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + t.length + bin.length, 8); one.writeUInt32LE(t.length, 0); one.writeUInt32LE(0x4E4F534A, 4); two.writeUInt32LE(bin.length, 0); two.writeUInt32LE(0x004E4942, 4);
  return Buffer.concat([head, one, t, two, bin]);
}
const meshGlb = ({ pos, tri, tint }, node = {}) => {
  const lin = tint && Float32Array.from(tint, (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return glb({ scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, ...node }], meshes: [{ primitives: [{ attributes: { POSITION: 0, ...(lin ? { COLOR_0: 2 } : {}) }, indices: 1 }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: "VEC3" }, { bufferView: 1, componentType: 5125, count: tri.length, type: "SCALAR" }, ...(lin ? [{ bufferView: 2, componentType: 5126, count: lin.length / 3, type: "VEC3" }] : [])] }, [pos, tri, ...(lin ? [lin] : [])]);
};

module.exports = { ball, box, volume, ready, listOf, axes, stl, stlText, obj, glb, meshGlb };
if (require.main === module) {
  const [name, file] = process.argv.slice(2), m = ready(name || "car"), end = /\.(\w+)$/.exec(file || "")?.[1];
  const bytes = end === "stl" ? stl(axes(listOf(m), [[2, 1], [0, 1], [1, 1]])) : end === "obj" ? obj(m) : end === "glb" ? meshGlb(m, { rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] }) : null;
  if (!bytes) { console.log("node tools/model-files.js car out.stl | out.obj | out.glb"); process.exit(1); }
  require("fs").writeFileSync(file, bytes); console.log(file, bytes.length, "bytes,", m.tri.length / 3, "triangles");
}
