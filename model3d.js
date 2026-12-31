/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* ============================================================
   Wind Tunnel 3D: models from files (STL, OBJ, GLB). No page code
   here: load3d.js has the buttons, this file has the sums. It runs
   in a worker (its own, started by load3d.js), on the page when
   there are no workers, and in Node for the tests.

   read()     a file -> triangles
   build()    triangles -> one clean mesh of a bearable size
   fit()      how large it may be in the tunnel
   prepare()  the mesh, turned and sized -> its picture, and a field
              that says for every point whether it is inside
   shape()    all that -> a shape for sim3d.js, like a ready-made one

   Files come with holes, faces turned inside out, bodies stuck into
   each other and sheets without thickness. So "inside" is a vote:
   from every point six rays go out, along the axes, and count what
   they pass. A hole costs one or two votes, not the shape. What is
   thinner than a cell of the tunnel would fall between the cells,
   so it is made one cell thick, on every grid separately.
   ============================================================ */
"use strict";

(function (root) {
  const LIMITS = { bytes: 200e6, tris: 3e6, show: 400000 };   // a larger file is refused; more triangles than `show` are melted together
  const CELL = 1 / 256, FAR = 2, PAD = 6;                     // the lattice of the field; it knows distances up to FAR of its cells; empty cells around the shape
  const GRIDS = [48, 64, 96, 128], THIN = 0.6;                // a thin wall gets this much on both sides of its middle, in cells of the tunnel
  const ROOM = [0.84, 0.7, 0.8], ROUND = 0.95;                // the largest box, and its diagonal seen from above: any turn to the wind must fit
  const UNITS = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254 };
  const GREY = [168, 182, 200];
  const fail = (why, more) => Object.assign(new Error(why), { why }, more);
  const words = (bytes, from = 0, to = bytes.length) => new TextDecoder().decode(bytes.subarray(from, to));

  /* ---------------- reading ---------------- */
  // What a file is, by its name and its first bytes. "other": a 3D file that is not read here.
  function kind(name, bytes) {
    const end = (/\.([a-z0-9]+)$/i.exec(name) || ["", ""])[1].toLowerCase();
    if (bytes && bytes.length > 11 && words(bytes, 0, 4) === "glTF") return "glb";
    if (["stl", "obj", "glb", "mtl"].includes(end)) return end;
    return ["step", "stp", "iges", "igs", "fbx", "3mf", "gltf", "blend", "dae", "ply", "3ds", "max", "skp", "usdz", "usd", "sldprt", "sldasm", "f3d", "ipt", "iam", "catpart", "dwg", "dxf", "c4d", "ma", "mb", "off", "amf", "wrl", "x3d", "x_t", "sat", "zip", "rar", "7z"].includes(end) ? "other" : "";
  }

  // Numbers and words of a text file, straight from its bytes: a string of a hundred megabytes would be too much for a phone.
  function scanner(b) {
    let i = 0;
    const blank = (c) => c === 32 || c === 9 || c === 13;
    return {
      get at() { return i; }, set at(v) { i = v; }, get end() { return i >= b.length; },
      // to the next word in this line; false at its end. A backslash at the end of a line joins the next one to it.
      word() {
        for (;;) {
          while (i < b.length && blank(b[i])) i++;
          if (b[i] === 92 && (b[i + 1] === 10 || (b[i + 1] === 13 && b[i + 2] === 10))) { i += b[i + 1] === 10 ? 2 : 3; continue; }
          return i < b.length && b[i] !== 10;
        }
      },
      line() { while (i < b.length && b[i] !== 10) i++; i++; },
      skip() { while (i < b.length && !blank(b[i]) && b[i] !== 10) i++; },
      is(w) { for (let k = 0; k < w.length; k++) if ((b[i + k] | 32) !== w.charCodeAt(k)) return false; const c = b[i + w.length]; if (c === undefined || c === 10 || blank(c)) { i += w.length; return true; } return false; },
      text() { const from = i; this.line(); return words(b, from, i - 1).trim(); },
      int() { let s = 1, v = 0, any = false; if (b[i] === 45) { s = -1; i++; } else if (b[i] === 43) i++; while (b[i] >= 48 && b[i] <= 57) { v = 10 * v + b[i++] - 48; any = true; } return any ? s * v : NaN; },
      number() {
        const from = i; let s = 1, v = 0, digits = 0, e = 0;
        if (b[i] === 45) { s = -1; i++; } else if (b[i] === 43) i++;
        while (b[i] >= 48 && b[i] <= 57) { if (digits < 17) { v = 10 * v + b[i] - 48; digits++; } else e++; i++; }
        if (b[i] === 46) { i++; while (b[i] >= 48 && b[i] <= 57) { if (digits < 17) { v = 10 * v + b[i] - 48; digits++; e--; } i++; } }
        if (!digits) { i = from; this.skip(); return NaN; }
        if ((b[i] | 32) === 101) { i++; e += this.int(); }
        return s * (e < 0 ? v / 10 ** -e : v * 10 ** e);
      },
    };
  }

  function stl(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.length), n = b.length >= 84 ? v.getUint32(80, true) : 0, exact = b.length >= 84 && b.length === 84 + 50 * n;
    const text = !exact && /^\s*solid\b[^]*?(facet|endsolid)/i.test(words(b, 0, Math.min(b.length, 4000)));
    if (!text) {
      if (b.length < 84 || 84 + 50 * n > b.length) throw fail("broken");
      if (n > LIMITS.tris) throw fail("many", { n });
      const pos = new Float32Array(9 * n);
      for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) pos[9 * i + k] = v.getFloat32(84 + 50 * i + 12 + 4 * k, true);
      return { kind: "stl", pos, tri: null };
    }
    let pos = new Float32Array(9 << 12), top = 0, whole = 0;
    const s = scanner(b);
    while (!s.end) {
      const any = s.word();
      if (any && s.is("endloop")) whole = top;                 // the last triangle of a file that was cut off does not count
      else if (any && s.is("vertex")) {
        if (top + 3 > pos.length) { if (top > 9 * LIMITS.tris) throw fail("many", { n: top / 9 }); const more = new Float32Array(2 * pos.length); more.set(pos); pos = more; }
        for (let k = 0; k < 3; k++) { s.word(); pos[top++] = s.number(); }
      }
      s.line();
    }
    return { kind: "stl", pos: pos.subarray(0, whole - whole % 9), tri: null };
  }

  // Cuts a polygon into triangles, ear by ear, so that one with a notch does not get a skin across the notch.
  function ears(pos, face, out) {
    if (face.length === 3) { out(face[0], face[1], face[2]); return; }
    const P = (i) => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]], n = [0, 0, 0];
    face.forEach((i, k) => { const a = P(i), b = P(face[(k + 1) % face.length]); for (let c = 0; c < 3; c++) n[c] += (a[(c + 1) % 3] - b[(c + 1) % 3]) * (a[(c + 2) % 3] + b[(c + 2) % 3]); });       // Newell
    const flat = [0, 1, 2].reduce((m, c) => (Math.abs(n[c]) > Math.abs(n[m]) ? c : m), 0), s = Math.sign(n[flat]) || 1, u = (flat + 1) % 3, w = (flat + 2) % 3;
    const area = (a, b, c) => s * ((pos[3 * b + u] - pos[3 * a + u]) * (pos[3 * c + w] - pos[3 * a + w]) - (pos[3 * b + w] - pos[3 * a + w]) * (pos[3 * c + u] - pos[3 * a + u]));
    const left = face.length > 64 ? [] : face.slice();          // a very long one is as good as always round, and this takes the cube of its length
    if (!left.length) { for (let k = 2; k < face.length; k++) out(face[0], face[k - 1], face[k]); return; }
    while (left.length > 3) {
      let cut = -1;
      for (let k = 0; k < left.length && cut < 0; k++) {
        const a = left[(k + left.length - 1) % left.length], b = left[k], c = left[(k + 1) % left.length];
        if (area(a, b, c) > 0 && !left.some((q) => q !== a && q !== b && q !== c && area(a, b, q) >= 0 && area(b, c, q) >= 0 && area(c, a, q) >= 0)) cut = k;
      }
      if (cut < 0) cut = 1;                                     // crossed over itself: any cut is as good
      out(left[(cut + left.length - 1) % left.length], left[cut], left[(cut + 1) % left.length]); left.splice(cut, 1);
    }
    out(left[0], left[1], left[2]);
  }

  // The colours of the materials: a text file of its own that belongs to an OBJ.
  function mtl(b, into = new Map()) {
    const s = scanner(b); let now = null;
    while (!s.end) {
      if (s.word()) {
        if (s.is("newmtl")) { s.word(); now = s.text(); into.set(now, GREY); continue; }
        if (now !== null && s.is("kd")) { const c = [0, 0, 0].map(() => { s.word(); return s.number(); }); if (c.every((v) => v >= 0)) into.set(now, c.map((v) => Math.min(255, Math.round(255 * v)))); }
      }
      s.line();
    }
    return into;
  }

  function obj(b, paints) {
    let pos = new Float32Array(3 << 12), top = 0, tri = new Uint32Array(3 << 12), end = 0, own = null, mat = -1;
    const s = scanner(b), names = [], who = [], face = [], grow = (a) => { const more = new a.constructor(2 * a.length); more.set(a); return more; };
    const put = (x, y, z) => { if (end + 3 > tri.length) { if (end > 3 * LIMITS.tris) throw fail("many", { n: end / 3 }); tri = grow(tri); } tri[end++] = x; tri[end++] = y; tri[end++] = z; };
    while (!s.end) {
      if (s.word()) {
        if (s.is("v")) {
          if (top + 3 > pos.length) { pos = grow(pos); if (own) own = grow(own); }
          for (let k = 0; k < 3; k++) { s.word(); pos[top + k] = s.number(); }
          const c = []; while (c.length < 4 && s.word()) c.push(s.number());
          if (c.length === 3 && c.every((v) => v >= 0)) { if (!own) own = new Float32Array(pos.length).fill(-1); const k = c.some((v) => v > 1) ? 1 : 255; own.set(c.map((v) => v * k), top); }        // the colour of a point, as scanners write it
          top += 3;
        } else if (s.is("f")) {
          face.length = 0;
          while (s.word()) { const i = s.int(); s.skip(); const at = i < 0 ? top / 3 + i : i - 1; if (at >= 0 && at < top / 3) face.push(at); }
          const from = end; if (face.length > 2) ears(pos, face, put);
          if (end > from && (!who.length || who[who.length - 1].mat !== mat)) who.push({ from: from / 3, mat });
        } else if (s.is("usemtl")) { s.word(); const name = s.text(); mat = names.indexOf(name); if (mat < 0) mat = names.push(name) - 1; continue; }
      }
      s.line();
    }
    tri = tri.subarray(0, end); pos = pos.subarray(0, top);
    let tint = null;
    if (own) { tint = new Uint8Array(3 * end); for (let i = 0; i < end; i++) for (let k = 0; k < 3; k++) { const c = own[3 * tri[i] + k]; tint[3 * i + k] = c < 0 ? GREY[k] : c; } }
    else if (paints && paints.size) { tint = new Uint8Array(3 * end); who.forEach(({ from, mat: m }, w) => { const c = (m >= 0 && paints.get(names[m])) || GREY, to = w + 1 < who.length ? who[w + 1].from : end / 3; for (let i = 9 * from; i < 9 * to; i++) tint[i] = c[i % 3]; }); }
    return { kind: "obj", pos, tri, tint };
  }

  /* ---------------- GLB (glTF 2.0) ---------------- */
  const times = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[4 * c + r] = a[r] * b[4 * c] + a[4 + r] * b[4 * c + 1] + a[8 + r] * b[4 * c + 2] + a[12 + r] * b[4 * c + 3]; return o; };       // matrices column by column, as in the file
  const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  function placeOf({ matrix, translation: t = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: s = [1, 1, 1] }) {
    if (matrix) return matrix;
    return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
      2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
  }
  const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), toScreen = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055);

  // `decode`: bytes of a picture -> { w, h, data } (four bytes for a point); without it the pictures on a model are left out.
  async function glb(b, decode) {
    const v = new DataView(b.buffer, b.byteOffset, b.length);
    if (b.length < 20 || v.getUint32(0, true) !== 0x46546C67 || v.getUint32(4, true) !== 2) throw fail("broken");
    let o = null, bin = null;
    for (let at = 12; at + 8 <= b.length;) {
      const len = v.getUint32(at, true), type = v.getUint32(at + 4, true), from = at + 8;
      if (from + len > b.length) throw fail("broken");
      if (type === 0x4E4F534A && !o) o = JSON.parse(words(b, from, from + len)); else if (type === 0x004E4942 && !bin) bin = b.subarray(from, from + len);
      at = from + len;
    }
    if (!o) throw fail("broken");
    const need = o.extensionsRequired || [];
    if (need.some((x) => /draco|meshopt/i.test(x))) throw fail("packed");
    const ways = { 5120: [1, "getInt8", 127], 5121: [1, "getUint8", 255], 5122: [2, "getInt16", 32767], 5123: [2, "getUint16", 65535], 5125: [4, "getUint32", 4294967295], 5126: [4, "getFloat32", 1] }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
    const bytesOf = (i) => {                                    // a piece of the file
      const w = o.bufferViews[i], buf = o.buffers[w.buffer];
      if (buf.uri === undefined && w.buffer === 0 && bin) return [bin, w.byteOffset || 0, w.byteLength, w.byteStride || 0];
      const m = /^data:[^,]*;base64,/.exec(buf.uri || ""); if (!m) throw fail("apart");
      return [Uint8Array.from(atob(buf.uri.slice(m[0].length)), (c) => c.charCodeAt(0)), w.byteOffset || 0, w.byteLength, w.byteStride || 0];
    };
    const read = (view, off, type, size, count, norm, out) => {
      const [bytes, start, , stride] = bytesOf(view), [wide, get, top] = ways[type], step = stride || wide * size, d = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
      if (count && start + off + step * (count - 1) + wide * size > bytes.length) throw fail("broken");
      for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) { const x = d[get](start + off + i * step + k * wide, true); out[size * i + k] = norm ? Math.max(-1, x / top) : x; }
      return out;
    };
    const table = (i) => {
      const a = o.accessors[i], size = WIDE[a.type], norm = a.normalized && a.componentType !== 5126, room = a.count * size;
      if (!size || !ways[a.componentType] || !(room >= 0) || room > 9 * LIMITS.tris * 4) throw fail("broken");
      const out = a.componentType === 5125 ? new Float64Array(room) : new Float32Array(room);
      if (a.bufferView !== undefined) read(a.bufferView, a.byteOffset || 0, a.componentType, size, a.count, norm, out);
      if (a.sparse) {
        const { count, indices: x, values: y } = a.sparse, at = read(x.bufferView, x.byteOffset || 0, x.componentType, 1, count, false, new Float64Array(count)), put = read(y.bufferView, y.byteOffset || 0, a.componentType, size, count, norm, new Float32Array(count * size));
        for (let k = 0; k < count; k++) for (let c = 0; c < size; c++) out[size * at[k] + c] = put[size * k + c];
      }
      return { size, count: a.count, out };
    };
    // the materials: a colour, and maybe a picture that is looked up at every corner
    const pictures = new Map(), paints = [];
    for (const m of o.materials || []) {
      const p = m.pbrMetallicRoughness || {}, old = (m.extensions || {}).KHR_materials_pbrSpecularGlossiness, map = (old && old.diffuseTexture) || p.baseColorTexture;
      const paint = { base: ((old && old.diffuseFactor) || p.baseColorFactor || [1, 1, 1]).slice(0, 3), image: null, set: 0, shift: null }; paints.push(paint);
      if (!map || !decode) continue;
      const tex = (o.textures || [])[map.index] || {}, i = tex.source ?? ((tex.extensions || {}).EXT_texture_webp || {}).source, img = (o.images || [])[i];
      if (!img) continue;
      if (!pictures.has(i)) {
        let made = null;
        try {
          const uri = /^data:([^;,]*);base64,/.exec(img.uri || "");
          if (img.bufferView !== undefined) { const [bytes, at, len] = bytesOf(img.bufferView); made = await decode(bytes.slice(at, at + len), img.mimeType); }
          else if (uri) made = await decode(Uint8Array.from(atob(img.uri.slice(uri[0].length)), (c) => c.charCodeAt(0)), uri[1]);
        } catch { /* a picture that cannot be read: the plain colour stays */ }
        pictures.set(i, made);
      }
      const x = (map.extensions || {}).KHR_texture_transform; paint.image = pictures.get(i); paint.set = (x && x.texCoord) ?? map.texCoord ?? 0; paint.shift = x || null;
    }
    const look = (paint, u, w, c) => {                          // the picture at one place, times the colour
      const { image: g, shift: x } = paint;
      if (!g) return;
      if (x) { const [sx, sy] = x.scale || [1, 1], [ox, oy] = x.offset || [0, 0], r = x.rotation || 0, a = u * sx, e = w * sy; u = Math.cos(r) * a + Math.sin(r) * e + ox; w = -Math.sin(r) * a + Math.cos(r) * e + oy; }
      const at = 4 * (Math.min(g.w - 1, Math.floor((u - Math.floor(u)) * g.w)) + g.w * Math.min(g.h - 1, Math.floor((w - Math.floor(w)) * g.h)));
      for (let k = 0; k < 3; k++) c[k] *= toLinear(g.data[at + k] / 255);
    };
    // where every node is
    const nodes = o.nodes || [], world = [], roots = ((o.scenes || [])[o.scene || 0] || {}).nodes || nodes.map((n, i) => i).filter((i) => !nodes.some((n) => (n.children || []).includes(i))), walk = roots.map((i) => [i, ONE]);
    while (walk.length) { const [i, m] = walk.pop(); if (!nodes[i] || world[i]) continue; world[i] = times(m, placeOf(nodes[i])); for (const c of nodes[i].children || []) walk.push([c, world[i]]); }
    const lists = []; let sum = 0, colours = false;
    nodes.forEach((node, i) => {
      const mesh = world[i] && (o.meshes || [])[node.mesh];
      if (!mesh) return;
      const skin = (o.skins || [])[node.skin], bones = skin && skin.joints.map((j, k) => { const back = skin.inverseBindMatrices === undefined ? ONE : (skin.back = skin.back || table(skin.inverseBindMatrices).out).slice(16 * k, 16 * k + 16); return times(world[j] || ONE, back); });
      for (const p of mesh.primitives) {
        const mode = p.mode ?? 4, a = p.attributes || {};
        if (mode < 4 || a.POSITION === undefined) continue;     // points and lines have no skin
        if (o.accessors[a.POSITION].bufferView === undefined && !o.accessors[a.POSITION].sparse && (p.extensions || {}).KHR_draco_mesh_compression) throw fail("packed");
        const at = table(a.POSITION), n = at.count, pos = at.out;
        const list = p.indices === undefined ? Float64Array.from({ length: n }, (x, k) => k) : table(p.indices).out, count = mode === 4 ? Math.floor(list.length / 3) : Math.max(0, list.length - 2);
        if ((sum += count) > LIMITS.tris) throw fail("many", { n: sum });
        (node.weights || mesh.weights || []).forEach((w, k) => { const t = w && (p.targets || [])[k]; if (t && t.POSITION !== undefined) { const d = table(t.POSITION).out; for (let q = 0; q < pos.length; q++) pos[q] += w * d[q]; } });
        const J = bones && a.JOINTS_0 !== undefined ? table(a.JOINTS_0).out : null, W = J && a.WEIGHTS_0 !== undefined ? table(a.WEIGHTS_0).out : null, m = world[i], put = new Float32Array(3 * n);
        for (let q = 0; q < n; q++) {
          const x = pos[3 * q], y = pos[3 * q + 1], z = pos[3 * q + 2];
          let M = m;
          if (W) { M = new Array(16).fill(0); let all = 0; for (let k = 0; k < 4; k++) { const w = W[4 * q + k], B = bones[J[4 * q + k]]; if (w && B) { all += w; for (let c = 0; c < 16; c++) M[c] += w * B[c]; } } if (all) M = M.map((c) => c / all); else M = m; }
          for (let r = 0; r < 3; r++) put[3 * q + r] = M[r] * x + M[4 + r] * y + M[8 + r] * z + M[12 + r];
        }
        const turned = !W && m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0, tri = new Uint32Array(3 * count);
        for (let q = 0; q < count; q++) {
          const c = mode === 4 ? [3 * q, 3 * q + 1, 3 * q + 2] : mode === 5 ? [q, q + 1 + q % 2, q + 2 - q % 2] : [q + 1, q + 2, 0];
          if (turned) c.reverse();
          for (let k = 0; k < 3; k++) { const j = list[c[k]]; if (!(j < n)) throw fail("broken"); tri[3 * q + k] = j; }
        }
        const paint = paints[p.material] || null, uv = paint && paint.image && a["TEXCOORD_" + paint.set] !== undefined ? table(a["TEXCOORD_" + paint.set]).out : null, col = a.COLOR_0 === undefined ? null : table(a.COLOR_0);
        const seen = new Uint8Array(3 * n);
        for (let q = 0; q < n; q++) { const c = paint ? paint.base.slice() : [1, 1, 1]; if (col) for (let k = 0; k < 3; k++) c[k] *= col.out[col.size * q + k]; if (uv) look(paint, uv[2 * q], uv[2 * q + 1], c); for (let k = 0; k < 3; k++) seen[3 * q + k] = Math.round(toScreen(Math.max(0, c[k]))); }
        colours = colours || !!paint || !!col;
        lists.push({ put, tri, seen });
      }
    });
    const pos = new Float32Array(lists.reduce((s, l) => s + l.put.length, 0)), tri = new Uint32Array(3 * sum), tint = colours ? new Uint8Array(9 * sum) : null;
    let a = 0, c = 0;
    for (const l of lists) { pos.set(l.put, a); for (let q = 0; q < l.tri.length; q++) { tri[c + q] = l.tri[q] + a / 3; if (tint) for (let k = 0; k < 3; k++) tint[3 * (c + q) + k] = l.seen[3 * l.tri[q] + k]; } a += l.put.length; c += l.tri.length; }
    return { kind: "glb", pos, tri, tint };
  }

  // One model out of a file. `beside`: other files chosen together with it, [{ name, bytes }], for the colours of an OBJ.
  async function read(name, bytes, beside = [], decode = null) {
    if (bytes.length > LIMITS.bytes) throw fail("big");
    const what = kind(name, bytes);
    if (what === "other" || !what || what === "mtl") throw fail("other");
    try {
      if (what === "glb") return await glb(bytes, decode);
      if (what === "stl") return stl(bytes);
      const paints = new Map(); for (const f of beside) if (kind(f.name) === "mtl") mtl(f.bytes, paints);
      return obj(bytes, paints);
    } catch (e) { throw e.why ? e : fail(/alloc|memory/i.test(String(e)) ? "memory" : "broken", { of: String(e) }); }
  }

  /* ---------------- one clean mesh ---------------- */
  // Points that share a small box become one. Returns the new number of every point, and the middles of the boxes.
  function weld(pos, tol) {
    const n = pos.length / 3; let size = 1024; while (size < 2 * n) size *= 2;
    const slot = new Int32Array(size).fill(-1), key = new Int32Array(3 * n), to = new Uint32Array(n), sum = new Float64Array(3 * n), many = new Uint32Array(n); let top = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.floor(pos[3 * i] / tol + 0.5), y = Math.floor(pos[3 * i + 1] / tol + 0.5), z = Math.floor(pos[3 * i + 2] / tol + 0.5);       // half a box aside: a tiny plus or minus at zero, where many points lie, must not part them
      let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)); h = (h ^ h >>> 15) & size - 1;
      let k; while ((k = slot[h]) >= 0 && (key[3 * k] !== x || key[3 * k + 1] !== y || key[3 * k + 2] !== z)) h = h + 1 & size - 1;
      if (k < 0) { k = slot[h] = top++; key[3 * k] = x; key[3 * k + 1] = y; key[3 * k + 2] = z; }
      to[i] = k; many[k]++; for (let a = 0; a < 3; a++) sum[3 * k + a] += pos[3 * i + a];
    }
    const out = new Float32Array(3 * top); for (let k = 0; k < top; k++) for (let a = 0; a < 3; a++) out[3 * k + a] = sum[3 * k + a] / many[k];
    return { to, pos: out };
  }
  // Triangles without a surface, and those that are there twice, go. Two sheets back to back are one sheet.
  function tidy(tri, tint) {
    const n = tri.length / 3; let size = 1024; while (size < 2 * n) size *= 2;
    const slot = new Int32Array(size).fill(-1), T = new Uint32Array(tri.length), C = tint ? new Uint8Array(3 * tri.length) : null; let top = 0;
    const sorted = (t, i) => { let a = t[3 * i], b = t[3 * i + 1], c = t[3 * i + 2], s; if (a > b) { s = a; a = b; b = s; } if (b > c) { s = b; b = c; c = s; } if (a > b) { s = a; a = b; b = s; } return [a, b, c]; };
    for (let i = 0; i < n; i++) {
      const [a, b, c] = sorted(tri, i);
      if (a === b || b === c) continue;
      let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791); h = (h ^ h >>> 15) & size - 1;
      let k, twin = false; while ((k = slot[h]) >= 0) { const q = sorted(T, k); if (q[0] === a && q[1] === b && q[2] === c) { twin = true; break; } h = h + 1 & size - 1; }
      if (twin) continue;
      slot[h] = top; for (let j = 0; j < 3; j++) T[3 * top + j] = tri[3 * i + j]; if (C) for (let j = 0; j < 9; j++) C[9 * top + j] = tint[9 * i + j]; top++;
    }
    return { tri: T.slice(0, 3 * top), tint: C && C.slice(0, 9 * top) };
  }
  // Neighbours turned the same way, and every closed body with its outside out. A body with holes stays as most of its faces
  // are, it may be the inner side of something. Returns how many edges have no neighbour.
  function orient(pos, tri) {
    const n = tri.length / 3; let size = 1024; while (size < 6 * n) size *= 2;
    const slot = new Int32Array(size).fill(-1), next = new Int32Array(3 * n).fill(-1), many = new Uint8Array(3 * n), first = new Int32Array(3 * n), ends = (e) => { const t = e - e % 3; return [tri[e], tri[t + (e + 1) % 3]]; };       // edge e: from corner e to the next one
    for (let e = 0; e < 3 * n; e++) {
      const [p, q] = ends(e), a = Math.min(p, q), b = Math.max(p, q); let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663); h = (h ^ h >>> 15) & size - 1;
      let k; while ((k = slot[h]) >= 0) { const [r, s] = ends(k); if (Math.min(r, s) === a && Math.max(r, s) === b) break; h = h + 1 & size - 1; }
      if (k < 0) { slot[h] = k = e; } else { next[e] = next[k]; next[k] = e; }
      first[e] = k; if (many[k] < 9) many[k]++;
    }
    const body = new Int32Array(n).fill(-1), flip = new Uint8Array(n), stack = []; let bodies = 0, open = 0;
    for (let e = 0; e < 3 * n; e++) if (first[e] === e && many[e] === 1) open++;
    for (let s = 0; s < n; s++) {
      if (body[s] >= 0) continue;
      const mine = [s]; body[s] = bodies; stack.push(s); let loose = 0, turned = 0;
      while (stack.length) {
        const t = stack.pop();
        for (let j = 0; j < 3; j++) {
          const e = 3 * t + j, k = first[e];
          if (many[k] === 1) loose++;
          if (many[k] !== 2) continue;
          const o = e === k ? next[k] : k, u = (o - o % 3) / 3;
          if (body[u] >= 0) continue;
          body[u] = bodies; flip[u] = (tri[o] === tri[e] ? 1 : 0) ^ flip[t]; turned += flip[u]; mine.push(u); stack.push(u);       // both run the same way along the edge: one of them is turned
        }
      }
      let vol = 0; const c = [0, 1, 2].map((a) => pos[3 * tri[3 * s] + a]);
      for (const t of mine) { const [A, B, D] = [0, 1, 2].map((j) => [0, 1, 2].map((a) => pos[3 * tri[3 * t + j] + a] - c[a])); vol += (flip[t] ? -1 : 1) * (A[0] * (B[1] * D[2] - B[2] * D[1]) + A[1] * (B[2] * D[0] - B[0] * D[2]) + A[2] * (B[0] * D[1] - B[1] * D[0])) / 6; }
      if (!loose ? vol < 0 : 2 * turned > mine.length) for (const t of mine) flip[t] ^= 1;
      bodies++;
    }
    for (let t = 0; t < n; t++) if (flip[t]) { const x = tri[3 * t + 1]; tri[3 * t + 1] = tri[3 * t + 2]; tri[3 * t + 2] = x; }
    return { open, bodies, flip };
  }
  const boxOf = (pos, m) => { const lo = [1e30, 1e30, 1e30], hi = [-1e30, -1e30, -1e30]; for (let i = 0; i < pos.length; i += 3) for (let a = 0; a < 3; a++) { const v = m ? m[3 * a] * pos[i] + m[3 * a + 1] * pos[i + 1] + m[3 * a + 2] * pos[i + 2] : pos[i + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; } return { lo, hi, size: hi.map((v, a) => v - lo[a]) }; };

  // The mesh that is kept: { v, kind, pos, tri, tint, tris, open, up }. It is small enough for the memory of a browser.
  function build(soup) {
    let { pos, tri, tint = null } = soup;
    if (!tri) { tri = new Uint32Array(pos.length / 3); for (let i = 0; i < tri.length; i++) tri[i] = i; }
    // points that are no numbers, and what hangs on them
    let bad = false; for (let i = 0; i < pos.length && !bad; i++) bad = !(Math.abs(pos[i]) < 1e30);
    if (bad) {
      const keep = []; for (let t = 0; t < tri.length; t += 3) if ([0, 1, 2].every((j) => [0, 1, 2].every((a) => Math.abs(pos[3 * tri[t + j] + a]) < 1e30))) keep.push(t);
      const T = new Uint32Array(3 * keep.length), C = tint && new Uint8Array(9 * keep.length); keep.forEach((t, i) => { T.set(tri.subarray(t, t + 3), 3 * i); if (C) C.set(tint.subarray(3 * t, 3 * t + 9), 9 * i); }); tri = T; tint = C;
      pos = pos.map((x) => (Math.abs(x) < 1e30 ? x : 0));
    }
    if (!tri.length) throw fail("empty");
    // only the points that are used count for the size
    const used = new Uint8Array(pos.length / 3); for (const i of tri) used[i] = 1;
    const at = new Uint32Array(used.length); let top = 0; for (let i = 0; i < used.length; i++) if (used[i]) at[i] = top++;
    const P = new Float64Array(3 * top); for (let i = 0; i < used.length; i++) if (used[i]) for (let a = 0; a < 3; a++) P[3 * at[i] + a] = pos[3 * i + a];
    const { lo, size } = boxOf(P), big = Math.max(...size);
    if (!(big > 0)) throw fail("empty");
    for (let i = 0; i < P.length; i++) P[i] -= lo[i % 3] + size[i % 3] / 2;       // a model far from the middle of its own world keeps its fine detail
    const T = tri.map((i) => at[i]), tris = tri.length / 3;
    let w = weld(P, big / 200000), t = tidy(T.map((i) => w.to[i]), tint), tol = big / 1100;
    while (t.tri.length > 3 * LIMITS.show) { w = weld(P, tol); t = tidy(T.map((i) => w.to[i]), tint); tol *= 1.3; }
    if (!t.tri.length) throw fail("empty");
    const { open, flip } = orient(w.pos, t.tri);
    if (t.tint) flip.forEach((f, i) => { if (f) for (let k = 0; k < 3; k++) { const x = t.tint[9 * i + 3 + k]; t.tint[9 * i + 3 + k] = t.tint[9 * i + 6 + k]; t.tint[9 * i + 6 + k] = x; } });
    return { v: 1, kind: soup.kind, pos: w.pos, tri: t.tri, tint: t.tint, tris, kept: t.tri.length / 3, open: open / (1.5 * t.tri.length / 3) };
  }

  /* ---------------- how it stands in the tunnel ---------------- */
  const mult = (a, b) => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => a[3 * r] * b[c] + a[3 * r + 1] * b[3 + c] + a[3 * r + 2] * b[6 + c]));
  // A quarter turn about an axis of the tunnel: x the way of the wind, y up, z to the side.
  const quarter = (axis, m) => mult([[1, 0, 0, 0, 0, -1, 0, 1, 0], [0, 0, 1, 0, 1, 0, -1, 0, 0], [0, -1, 0, 1, 0, 0, 0, 0, 1]][axis], m);
  // How it is most likely meant: STL files have z up, the others y. The front looks into the wind, which comes from -x. Whatever is
  // much longer the other way goes lengthwise.
  function stance(mesh) {
    let turn = mesh.kind === "stl" ? [0, 1, 0, 0, 0, 1, 1, 0, 0] : [0, 0, -1, 0, 1, 0, 1, 0, 0];
    let s = boxOf(mesh.pos, turn).size;
    if (s[2] > 1.15 * s[0]) { turn = quarter(1, turn); s = [s[2], s[1], s[0]]; }
    const flat = s[1] < 0.18 * Math.max(s[0], s[2]) || (s[2] > 0.7 * s[0] && s[1] < 0.45 * s[0]);       // a wing or an aeroplane belongs in the air, everything else stands on the road
    return { turn, floor: !flat, len: fit(mesh, turn).good };
  }
  // The longest side: at most, and so that the shape shuts at most a twelfth of the tunnel.
  function fit(mesh, turn) {
    const { lo, size } = boxOf(mesh.pos, turn), big = Math.max(...size), k = Math.min(...ROOM.map((v, a) => v / size[a]), ROUND / Math.hypot(size[0], size[2])), N = 160, seen = new Uint8Array(N * N), u = big / N;
    const at = (i, a) => (turn[3 * a] * mesh.pos[3 * i] + turn[3 * a + 1] * mesh.pos[3 * i + 1] + turn[3 * a + 2] * mesh.pos[3 * i + 2] - lo[a]) / u;
    for (let t = 0; t < mesh.tri.length; t += 3) {              // its shadow, seen by the wind
      const [A, B, C] = [0, 1, 2].map((j) => [at(mesh.tri[t + j], 2), at(mesh.tri[t + j], 1)]);
      const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(N - 1, Math.floor(Math.max(A[0], B[0], C[0]))), y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(N - 1, Math.floor(Math.max(A[1], B[1], C[1])));
      const e = (P, Q, x, y) => (Q[0] - P[0]) * (y - P[1]) - (Q[1] - P[1]) * (x - P[0]), s = Math.sign(e(A, B, C[0], C[1]));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!seen[x + N * y] && (x1 - x0 < 2 && y1 - y0 < 2 || (s * e(A, B, x + 0.5, y + 0.5) >= 0 && s * e(B, C, x + 0.5, y + 0.5) >= 0 && s * e(C, A, x + 0.5, y + 0.5) >= 0))) seen[x + N * y] = 1;
    }
    const shut = seen.reduce((s, v) => s + v, 0) / (N * N), most = k * big;
    return { most, good: Math.min(most, Math.sqrt(1 / 12 / Math.max(shut, 1e-6))), size };
  }

  /* ---------------- the field ---------------- */
  // The square of the distance from a point to a triangle (Ericson, Real-Time Collision Detection, 5.1.5).
  function away(px, py, pz, A, B, C) {
    const abx = B[0] - A[0], aby = B[1] - A[1], abz = B[2] - A[2], acx = C[0] - A[0], acy = C[1] - A[1], acz = C[2] - A[2], apx = px - A[0], apy = py - A[1], apz = pz - A[2];
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    let v = 0, w = 0;
    if (d1 > 0 || d2 > 0) {
      const bpx = px - B[0], bpy = py - B[1], bpz = pz - B[2], d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
      if (d3 >= 0 && d4 <= d3) v = 1;
      else {
        const cpx = px - C[0], cpy = py - C[1], cpz = pz - C[2], d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz, vc = d1 * d4 - d3 * d2;
        if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3);
        else if (d6 >= 0 && d5 <= d6) w = 1;
        else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6);
          else { const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6); v = 1 - w; } else { const s = 1 / (va + vb + vc); v = vb * s; w = vc * s; } }
        }
      }
    }
    const x = apx - v * abx - w * acx, y = apy - v * aby - w * acy, z = apz - v * abz - w * acz;
    return x * x + y * y + z * z;
  }

  // The mesh as it stands: { turn, len, floor } -> the picture and the field. `len` is its longest side, in heights of the tunnel.
  function prepare(mesh, { turn, len, floor }) {
    const n = mesh.pos.length / 3, { lo: low, size: raw } = boxOf(mesh.pos, turn), k = len / Math.max(...raw), size = raw.map((v) => v * k), P = new Float64Array(3 * n), T = mesh.tri;
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) P[3 * i + a] = (turn[3 * a] * mesh.pos[3 * i] + turn[3 * a + 1] * mesh.pos[3 * i + 1] + turn[3 * a + 2] * mesh.pos[3 * i + 2] - low[a] - (a === 1 && floor ? 0 : raw[a] / 2)) * k;
    // the lattice lies evenly about the middle, so that an even shape stays even
    const dim = size.map((v) => 2 * (Math.ceil(v / 2 / CELL) + PAD)), from = dim.map((c, a) => (a === 1 && floor ? size[1] / 2 : 0) - (c - 1) / 2 * CELL), [nx, ny, nz] = dim, N = nx * ny * nz;
    const G = Array.from(P, (v, i) => (v - from[i % 3]) / CELL), far2 = FAR * FAR, near = new Float32Array(N).fill(far2);       // from here on everything is measured in cells of the lattice
    const corner = (i) => [G[3 * i], G[3 * i + 1], G[3 * i + 2]], half = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], side = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
    const stamp = (A, B, C) => {
      const ab = side(A, B), bc = side(B, C), ca = side(C, A), m = Math.max(ab, bc, ca);
      if (m > 196) {                                            // a large one is halved, or the box around it would be mostly empty
        if (m === ab) { const h = half(A, B); stamp(A, h, C); stamp(h, B, C); } else if (m === bc) { const h = half(B, C); stamp(A, B, h); stamp(A, h, C); } else { const h = half(C, A); stamp(A, B, h); stamp(h, B, C); }
        return;
      }
      const lo = [0, 1, 2].map((a) => Math.max(0, Math.ceil(Math.min(A[a], B[a], C[a]) - 1))), hi = [0, 1, 2].map((a) => Math.min(dim[a] - 1, Math.floor(Math.max(A[a], B[a], C[a]) + 1)));
      for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0], i = x + nx * (y + ny * z); x <= hi[0]; x++, i++) { const d = away(x, y, z, A, B, C); if (d < near[i]) near[i] = d; }
    };
    for (let t = 0; t < T.length; t += 3) stamp(corner(T[t]), corner(T[t + 1]), corner(T[t + 2]));

    // the vote: along each axis, how often does a ray from here to either end go in or out?
    const votes = new Uint8Array(N), pass = new Int16Array(N), step = [1, nx, nx * ny];
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, w = (a + 2) % 3, along = step[a];
      pass.fill(0);
      for (let t = 0; t < T.length; t += 3) {
        const A = corner(T[t]), B = corner(T[t + 1]), C = corner(T[t + 2]), area = (B[u] - A[u]) * (C[w] - A[w]) - (B[w] - A[w]) * (C[u] - A[u]);
        if (!area) continue;
        const s = area > 0 ? 1 : -1, u0 = Math.max(0, Math.ceil(Math.min(A[u], B[u], C[u]))), u1 = Math.min(dim[u] - 1, Math.floor(Math.max(A[u], B[u], C[u]))), w0 = Math.max(0, Math.ceil(Math.min(A[w], B[w], C[w]))), w1 = Math.min(dim[w] - 1, Math.floor(Math.max(A[w], B[w], C[w])));
        // a point exactly on an edge belongs to one of the two triangles only
        const e = (F, H, x, y) => { const du = s * (H[u] - F[u]), dw = s * (H[w] - F[w]), v = du * (y - F[w]) - dw * (x - F[u]); return v > 0 || (v === 0 && (dw > 0 || (dw === 0 && du < 0))) ? v + 1e-300 : 0; };
        for (let y = w0; y <= w1; y++) for (let x = u0; x <= u1; x++) {
          const p = e(B, C, x, y), q = p && e(C, A, x, y), r = q && e(A, B, x, y);
          if (!r) continue;
          const at = Math.min(dim[a], Math.max(0, Math.ceil((p * A[a] + q * B[a] + r * C[a]) / (p + q + r))));       // the first point behind it
          if (at < dim[a]) pass[at * along + x * step[u] + y * step[w]] -= s;       // a face that looks against the ray lets it in
        }
      }
      // the sums, column by column, but in the order of the memory
      const cu = a === 0 ? 0 : 1, cv = a === 0 ? 1 : a === 1 ? 0 : nx, cw = a === 0 ? ny : a === 1 ? nx : 0, wide = N / dim[a], all = new Int16Array(wide), sum = new Int16Array(wide);
      for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0, c = y * cv + z * cw; x < nx; x++, i++, c += cu) all[c] += pass[i];
      for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0, c = y * cv + z * cw; x < nx; x++, i++, c += cu) { const v = sum[c] += pass[i]; votes[i] += (v !== 0 ? 1 : 0) + (v !== all[c] ? 1 : 0); }
    }
    const field = new Float32Array(N); for (let i = 0; i < N; i++) field[i] = (votes[i] >= 4 ? -1 : 1) * Math.sqrt(near[i]);
    const at = (x, y, z) => between(field, dim, x, y, z);

    // What is thinner than a cell of the tunnel: from the skin straight inwards, until it is outside again. What is found is
    // a small disc in the middle of the wall, and discs next to each other make a wall without gaps.
    // A triangle is looked at in even steps along its two shorter sides. CAD programs also make long slivers with an angle close to
    // 180 degrees, there that would be a thousand looks at next to nothing, so those are looked at in rows along the longest side.
    const DISC = 0.85, STEP = 1.2, walls = [], reach = GRIDS.map((g) => THIN / g / CELL), most = 2 * reach[0], within = (x, y, z) => votes[Math.round(x) + nx * (Math.round(y) + ny * Math.round(z))] >= 4; let skin = 0;
    for (let t = 0; t < T.length; t += 3) {
      let A = corner(T[t]), B = corner(T[t + 1]), C = corner(T[t + 2]);
      const ab = side(A, B), bc = side(B, C), ca = side(C, A); if (ca > ab && ca >= bc) [A, B, C] = [B, C, A]; else if (ab > bc) [A, B, C] = [C, A, B];       // the longest side lies across from A
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2]; let mx = uy * wz - uz * wy, my = uz * wx - ux * wz, mz = ux * wy - uy * wx; const l = Math.sqrt(mx * mx + my * my + mz * mz);
      if (!l) continue;
      mx /= -l; my /= -l; mz /= -l;                             // inwards
      const first = walls.length; let looks = 0;
      const look = (f, v) => {                                  // the point A + f AB + v AC
        looks++;
        const x = A[0] + f * ux + v * wx, y = A[1] + f * uy + v * wy, z = A[2] + f * uz + v * wz, to = (s, f) => f(x + s * mx, y + s * my, z + s * mz);
        const front = to(0.6, at) < 0, back = to(-0.6, at) < 0;
        if (front && back) return;                            // deep in the shape: a body stuck into another one
        // beside a sharp edge the field is too rough to tell at once, a little deeper it is not; otherwise it is a sheet, with nothing on either side
        let deep = 0, way = front ? 1 : -1; const inner = front || back ? 0 : to(1.5, at) < 0 && to(2.25, at) < 0 ? 1 : to(-1.5, at) < 0 && to(-2.25, at) < 0 ? -1 : 0;
        if (inner) way = inner;
        if (front || back || inner) {
          if (to(2 * way, within) && to(3.5 * way, within) && to(5 * way, within) && to(6.5 * way, within)) return;         // thick enough for every grid
          deep = inner ? 2 : 0.75; while (deep < most && to((deep + 0.25) * way, at) < 0) deep += 0.5;
        }
        if (deep >= most) return;
        walls.push(x + way * mx * deep / 2, y + way * my * deep / 2, z + way * mz * deep / 2, mx, my, mz, deep, l);
      };
      const long = Math.sqrt(side(A, B)), high = Math.sqrt(side(A, C)), base = Math.sqrt(side(B, C));
      if (l > 0.35 * long * high) {
        const cu = Math.ceil(long / STEP), cw = Math.ceil(high / STEP), k = cu < 2 || cw < 2 ? 2 / 3 : 1;
        for (let i = 0; i < cu; i++) for (let j = 0; j < cw; j++) { const f = k * (i + 0.5) / cu, v = k * (j + 0.5) / cw; if (f + v <= 1.0001) look(f, v); }
      } else {
        const foot = -((C[0] - B[0]) * ux + (C[1] - B[1]) * uy + (C[2] - B[2]) * uz) / base / base, rows = Math.ceil(l / base / STEP);       // foot: where A stands over BC, from 0 to 1
        for (let j = 0; j < rows; j++) for (let i = 0, low = j / rows, many = Math.ceil((1 - low) * base / STEP); i < many; i++) {
          const s = low * foot + (i + 0.5) / many * (1 - low), top = Math.min(foot > 0 ? s / foot : 1, foot < 1 ? (1 - s) / (1 - foot) : 1), up = low + Math.min(0.5 / rows, (top - low) / 2);       // up: how high over BC
          const c = s - up * foot; look(1 - up - c, c);
        }
      }
      skin += l; for (let i = first + 7; i < walls.length; i += 8) walls[i] /= looks;       // how much of the skin each look stands for
    }
    const tight = (f) => { const out = new Int8Array(N); for (let i = 0; i < N; i++) out[i] = Math.round(Math.max(-1, Math.min(1, f[i] / FAR)) * 127); return out; };
    // How far it is to the middle of a thin wall. What is thin for a fine grid is thin for a coarse one too, so the discs are laid once,
    // from the finest grid to the coarsest.
    const fields = {}, thin = {}, R = reach[0] + 1.2; let middle = null, done = -1, share = 0;
    for (let q = GRIDS.length - 1; q >= 0; q--) {
      const r = reach[q], limit = 2 * r - 0.3;
      for (let i = 0; i < walls.length; i += 8) {
        if (walls[i + 6] > limit || walls[i + 6] <= done) continue;
        if (!middle) middle = new Float32Array(N).fill(99);
        share += walls[i + 7]; const x = walls[i], y = walls[i + 1], z = walls[i + 2], mx = walls[i + 3], my = walls[i + 4], mz = walls[i + 5], a0 = Math.max(0, Math.ceil(x - R)), a1 = Math.min(nx - 1, Math.floor(x + R));
        for (let c = Math.max(0, Math.ceil(z - R)); c <= Math.min(nz - 1, z + R); c++) for (let b = Math.max(0, Math.ceil(y - R)); b <= Math.min(ny - 1, y + R); b++) {
          const Y = b - y, Z = c - z, flat = Y * my + Z * mz, YZ = Y * Y + Z * Z;
          for (let a = a0, j = a + nx * (b + ny * c); a <= a1; a++, j++) {
            const X = a - x, up = X * mx + flat, was = middle[j], far = X * X + YZ; if (up >= was || -up >= was || far >= (was + DISC) * (was + DISC)) continue;       // most have a nearer disc already
            const across = far - up * up; if (across <= DISC * DISC) { middle[j] = Math.abs(up); continue; }
            const off = Math.sqrt(across) - DISC, d = Math.sqrt(up * up + off * off); if (d < was) middle[j] = d;
          }
        }
      }
      done = limit; let f = field;
      if (middle) { f = new Float32Array(N); for (let i = 0; i < N; i++) f[i] = Math.min(field[i], middle[i] - r); }
      fields[GRIDS[q]] = tight(f); thin[GRIDS[q]] = share / (skin || 1);       // the share of the skin that had to be thickened
    }
    const picture = portrait(P, T, mesh.tint);
    return { size, raw, k, floor: !!floor, dim, from, fields, thin, picture, thumb: thumb(P, T, mesh.tint, size, floor) };
  }
  // The field between the points of its lattice.
  function between(f, [nx, ny, nz], x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) return 127;
    const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), i = a + nx * (b + ny * c), j = i + nx * ny, u = x - a, v = y - b, w = z - c;
    const p = (f[i] * (1 - u) + f[i + 1] * u) * (1 - v) + (f[i + nx] * (1 - u) + f[i + nx + 1] * u) * v, q = (f[j] * (1 - u) + f[j + 1] * u) * (1 - v) + (f[j + nx] * (1 - u) + f[j + nx + 1] * u) * v;
    return p * (1 - w) + q * w;
  }

  /* ---------------- the picture ---------------- */
  // Nine numbers for a point, like surface() in sim3d.js. Flat faces stay flat and round ones get round: at every point the faces
  // that meet at a small angle share a normal. The normals are half as long as others, which tells the card that a sheet has two sides.
  const CREASE = Math.cos(40 * Math.PI / 180);
  function portrait(P, T, tint) {
    const n = P.length / 3, m = T.length / 3, face = new Float32Array(3 * m), wide = new Float32Array(3 * m), start = new Uint32Array(n + 1), at = new Uint32Array(3 * m);
    for (let t = 0; t < m; t++) {
      const [A, B, C] = [0, 1, 2].map((j) => 3 * T[3 * t + j]), u = [0, 1, 2].map((a) => P[B + a] - P[A + a]), w = [0, 1, 2].map((a) => P[C + a] - P[A + a]), x = [0, 1, 2].map((a) => P[C + a] - P[B + a]);
      const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...c) || 1, long = [u, w, x].map((v) => Math.hypot(...v) || 1), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
      for (let a = 0; a < 3; a++) face[3 * t + a] = c[a] / l;
      const angle = (v) => Math.acos(Math.max(-1, Math.min(1, v))); wide[3 * t] = angle(dot(u, w) / long[0] / long[1]); wide[3 * t + 1] = angle(-dot(u, x) / long[0] / long[2]); wide[3 * t + 2] = angle(dot(w, x) / long[1] / long[2]);
      for (let j = 0; j < 3; j++) start[T[3 * t + j] + 1]++;
    }
    for (let i = 0; i < n; i++) start[i + 1] += start[i];
    const fill = start.slice(); for (let e = 0; e < 3 * m; e++) at[fill[T[e]]++] = e;
    let data = new Float32Array(9 * Math.max(16, 2 * n)), count = 0;
    const index = new Uint32Array(3 * m);
    for (let i = 0; i < n; i++) {
      const from = count;
      for (let q = start[i]; q < start[i + 1]; q++) {
        const e = at[q], t = 3 * ((e - e % 3) / 3), N = [0, 0, 0];
        for (let r = start[i]; r < start[i + 1]; r++) { const o = at[r], s = 3 * ((o - o % 3) / 3); if (face[t] * face[s] + face[t + 1] * face[s + 1] + face[t + 2] * face[s + 2] < CREASE) continue; for (let a = 0; a < 3; a++) N[a] += wide[o] * face[s + a]; }
        const l = 2 * Math.hypot(...N) || 1, c = [0, 1, 2].map((a) => (tint ? tint[3 * e + a] : GREY[a]) / 255); let k = from;
        for (; k < count; k++) { const d = 9 * k; if (Math.abs(data[d + 3] - N[0] / l) + Math.abs(data[d + 4] - N[1] / l) + Math.abs(data[d + 5] - N[2] / l) < 0.01 && Math.abs(data[d + 6] - c[0]) + Math.abs(data[d + 7] - c[1]) + Math.abs(data[d + 8] - c[2]) < 0.004) break; }
        if (k === count) {
          if (9 * count + 9 > data.length) { const more = new Float32Array(2 * data.length); more.set(data); data = more; }
          data.set([P[3 * i], P[3 * i + 1], P[3 * i + 2], N[0] / l, N[1] / l, N[2] / l, c[0], c[1], c[2]], 9 * count++);
        }
        index[e] = k;
      }
    }
    return { data: data.slice(0, 9 * count), index, count };
  }
  // A small picture for the list, seen from the side and lit from above: { w, h, data } with four bytes for a point.
  function thumb(P, T, tint, size, floor) {
    const w = 120, h = 72, s = Math.min((w - 4) / size[0], (h - 4) / size[1]), data = new Uint8ClampedArray(4 * w * h), front = new Float32Array(w * h).fill(-1e9), mid = floor ? size[1] / 2 : 0;
    const at = (i) => [w / 2 + s * P[3 * i], h / 2 - s * (P[3 * i + 1] - mid), P[3 * i + 2]];
    for (let t = 0; t < T.length; t += 3) {
      const A = at(T[t]), B = at(T[t + 1]), C = at(T[t + 2]), area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      const u = [0, 1, 2].map((a) => P[3 * T[t + 1] + a] - P[3 * T[t] + a]), v = [0, 1, 2].map((a) => P[3 * T[t + 2] + a] - P[3 * T[t] + a]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, side = n[2] < 0 ? -1 : 1, lit = 0.62 + 0.38 * side * (0.8 * n[1] + 0.35 * n[2]) / l;
      const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(w - 1, Math.floor(Math.max(A[0], B[0], C[0]))), y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(h - 1, Math.floor(Math.max(A[1], B[1], C[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5, p = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) / area, q = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) / area, r = 1 - p - q, tiny = x1 - x0 < 2 && y1 - y0 < 2;
        if (!tiny && !(p >= 0 && q >= 0 && r >= 0)) continue;
        const z = tiny ? Math.max(A[2], B[2], C[2]) : p * A[2] + q * B[2] + r * C[2], i = x + w * y;
        if (z <= front[i]) continue;
        front[i] = z; for (let a = 0; a < 3; a++) data[4 * i + a] = lit * (tint ? tint[3 * t + a] : GREY[a]); data[4 * i + 3] = 255;
      }
    }
    return { w, h, data };
  }

  /* ---------------- a shape for the tunnel ---------------- */
  // What compile() in sim3d.js gives for a shape of parts, here from the field. tune(n): the grid it is asked for.
  function clay(shape, p) {
    const edge = THIN / GRIDS[0], lo = [0, 1, 2].map((a) => (a === 1 && p.floor ? 0 : -p.size[a] / 2) - edge), hi = lo.map((v, a) => v + p.size[a] + 2 * edge), some = [p]; let f = p.fields[GRIDS[1]];
    const dist = (x, y, z) => between(f, p.dim, (x - p.from[0]) / CELL, (y - p.from[1]) / CELL, (z - p.from[2]) / CELL) * FAR * CELL / 127;
    return {
      shape, lo, hi, dist, safe: dist, rim: 0.007, shift() { /* one body, nothing flies */ }, near: () => p, color: () => GREY.map((v) => v / 255), painted: null, brink: 9, solid: true,
      tune(n) { f = p.fields[GRIDS.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a))]; },
      // the same as asking dist() for every cell, a row at a time
      cells(solid, { nx, ny, n }, { m }, at, [x0, x1, y0, y1, z0, z1]) {
        const k = 1 / n / CELL, [a, b, c] = [m[0] * k, m[1] * k, m[2] * k];
        for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) {
          const X = (x0 + 0.5) / n - at[0], Y = (y + 0.5) / n - at[1], Z = (z + 0.5) / n - at[2];
          let u = (m[0] * X + m[3] * Y + m[6] * Z - p.from[0]) / CELL, v = (m[1] * X + m[4] * Y + m[7] * Z - p.from[1]) / CELL, w = (m[2] * X + m[5] * Y + m[8] * Z - p.from[2]) / CELL;
          for (let x = x0, i = x0 + nx * (y + ny * z); x <= x1; x++, i++, u += a, v += b, w += c) if (between(f, p.dim, u, v, w) < 0) solid[i] = 1;
        }
      },
      pick: (x, y, z, r) => (x > lo[0] - r && x < hi[0] + r && y > lo[1] - r && y < hi[1] + r && z > lo[2] - r && z < hi[2] + r ? some : []),
    };
  }
  function shape(p) { const s = { color: "#a8b6c8", floor: p.floor, parts: [], model: { compile: () => clay(s, p), picture: p.picture } }; return s; }

  /* ---------------- for the page ---------------- */
  // Answers one request after another and remembers the last mesh, so that a turn or another size does not send it again.
  //   { what: "read", of, name, bytes, beside }   -> { mesh, stance, unit }
  //   { what: "stand", of, opt: { turn, len, floor }, model }   -> { p, room, len }, or { again: true } when the mesh is needed once more; len 0: the best one
  function serve(decode = null) {
    let mesh = null, key = null;
    return async ({ what, of, name, bytes, beside, model, opt }) => {
      try {
        if (what === "read") {
          const next = build(await read(name, bytes, beside, decode)); mesh = next; key = of;
          const top = Math.max(...boxOf(mesh.pos).size);       // STL and OBJ do not say what they are measured in: CAD programs write millimetres, Blender metres
          return { mesh, stance: stance(mesh), unit: top < (mesh.kind === "obj" ? 30 : 10) ? "m" : "mm" };
        }
        if (model) { mesh = model; key = of; }
        if (key !== of) return { again: true };
        const room = fit(mesh, opt.turn), len = Math.min(room.most, opt.len || room.good);
        return { p: prepare(mesh, { ...opt, len }), room: { most: room.most, good: room.good }, len };
      } catch (e) { return { why: e.why || (e instanceof RangeError ? "memory" : "broken"), n: e.n || 0, of: String(e.of || e) }; }
    };
  }
  // the bytes of a picture -> its points
  async function decode(bytes, type) {
    const bmp = await createImageBitmap(new Blob([bytes], { type: type || "" })), k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(k * bmp.width)), h = Math.max(1, Math.round(k * bmp.height)), c = new OffscreenCanvas(w, h).getContext("2d");
    c.drawImage(bmp, 0, 0, w, h); return { w, h, data: c.getImageData(0, 0, w, h).data };
  }

  const api = { LIMITS, GRIDS, CELL, UNITS, kind, read, build, stance, fit, quarter, prepare, shape, serve: () => serve(typeof OffscreenCanvas === "undefined" ? null : decode) };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WindTunnelModel = api;

  if (typeof importScripts === "function" && typeof document === "undefined") {       // this file is running as a worker
    const answer = api.serve();
    root.onmessage = async ({ data }) => {
      const r = await answer(data), p = r.p;
      root.postMessage({ ...r, id: data.id }, p ? [...new Set([...Object.values(p.fields).map((f) => f.buffer), p.picture.data.buffer, p.picture.index.buffer, p.thumb.data.buffer])] : []);
    };
  }
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this);
