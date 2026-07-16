// ============================================================
// OurCraft - 额外维度系统 (地狱 / 末地群岛 / 天堂 / 暮色森林)
// 每个维度拥有独立的地形生成、装饰生成与大气参数
// ============================================================
import * as C from './config.js';
import { Noise, RNG } from './noise.js';

// ---- 全局快捷常量 ----
const B = C.B;            // 方块 ID
const CS = C.CHUNK_SIZE;  // 区块宽深 = 16
const CH = C.CHUNK_HEIGHT;// 区块高度 = 96

// ---- 维度内部子群系 ID (仅写入 biomeMap, 供本维度使用) ----
const NETHER_BIOME = {
  WASTELAND: 0,   // 地狱岩荒地
  SOUL_VALLEY: 1, // 灵魂沙谷
  LAVA_SEA: 2,    // 熔岩海
};
const TWILIGHT_BIOME = {
  DENSE_FOREST: 0, // 密林
  MARSH: 1,        // 暮色沼泽
  CLEARING: 2,     // 林中空地
};

// 熔岩水位 (地狱)
const NETHER_LAVA_LEVEL = 24;
// 暮色森林水位
const TWILIGHT_WATER_LEVEL = 36;

// ============================================================
//  地狱 NETHER
// ============================================================

// 地狱子群系判定: 用低频噪声划分灵魂沙谷 / 熔岩海 / 荒地
function getNetherBiome(noise, x, z) {
  const t = (noise.fbm2D(x * 0.006, z * 0.006, 3) + 1) / 2;
  const v = (noise.fbm2D(x * 0.004 + 100, z * 0.004 + 100, 3) + 1) / 2;
  if (t < 0.30) return NETHER_BIOME.SOUL_VALLEY; // 寒冷区域 -> 灵魂沙谷
  if (v < 0.25) return NETHER_BIOME.LAVA_SEA;    // 低洼区域 -> 熔岩海
  return NETHER_BIOME.WASTELAND;
}

// 地狱地形高度 (20-70)
function getNetherHeight(biomeId, noise, x, z) {
  let h = 30 + ((noise.fbm2D(x * 0.015, z * 0.015, 4) + 1) / 2) * 40; // 30-70
  if (biomeId === NETHER_BIOME.LAVA_SEA) h -= 12;     // 熔岩海更低洼
  if (biomeId === NETHER_BIOME.SOUL_VALLEY) h += 5;   // 灵魂沙谷略高
  return Math.max(20, Math.min(70, Math.floor(h)));
}

// 天花板基岩下方的地狱岩层底部高度 (82-92)
function getNetherCeilBase(noise, x, z) {
  return Math.floor(82 + ((noise.fbm2D(x * 0.02 + 999, z * 0.02 + 999, 3) + 1) / 2) * 10);
}

// 地狱地形生成: 地狱岩主体 + 熔岩湖 + 灵魂沙谷 + 基岩地板/天花板
function generateNetherTerrain(chunk, noise) {
  const baseX = chunk.cx * CS;
  const baseZ = chunk.cz * CS;

  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const biome = getNetherBiome(noise, wx, wz);
      chunk.biomeMap[lx + lz * CS] = biome;
      const h = getNetherHeight(biome, noise, wx, wz);
      chunk.heightMap[lx + lz * CS] = h;
      const ceilBase = getNetherCeilBase(noise, wx, wz);

      for (let y = 0; y < CH; y++) {
        let block = B.AIR;
        if (y === 0) {
          block = B.BEDROCK; // 基岩地板
        } else if (y <= 3) {
          // 底部基岩过渡层 (基岩与地狱岩混杂)
          block = noise.noise3D(wx * 0.2, y * 0.2, wz * 0.2) > 0 ? B.BEDROCK : B.NETHERRACK;
        } else if (y < h - 4) {
          block = B.NETHERRACK;
          // 石英矿散布于地狱岩中
          if (noise.noise3D(wx * 0.12, y * 0.12, wz * 0.12) > 0.62) {
            block = B.QUARTZ_ORE;
          }
          // 灵魂沙谷近地表处含灵魂沙
          else if (biome === NETHER_BIOME.SOUL_VALLEY && y > h - 8 &&
                   noise.noise3D(wx * 0.15, y * 0.15, wz * 0.15) > 0.2) {
            block = B.SOUL_SAND;
          }
        } else if (y < h - 1) {
          block = B.NETHERRACK;
        } else if (y < h) {
          // 地表层: 灵魂沙谷为灵魂沙, 其余为地狱岩
          block = biome === NETHER_BIOME.SOUL_VALLEY ? B.SOUL_SAND : B.NETHERRACK;
        } else if (y <= NETHER_LAVA_LEVEL) {
          block = B.LAVA; // 低洼处形成熔岩湖
        } else if (y >= ceilBase && y < CH - 1) {
          // 顶部地狱岩层 (天花板)
          block = B.NETHERRACK;
          if (noise.noise3D(wx * 0.12, y * 0.12, wz * 0.12) > 0.65) block = B.QUARTZ_ORE;
        } else if (y === CH - 1) {
          block = B.BEDROCK; // 基岩天花板
        }
        chunk.data[chunk._idx(lx, y, lz)] = block;
      }
    }
  }
  chunk.generated = true;
}

