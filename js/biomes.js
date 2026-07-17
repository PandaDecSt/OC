// ============================================================
// OurCraft - 生物群系系统 (16种主世界群系 + 地形/植被生成)
// ============================================================
import * as C from './config.js';
import { B } from './config.js';
import { RNG } from './noise.js';

const WATER_LEVEL = 32;

// ---- 生物群系数据 ----
// treeAttempts: 每区块树生成尝试次数 (对标原版 per-chunk 密度)
// treeType: 树类型, 可为数组表示多种树混合
export const BIOME_DATA = [
  { // 0: 平原
    name: '平原', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 34, varH: 4, treeType: 'oak', treeAttempts: 1,
    flowers: [B.FLOWER_RED, B.FLOWER_YELLOW], flowerChance: 0.06, grassChance: 0.08,
  },
  { // 1: 森林
    name: '森林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 36, varH: 5, treeType: ['oak', 'birch'], treeAttempts: 12,
    flowers: [B.FLOWER_RED, B.FLOWER_YELLOW], flowerChance: 0.03, grassChance: 0.05,
  },
  { // 2: 沙漠
    name: '沙漠', surface: B.SAND, sub: B.SAND, underground: B.SANDSTONE,
    baseH: 33, varH: 3, treeType: 'cactus', treeAttempts: 3,
    flowers: [], flowerChance: 0, grassChance: 0,
  },
  { // 3: 针叶林
    name: '针叶林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 37, varH: 6, treeType: 'spruce', treeAttempts: 10,
    flowers: [], flowerChance: 0, grassChance: 0.04, canSnow: true,
  },
  { // 4: 苔原
    name: '苔原', surface: B.SNOW_BLOCK, sub: B.DIRT, underground: B.STONE,
    baseH: 34, varH: 4, treeType: 'spruce', treeAttempts: 1,
    flowers: [], flowerChance: 0, grassChance: 0.01, canSnow: true,
  },
  { // 5: 丛林
    name: '丛林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 38, varH: 7, treeType: ['jungle', 'jungle_bush'], treeAttempts: 20,
    flowers: [B.FLOWER_RED], flowerChance: 0.02, grassChance: 0.1,
  },
  { // 6: 稀树草原
    name: '稀树草原', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 34, varH: 3, treeType: 'oak', treeAttempts: 1,
    flowers: [B.FLOWER_YELLOW], flowerChance: 0.04, grassChance: 0.12, isDry: true,
  },
  { // 7: 沼泽
    name: '沼泽', surface: B.GRASS, sub: B.MUD, underground: B.STONE,
    baseH: 31, varH: 2, treeType: 'swamp_oak', treeAttempts: 4,
    flowers: [], flowerChance: 0, grassChance: 0.08, isSwamp: true,
  },
  { // 8: 山脉
    name: '山脉', surface: B.STONE, sub: B.STONE, underground: B.STONE,
    baseH: 46, varH: 14, treeType: 'spruce', treeAttempts: 2,
    flowers: [], flowerChance: 0, grassChance: 0.02, isMountain: true,
  },
  { // 9: 海洋
    name: '海洋', surface: B.SAND, sub: B.SAND, underground: B.STONE,
    baseH: 28, varH: 3, treeType: null, treeAttempts: 0,
    flowers: [], flowerChance: 0, grassChance: 0, isOcean: true,
  },
  { // 10: 海滩
    name: '海滩', surface: B.SAND, sub: B.SAND, underground: B.STONE,
    baseH: 31, varH: 2, treeType: null, treeAttempts: 0,
    flowers: [], flowerChance: 0, grassChance: 0,
  },
  { // 11: 蘑菇岛
    name: '蘑菇岛', surface: B.MYCELIUM, sub: B.DIRT, underground: B.STONE,
    baseH: 34, varH: 4, treeType: 'mushroom', treeAttempts: 4,
    flowers: [], flowerChance: 0, grassChance: 0.03, isMushroom: true,
  },
  { // 12: 繁花森林
    name: '繁花森林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 35, varH: 5, treeType: ['oak', 'birch'], treeAttempts: 6,
    flowers: [B.FLOWER_RED, B.FLOWER_YELLOW], flowerChance: 0.15, grassChance: 0.05,
  },
  { // 13: 白桦林
    name: '白桦林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 36, varH: 5, treeType: 'birch', treeAttempts: 10,
    flowers: [B.FLOWER_YELLOW], flowerChance: 0.03, grassChance: 0.04,
  },
  { // 14: 黑森林
    name: '黑森林', surface: B.PODZOL, sub: B.DIRT, underground: B.STONE,
    baseH: 37, varH: 6, treeType: 'dark_oak', treeAttempts: 10,
    flowers: [], flowerChance: 0, grassChance: 0.01, isDark: true,
  },
  { // 15: 樱花林
    name: '樱花林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 35, varH: 4, treeType: 'cherry', treeAttempts: 8,
    flowers: [B.FLOWER_RED], flowerChance: 0.05, grassChance: 0.04,
  },
];

