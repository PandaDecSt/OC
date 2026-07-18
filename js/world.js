// ============================================================
// OurCraft - 世界管理器 (区块加载/卸载, 方块操作, 射线检测)
// ============================================================
import * as THREE from 'three';
import * as C from './config.js';
import { Noise } from './noise.js';
import { Chunk } from './chunk.js';
import { BLOCKS, getAtlasCanvas, getFaceTex, ATLAS_COLS, TEX_COUNT } from './blocks.js';
import { getBiomeAt, getHeightAt, generateTerrain, generateFeatures, flushPendingTreeBlocks, WATER_LEVEL } from './biomes.js';
import { generateStructures } from './structures.js';
import { spawnEntitiesForChunk, createEntity } from './entities.js';
import * as Storage from './storage.js';

const FACE_NORMALS = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]
];

let _entityId = 1;

export class World {
  constructor(scene, seed, dimConfig) {
    this.scene = scene;
    this.seed = seed;
    this.dimConfig = dimConfig;
    this.dimension = dimConfig.dimension;
    this.noise = new Noise(seed + this.dimension * 7919);
    this.structNoise = new Noise(seed + this.dimension * 7919 + 42);
    this.chunks = new Map();
    this.entities = new Map();
    this.entityList = [];
    this.pendingChunks = [];
    this._pendingSet = new Set();
    this.maxLoadsPerFrame = 2;
    this._pendingUnloads = new Map();
    this._UNLOAD_DELAY = 5.0;
    this.maxUnloadsPerFrame = 2;
    this._frameBudget = 4;
    this._lastPlayerCX = 0;
    this._lastPlayerCZ = 0;
    this._playerDirX = 0;
    this._playerDirZ = 0;
    this.time = 0;
    this._storageCache = new Map();
    this._pendingMeshes = new Map();
    this._meshId = 0;
    this._initMaterials();
    this._initWorker();
  }

