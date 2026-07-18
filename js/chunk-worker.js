let CS, CH;
let faceTexLUT;
let flagsLUT;
const AIR = 0;
const BEDROCK = 11;

const FLAG_OPAQUE = 1;
const FLAG_LIQUID = 2;
const FLAG_CROSS = 4;
const FLAG_TRANSPARENT = 8;

const FACES = [
  { dir: [1, 0, 0], shade: 0.6 },
  { dir: [-1, 0, 0], shade: 0.6 },
  { dir: [0, 1, 0], shade: 1.0 },
  { dir: [0, -1, 0], shade: 0.5 },
  { dir: [0, 0, 1], shade: 0.8 },
  { dir: [0, 0, -1], shade: 0.8 },
];

const FACE_CORNERS = [
  (d, u0, v0, w, h) => [
    [d + 1, v0, u0 + w, 0, 0],
    [d + 1, v0, u0, w, 0],
    [d + 1, v0 + h, u0, w, h],
    [d + 1, v0 + h, u0 + w, 0, h],
  ],
  (d, u0, v0, w, h) => [
    [d, v0, u0, 0, 0],
    [d, v0, u0 + w, w, 0],
    [d, v0 + h, u0 + w, w, h],
    [d, v0 + h, u0, 0, h],
  ],
  (d, u0, v0, w, h) => [
    [u0, d + 1, v0 + h, 0, 0],
    [u0 + w, d + 1, v0 + h, w, 0],
    [u0 + w, d + 1, v0, w, h],
    [u0, d + 1, v0, 0, h],
  ],
  (d, u0, v0, w, h) => [
    [u0, d, v0, 0, 0],
    [u0 + w, d, v0, w, 0],
    [u0 + w, d, v0 + h, w, h],
    [u0, d, v0 + h, 0, h],
  ],
  (d, u0, v0, w, h) => [
    [u0, v0, d + 1, 0, 0],
    [u0 + w, v0, d + 1, w, 0],
    [u0 + w, v0 + h, d + 1, w, h],
    [u0, v0 + h, d + 1, 0, h],
  ],
  (d, u0, v0, w, h) => [
    [u0 + w, v0, d, 0, 0],
    [u0, v0, d, w, 0],
    [u0, v0 + h, d, w, h],
    [u0 + w, v0 + h, d, 0, h],
  ],
];

function isOpaque(id) { return id < flagsLUT.length && (flagsLUT[id] & FLAG_OPAQUE) !== 0; }
function isLiquid(id) { return id < flagsLUT.length && (flagsLUT[id] & FLAG_LIQUID) !== 0; }
function isCross(id) { return id < flagsLUT.length && (flagsLUT[id] & FLAG_CROSS) !== 0; }
function isTransparent(id) { return id < flagsLUT.length && (flagsLUT[id] & FLAG_TRANSPARENT) !== 0; }
function getFaceTex(blockId, face) {
  const idx = blockId * 6 + face;
  return idx < faceTexLUT.length ? faceTexLUT[idx] : 0;
}

function idx(lx, ly, lz) { return lx + lz * CS + ly * CS * CS; }