// ---- 生物群系选择 ----
export function getBiomeAt(noise, x, z) {
  const t = (noise.fbm2D(x * 0.002, z * 0.002, 3) + 1) / 2;
  const m = (noise.fbm2D(x * 0.002 + 500, z * 0.002 + 500, 3) + 1) / 2;
  const e = (noise.fbm2D(x * 0.0012, z * 0.0012, 4) + 1) / 2;
  const vn = noise.noise2D(x * 0.004, z * 0.004);

  if (e < 0.28) return C.BIOME.OCEAN;
  if (e < 0.33) return C.BIOME.BEACH;
  if (e > 0.78) return C.BIOME.MOUNTAINS;
  // 蘑菇岛(罕见)
  if (e > 0.55 && e < 0.62 && t > 0.45 && m > 0.65 && vn > 0.3) return C.BIOME.MUSHROOM;

  if (t < 0.22) return m > 0.5 ? C.BIOME.TAIGA : C.BIOME.TUNDRA;
  if (t > 0.72) {
    if (m < 0.3) return C.BIOME.DESERT;
    if (m > 0.65) return C.BIOME.JUNGLE;
    return C.BIOME.SAVANNA;
  }
  if (m < 0.18) return C.BIOME.PLAINS;
  if (m > 0.72) {
    if (t > 0.55) return C.BIOME.JUNGLE;
    if (m > 0.82) return C.BIOME.SWAMP;
    return C.BIOME.FOREST;
  }
  if (vn > 0.45) return C.BIOME.FLOWER_FOREST;
  if (vn > 0.2) return C.BIOME.BIRCH_FOREST;
  if (vn < -0.45) return C.BIOME.DARK_FOREST;
  if (vn < -0.2) return C.BIOME.CHERRY_GROVE;
  return C.BIOME.FOREST;
}

// ---- 地形高度 ----
export function getHeightAt(biomeId, noise, x, z) {
  const bd = BIOME_DATA[biomeId];
  let h = bd.baseH + noise.fbm2D(x * 0.005, z * 0.005, 4) * bd.varH;
  if (bd.isMountain) {
    h += noise.ridged2D(x * 0.004, z * 0.004, 4) * 14;
  }
  if (bd.isSwamp) {
    h = Math.max(h, WATER_LEVEL - 1);
  }
  const blendR = 6;
  let totalH = h * 4;
  let totalW = 4;
  for (const [dx, dz] of [[-blendR, 0], [blendR, 0], [0, -blendR], [0, blendR]]) {
    const nbid = getBiomeAt(noise, x + dx, z + dz);
    const nbd = BIOME_DATA[nbid];
    let nh = nbd.baseH + noise.fbm2D((x + dx) * 0.005, (z + dz) * 0.005, 4) * nbd.varH;
    if (nbd.isMountain) nh += noise.ridged2D((x + dx) * 0.004, (z + dz) * 0.004, 4) * 14;
    if (nbd.isSwamp) nh = Math.max(nh, WATER_LEVEL - 1);
    totalH += nh;
    totalW += 1;
  }
  return Math.floor(totalH / totalW);
}