  _initWorker() {
    this._worker = new Worker(new URL('./chunk-worker.js', import.meta.url));
    this._worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === 'result') {
        const resolve = this._pendingMeshes.get(msg.id);
        if (resolve) {
          this._pendingMeshes.delete(msg.id);
          resolve(msg);
        }
      }
    };

    const faceTexLUT = new Uint8Array(BLOCKS.length * 6);
    const flagsLUT = new Uint8Array(BLOCKS.length);
    for (let i = 0; i < BLOCKS.length; i++) {
      const b = BLOCKS[i];
      if (!b) continue;
      let flags = 0;
      if (b.opaque) flags |= 1;
      if (b.liquid) flags |= 2;
      if (b.cross) flags |= 4;
      if (b.transparent) flags |= 8;
      flagsLUT[i] = flags;
      for (let f = 0; f < 6; f++) {
        faceTexLUT[i * 6 + f] = getFaceTex(i, f);
      }
    }

    this._worker.postMessage({
      type: 'init',
      chunkSize: C.CHUNK_SIZE,
      chunkHeight: C.CHUNK_HEIGHT,
      faceTexLUT: faceTexLUT.buffer,
      flagsLUT: flagsLUT.buffer,
    }, [faceTexLUT.buffer, flagsLUT.buffer]);
  }

  _getBorderData(chunk, side) {
    const CS = C.CHUNK_SIZE, CH = C.CHUNK_HEIGHT;
    const nb = this.getChunk(chunk.cx + side[0], chunk.cz + side[1]);
    if (!nb || !nb.generated) return null;
    const border = new Uint8Array(CS * CH);
    if (side[0] === -1) {
      for (let z = 0; z < CS; z++) for (let y = 0; y < CH; y++) border[z * CH + y] = nb.data[CS - 1 + z * CS + y * CS * CS];
    } else if (side[0] === 1) {
      for (let z = 0; z < CS; z++) for (let y = 0; y < CH; y++) border[z * CH + y] = nb.data[z * CS + y * CS * CS];
    } else if (side[1] === -1) {
      for (let x = 0; x < CS; x++) for (let y = 0; y < CH; y++) border[x * CH + y] = nb.data[x + (CS - 1) * CS + y * CS * CS];
    } else if (side[1] === 1) {
      for (let x = 0; x < CS; x++) for (let y = 0; y < CH; y++) border[x * CH + y] = nb.data[x + y * CS * CS];
    }
    return border.buffer;
  }

  _requestMeshBuild(chunk) {
    const id = this._meshId++;
    const borders = {
      nx: this._getBorderData(chunk, [-1, 0]),
      px: this._getBorderData(chunk, [1, 0]),
      nz: this._getBorderData(chunk, [0, -1]),
      pz: this._getBorderData(chunk, [0, 1]),
    };
    const dataCopy = chunk.data.buffer.slice(0);

    return new Promise((resolve) => {
      this._pendingMeshes.set(id, resolve);
      this._worker.postMessage({
        type: 'build',
        id,
        data: dataCopy,
        borders,
      }, [dataCopy, borders.nx, borders.px, borders.nz, borders.pz].filter(Boolean));
    });
  }

  _initMaterials() {
    const canvas = getAtlasCanvas();
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;

    this.material = this._createAtlasMaterial(texture, {
      side: THREE.FrontSide,
    });

    this.transMaterial = this._createAtlasMaterial(texture, {
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.glassMaterial = this._createAtlasMaterial(texture, {
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.crossMaterial = new THREE.MeshLambertMaterial({
      map: texture,
      vertexColors: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide,
    });
  }

  _createAtlasMaterial(texture, options = {}) {
    const atlasRows = Math.ceil(TEX_COUNT / ATLAS_COLS);
    const lambert = THREE.ShaderLib.lambert;
    const uniforms = THREE.UniformsUtils.clone(lambert.uniforms);
    uniforms.map = { value: texture };
    uniforms.uAtlasCols = { value: ATLAS_COLS };
    uniforms.uAtlasRows = { value: atlasRows };
    if (options.opacity !== undefined) {
      uniforms.opacity = { value: options.opacity };
    }

    let vertexShader = lambert.vertexShader;
    vertexShader = vertexShader.replace(
      '#include <uv_pars_vertex>',
      `varying vec2 vUv;
      varying float vTexIdx;`
    );
    vertexShader = vertexShader.replace(
      '#include <uv_vertex>',
      `vUv = uv;`
    );
    vertexShader = vertexShader.replace(
      'void main() {',
      `attribute float aTexIdx;
      void main() {
      vTexIdx = aTexIdx;`
    );

    let fragmentShader = lambert.fragmentShader;
    fragmentShader = fragmentShader.replace(
      '#include <uv_pars_fragment>',
      `varying vec2 vUv;
      varying float vTexIdx;`
    );
    fragmentShader = fragmentShader.replace(
      '#include <map_pars_fragment>',
      `uniform sampler2D map;
      uniform float uAtlasCols;
      uniform float uAtlasRows;`
    );
    fragmentShader = fragmentShader.replace(
      '#include <map_fragment>',
      `float ti = floor(vTexIdx + 0.5);
        float col = mod(ti, uAtlasCols);
        float row = floor(ti / uAtlasCols);
        vec2 localUv = vec2(fract(vUv.x), 1.0 - fract(vUv.y));
        vec2 atlasUv = vec2(
          (col + localUv.x) / uAtlasCols,
          (row + localUv.y) / uAtlasRows
        );
        vec4 texelColor = texture2D(map, atlasUv);

        diffuseColor.rgb *= texelColor.rgb;
        diffuseColor.a *= texelColor.a;`
    );

    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      lights: true,
      fog: true,
      vertexColors: true,
      alphaTest: 0.15,
      ...options,
    });
  }

  key(cx, cz) { return cx + ',' + cz; }

  getChunk(cx, cz) { return this.chunks.get(this.key(cx, cz)); }

  getOrCreateChunk(cx, cz) {
    let chunk = this.getChunk(cx, cz);
    if (!chunk) {
      chunk = new Chunk(this, cx, cz);
      this.chunks.set(this.key(cx, cz), chunk);

      const cacheKey = `${cx},${cz}`;
      const stored = this._storageCache.get(cacheKey);
      if (stored) {
        this._storageCache.delete(cacheKey);
        chunk.data = stored.data;
        chunk.biomeMap = stored.biomeMap;
        chunk.heightMap = stored.heightMap;
        chunk.modified = stored.modified || false;
        chunk.generated = true;
      } else {
        this._generateChunk(chunk);
      }

      this.scene.add(chunk.group);

      const entityCacheKey = `${cacheKey}:e`;
      const storedEntities = this._storageCache.get(entityCacheKey);
      if (storedEntities) {
        this._storageCache.delete(entityCacheKey);
        for (const ed of storedEntities) {
          try {
            const e = createEntity(ed.t, ed.x, ed.y, ed.z);
            e.health = ed.hp;
            e.rotation = ed.r;
            e.isHostile = !!ed.ih;
            e.spawnX = ed.sx; e.spawnY = ed.sy; e.spawnZ = ed.sz;
            this.spawnEntity(e);
          } catch (_) {}
        }
      }
    }
    return chunk;
  }

  _generateChunk(chunk) {
    if (this.dimConfig.generateTerrain) {
      this.dimConfig.generateTerrain(chunk, this.noise);
    } else {
      generateTerrain(chunk, this.noise);
    }
    flushPendingTreeBlocks(this, chunk);
    try {
      if (this.dimension === C.DIM.OVERWORLD) {
        generateStructures(this, chunk, this.noise);
      }
    } catch (e) {
      console.warn(`[World] generateStructures failed for chunk(${chunk.cx},${chunk.cz}):`, e.message);
    }
    try {
      if (this.dimConfig.generateFeatures) {
        this.dimConfig.generateFeatures(this, chunk, this.noise);
      } else {
        generateFeatures(this, chunk, this.noise);
      }
    } catch (e) {
      console.warn(`[World] generateFeatures failed for chunk(${chunk.cx},${chunk.cz}):`, e.message);
    }
    try {
      if (this.dimension === C.DIM.OVERWORLD || this.dimension === C.DIM.NETHER ||
          this.dimension === C.DIM.HEAVEN || this.dimension === C.DIM.TWILIGHT) {
        spawnEntitiesForChunk(this, chunk);
      }
    } catch (e) {
      console.warn(`[World] spawnEntities failed for chunk(${chunk.cx},${chunk.cz}):`, e.message);
    }
    chunk.dirty = true;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nb = this.getChunk(chunk.cx + dx, chunk.cz + dz);
        if (nb && nb.generated) nb.dirty = true;
      }
    }
  }

  getBlock(x, y, z) {
    if (y < 0 || y >= C.CHUNK_HEIGHT) return C.B.AIR;
    const cx = Math.floor(x / C.CHUNK_SIZE);
    const cz = Math.floor(z / C.CHUNK_SIZE);
    const chunk = this.getChunk(cx, cz);
    if (!chunk) return C.B.AIR;
    if (!chunk.generated) return C.B.STONE;
    return chunk.getBlock(x - cx * C.CHUNK_SIZE, y, z - cz * C.CHUNK_SIZE);
  }

  setBlock(x, y, z, id, updateMesh = true) {
    if (y < 0 || y >= C.CHUNK_HEIGHT) return;
    const cx = Math.floor(x / C.CHUNK_SIZE);
    const cz = Math.floor(z / C.CHUNK_SIZE);
    let chunk = this.getChunk(cx, cz);
    if (!chunk) {
      if (!updateMesh) return;
      chunk = this.getOrCreateChunk(cx, cz);
    }
    const lx = x - cx * C.CHUNK_SIZE;
    const lz = z - cz * C.CHUNK_SIZE;
    chunk.setBlock(lx, y, lz, id);
    if (updateMesh) {
      this._remesh(chunk);
      if (lx === 0) this._remeshAt(cx - 1, cz);
      if (lx === C.CHUNK_SIZE - 1) this._remeshAt(cx + 1, cz);
      if (lz === 0) this._remeshAt(cx, cz - 1);
      if (lz === C.CHUNK_SIZE - 1) this._remeshAt(cx, cz + 1);
    }
  }

  _remeshAt(cx, cz) {
    const c = this.getChunk(cx, cz);
    if (c) {
      c.dirty = true;
      this._remesh(c);
    }
  }

  _remesh(chunk) {
    if (!chunk.dirty) return;
    if (chunk._meshPending) {
      chunk.dirty = true;
      return;
    }
    chunk.dirty = false;
    chunk._meshPending = true;

    this._requestMeshBuild(chunk).then((result) => {
      if (!chunk.group) return;
      chunk._meshPending = false;
      if (chunk.dirty) {
        this._remesh(chunk);
        return;
      }
      chunk._applyWorkerMesh(result, this.material, this.transMaterial, this.glassMaterial, this.crossMaterial);
    });
  }

  debugChunkStatus(pcx, pcz) {
    const RD = C.RENDER_DISTANCE;
    const info = {
      playerChunk: [pcx, pcz],
      totalChunks: this.chunks.size,
      pendingCount: this.pendingChunks.length,
      pendingUnloadCount: this._pendingUnloads.size,
      chunks: [],
    };
    for (const [k, chunk] of this.chunks) {
      const dx = chunk.cx - pcx;
      const dz = chunk.cz - pcz;
      const d2 = dx * dx + dz * dz;
      info.chunks.push({
        key: k,
        cx: chunk.cx, cz: chunk.cz,
        dx, dz, d2,
        generated: chunk.generated,
        dirty: chunk.dirty,
        modified: chunk.modified,
        hasMesh: !!(chunk.meshOpaque || chunk.meshTransparent || chunk.meshCross),
        opaqueVerts: chunk.meshOpaque ? chunk.meshOpaque.geometry.attributes.position.count : 0,
        transVerts: chunk.meshTransparent ? chunk.meshTransparent.geometry.attributes.position.count : 0,
        crossVerts: chunk.meshCross ? chunk.meshCross.geometry.attributes.position.count : 0,
        groupVisible: chunk.group.visible,
        groupPos: [chunk.group.position.x, chunk.group.position.y, chunk.group.position.z],
      });
    }
    info.chunks.sort((a, b) => a.d2 - b.d2);
    return info;
  }

  update(playerX, playerZ) {
    const pcx = Math.floor(playerX / C.CHUNK_SIZE);
    const pcz = Math.floor(playerZ / C.CHUNK_SIZE);
    const RD = C.RENDER_DISTANCE;

    if (this._lastPlayerCX !== pcx || this._lastPlayerCZ !== pcz) {
      this._playerDirX = pcx - this._lastPlayerCX;
      this._playerDirZ = pcz - this._lastPlayerCZ;
      this._lastPlayerCX = pcx;
      this._lastPlayerCZ = pcz;
    }

    for (let dz = -RD; dz <= RD; dz++) {
      for (let dx = -RD; dx <= RD; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 > RD * RD) continue;
        const cx = pcx + dx, cz = pcz + dz;
        if (!this.getChunk(cx, cz) && !this._pendingSet.has(this.key(cx, cz))) {
          const dirBonus = (dx * this._playerDirX + dz * this._playerDirZ) * -0.5;
          this.pendingChunks.push([cx, cz, d2 + dirBonus]);
          this._pendingSet.add(this.key(cx, cz));
          const dataLen = C.CHUNK_SIZE * C.CHUNK_HEIGHT * C.CHUNK_SIZE;
          Storage.preloadChunk(this.seed, this.dimension, cx, cz, dataLen, this._storageCache);
        }
      }
    }
    this.pendingChunks.sort((a, b) => a[2] - b[2]);

    const t0 = performance.now();
    let loaded = 0;
    while (loaded < this.maxLoadsPerFrame && this.pendingChunks.length > 0) {
      if (performance.now() - t0 > this._frameBudget) break;
      const [cx, cz] = this.pendingChunks.shift();
      this._pendingSet.delete(this.key(cx, cz));
      if (this.getChunk(cx, cz)) continue;
      if (Math.abs(cx - pcx) > RD || Math.abs(cz - pcz) > RD) continue;
      const chunk = this.getOrCreateChunk(cx, cz);
      this._remesh(chunk);
      loaded++;
    }

    let meshCount = 0;
    for (const chunk of this.chunks.values()) {
      if (chunk.dirty && meshCount < 8) {
        if (performance.now() - t0 > this._frameBudget) break;
        this._remesh(chunk);
        meshCount++;
      }
    }

    const ul = Math.floor(RD * 1.5);
    for (const [k, chunk] of this.chunks) {
      if (Math.abs(chunk.cx - pcx) > ul || Math.abs(chunk.cz - pcz) > ul) {
        if (!this._pendingUnloads.has(k)) {
          this._pendingUnloads.set(k, this.time);
        }
      } else {
        this._pendingUnloads.delete(k);
      }
    }

    // 处理延迟卸载 (分批)
    let unloadCount = 0;
    for (const [k, markTime] of this._pendingUnloads) {
      if (unloadCount >= this.maxUnloadsPerFrame) break;
      if (this.time - markTime < this._UNLOAD_DELAY) continue;
      const chunk = this.chunks.get(k);
      if (!chunk) { this._pendingUnloads.delete(k); continue; }
      // 不在卸载范围内了（可能被取消后又被标记）
      if (Math.abs(chunk.cx - pcx) <= ul && Math.abs(chunk.cz - pcz) <= ul) {
        this._pendingUnloads.delete(k);
        continue;
      }
      const ecx = chunk.cx, ecz = chunk.cz;
      const toRemove = this.entityList.filter(e => {
        if (e.aiType === 'projectile') return false;
        const ex = Math.floor(e.position.x / C.CHUNK_SIZE);
        const ez = Math.floor(e.position.z / C.CHUNK_SIZE);
        return ex === ecx && ez === ecz;
      });
      if (chunk.modified || toRemove.length > 0) {
        Storage.queueChunkSave(this.seed, this.dimension, ecx, ecz, chunk);
        Storage.queueEntitySave(this.seed, this.dimension, ecx, ecz, toRemove);
      }
      for (const e of toRemove) {
        if (e.mesh) this.scene.remove(e.mesh);
        this.entities.delete(e.id);
        e.dead = true;
      }
      this.entityList = this.entityList.filter(e => !e.dead);
      this.scene.remove(chunk.group);
      chunk.dispose();
      this.chunks.delete(k);
      this._pendingUnloads.delete(k);
      unloadCount++;
    }

    // 清理过期的待加载列表
    this.pendingChunks = this.pendingChunks.filter(([cx, cz]) => {
      const inRange = Math.abs(cx - pcx) <= RD && Math.abs(cz - pcz) <= RD;
      if (!inRange) this._pendingSet.delete(this.key(cx, cz));
      return inRange;
    });
  }

  raycast(origin, dir, maxDist) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const sx = dir.x > 0 ? 1 : (dir.x < 0 ? -1 : 0);
    const sy = dir.y > 0 ? 1 : (dir.y < 0 ? -1 : 0);
    const sz = dir.z > 0 ? 1 : (dir.z < 0 ? -1 : 0);
    const dx = sx !== 0 ? Math.abs(1 / dir.x) : Infinity;
    const dy = sy !== 0 ? Math.abs(1 / dir.y) : Infinity;
    const dz = sz !== 0 ? Math.abs(1 / dir.z) : Infinity;
    let mx = sx > 0 ? (x + 1 - origin.x) / dir.x : sx < 0 ? (origin.x - x) / -dir.x : Infinity;
    let my = sy > 0 ? (y + 1 - origin.y) / dir.y : sy < 0 ? (origin.y - y) / -dir.y : Infinity;
    let mz = sz > 0 ? (z + 1 - origin.z) / dir.z : sz < 0 ? (origin.z - z) / -dir.z : Infinity;

    let face = -1, dist = 0;
    let b = this.getBlock(x, y, z);
    if (b !== C.B.AIR && !C.isLiquid(b)) {
      return { x, y, z, face: -1, block: b, px: x, py: y, pz: z };
    }
    while (dist < maxDist) {
      if (mx < my && mx < mz) {
        x += sx; dist = mx; mx += dx; face = sx > 0 ? 1 : 0;
      } else if (my < mz) {
        y += sy; dist = my; my += dy; face = sy > 0 ? 3 : 2;
      } else {
        z += sz; dist = mz; mz += dz; face = sz > 0 ? 5 : 4;
      }
      b = this.getBlock(x, y, z);
      if (b !== C.B.AIR && !C.isLiquid(b)) {
        const [nx, ny, nz] = FACE_NORMALS[face];
        return { x, y, z, face, block: b, px: x + nx, py: y + ny, pz: z + nz };
      }
    }
    return null;
  }

  getBiomeAt(x, z) {
    if (this.dimConfig.getBiomeAt) return this.dimConfig.getBiomeAt(this.noise, x, z);
    return getBiomeAt(this.noise, x, z);
  }

  getHeightAt(x, z) {
    const b = this.getBiomeAt(x, z);
    if (this.dimConfig.getHeightAt) return this.dimConfig.getHeightAt(b, this.noise, x, z);
    return getHeightAt(b, this.noise, x, z);
  }

  findSpawnPoint() {
    const x = 8, z = 8;
    const h = this.getHeightAt(x, z);
    let y = Math.max(h + 2, (this.dimConfig.waterLevel || WATER_LEVEL) + 2);
    for (let i = 0; i < 20; i++) {
      const b0 = this.getBlock(x, y, z);
      const b1 = this.getBlock(x, y + 1, z);
      if (!C.isSolid(b0) && !C.isSolid(b1)) break;
      y++;
    }
    return { x: x + 0.5, y, z: z + 0.5 };
  }

  // ---- 实体管理 ----
  spawnEntity(entity) {
    entity.id = _entityId++;
    this.entities.set(entity.id, entity);
    this.entityList.push(entity);
    if (entity.mesh) this.scene.add(entity.mesh);
    return entity.id;
  }

  removeEntity(id) {
    const e = this.entities.get(id);
    if (!e) return;
    this.entities.delete(id);
    this.entityList = this.entityList.filter(e2 => e2.id !== id);
    if (e.mesh) this.scene.remove(e.mesh);
  }

  updateEntities(dt, player) {
    const pcx = Math.floor(player.position.x / C.CHUNK_SIZE);
    const pcz = Math.floor(player.position.z / C.CHUNK_SIZE);
    const entityTickRange = C.RENDER_DISTANCE - 1;
    const entityTickRange2 = entityTickRange * entityTickRange;

    for (const e of this.entityList) {
      if (e.aiType === 'projectile') {
        e.update(dt, this, player);
        continue;
      }
      const ecx = Math.floor(e.position.x / C.CHUNK_SIZE);
      const ecz = Math.floor(e.position.z / C.CHUNK_SIZE);
      const dx = ecx - pcx, dz = ecz - pcz;
      if (dx * dx + dz * dz <= entityTickRange2) {
        e.update(dt, this, player);
      }
    }
    for (let i = this.entityList.length - 1; i >= 0; i--) {
      const e = this.entityList[i];
      if (e.dead) this.removeEntity(e.id);
    }
  }

  getNearbyEntities(x, y, z, radius) {
    const r2 = radius * radius;
    return this.entityList.filter(e => {
      const dx = e.position.x - x, dy = e.position.y - y, dz = e.position.z - z;
      return dx * dx + dy * dy + dz * dz < r2;
    });
  }

  clear() {
    for (const [, chunk] of this.chunks) {
      const toSave = this.entityList.filter(e => {
        if (e.aiType === 'projectile') return false;
        const ex = Math.floor(e.position.x / C.CHUNK_SIZE);
        const ez = Math.floor(e.position.z / C.CHUNK_SIZE);
        return ex === chunk.cx && ez === chunk.cz;
      });
      if (chunk.modified) {
        Storage.queueChunkSave(this.seed, this.dimension, chunk.cx, chunk.cz, chunk);
      }
      if (toSave.length > 0) {
        Storage.queueEntitySave(this.seed, this.dimension, chunk.cx, chunk.cz, toSave);
      }
      this.scene.remove(chunk.group);
      chunk.dispose();
    }
    this.chunks.clear();
    for (const e of this.entityList) {
      if (e.mesh) this.scene.remove(e.mesh);
    }
    this.entities.clear();
    this.entityList = [];
    this.pendingChunks = [];
    this._pendingSet.clear();
    this._pendingUnloads.clear();
    this._storageCache.clear();
  }

  destroy() {}
}