// 天花板荧石簇 (从天花板向下垂生)
function placeGlowstoneCluster(world, x, y, z, rng) {
  const size = rng.int(3, 6);
  for (let i = 0; i < size; i++) {
    const dx = rng.int(-2, 2);
    const dy = -i; // 向下生长
    const dz = rng.int(-2, 2);
    world.setBlock(x + dx, y + dy, z + dz, B.GLOWSTONE, false);
  }
}

// 地狱堡垒: 中空地狱砖结构
function placeNetherFortress(world, x, y, z, rng) {
  const w = rng.int(5, 8);
  const d = rng.int(5, 8);
  const h = rng.int(4, 7);
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < d; dz++) {
      const edge = dx === 0 || dz === 0 || dx === w - 1 || dz === d - 1;
      for (let dy = 0; dy < h; dy++) {
        // 仅生成墙壁、地板与天花板, 内部留空
        if (edge || dy === 0 || dy === h - 1) {
          world.setBlock(x + dx, y + dy, z + dz, B.NETHER_BRICKS, false);
        }
      }
    }
  }
}

// 地狱装饰生成: 荧石簇 / 熔岩瀑布 / 岩浆块 / 地狱堡垒
function generateNetherFeatures(world, chunk, noise) {
  const baseX = chunk.cx * CS;
  const baseZ = chunk.cz * CS;

  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const h = chunk.heightMap[lx + lz * CS];
      const biome = chunk.biomeMap[lx + lz * CS];
      // 维度专属盐值 "NET" 避免与主世界随机序列冲突
      const rng = new RNG((wx * 73856093) ^ (wz * 19349663) ^ (h * 83492791) ^ 0x4E4554);
      const ceilBase = getNetherCeilBase(noise, wx, wz);

      // 天花板荧石簇
      if (rng.chance(0.05)) {
        placeGlowstoneCluster(world, wx, ceilBase - 1, wz, rng);
      }

      // 熔岩瀑布 (从天花板垂下的短流)
      if (rng.chance(0.012)) {
        const len = rng.int(6, 14);
        for (let i = 1; i <= len; i++) {
          world.setBlock(wx, ceilBase - i, wz, B.LAVA, false);
        }
      }

      // 熔岩海表面冒泡的岩浆块
      if (biome === NETHER_BIOME.LAVA_SEA && rng.chance(0.12)) {
        world.setBlock(wx, NETHER_LAVA_LEVEL, wz, B.MAGMA, false);
      }

      // 地狱堡垒 (稀有, 仅生成于干燥高地)
      if (biome !== NETHER_BIOME.LAVA_SEA && h > NETHER_LAVA_LEVEL + 2 && rng.chance(0.006)) {
        placeNetherFortress(world, wx, h, wz, rng);
      }

      // 灵魂沙谷地表的荧石火点
      if (biome === NETHER_BIOME.SOUL_VALLEY && rng.chance(0.04)) {
        world.setBlock(wx, h, wz, B.GLOWSTONE, false);
      }
    }
  }
}