// ---- 区块地形生成 ----
export function generateTerrain(chunk, noise) {
  const baseX = chunk.cx * C.CHUNK_SIZE;
  const baseZ = chunk.cz * C.CHUNK_SIZE;
  const CS = C.CHUNK_SIZE;
  const CH = C.CHUNK_HEIGHT;

  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const biomeId = getBiomeAt(noise, wx, wz);
      const bd = BIOME_DATA[biomeId];
      chunk.biomeMap[lx + lz * CS] = biomeId;
      const h = getHeightAt(biomeId, noise, wx, wz);
      chunk.heightMap[lx + lz * CS] = h;

      for (let y = 0; y < CH; y++) {
        let block = B.AIR;
        if (y === 0) {
          block = B.BEDROCK;
        } else if (y < h - 4) {
          block = bd.underground;
          // 矿石
          if (y < 16 && noise.noise3D(wx * 0.1, y * 0.1, wz * 0.1) > 0.55) {
            if (y < 8 && Math.random() < 0.3) block = B.DIAMOND_ORE;
            else if (y < 24 && Math.random() < 0.4) block = B.GOLD_ORE;
            else block = B.IRON_ORE;
          } else if (noise.noise3D(wx * 0.08, y * 0.08, wz * 0.08) > 0.6) {
            block = B.COAL_ORE;
          }
        } else if (y < h - 1) {
          block = bd.sub;
        } else if (y < h) {
          block = bd.surface;
          if (bd.canSnow && y >= WATER_LEVEL) block = B.SNOW_BLOCK;
        } else if (y <= WATER_LEVEL && y >= h) {
          block = B.WATER;
        }
        chunk.data[chunk._idx(lx, y, lz)] = block;
      }
    }
  }
  chunk.generated = true;
}


// ---- 树木最大半径 (用于跨区块溢出检测) ----
const TREE_MAX_RADIUS = 3;

