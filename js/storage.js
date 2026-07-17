// ============================================================
// OurCraft - 本地持久化模块
// 参考网络优化方案: RLE压缩 / 增量同步 / 批量写入 / 懒加载 / 优先级队列
// ============================================================

const DB_NAME = 'ourcraft';
const DB_VERSION = 5;
const STORE_CHUNKS = 'chunks';
const STORE_PLAYER = 'player';

let _db = null;

// ---- RLE 压缩 (游程编码: [count, val, ...]) ----
function rleEncode(data) {
  const out = [];
  let i = 0;
  while (i < data.length) {
    let val = data[i];
    let run = 1;
    while (i + run < data.length && data[i + run] === val && run < 255) run++;
    out.push(run, val);
    i += run;
  }
  return new Uint8Array(out);
}

function rleDecode(enc, len) {
  const out = new Uint8Array(len);
  let p = 0;
  for (let i = 0; i < enc.length; i += 2) {
    const run = enc[i], val = enc[i + 1];
    for (let j = 0; j < run && p < len; j++) out[p++] = val;
  }
  return out;
}

// ---- IndexedDB 初始化 ----
export async function init() {
  if (_db) return _db;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (e.oldVersion > 0 && e.oldVersion < DB_VERSION) {
        if (db.objectStoreNames.contains(STORE_CHUNKS))
          db.deleteObjectStore(STORE_CHUNKS);
        if (db.objectStoreNames.contains(STORE_PLAYER))
          db.deleteObjectStore(STORE_PLAYER);
      }
      if (!db.objectStoreNames.contains(STORE_CHUNKS))
        db.createObjectStore(STORE_CHUNKS, { keyPath: 'k' });
      if (!db.objectStoreNames.contains(STORE_PLAYER))
        db.createObjectStore(STORE_PLAYER, { keyPath: 'k' });
    };
    req.onsuccess = (e) => { _db = e.target.result; resolve(_db); };
    req.onerror = () => { console.warn('[Storage] IndexedDB 不可用, 持久化禁用'); resolve(null); };
  });
}

// ---- Key 生成 ----
function chunkKey(seed, dim, cx, cz) { return `${seed}:${dim}:${cx},${cz}`; }
function entityKey(seed, dim, cx, cz) { return `${seed}:${dim}:${cx},${cz}:e`; }
function playerKey(seed) { return `${seed}:player`; }

// ---- 区块 保存/加载 ----
export async function saveChunk(seed, dim, cx, cz, chunk) {
  if (!_db) return;
  const k = chunkKey(seed, dim, cx, cz);
  const compressed = rleEncode(chunk.data);
  const rec = { k, d: compressed, b: chunk.biomeMap, h: chunk.heightMap, m: chunk.modified ? 1 : 0 };
  return new Promise((resolve) => {
    const tx = _db.transaction(STORE_CHUNKS, 'readwrite');
    tx.objectStore(STORE_CHUNKS).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => { console.warn('[Storage] 区块保存失败', k); resolve(); };
  });
}

export async function loadChunk(seed, dim, cx, cz, dataLen) {
  if (!_db) return null;
  const k = chunkKey(seed, dim, cx, cz);
  return new Promise((resolve) => {
    const tx = _db.transaction(STORE_CHUNKS, 'readonly');
    const req = tx.objectStore(STORE_CHUNKS).get(k);
    req.onsuccess = () => {
      const rec = req.result;
      if (!rec) { resolve(null); return; }
      resolve({
        data: rleDecode(rec.d, dataLen),
        biomeMap: rec.b,
        heightMap: rec.h,
        modified: !!rec.m,
      });
    };
    req.onerror = () => resolve(null);
  });
}