// 地狱维度配置
const netherConfig = {
  dimension: C.DIM.NETHER,
  generateTerrain: generateNetherTerrain,
  generateFeatures: generateNetherFeatures,
  getBiomeAt: getNetherBiome,
  getHeightAt: getNetherHeight,
  skyColor: 0x1a0606,     // 暗红天空
  fogColor: 0x331010,     // 暗红雾
  fogDensity: 0.024,      // 浓雾
  ambientLight: 0.35,     // 微弱环境光
  sunColor: 0xff4a1a,     // 炽红火光
  sunIntensity: 0.45,
  waterLevel: 0,          // 无水 (熔岩独立处理)
  hasSky: false,          // 封闭地狱, 无天空
  gravity: 1.0,
};

// ============================================================
//  末地群岛 END
// ============================================================

// 末地浮空岛中心高度 (随区域变化 30-66)
function getEndCenterY(noise, x, z) {
  return 48 + noise.noise2D(x * 0.004, z * 0.004) * 18;
}

// 末地地形生成: 3D 噪声浮空岛, 仅在密度超阈值处放置末地石
function generateEndTerrain(chunk, noise) {
  const baseX = chunk.cx * CS;
  const baseZ = chunk.cz * CS;
  const THR = 0.34; // 岛屿密度阈值

  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const centerY = getEndCenterY(noise, wx, wz);
      // 仅扫描岛屿可能存在的带状范围, 提升性能
      const yMin = Math.max(0, Math.floor(centerY - 26));
      const yMax = Math.min(CH - 1, Math.ceil(centerY + 26));
      let topY = -1;

      for (let y = yMin; y <= yMax; y++) {
        // 高度衰减: 越靠近中心高度, 岛屿越厚
        const dh = (y - centerY) / 20;
        const falloff = Math.max(0, 1 - dh * dh);
        const n = (noise.fbm3D(wx * 0.022, y * 0.022, wz * 0.022, 4) + 1) * 0.5;
        if (n * falloff > THR) {
          chunk.data[chunk._idx(lx, y, lz)] = B.END_STONE;
          topY = y;
        }
        // 带外与阈值外保持空气 (data 初始为 0)
      }
      chunk.heightMap[lx + lz * CS] = topY;
      chunk.biomeMap[lx + lz * CS] = 0;
    }
  }
  chunk.generated = true;
}

// 末地高度查询 (用于出生点等): 复算岛屿顶部, 虚空处返回中心高度
function getEndHeight(biomeId, noise, x, z) {
  const centerY = getEndCenterY(noise, x, z);
  const THR = 0.34;
  const yMin = Math.max(0, Math.floor(centerY - 26));
  const yMax = Math.min(CH - 1, Math.ceil(centerY + 26));
  let topY = -1;
  for (let y = yMin; y <= yMax; y++) {
    const dh = (y - centerY) / 20;
    const falloff = Math.max(0, 1 - dh * dh);
    const n = (noise.fbm3D(x * 0.022, y * 0.022, z * 0.022, 4) + 1) * 0.5;
    if (n * falloff > THR) topY = y;
  }
  return topY >= 0 ? topY : Math.floor(centerY);
}

// 黑曜石柱 + 顶端"末影水晶" (用荧石发光代替)
function placeObsidianPillar(world, x, y, z, rng) {
  const h = rng.int(6, 14);
  const r = rng.int(1, 2);
  for (let dy = 0; dy < h; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) + Math.abs(dz) > r + 1) continue;
        world.setBlock(x + dx, y + dy, z + dz, B.OBSIDIAN, false);
      }
    }
  }
  // 顶端发光水晶
  world.setBlock(x, y + h, z, B.GLOWSTONE, false);
}

// 紫颂植物状装饰 (紫珀块主干 + 分支花苞)
function placeChorusPlant(world, x, y, z, rng) {
  const h = rng.int(3, 6);
  for (let i = 0; i < h; i++) {
    world.setBlock(x, y + i, z, B.PURPUR, false);
  }
  // 顶端花苞
  world.setBlock(x, y + h, z, B.PURPUR, false);
  // 随机分支
  if (rng.chance(0.5)) {
    const dir = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
    world.setBlock(x + dir[0], y + h - 1, z + dir[1], B.PURPUR, false);
    world.setBlock(x + dir[0], y + h, z + dir[1], B.PURPUR, false);
  }
}