// ---- 收集树的所有方块 (扁平数组: [wx, wy, wz, id, ...]) ----
function collectTreeBlocks(x, y, z, type, rng) {
  const blocks = [];
  const set = (dx, dy, dz, id) => { blocks.push(x + dx, y + dy, z + dz, id); };

  if (type === 'oak') {
    const variant = rng.chance(0.1) ? 'balloon' : (rng.chance(0.3) ? 'fancy' : 'normal');
    if (variant === 'balloon') {
      const h = rng.int(3, 5);
      for (let i = 0; i < h; i++) set(0, i, 0, B.LOG_OAK);
      for (let dy = 1; dy <= h; dy++) {
        const r = 2;
        for (let dx = -r; dx <= r; dx++)
          for (let dz = -r; dz <= r; dz++) {
            if (dx === 0 && dz === 0 && dy < h) continue;
            if (Math.abs(dx) === r && Math.abs(dz) === r && rng.chance(0.4)) continue;
            set(dx, dy, dz, B.LEAVES_OAK);
          }
      }
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++)
          if (rng.chance(0.6)) set(dx, h + 1, dz, B.LEAVES_OAK);
    } else if (variant === 'fancy') {
      const h = rng.int(4, 7);
      for (let i = 0; i < h; i++) set(0, i, 0, B.LOG_OAK);
      const branchCount = rng.int(1, 4);
      for (let b = 0; b < branchCount; b++) {
        const by = rng.int(h - 3, h - 1);
        const dir = rng.int(0, 3);
        const len = rng.int(1, 3);
        const bdx = [1, -1, 0, 0][dir];
        const bdz = [0, 0, 1, -1][dir];
        for (let s = 1; s <= len; s++) {
          set(bdx * s, by + (s > 1 ? 1 : 0), bdz * s, B.LOG_OAK);
          for (let ldx = -1; ldx <= 1; ldx++)
            for (let ldz = -1; ldz <= 1; ldz++)
              for (let ldy = 0; ldy <= 1; ldy++)
                if (rng.chance(0.7))
                  set(bdx * s + ldx, by + (s > 1 ? 1 : 0) + ldy, bdz * s + ldz, B.LEAVES_OAK);
        }
      }
      for (let dy = h - 2; dy <= h + 1; dy++) {
        const r = dy >= h ? 1 : 2;
        for (let dx = -r; dx <= r; dx++)
          for (let dz = -r; dz <= r; dz++) {
            if (dx === 0 && dz === 0 && dy < h) continue;
            if (Math.abs(dx) === r && Math.abs(dz) === r && rng.chance(0.5)) continue;
            set(dx, dy, dz, B.LEAVES_OAK);
          }
      }
    } else {
      const h = rng.int(4, 6);
      for (let i = 0; i < h; i++) set(0, i, 0, B.LOG_OAK);
      for (let dy = h - 2; dy <= h + 1; dy++) {
        const r = dy >= h ? 1 : 2;
        for (let dx = -r; dx <= r; dx++)
          for (let dz = -r; dz <= r; dz++) {
            if (dx === 0 && dz === 0 && dy < h) continue;
            if (Math.abs(dx) === r && Math.abs(dz) === r && rng.chance(0.5)) continue;
            set(dx, dy, dz, B.LEAVES_OAK);
          }
      }
    }
  } else if (type === 'swamp_oak') {
    const h = rng.int(4, 6);
    for (let i = 0; i < h; i++) set(0, i, 0, B.LOG_OAK);
    for (let dy = h - 3; dy <= h + 1; dy++) {
      const r = dy >= h ? 2 : 3;
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (dx === 0 && dz === 0 && dy < h) continue;
          if (Math.abs(dx) + Math.abs(dz) > r + 1) continue;
          if (Math.abs(dx) === r && Math.abs(dz) === r && rng.chance(0.6)) continue;
          set(dx, dy, dz, B.LEAVES_OAK);
        }
    }
  } else if (type === 'birch') {
    const h = rng.int(5, 7);
    for (let i = 0; i < h; i++) set(0, i, 0, B.LOG_BIRCH);
    for (let dy = h - 2; dy <= h + 1; dy++) {
      const r = dy >= h ? 1 : 2;
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (dx === 0 && dz === 0 && dy < h) continue;
          if (Math.abs(dx) === r && Math.abs(dz) === r && rng.chance(0.6)) continue;
          set(dx, dy, dz, B.LEAVES_BIRCH);
        }
    }
  } else if (type === 'spruce') {
    const variant = rng.chance(0.2) ? 'matchstick' : (rng.chance(0.15) ? 'lollipop' : 'normal');
    if (variant === 'matchstick') {
      const h = rng.int(7, 12);
      for (let i = 0; i < h; i++) set(0, i, 0, B.LOG_SPRUCE);
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++)
          if (rng.chance(0.8)) set(dx, h, dz, B.LEAVES_SPRUCE);
      for (let dx = -2; dx <= 2; dx++)
        for (let dz = -2; dz <= 2; dz++)
          if (Math.abs(dx) + Math.abs(dz) <= 3 && rng.chance(0.7))
            set(dx, h + 1, dz, B.LEAVES_SPRUCE);
    } else if (variant === 'lollipop') {
      const h = rng.int(5, 7);
      for (let i = 0; i < h; i++) set(0, i, 0, B.LOG_SPRUCE);
      for (let dy = h - 2; dy <= h + 1; dy++) {
        const r = dy >= h ? 1 : 2;
        for (let dx = -r; dx <= r; dx++)
          for (let dz = -r; dz <= r; dz++) {
            if (dx === 0 && dz === 0 && dy < h) continue;
            if (Math.abs(dx) === r && Math.abs(dz) === r && rng.chance(0.4)) continue;
            set(dx, dy, dz, B.LEAVES_SPRUCE);
          }
      }
    } else {
      const h = rng.int(6, 10);
      for (let i = 0; i < h; i++) set(0, i, 0, B.LOG_SPRUCE);
      let r = 3;
      for (let dy = Math.max(1, h - 5); dy <= h + 1; dy++) {
        const layerR = dy >= h ? Math.max(1, r - 1) : r;
        for (let dx = -layerR; dx <= layerR; dx++)
          for (let dz = -layerR; dz <= layerR; dz++) {
            if (dx === 0 && dz === 0 && dy < h) continue;
            if (Math.abs(dx) + Math.abs(dz) > layerR + 1) continue;
            if (dy < h - 2 && Math.abs(dx) === layerR && Math.abs(dz) === layerR && rng.chance(0.5)) continue;
            set(dx, dy, dz, B.LEAVES_SPRUCE);
          }
        if (dy < h - 1 && dy % 2 === 0) r = Math.max(1, r - 1);
      }
    }
  } else if (type === 'jungle') {
    const h = rng.int(8, 14);
    for (let i = 0; i < h; i++) set(0, i, 0, B.LOG_JUNGLE);
    for (let dy = h - 3; dy <= h + 1; dy++) {
      const r = dy >= h ? 1 : 2;
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (dx === 0 && dz === 0 && dy < h) continue;
          set(dx, dy, dz, B.LEAVES_JUNGLE);
        }
    }
  } else if (type === 'jungle_bush') {
    set(0, 0, 0, B.LOG_JUNGLE);
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        for (let dy = 0; dy <= 2; dy++) {
          if (dx === 0 && dz === 0 && dy === 0) continue;
          const dist = Math.abs(dx) + Math.abs(dz) + dy;
          if (dist <= 3 && rng.chance(0.8))
            set(dx, dy, dz, B.LEAVES_JUNGLE);
        }
  } else if (type === 'cherry') {
    const h = rng.int(4, 6);
    for (let i = 0; i < h; i++) set(0, i, 0, B.CHERRY_LOG);
    const branchCount = rng.int(1, 3);
    for (let b = 0; b < branchCount; b++) {
      const by = rng.int(Math.max(1, h - 3), h - 1);
      const dir = rng.int(0, 3);
      const len = rng.int(1, 2);
      const bdx = [1, -1, 0, 0][dir];
      const bdz = [0, 0, 1, -1][dir];
      for (let s = 1; s <= len; s++) {
        set(bdx * s, by + 1, bdz * s, B.CHERRY_LOG);
        for (let ldx = -1; ldx <= 1; ldx++)
          for (let ldz = -1; ldz <= 1; ldz++)
            for (let ldy = 0; ldy <= 1; ldy++)
              if (rng.chance(0.7))
                set(bdx * s + ldx, by + 1 + ldy, bdz * s + ldz, B.CHERRY_LEAVES);
      }
    }
    for (let dy = h - 2; dy <= h + 1; dy++) {
      const r = dy >= h ? 1 : 2;
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (dx === 0 && dz === 0 && dy < h) continue;
          if (Math.abs(dx) === r && Math.abs(dz) === r && rng.chance(0.5)) continue;
          set(dx, dy, dz, B.CHERRY_LEAVES);
        }
    }
  } else if (type === 'dark_oak') {
    const h = rng.int(6, 10);
    for (let dx = 0; dx <= 1; dx++)
      for (let dz = 0; dz <= 1; dz++)
        for (let i = 0; i < h; i++)
          set(dx, i, dz, B.DARKWOOD);
    const branchCount = rng.int(1, 3);
    for (let b = 0; b < branchCount; b++) {
      const by = rng.int(h - 4, h - 2);
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
      const [bdx, bdz] = dirs[rng.int(0, dirs.length - 1)];
      const len = rng.int(1, 3);
      for (let s = 1; s <= len; s++) {
        set(bdx * s, by + (s > 1 ? 1 : 0), bdz * s, B.DARKWOOD);
        for (let ldx = -1; ldx <= 1; ldx++)
          for (let ldz = -1; ldz <= 1; ldz++)
            for (let ldy = 0; ldy <= 1; ldy++)
              if (rng.chance(0.7))
                set(bdx * s + ldx, by + (s > 1 ? 1 : 0) + ldy, bdz * s + ldz, B.LEAVES_OAK);
      }
    }
    for (let dy = h - 3; dy <= h + 1; dy++) {
      const r = dy >= h ? 2 : 3;
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (dx >= 0 && dx <= 1 && dz >= 0 && dz <= 1 && dy < h) continue;
          if (Math.abs(dx) === r && Math.abs(dz) === r && rng.chance(0.5)) continue;
          set(dx, dy, dz, B.LEAVES_OAK);
        }
    }
  } else if (type === 'cactus') {
    const h = rng.int(2, 4);
    for (let i = 0; i < h; i++) set(0, i, 0, B.CACTUS);
  } else if (type === 'mushroom') {
    const h = rng.int(4, 7);
    for (let i = 0; i < h; i++) set(0, i, 0, B.LOG_SPRUCE);
    const cap = h;
    for (let dy = cap; dy <= cap + 1; dy++) {
      const r = dy === cap ? 2 : 1;
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++)
          set(dx, dy, dz, rng.chance(0.5) ? B.RED_MUSHROOM_BLOCK : B.BROWN_MUSHROOM_BLOCK);
    }
  }

  return blocks;
}

