import * as THREE from 'three';
import * as C from './config.js';
import { BLOCKS, getFaceTex, ATLAS_COLS, TEX_COUNT } from './blocks.js';

const _atlasRows = Math.ceil(TEX_COUNT / ATLAS_COLS) || 1;

const FACES = [
  { dir: [1, 0, 0], shade: 0.6 },
  { dir: [-1, 0, 0], shade: 0.6 },
  { dir: [0, 1, 0], shade: 1.0 },
  { dir: [0, -1, 0], shade: 0.5 },
  { dir: [0, 0, 1], shade: 0.8 },
  { dir: [0, 0, -1], shade: 0.8 },
];

export class Chunk {
  constructor(world, cx, cz) {
    this.world = world;
    this.cx = cx;
    this.cz = cz;
    const sz = C.CHUNK_SIZE * C.CHUNK_HEIGHT * C.CHUNK_SIZE;
    this.data = new Uint8Array(sz);
    this.biomeMap = new Uint8Array(C.CHUNK_SIZE * C.CHUNK_SIZE);
    this.heightMap = new Int16Array(C.CHUNK_SIZE * C.CHUNK_SIZE);
    this.dirty = true;
    this.modified = false;
    this.generated = false;
    this._meshPending = false;
    this.meshOpaque = null;
    this.meshTransparent = null;
    this.meshGlass = null;
    this.meshCross = null;
    this.group = new THREE.Group();
    this.group.position.set(cx * C.CHUNK_SIZE, 0, cz * C.CHUNK_SIZE);
  }

  _idx(lx, ly, lz) {
    return lx + lz * C.CHUNK_SIZE + ly * C.CHUNK_SIZE * C.CHUNK_SIZE;
  }

  getBlock(lx, ly, lz) {
    if (ly < 0 || ly >= C.CHUNK_HEIGHT) return C.B.AIR;
    if (lx < 0 || lx >= C.CHUNK_SIZE || lz < 0 || lz >= C.CHUNK_SIZE) return C.B.AIR;
    return this.data[this._idx(lx, ly, lz)];
  }

  setBlock(lx, ly, lz, id) {
    if (lx < 0 || lx >= C.CHUNK_SIZE || ly < 0 || ly >= C.CHUNK_HEIGHT || lz < 0 || lz >= C.CHUNK_SIZE) return;
    this.data[this._idx(lx, ly, lz)] = id;
    this.dirty = true;
    this.modified = true;
  }

  getBiome(lx, lz) {
    return this.biomeMap[lx + lz * C.CHUNK_SIZE];
  }

  _getNeighborBlock(lx, ly, lz) {
    if (ly < 0) return C.B.BEDROCK;
    if (ly >= C.CHUNK_HEIGHT) return C.B.AIR;
    if (lx >= 0 && lx < C.CHUNK_SIZE && lz >= 0 && lz < C.CHUNK_SIZE)
      return this.data[this._idx(lx, ly, lz)];
    const wx = this.cx * C.CHUNK_SIZE + lx;
    const wz = this.cz * C.CHUNK_SIZE + lz;
    return this.world.getBlock(wx, ly, wz);
  }

  buildMesh(material, transMaterial, glassMaterial, crossMaterial) {
    this.dirty = false;
    this._clearMeshes();

    const op = { pos: [], norm: [], uv: [], col: [], idx: [], texIdx: [] };
    const tr = { pos: [], norm: [], uv: [], col: [], idx: [], texIdx: [] };
    const gl = { pos: [], norm: [], uv: [], col: [], idx: [], texIdx: [] };
    const cr = { pos: [], norm: [], uv: [], col: [], idx: [] };

    const CS = C.CHUNK_SIZE, CH = C.CHUNK_HEIGHT;

    for (let y = 0; y < CH; y++) {
      for (let z = 0; z < CS; z++) {
        for (let x = 0; x < CS; x++) {
          const id = this.data[this._idx(x, y, z)];
          if (id === C.B.AIR) continue;
          const blk = BLOCKS[id];
          if (!blk) continue;
          if (blk.cross) {
            this._addCross(cr, x, y, z, id);
          }
        }
      }
    }

    for (let f = 0; f < 6; f++) {
      this._greedyFace(op, tr, gl, f);
    }

    if (op.idx.length > 0) {
      this.meshOpaque = this._createGreedyMesh(op, material);
      this.group.add(this.meshOpaque);
    }
    if (tr.idx.length > 0) {
      this.meshTransparent = this._createGreedyMesh(tr, transMaterial);
      this.group.add(this.meshTransparent);
    }
    if (gl.idx.length > 0) {
      this.meshGlass = this._createGreedyMesh(gl, glassMaterial);
      this.group.add(this.meshGlass);
    }
    if (cr.idx.length > 0) {
      this.meshCross = this._createMesh(cr, crossMaterial);
      this.group.add(this.meshCross);
    }
  }