// 紫珀块小结构 (平台 + 立柱)
function placePurpurStructure(world, x, y, z, rng) {
  const w = rng.int(3, 5);
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < w; dz++) {
      world.setBlock(x + dx, y, z + dz, B.PURPUR, false);
    }
  }
  const ch = rng.int(2, 4);
  const mx = x + Math.floor(w / 2);
  const mz = z + Math.floor(w / 2);
  for (let dy = 1; dy <= ch; dy++) {
    world.setBlock(mx, y + dy, mz, B.PURPUR, false);
  }
}

// 末地装饰生成: 黑曜石柱 / 紫颂植物 / 紫珀结构 (稀疏)
function generateEndFeatures(world, chunk, noise) {
  const baseX = chunk.cx * CS;
  const baseZ = chunk.cz * CS;

  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const h = chunk.heightMap[lx + lz * CS];
      if (h < 0) continue; // 虚空处不生成
      const rng = new RNG((wx * 73856093) ^ (wz * 19349663) ^ (h * 83492791) ^ 0x454E44); // "END"

      if (rng.chance(0.015)) placeObsidianPillar(world, wx, h + 1, wz, rng);
      if (rng.chance(0.04)) placeChorusPlant(world, wx, h + 1, wz, rng);
      if (rng.chance(0.01)) placePurpurStructure(world, wx, h + 1, wz, rng);
    }
  }
}

// 末地维度配置
const endConfig = {
  dimension: C.DIM.END,
  generateTerrain: generateEndTerrain,
  generateFeatures: generateEndFeatures,
  getBiomeAt: () => 0,           // 单一群系
  getHeightAt: getEndHeight,
  skyColor: 0x000000,     // 虚空黑
  fogColor: 0x050008,     // 极深紫黑
  fogDensity: 0.0,        // 无雾
  ambientLight: 0.42,     // 微弱环境光
  sunColor: 0x9a7bbd,     // 紫色调
  sunIntensity: 0.5,
  waterLevel: 0,
  hasSky: false,          // 虚空无天空
  gravity: 1.0,
};

// ============================================================
//  天堂 HEAVEN
// ============================================================

// 天堂浮空岛中心高度 (54-74)
function getHeavenCenterY(noise, x, z) {
  return 64 + noise.noise2D(x * 0.003, z * 0.003) * 10;
}

// 天堂地形生成: 云块浮空岛, 顶部覆盖圣石
function generateHeavenTerrain(chunk, noise) {
  const baseX = chunk.cx * CS;
  const baseZ = chunk.cz * CS;
  const THR = 0.36; // 岛屿密度阈值

  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const centerY = getHeavenCenterY(noise, wx, wz);
      const yMin = Math.max(0, Math.floor(centerY - 20));
      const yMax = Math.min(CH - 1, Math.ceil(centerY + 20));
      let topY = -1;

      // 自顶向下扫描, 便于判定表层圣石
      for (let y = yMax; y >= yMin; y--) {
        const dh = (y - centerY) / 15;
        const falloff = Math.max(0, 1 - dh * dh);
        const n = (noise.fbm3D(wx * 0.02, y * 0.02, wz * 0.02, 4) + 1) * 0.5;
        const density = n * falloff;
        let block = B.AIR;
        if (density > THR) {
          if (topY < 0) topY = y; // 记录最高实心方块
          // 顶部 3 层为圣石地表, 其余为云块
          block = (y >= topY - 2) ? B.HOLY_STONE : B.CLOUD;
        }
        chunk.data[chunk._idx(lx, y, lz)] = block;
      }
      chunk.heightMap[lx + lz * CS] = topY;
      chunk.biomeMap[lx + lz * CS] = 0;
    }
  }
  chunk.generated = true;
}

// 天堂高度查询 (用于出生点等)
function getHeavenHeight(biomeId, noise, x, z) {
  const centerY = getHeavenCenterY(noise, x, z);
  const THR = 0.36;
  const yMin = Math.max(0, Math.floor(centerY - 20));
  const yMax = Math.min(CH - 1, Math.ceil(centerY + 20));
  for (let y = yMax; y >= yMin; y--) {
    const dh = (y - centerY) / 15;
    const falloff = Math.max(0, 1 - dh * dh);
    const n = (noise.fbm3D(x * 0.02, y * 0.02, z * 0.02, 4) + 1) * 0.5;
    if (n * falloff > THR) return y;
  }
  return Math.floor(centerY);
}