// ---- 将收集的树方块写入世界 (扁平数组 [wx, wy, wz, id, ...]) ----
function commitTreeBlocks(world, srcChunk, blocks) {
  const srcCx = srcChunk.cx;
  const srcCz = srcChunk.cz;
  const CS = C.CHUNK_SIZE;
  const CH = C.CHUNK_HEIGHT;
  const CSS = CS * CS;

  for (let i = 0; i < blocks.length; i += 4) {
    const bx = blocks[i];
    const by = blocks[i + 1];
    const bz = blocks[i + 2];
    const bid = blocks[i + 3];
    const cx = Math.floor(bx / CS);
    const cz = Math.floor(bz / CS);

    if (cx === srcCx && cz === srcCz) {
      const lx = bx - cx * CS;
      const lz = bz - cz * CS;
      if (by >= 0 && by < CH) {
        const idx = lx + lz * CS + by * CSS;
        if (srcChunk.data[idx] === B.AIR || C.isCross(srcChunk.data[idx])) {
          srcChunk.data[idx] = bid;
        }
      }
    } else {
      const chunk = world.getChunk(cx, cz);
      if (chunk && chunk.generated) {
        const lx = bx - cx * CS;
        const lz = bz - cz * CS;
        if (by >= 0 && by < CH && lx >= 0 && lx < CS && lz >= 0 && lz < CS) {
          const idx = lx + lz * CS + by * CSS;
          if (chunk.data[idx] === B.AIR || C.isCross(chunk.data[idx])) {
            chunk.data[idx] = bid;
            chunk.dirty = true;
          }
        }
      } else {
        if (!world._pendingTreeBlocks) world._pendingTreeBlocks = new Map();
        const key = cx + ',' + cz;
        let arr = world._pendingTreeBlocks.get(key);
        if (!arr) { arr = []; world._pendingTreeBlocks.set(key, arr); }
        arr.push(bx, by, bz, bid);
      }
    }
  }
}

