let CS, CH, ATLAS_COLS, ATLAS_ROWS;
let faceTexLUT;
let flagsLUT;
const AIR = 0;
const BEDROCK = 11;

const FACE_CORNERS = [
  (s, u0, v0, w, h) => [
    [s + 1, v0, u0 + w, 0, 0],
    [s + 1, v0, u0, w, 0],
    [s + 1, v0 + h, u0, w, h],
    [s + 1, v0 + h, u0 + w, 0, h],
  ],
  (s, u0, v0, w, h) => [
    [s, v0, u0, 0, 0],
    [s, v0, u0 + w, w, 0],
    [s, v0 + h, u0 + w, w, h],
    [s, v0 + h, u0, 0, h],
  ],
  (s, u0, v0, w, h) => [
    [u0, s + 1, v0 + h, 0, 0],
    [u0 + w, s + 1, v0 + h, w, 0],
    [u0 + w, s + 1, v0, w, h],
    [u0, s + 1, v0, 0, h],
  ],
  (s, u0, v0, w, h) => [
    [u0, s, v0, 0, 0],
    [u0 + w, s, v0, w, 0],
    [u0 + w, s, v0 + h, w, h],
    [u0, s, v0 + h, 0, h],
  ],
  (s, u0, v0, w, h) => [
    [u0, v0, s + 1, 0, 0],
    [u0 + w, v0, s + 1, w, 0],
    [u0 + w, v0 + h, s + 1, w, h],
    [u0, v0 + h, s + 1, 0, h],
  ],
  (s, u0, v0, w, h) => [
    [u0 + w, v0, s, 0, 0],
    [u0, v0, s, w, 0],
    [u0, v0 + h, s, w, h],
    [u0 + w, v0 + h, s, 0, h],
  ],
];

const FACES = [
  { dir: [1, 0, 0], shade: 0.6 },
  { dir: [-1, 0, 0], shade: 0.6 },
  { dir: [0, 1, 0], shade: 1.0 },
  { dir: [0, -1, 0], shade: 0.5 },
  { dir: [0, 0, 1], shade: 0.8 },
  { dir: [0, 0, -1], shade: 0.8 },
];

function isOpaque(id) {
  return id < flagsLUT.length && (flagsLUT[id] & 1) !== 0;
}
function isLiquid(id) {
  return id < flagsLUT.length && (flagsLUT[id] & 2) !== 0;
}
function isCross(id) {
  return id < flagsLUT.length && (flagsLUT[id] & 4) !== 0;
}
function getFaceTex(blockId, face) {
  const idx = blockId * 6 + face;
  return idx < faceTexLUT.length ? faceTexLUT[idx] : 0;
}

function buildMesh(data, borders) {
  const op = { pos: [], norm: [], uv: [], col: [], idx: [], texIdx: [] };
  const tr = { pos: [], norm: [], uv: [], col: [], idx: [], texIdx: [] };

  function idx(lx, ly, lz) { return lx + lz * CS + ly * CS * CS; }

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

  const maxMask = CS * CH;
  const opMask = new Int16Array(maxMask);
  const trMask = new Int16Array(maxMask);
  const visited = new Uint8Array(maxMask);

  for (let f = 0; f < 6; f++) {
    const face = FACES[f];
    const [dx, dy, dz] = face.dir;

    let sliceAxis, sliceSize, uSize, vSize;
    if (dx !== 0) { sliceAxis = 0; sliceSize = CS; uSize = CS; vSize = CH; }
    else if (dy !== 0) { sliceAxis = 1; sliceSize = CH; uSize = CS; vSize = CS; }
    else { sliceAxis = 2; sliceSize = CS; uSize = CS; vSize = CH; }

    const maskLen = uSize * vSize;

    for (let s = 0; s < sliceSize; s++) {
      opMask.fill(0, 0, maskLen);
      trMask.fill(0, 0, maskLen);

      for (let v = 0; v < vSize; v++) {
        for (let u = 0; u < uSize; u++) {
          let x, y, z;
          if (sliceAxis === 0) { x = s; y = v; z = u; }
          else if (sliceAxis === 1) { x = u; y = s; z = v; }
          else { x = u; y = v; z = s; }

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
          const mask = isLiquid(id) ? trMask : opMask;
          mask[u + v * uSize] = texIdx + 1;
        }
      }

      greedyMerge(opMask, uSize, vSize, s, f, face, op, visited);
      greedyMerge(trMask, uSize, vSize, s, f, face, tr, visited);
    }
  }

  return { op, tr };
}

function greedyMerge(mask, uSize, vSize, slice, faceIdx, face, target, visited) {
  const total = uSize * vSize;
  visited.fill(0, 0, total);

  for (let v = 0; v < vSize; v++) {
    for (let u = 0; u < uSize; u++) {
      const i = u + v * uSize;
      if (visited[i] || mask[i] === 0) continue;
      const val = mask[i];

      let w = 1;
      while (u + w < uSize && mask[(u + w) + v * uSize] === val && !visited[(u + w) + v * uSize]) w++;

      let h = 1;
      for (;;) {
        if (v + h >= vSize) break;
        let ok = true;
        for (let j = 0; j < w; j++) {
          const ni = (u + j) + (v + h) * uSize;
          if (mask[ni] !== val || visited[ni]) { ok = false; break; }
        }
        if (!ok) break;
        h++;
      }

      for (let dv = 0; dv < h; dv++)
        for (let du = 0; du < w; du++)
          visited[(u + du) + (v + dv) * uSize] = 1;

      addQuad(target, u, v, w, h, slice, faceIdx, face, val - 1);
    }
  }
}

function addQuad(target, u0, v0, w, h, slice, faceIdx, face, texIdx) {
  const s = face.shade;
  const base = target.pos.length / 3;
  const dir = face.dir;
  const corners = FACE_CORNERS[faceIdx](slice, u0, v0, w, h);

  for (const [cx, cy, cz, lu, lv] of corners) {
    target.pos.push(cx, cy, cz);
    target.norm.push(dir[0], dir[1], dir[2]);
    target.uv.push(lu, lv);
    target.col.push(s, s, s);
    target.texIdx.push(texIdx);
  }
  target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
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
    ATLAS_COLS = msg.atlasCols;
    ATLAS_ROWS = msg.atlasRows;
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

    const transferables = [];
    if (op) for (const k of ['pos', 'norm', 'uv', 'col', 'idx', 'texIdx']) transferables.push(op[k].buffer);
    if (tr) for (const k of ['pos', 'norm', 'uv', 'col', 'idx', 'texIdx']) transferables.push(tr[k].buffer);

    self.postMessage({ type: 'result', id, op, tr }, transferables);
  }
};