// 天使树: 圣木主干 + 球形天使叶树冠
function placeAngelicTree(world, x, y, z, rng) {
  const h = rng.int(5, 8);
  for (let i = 0; i < h; i++) {
    world.setBlock(x, y + i, z, B.ANGELIC_LOG, false);
  }
  const cr = rng.int(2, 3);
  for (let dy = h - 2; dy <= h + 1; dy++) {
    for (let dx = -cr; dx <= cr; dx++) {
      for (let dz = -cr; dz <= cr; dz++) {
        const dist = dx * dx + (dy - h) * (dy - h) + dz * dz;
        if (dist > cr * cr + 1) continue;
        if (dx === 0 && dz === 0 && dy < h) continue; // 树干位置不覆盖叶子
        if (dist > cr * cr && rng.chance(0.5)) continue; // 边缘稀疏
        world.setBlock(x + dx, y + dy, z + dz, B.ANGELIC_LEAVES, false);
      }
    }
  }
}

// 光石矿脉突起 (地表小簇)
function placeLightStoneFormation(world, x, y, z, rng) {
  const h = rng.int(2, 4);
  for (let i = 0; i < h; i++) {
    world.setBlock(x, y + i, z, B.LIGHT_STONE, false);
  }
  if (rng.chance(0.5)) world.setBlock(x + 1, y, z, B.LIGHT_STONE, false);
  if (rng.chance(0.5)) world.setBlock(x, y, z + 1, B.LIGHT_STONE, false);
}

// 天堂装饰生成: 天使树 / 光石 / 发光花朵 / 瀑布
function generateHeavenFeatures(world, chunk, noise) {
  const baseX = chunk.cx * CS;
  const baseZ = chunk.cz * CS;

  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const h = chunk.heightMap[lx + lz * CS];
      if (h < 0) continue; // 虚空处不生成
      const rng = new RNG((wx * 73856093) ^ (wz * 19349663) ^ (h * 83492791) ^ 0x484541); // "HEA"

      // 天使树
      if (rng.chance(0.06)) placeAngelicTree(world, wx, h + 1, wz, rng);
      // 光石矿脉
      if (rng.chance(0.05)) placeLightStoneFormation(world, wx, h + 1, wz, rng);
      // 发光花朵
      if (rng.chance(0.08)) world.setBlock(wx, h + 1, wz, B.FLOWER_YELLOW, false);

      // 瀑布: 从岛屿底部流入虚空
      if (rng.chance(0.02)) {
        // 自底向上找到岛屿最低实心方块
        let bottomY = h;
        for (let yy = 0; yy <= h; yy++) {
          if (chunk.getBlock(lx, yy, lz) !== B.AIR) { bottomY = yy; break; }
        }
        const len = rng.int(10, 20);
        for (let i = 1; i <= len; i++) {
          world.setBlock(wx, bottomY - i, wz, B.WATER, false);
        }
      }
    }
  }
}

// 天堂维度配置
const heavenConfig = {
  dimension: C.DIM.HEAVEN,
  generateTerrain: generateHeavenTerrain,
  generateFeatures: generateHeavenFeatures,
  getBiomeAt: () => 0,           // 单一群系
  getHeightAt: getHeavenHeight,
  skyColor: 0x9ecbff,     // 明亮蓝白天空
  fogColor: 0xffffff,     // 白色淡雾
  fogDensity: 0.006,      // 轻雾
  ambientLight: 0.85,     // 高环境光
  sunColor: 0xfff8e0,     // 暖白光
  sunIntensity: 1.0,      // 明亮
  waterLevel: 0,
  hasSky: true,           // 开阔天空
  gravity: 0.7,           // 轻盈飘逸
};

// ============================================================
//  暮色森林 TWILIGHT
// ============================================================

// 暮色森林子群系判定
function getTwilightBiome(noise, x, z) {
  const m = (noise.fbm2D(x * 0.005, z * 0.005, 3) + 1) / 2;
  const v = noise.noise2D(x * 0.01, z * 0.01);
  if (m < 0.30) return TWILIGHT_BIOME.MARSH;      // 潮湿低洼 -> 暮色沼泽
  if (v > 0.40) return TWILIGHT_BIOME.CLEARING;   // 林中空地
  return TWILIGHT_BIOME.DENSE_FOREST;             // 密林
}