// ---- 延迟补放: 新区块生成时, 写入之前溢出的树方块 ----
export function flushPendingTreeBlocks(world, chunk) {
  if (!world._pendingTreeBlocks || world._pendingTreeBlocks.size === 0) return;
  const key = chunk.cx + ',' + chunk.cz;
  const arr = world._pendingTreeBlocks.get(key);
  if (!arr) return;
  const CS = C.CHUNK_SIZE;
  const CH = C.CHUNK_HEIGHT;
  const CSS = CS * CS;
  for (let i = 0; i < arr.length; i += 4) {
    const bx = arr[i];
    const by = arr[i + 1];
    const bz = arr[i + 2];
    const bid = arr[i + 3];
    const lx = bx - chunk.cx * CS;
    const lz = bz - chunk.cz * CS;
    if (by >= 0 && by < CH && lx >= 0 && lx < CS && lz >= 0 && lz < CS) {
      const idx = lx + lz * CS + by * CSS;
      if (chunk.data[idx] === B.AIR || C.isCross(chunk.data[idx])) {
        chunk.data[idx] = bid;
      }
    }
  }
  world._pendingTreeBlocks.delete(key);
}

// ---- 植被/装饰生成 (对标原版: 抖动网格 + 噪声密度 + 跨区块溢出) ----
export function generateFeatures(world, chunk, noise) {
  const baseX = chunk.cx * C.CHUNK_SIZE;
  const baseZ = chunk.cz * C.CHUNK_SIZE;
  const CS = C.CHUNK_SIZE;
  const TREE_SPACING = 4;

  // ---- 第一阶段: 树木 (抖动网格 + 噪声密度) ----
  const GRID_SIZE = 4;
  const placedTrees = [];
  const chunkRng = new RNG((chunk.cx * 73856093) ^ (chunk.cz * 19349663) ^ (world.seed * 83492791));

  for (let gz = 0; gz < CS; gz += GRID_SIZE) {
    for (let gx = 0; gx < CS; gx += GRID_SIZE) {
      const cellRng = new RNG(
        ((baseX + gx) * 73856093) ^ ((baseZ + gz) * 19349663) ^ (world.seed * 83492791)
      );

      const lx = gx + cellRng.int(0, GRID_SIZE - 1);
      const lz = gz + cellRng.int(0, GRID_SIZE - 1);
      if (lx < 1 || lx >= CS - 1 || lz < 1 || lz >= CS - 1) continue;

      const wx = baseX + lx;
      const wz = baseZ + lz;
      const biomeId = chunk.getBiome(lx, lz);
      const bd = BIOME_DATA[biomeId];
      if (!bd.treeType || bd.treeAttempts <= 0) continue;

      const h = chunk.heightMap[lx + lz * CS];
      if (h <= WATER_LEVEL) continue;

      const surfaceBlock = chunk.getBlock(lx, h - 1, lz);
      if (surfaceBlock !== B.GRASS && surfaceBlock !== B.DIRT &&
          surfaceBlock !== B.PODZOL && surfaceBlock !== B.COARSE_DIRT &&
          surfaceBlock !== B.SAND && surfaceBlock !== B.MYCELIUM) continue;

      const densityNoise = (noise.noise2D(wx * 0.01, wz * 0.01) + 1) / 2;
      const effectiveAttempts = bd.treeAttempts * (0.5 + densityNoise);
      if (!cellRng.chance(effectiveAttempts / (CS / GRID_SIZE * CS / GRID_SIZE))) continue;

      let tooClose = false;
      for (const [tx, tz] of placedTrees) {
        if (Math.abs(wx - tx) < TREE_SPACING && Math.abs(wz - tz) < TREE_SPACING) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const types = Array.isArray(bd.treeType) ? bd.treeType : [bd.treeType];
      if (types.length === 0) continue;
      const treeType = types[cellRng.int(0, types.length - 1)];
      const treeRng = new RNG((wx * 73856093) ^ (wz * 19349663) ^ (h * 83492791));

      const blocks = collectTreeBlocks(wx, h, wz, treeType, treeRng);
      commitTreeBlocks(world, chunk, blocks);
      placedTrees.push([wx, wz]);
    }
  }

  // ---- 第二阶段: 地面装饰 (逐格) ----
  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const biomeId = chunk.getBiome(lx, lz);
      const bd = BIOME_DATA[biomeId];
      const h = chunk.heightMap[lx + lz * CS];
      if (h <= WATER_LEVEL) continue;

      const rng = new RNG((wx * 73856093) ^ (wz * 19349663) ^ (h * 83492791));

      if (bd.flowers.length > 0 && rng.chance(bd.flowerChance)) {
        const surfaceBlock = chunk.getBlock(lx, h - 1, lz);
        if (surfaceBlock === B.GRASS || surfaceBlock === B.DIRT ||
            surfaceBlock === B.PODZOL || surfaceBlock === B.COARSE_DIRT) {
          const flower = rng.pick(bd.flowers);
          world.setBlock(wx, h, wz, flower, false);
        }
      }

      if (rng.chance(bd.grassChance)) {
        const surfaceBlock = chunk.getBlock(lx, h - 1, lz);
        if (surfaceBlock === B.GRASS || surfaceBlock === B.DIRT ||
            surfaceBlock === B.PODZOL || surfaceBlock === B.COARSE_DIRT ||
            surfaceBlock === B.FARMLAND) {
          world.setBlock(wx, h, wz, B.TALL_GRASS, false);
        }
      }

      if (bd.canSnow && rng.chance(0.3) && h > WATER_LEVEL + 5) {
        world.setBlock(wx, h, wz, B.SNOW, false);
      }

      if (biomeId === C.BIOME.DESERT && rng.chance(0.005)) {
        world.setBlock(wx, h, wz, B.PUMPKIN, false);
      }

      if (bd.isMushroom && rng.chance(0.05)) {
        world.setBlock(wx, h, wz, B.MUSHROOM, false);
      }
    }
  }
}

export { WATER_LEVEL };
