// ============================================================
// OurCraft - 区块系统 (体素数据 + 网格生成)
// ============================================================
import * as THREE from 'three';
import * as C from './config.js';
import { BLOCKS, getFaceTex, ATLAS_COLS, TEX_COUNT } from './blocks.js';

const _atlasRows = Math.ceil(TEX_COUNT / ATLAS_COLS) || 1;

// 面定义: dir, 4个角(局部坐标+UV), 阴影系数
const FACES = [
  { // 0: +X 东
    dir: [1, 0, 0],
    corners: [[1,0,1,0,0],[1,0,0,1,0],[1,1,0,1,1],[1,1,1,0,1]],
    shade: 0.6,
  },
  { // 1: -X 西
    dir: [-1, 0, 0],
    corners: [[0,0,0,0,0],[0,0,1,1,0],[0,1,1,1,1],[0,1,0,0,1]],
    shade: 0.6,
  },
  { // 2: +Y 顶
    dir: [0, 1, 0],
    corners: [[0,1,1,0,0],[1,1,1,1,0],[1,1,0,1,1],[0,1,0,0,1]],
    shade: 1.0,
  },
  { // 3: -Y 底
    dir: [0, -1, 0],
    corners: [[0,0,0,0,0],[1,0,0,1,0],[1,0,1,1,1],[0,0,1,0,1]],
    shade: 0.5,
  },
  { // 4: +Z 南
    dir: [0, 0, 1],
    corners: [[0,0,1,0,0],[1,0,1,1,0],[1,1,1,1,1],[0,1,1,0,1]],
    shade: 0.8,
  },
  { // 5: -Z 北
    dir: [0, 0, -1],
    corners: [[1,0,0,0,0],[0,0,0,1,0],[0,1,0,1,1],[1,1,0,0,1]],
    shade: 0.8,
  },
];

const ROWS_CACHE = {};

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
    this.meshOpaque = null;
    this.meshTransparent = null;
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

  // 获取方块 (世界坐标, 用于网格生成时检查邻居)
  _getNeighborBlock(lx, ly, lz) {
    if (ly < 0) return C.B.BEDROCK;
    if (ly >= C.CHUNK_HEIGHT) return C.B.AIR;
    if (lx >= 0 && lx < C.CHUNK_SIZE && lz >= 0 && lz < C.CHUNK_SIZE)
      return this.data[this._idx(lx, ly, lz)];
    // 跨区块
    const wx = this.cx * C.CHUNK_SIZE + lx;
    const wz = this.cz * C.CHUNK_SIZE + lz;
    return this.world.getBlock(wx, ly, wz);
  }

  buildMesh(material, transMaterial, crossMaterial) {
    this.dirty = false;
    // 清除旧网格
    this._clearMeshes();

    const op = { pos: [], norm: [], uv: [], col: [], idx: [] };
    const tr = { pos: [], norm: [], uv: [], col: [], idx: [] };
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
            continue;
          }

          for (let f = 0; f < 6; f++) {
            const face = FACES[f];
            const nb = this._getNeighborBlock(x + face.dir[0], y + face.dir[1], z + face.dir[2]);
            const nbBlock = BLOCKS[nb];
            if (!nbBlock) continue;

            let render;
            if (blk.opaque) {
              render = !nbBlock.opaque;
            } else {
              // 非不透明方块: 仅在邻居为空气或不同类型非不透明方块时渲染面
              render = nb === C.B.AIR || (nb !== id && !nbBlock.opaque);
            }
            if (!render) continue;

            // 液体→透明网格, 其他→不透明网格(配合alphaTest)
            const target = blk.liquid ? tr : op;
            this._addFace(target, x, y, z, f, id, face);
          }
        }
      }
    }

    if (op.idx.length > 0) {
      this.meshOpaque = this._createMesh(op, material);
      this.group.add(this.meshOpaque);
    }
    if (tr.idx.length > 0) {
      this.meshTransparent = this._createMesh(tr, transMaterial);
      this.group.add(this.meshTransparent);
    }
    if (cr.idx.length > 0) {
      this.meshCross = this._createMesh(cr, crossMaterial);
      this.group.add(this.meshCross);
    }

  }

  _addFace(target, x, y, z, faceIdx, blockId, face) {
    const texIdx = getFaceTex(blockId, faceIdx);
    const col = texIdx % ATLAS_COLS;
    const row = Math.floor(texIdx / ATLAS_COLS);
    const rows = _atlasRows;
    // 纹理在图集中的UV (flipY=false, V从上往下)
    const u0 = col / ATLAS_COLS;
    const v0 = row / (rows || 1);
    const du = 1 / ATLAS_COLS;
    const dv = 1 / (rows || 1);

    const base = target.pos.length / 3;
    const s = face.shade;

    for (const [cx, cy, cz, lu, lv] of face.corners) {
      target.pos.push(x + cx, y + cy, z + cz);
      target.norm.push(face.dir[0], face.dir[1], face.dir[2]);
      target.uv.push(u0 + lu * du, v0 + (1 - lv) * dv);
      target.col.push(s, s, s);
    }
    target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  _addCross(target, x, y, z, blockId) {
    const texIdx = getFaceTex(blockId, 4); // 用侧面纹理
    const col = texIdx % ATLAS_COLS;
    const row = Math.floor(texIdx / ATLAS_COLS);
    const rows = _atlasRows;
    const u0 = col / ATLAS_COLS;
    const v0 = row / (rows || 1);
    const du = 1 / ATLAS_COLS;
    const dv = 1 / (rows || 1);

    const s = 1.0;
    // 两个交叉四边形
    const quads = [
      [[0,0,0],[1,0,1],[1,1,1],[0,1,0]],
      [[1,0,0],[0,0,1],[0,1,1],[1,1,0]],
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
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    return mesh;  }

  _clearMeshes() {
    for (const key of ['meshOpaque', 'meshTransparent', 'meshCross']) {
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