// 暮色森林地形高度 (36-54)
function getTwilightHeight(biomeId, noise, x, z) {
  let h = 42 + noise.fbm2D(x * 0.008, z * 0.008, 4) * 12; // 42-54
  if (biomeId === TWILIGHT_BIOME.MARSH) h -= 6;            // 沼泽更低
  return Math.floor(h);
}

// 暮色森林地形生成: 暮色草表层 + 泥土 + 石头(含苔石/黑木/矿石)
function generateTwilightTerrain(chunk, noise) {
  const baseX = chunk.cx * CS;
  const baseZ = chunk.cz * CS;

  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const biome = getTwilightBiome(noise, wx, wz);
      chunk.biomeMap[lx + lz * CS] = biome;
      const h = getTwilightHeight(biome, noise, wx, wz);
      chunk.heightMap[lx + lz * CS] = h;

      for (let y = 0; y < CH; y++) {
        let block = B.AIR;
        if (y === 0) {
          block = B.BEDROCK;
        } else if (y < h - 4) {
          block = B.STONE;
          // 苔石与黑木散布于地下
          if (noise.noise3D(wx * 0.09, y * 0.09, wz * 0.09) > 0.55) {
            block = B.MOSS_STONE;
          } else if (noise.noise3D(wx * 0.07, y * 0.07, wz * 0.07) > 0.6) {
            block = B.DARKWOOD;
          }
          // 矿石 (深处更稀有珍贵)
          else if (y < 16 && noise.noise3D(wx * 0.1, y * 0.1, wz * 0.1) > 0.62) {
            block = (y < 10) ? B.DIAMOND_ORE : B.GOLD_ORE;
          } else if (noise.noise3D(wx * 0.08, y * 0.08, wz * 0.08) > 0.6) {
            block = B.IRON_ORE;
          } else if (noise.noise3D(wx * 0.11, y * 0.11, wz * 0.11) > 0.63) {
            block = B.COAL_ORE;
          }
        } else if (y < h - 1) {
          block = B.DIRT;
        } else if (y < h) {
          // 表层: 暮色草, 沼泽为苔石
          block = (biome === TWILIGHT_BIOME.MARSH) ? B.MOSS_STONE : B.TWILIGHT_GRASS;
        } else if (y <= TWILIGHT_WATER_LEVEL) {
          block = B.WATER; // 沼泽积水
        }
        chunk.data[chunk._idx(lx, y, lz)] = block;
      }
    }
  }
  chunk.generated = true;
}

// 巨型暮色树: 粗树干 + 巨大球形树冠
function placeTwilightTree(world, x, y, z, rng) {
  const h = rng.int(10, 16);          // 高大
  const trunkR = rng.int(1, 2);       // 粗树干
  for (let i = 0; i < h; i++) {
    for (let dx = -trunkR; dx <= trunkR; dx++) {
      for (let dz = -trunkR; dz <= trunkR; dz++) {
        if (Math.abs(dx) + Math.abs(dz) > trunkR + 1) continue;
        world.setBlock(x + dx, y + i, z + dz, B.TWILIGHT_LOG, false);
      }
    }
  }
  // 巨大球形树冠
  const cr = rng.int(3, 5);
  for (let dy = h - 2; dy <= h + cr; dy++) {
    for (let dx = -cr; dx <= cr; dx++) {
      for (let dz = -cr; dz <= cr; dz++) {
        const dist = dx * dx + (dy - h) * (dy - h) + dz * dz;
        if (dist > cr * cr) continue;
        if (dist > (cr - 1) * (cr - 1) && rng.chance(0.4)) continue; // 边缘稀疏
        world.setBlock(x + dx, y + dy, z + dz, B.TWILIGHT_LEAVES, false);
      }
    }
  }
}

// 萤火虫树: 萤火虫木主干 + 树冠中的荧石光点
function placeFireflyTree(world, x, y, z, rng) {
  const h = rng.int(4, 7);
  for (let i = 0; i < h; i++) {
    world.setBlock(x, y + i, z, B.FIREFLY_LOG, false);
  }
  // 树冠
  for (let dy = h - 1; dy <= h + 1; dy++) {
    const r = dy >= h ? 1 : 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0 && dy < h) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && rng.chance(0.5)) continue;
        world.setBlock(x + dx, y + dy, z + dz, B.TWILIGHT_LEAVES, false);
      }
    }
  }
  // 萤火虫光点 (树冠中的荧石)
  world.setBlock(x, y + h, z, B.GLOWSTONE, false);
  if (rng.chance(0.5)) world.setBlock(x + 1, y + h - 1, z, B.GLOWSTONE, false);
  if (rng.chance(0.5)) world.setBlock(x - 1, y + h - 1, z, B.GLOWSTONE, false);
}