  _greedyFace(op, tr, gl, faceIdx) {
    const CS = C.CHUNK_SIZE, CH = C.CHUNK_HEIGHT;
    const face = FACES[faceIdx];
    const [dx, dy, dz] = face.dir;

    let mainAxis, uAxis, vAxis, mainSize, uSize, vSize;
    if (dx !== 0) {
      mainAxis = 0; uAxis = 2; vAxis = 1;
      mainSize = CS; uSize = CS; vSize = CH;
    } else if (dy !== 0) {
      mainAxis = 1; uAxis = 0; vAxis = 2;
      mainSize = CH; uSize = CS; vSize = CS;
    } else {
      mainAxis = 2; uAxis = 0; vAxis = 1;
      mainSize = CS; uSize = CS; vSize = CH;
    }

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

          const id = this.data[this._idx(x, y, z)];
          if (id === C.B.AIR) continue;
          const blk = BLOCKS[id];
          if (!blk || blk.cross) continue;

          const nb = this._getNeighborBlock(x + dx, y + dy, z + dz);
          const nbBlock = BLOCKS[nb];
          if (!nbBlock) continue;

          let render;
          if (blk.opaque) {
            render = !nbBlock.opaque;
          } else {
            render = nb === C.B.AIR || (nb !== id && !nbBlock.opaque);
          }
          if (!render) continue;

          const texIdx = getFaceTex(id, faceIdx);
          let maskVal = texIdx + 1;
          if (blk.transparent) maskVal += 10000;
          else if (!blk.opaque) maskVal = -maskVal;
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

          const isTransparent = val < 0;
          const isGlass = val > 10000;
          const texIdx = Math.abs(isGlass ? val - 10000 : val) - 1;
          const target = isGlass ? gl : (isTransparent ? tr : op);
          this._addGreedyQuad(target, faceIdx, d, u, v, w, h, texIdx);
          u += w;
        }
        v++;
      }
    }
  }

  _addGreedyQuad(target, faceIdx, d, u0, v0, w, h, texIdx) {
    const face = FACES[faceIdx];
    const [dx, dy, dz] = face.dir;
    const s = face.shade;
    const dPos = (dx + dy + dz) > 0 ? d + 1 : d;
    const base = target.pos.length / 3;

    let corners;
    if (faceIdx === 0) {
      corners = [
        [dPos, v0, u0 + w, 0, 0],
        [dPos, v0, u0, w, 0],
        [dPos, v0 + h, u0, w, h],
        [dPos, v0 + h, u0 + w, 0, h],
      ];
    } else if (faceIdx === 1) {
      corners = [
        [dPos, v0, u0, 0, 0],
        [dPos, v0, u0 + w, w, 0],
        [dPos, v0 + h, u0 + w, w, h],
        [dPos, v0 + h, u0, 0, h],
      ];
    } else if (faceIdx === 2) {
      corners = [
        [u0, dPos, v0 + h, 0, 0],
        [u0 + w, dPos, v0 + h, w, 0],
        [u0 + w, dPos, v0, w, h],
        [u0, dPos, v0, 0, h],
      ];
    } else if (faceIdx === 3) {
      corners = [
        [u0, dPos, v0, 0, 0],
        [u0 + w, dPos, v0, w, 0],
        [u0 + w, dPos, v0 + h, w, h],
        [u0, dPos, v0 + h, 0, h],
      ];
    } else if (faceIdx === 4) {
      corners = [
        [u0, v0, dPos, 0, 0],
        [u0 + w, v0, dPos, w, 0],
        [u0 + w, v0 + h, dPos, w, h],
        [u0, v0 + h, dPos, 0, h],
      ];
    } else {
      corners = [
        [u0 + w, v0, dPos, 0, 0],
        [u0, v0, dPos, w, 0],
        [u0, v0 + h, dPos, w, h],
        [u0 + w, v0 + h, dPos, 0, h],
      ];
    }

    for (const [cx, cy, cz, lu, lv] of corners) {
      target.pos.push(cx, cy, cz);
      target.norm.push(dx, dy, dz);
      target.uv.push(lu, lv);
      target.col.push(s, s, s);
      target.texIdx.push(texIdx);
    }
    target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  _addCross(target, x, y, z, blockId) {
    const texIdx = getFaceTex(blockId, 4);
    const col = texIdx % ATLAS_COLS;
    const row = Math.floor(texIdx / ATLAS_COLS);
    const rows = _atlasRows;
    const u0 = col / ATLAS_COLS;
    const v0 = row / (rows || 1);
    const du = 1 / ATLAS_COLS;
    const dv = 1 / (rows || 1);

    const s = 1.0;
    const quads = [
      [[0, 0, 0], [1, 0, 1], [1, 1, 1], [0, 1, 0]],
      [[1, 0, 0], [0, 0, 1], [0, 1, 1], [1, 1, 0]],
    ];
    for (const q of quads) {
      const base = target.pos.length / 3;
      for (let i = 0; i < 4; i++) {
        const [cx, cy, cz] = q[i];
        const lu = i < 2 ? 0 : 1;
        const lv = i % 2 === 0 ? 0 : 1;
        target.pos.push(x + cx, y + cy, z + cz);
        target.norm.push(0, 1, 0);
        target.uv.push(u0 + lu * du, v0 + (1 - lv) * dv);
        target.col.push(s, s, s);
      }
      target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  _createMesh(data, material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));
    geo.setIndex(data.idx);
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }

  _createGreedyMesh(data, material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));
    geo.setAttribute('aTexIdx', new THREE.Float32BufferAttribute(data.texIdx, 1));
    geo.setIndex(data.idx);
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }

  _applyWorkerMesh(result, material, transMaterial, glassMaterial, crossMaterial) {
    this._clearMeshes();

    if (result.op) this.meshOpaque = this._createGreedyMeshFromWorker(result.op, material);
    if (result.tr) this.meshTransparent = this._createGreedyMeshFromWorker(result.tr, transMaterial);
    if (result.gl) this.meshGlass = this._createGreedyMeshFromWorker(result.gl, glassMaterial);

    if (this.meshOpaque) this.group.add(this.meshOpaque);
    if (this.meshTransparent) this.group.add(this.meshTransparent);
    if (this.meshGlass) this.group.add(this.meshGlass);

    const cr = { pos: [], norm: [], uv: [], col: [], idx: [] };
    const CS = C.CHUNK_SIZE, CH = C.CHUNK_HEIGHT;
    for (let y = 0; y < CH; y++) {
      for (let z = 0; z < CS; z++) {
        for (let x = 0; x < CS; x++) {
          const id = this.data[this._idx(x, y, z)];
          if (id === C.B.AIR) continue;
          const blk = BLOCKS[id];
          if (!blk || !blk.cross) continue;
          this._addCross(cr, x, y, z, id);
        }
      }
    }
    if (cr.idx.length > 0) {
      this.meshCross = this._createMesh(cr, crossMaterial);
      this.group.add(this.meshCross);
    }
  }

  _createGreedyMeshFromWorker(data, material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.norm, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(data.col, 3));
    geo.setAttribute('aTexIdx', new THREE.BufferAttribute(data.texIdx, 1));
    geo.setIndex(new THREE.BufferAttribute(data.idx, 1));
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }

  _clearMeshes() {
    for (const key of ['meshOpaque', 'meshTransparent', 'meshGlass', 'meshCross']) {
      if (this[key]) {
        this[key].geometry.dispose();
        this.group.remove(this[key]);
        this[key] = null;
      }
    }
  }

  dispose() {
    this._clearMeshes();
    this.data = null;
    this.biomeMap = null;
    this.heightMap = null;
  }
}