export async function deleteChunk(seed, dim, cx, cz) {
  if (!_db) return;
  const k = chunkKey(seed, dim, cx, cz);
  const ek = entityKey(seed, dim, cx, cz);
  return new Promise((resolve) => {
    const tx = _db.transaction(STORE_CHUNKS, 'readwrite');
    tx.objectStore(STORE_CHUNKS).delete(k);
    tx.objectStore(STORE_CHUNKS).delete(ek);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

// ---- 实体 保存/加载 (按区块分组) ----
export async function saveEntities(seed, dim, cx, cz, entityList) {
  if (!_db || entityList.length === 0) return;
  const k = entityKey(seed, dim, cx, cz);
  const arr = entityList.map(e => ({
    t: e.type, x: +e.position.x.toFixed(2), y: +e.position.y.toFixed(2), z: +e.position.z.toFixed(2),
    r: +e.rotation.toFixed(3), hp: e.health, ih: e.isHostile ? 1 : 0,
    sx: +e.spawnX.toFixed(2), sy: +e.spawnY.toFixed(2), sz: +e.spawnZ.toFixed(2),
  }));
  const rec = { k, e: arr };
  return new Promise((resolve) => {
    const tx = _db.transaction(STORE_CHUNKS, 'readwrite');
    tx.objectStore(STORE_CHUNKS).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadEntities(seed, dim, cx, cz) {
  if (!_db) return null;
  const k = entityKey(seed, dim, cx, cz);
  return new Promise((resolve) => {
    const tx = _db.transaction(STORE_CHUNKS, 'readonly');
    const req = tx.objectStore(STORE_CHUNKS).get(k);
    req.onsuccess = () => {
      const rec = req.result;
      if (!rec || !rec.e) { resolve(null); return; }
      resolve(rec.e);
    };
    req.onerror = () => resolve(null);
  });
}

// ---- 玩家状态 保存/加载 ----
export async function savePlayer(seed, state) {
  if (!_db) return;
  const k = playerKey(seed);
  const rec = { k, ...state };
  return new Promise((resolve) => {
    const tx = _db.transaction(STORE_PLAYER, 'readwrite');
    tx.objectStore(STORE_PLAYER).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadPlayer(seed) {
  if (!_db) return null;
  const k = playerKey(seed);
  return new Promise((resolve) => {
    const tx = _db.transaction(STORE_PLAYER, 'readonly');
    const req = tx.objectStore(STORE_PLAYER).get(k);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => resolve(null);
  });
}

// ---- 批量写入队列 (网络优化: 合并写入, 减少IO次数) ----
const _queue = [];
let _flushTimer = null;
const FLUSH_INTERVAL = 3000;

export function queueChunkSave(seed, dim, cx, cz, chunk) {
  _queue.push({ type: 'chunk', seed, dim, cx, cz, chunk });
  scheduleFlush();
}

export function queueEntitySave(seed, dim, cx, cz, entityList) {
  if (entityList.length === 0) return;
  _queue.push({ type: 'entity', seed, dim, cx, cz, entityList });
  scheduleFlush();
}

function scheduleFlush() {
  if (!_flushTimer) _flushTimer = setTimeout(flush, FLUSH_INTERVAL);
}

export async function flush() {
  if (_flushTimer) { clearTimeout(_flushTimer); _flushTimer = null; }
  if (_queue.length === 0 || !_db) return;
  const batch = _queue.splice(0, _queue.length);
  return new Promise((resolve) => {
    const tx = _db.transaction(STORE_CHUNKS, 'readwrite');
    const store = tx.objectStore(STORE_CHUNKS);
    for (const item of batch) {
      if (item.type === 'chunk') {
        if (!item.chunk.data) continue;
        const k = chunkKey(item.seed, item.dim, item.cx, item.cz);
        const compressed = rleEncode(item.chunk.data);
        store.put({ k, d: compressed, b: item.chunk.biomeMap, h: item.chunk.heightMap, m: item.chunk.modified ? 1 : 0 });
      } else if (item.type === 'entity') {
        const k = entityKey(item.seed, item.dim, item.cx, item.cz);
        const arr = item.entityList.map(e => ({
          t: e.type, x: +e.position.x.toFixed(2), y: +e.position.y.toFixed(2), z: +e.position.z.toFixed(2),
          r: +e.rotation.toFixed(3), hp: e.health, ih: e.isHostile ? 1 : 0,
          sx: +e.spawnX.toFixed(2), sy: +e.spawnY.toFixed(2), sz: +e.spawnZ.toFixed(2),
        }));
        store.put({ k, e: arr });
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => { console.warn('[Storage] 批量写入部分失败'); resolve(); };
  });
}

// ---- 预加载 (懒加载: 在区块需要前异步加载) ----
export function preloadChunk(seed, dim, cx, cz, dataLen, cache) {
  const chunkPromise = loadChunk(seed, dim, cx, cz, dataLen);
  const entityPromise = loadEntities(seed, dim, cx, cz);
  Promise.all([chunkPromise, entityPromise]).then(([data, entities]) => {
    if (data) cache.set(`${cx},${cz}`, data);
    if (entities) cache.set(`${cx},${cz}:e`, entities);
  });
}