// 暮色森林装饰生成: 巨型暮色树 / 萤火虫树 / 蘑菇 / 萤火虫光点 / 悬挂藤蔓
function generateTwilightFeatures(world, chunk, noise) {
  const baseX = chunk.cx * CS;
  const baseZ = chunk.cz * CS;

  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const h = chunk.heightMap[lx + lz * CS];
      if (h < 0) continue;
      const biome = chunk.biomeMap[lx + lz * CS];
      const rng = new RNG((wx * 73856093) ^ (wz * 19349663) ^ (h * 83492791) ^ 0x5457); // "TW"

      // 巨型暮色树 (密林中密集)
      const treeChance = biome === TWILIGHT_BIOME.DENSE_FOREST ? 0.18
        : (biome === TWILIGHT_BIOME.CLEARING ? 0.04 : 0.08);
      if (rng.chance(treeChance)) placeTwilightTree(world, wx, h + 1, wz, rng);

      // 萤火虫树
      if (rng.chance(0.04)) placeFireflyTree(world, wx, h + 1, wz, rng);

      // 蘑菇装饰
      if (rng.chance(0.06)) {
        world.setBlock(wx, h + 1, wz, rng.pick([B.MUSHROOM, B.RED_MUSHROOM_BLOCK, B.BROWN_MUSHROOM_BLOCK]), false);
      }

      // 萤火虫光点 (地面荧石)
      if (rng.chance(0.05)) world.setBlock(wx, h + 1, wz, B.GLOWSTONE, false);
    }
  }

  // 悬挂藤蔓: 从树冠向下垂生暮色叶子 (用区块种子保证确定性)
  const vineRng = new RNG((chunk.cx * 341873128) ^ (chunk.cz * 132897987) ^ 0x5457);
  for (let i = 0; i < 8; i++) {
    const lx = vineRng.int(0, CS - 1);
    const lz = vineRng.int(0, CS - 1);
    const wx = baseX + lx;
    const wz = baseZ + lz;
    // 自顶向下寻找第一处叶子/木头, 在其下方垂生藤蔓
    for (let y = CH - 1; y > 30; y--) {
      const blk = chunk.getBlock(lx, y, lz);
      if (blk === B.TWILIGHT_LEAVES || blk === B.TWILIGHT_LOG) {
        const len = vineRng.int(2, 4);
        for (let v = 1; v <= len; v++) {
          world.setBlock(wx, y - v, wz, B.TWILIGHT_LEAVES, false);
        }
        break;
      }
    }
  }
}

// 暮色森林维度配置
const twilightConfig = {
  dimension: C.DIM.TWILIGHT,
  generateTerrain: generateTwilightTerrain,
  generateFeatures: generateTwilightFeatures,
  getBiomeAt: getTwilightBiome,
  getHeightAt: getTwilightHeight,
  skyColor: 0x241a33,     // 暗紫天空
  fogColor: 0x2e3a2a,     // 暗绿雾
  fogDensity: 0.013,      // 中等雾
  ambientLight: 0.42,     // 微弱环境光
  sunColor: 0x8fae6a,     // 暗绿暮色光
  sunIntensity: 0.5,
  waterLevel: TWILIGHT_WATER_LEVEL, // 沼泽水位
  hasSky: true,           // 暮色天空 (昏暗)
  gravity: 1.0,
};

// ============================================================
//  导出
// ============================================================

// 按维度 ID 索引的配置表, 供 World 直接消费
export const DIM_CONFIGS = {
  [C.DIM.NETHER]: netherConfig,
  [C.DIM.END]: endConfig,
  [C.DIM.HEAVEN]: heavenConfig,
  [C.DIM.TWILIGHT]: twilightConfig,
};

// 单独导出各维度配置, 便于灵活引用
export { netherConfig, endConfig, heavenConfig, twilightConfig };