function buildMesh(data, borders) {
  const op = { pos: [], norm: [], uv: [], col: [], idx: [], texIdx: [] };
  const tr = { pos: [], norm: [], uv: [], col: [], idx: [], texIdx: [] };
  const gl = { pos: [], norm: [], uv: [], col: [], idx: [], texIdx: [] };

  function getBlock(lx, ly, lz) {
    if (ly < 0) return BEDROCK;
    if (ly >= CH) return AIR;
    if (lx >= 0 && lx < CS && lz >= 0 && lz < CS) return data[idx(lx, ly, lz)];
    if (lx < 0) { if (borders.nx) return borders.nx[lz * CH + ly]; return AIR; }
    if (lx >= CS) { if (borders.px) return borders.px[lz * CH + ly]; return AIR; }
    if (lz < 0) { if (borders.nz) return borders.nz[lx * CH + ly]; return AIR; }
    if (lz >= CS) { if (borders.pz) return borders.pz[lx * CH + ly]; return AIR; }
    return AIR;
  }

  function addQuad(target, faceIdx, d, u0, v0, w, h, texIdx) {
    const face = FACES[faceIdx];
    const [dx, dy, dz] = face.dir;
    const s = face.shade;
    const base = target.pos.length / 3;
    const corners = FACE_CORNERS[faceIdx](d, u0, v0, w, h);
    for (const [cx, cy, cz, lu, lv] of corners) {
      target.pos.push(cx, cy, cz);
      target.norm.push(dx, dy, dz);
      target.uv.push(lu, lv);
      target.col.push(s, s, s);
      target.texIdx.push(texIdx);
    }
    target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  for (let f = 0; f < 6; f++) {
    const face = FACES[f];
    const [dx, dy, dz] = face.dir;

    let mainAxis, uAxis, vAxis, mainSize, uSize, vSize;
    if (dx !== 0) { mainAxis = 0; uAxis = 2; vAxis = 1; mainSize = CS; uSize = CS; vSize = CH; }
    else if (dy !== 0) { mainAxis = 1; uAxis = 0; vAxis = 2; mainSize = CH; uSize = CS; vSize = CS; }
    else { mainAxis = 2; uAxis = 0; vAxis = 1; mainSize = CS; uSize = CS; vSize = CH; }

    const mask = new Int16Array(uSize * vSize);

    for (let d = 0; d < mainSize; d++) {
      mask.fill(0);

      for (let v = 0; v < vSize; v++) {
        for (let u = 0; u < uSize; u++) {
          const pos = [0, 0, 0];
          pos[mainAxis] = d;
          pos[uAxis] = u;
          pos[vAxis] = v;
          const [x, y, z] = pos;

          const id = data[idx(x, y, z)];
          if (id === AIR) continue;
          if (isCross(id)) continue;

          const nb = getBlock(x + dx, y + dy, z + dz);
          let render;
          if (isOpaque(id)) {
            render = !isOpaque(nb);
          } else {
            render = nb === AIR || (nb !== id && !isOpaque(nb));
          }
          if (!render) continue;

          const texIdx = getFaceTex(id, f);
          let maskVal = texIdx + 1;
          if (isTransparent(id)) maskVal += 10000;
          else if (!isOpaque(id)) maskVal = -maskVal;
          mask[v * uSize + u] = maskVal;
        }
      }

      for (let v = 0; v < vSize;) {
        let u = 0;
        while (u < uSize) {
          const val = mask[v * uSize + u];
          if (val === 0) { u++; continue; }

          let w = 1;
          while (u + w < uSize && mask[v * uSize + u + w] === val) w++;

          let h = 1;
          while (v + h < vSize) {
            let ok = true;
            for (let k = 0; k < w; k++) {
              if (mask[(v + h) * uSize + u + k] !== val) { ok = false; break; }
            }
            if (!ok) break;
            h++;
          }

          for (let dv = 0; dv < h; dv++) {
            for (let du = 0; du < w; du++) {
              mask[(v + dv) * uSize + u + du] = 0;
            }
          }

          const isNeg = val < 0;
          const isGlass = val > 10000;
          const texIdx = Math.abs(isGlass ? val - 10000 : val) - 1;
          const target = isGlass ? gl : (isNeg ? tr : op);
          addQuad(target, f, d, u, v, w, h, texIdx);
          u += w;
        }
        v++;
      }
    }
  }

  return { op, tr, gl };
}

function toTyped(data) {
  if (data.pos.length === 0) return null;
  return {
    pos: new Float32Array(data.pos),
    norm: new Float32Array(data.norm),
    uv: new Float32Array(data.uv),
    col: new Float32Array(data.col),
    idx: new Uint32Array(data.idx),
    texIdx: new Float32Array(data.texIdx),
  };
}

self.onmessage = function(e) {
  const msg = e.data;

  if (msg.type === 'init') {
    CS = msg.chunkSize;
    CH = msg.chunkHeight;
    faceTexLUT = new Uint8Array(msg.faceTexLUT);
    flagsLUT = new Uint8Array(msg.flagsLUT);
    return;
  }

  if (msg.type === 'build') {
    const { id, data, borders } = msg;
    const chunkData = new Uint8Array(data);
    const b = {
      px: borders.px ? new Uint8Array(borders.px) : null,
      nx: borders.nx ? new Uint8Array(borders.nx) : null,
      pz: borders.pz ? new Uint8Array(borders.pz) : null,
      nz: borders.nz ? new Uint8Array(borders.nz) : null,
    };

    const result = buildMesh(chunkData, b);
    const op = toTyped(result.op);
    const tr = toTyped(result.tr);
    const gl = toTyped(result.gl);

    const transferables = [];
    if (op) for (const k of ['pos', 'norm', 'uv', 'col', 'idx', 'texIdx']) transferables.push(op[k].buffer);
    if (tr) for (const k of ['pos', 'norm', 'uv', 'col', 'idx', 'texIdx']) transferables.push(tr[k].buffer);
    if (gl) for (const k of ['pos', 'norm', 'uv', 'col', 'idx', 'texIdx']) transferables.push(gl[k].buffer);

    self.postMessage({ type: 'result', id, op, tr, gl }, transferables);
  }
};
