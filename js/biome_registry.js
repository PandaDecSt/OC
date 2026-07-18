import { B } from './config.js';

const T = (o = {}) => ({
  ridgedAmp: 0, ridgedFreq: 0.004, ridgedOct: 4,
  ridgedAmp2: 0, ridgedFreq2: 0.012, ridgedOct2: 2,
  detailAmp: 3, microAmp: 1.5, swampClamp: false, volcanoCrater: false,
  ...o,
});

const V = (o = {}) => ({
  treeType: null, treeAttempts: 0,
  flowers: [], flowerChance: 0, grassChance: 0,
  canSnow: false, isOcean: false, isSwamp: false, isMountain: false,
  isMushroom: false, isDark: false, isDry: false, isDeepOcean: false,
  isWarmOcean: false, isFrozenOcean: false, isVolcano: false,
  isEnchanted: false, isMisty: false, isPetrified: false,
  isOasis: false, isIceSpikes: false, isRedwood: false, isWasteland: false,
  ...o,
});

export const BIOME_DEFS = [
  // 0: 平原
  {
    name: '平原', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 35, varH: 5,
    terrain: T(),
    vegetation: V({ treeType: 'oak', treeAttempts: 1, flowers: [B.FLOWER_RED, B.FLOWER_YELLOW], flowerChance: 0.06, grassChance: 0.08 }),
    climate: { cont: 0.48, temp: 0.48, moist: 0.20, pv: 0 },
    depth: 'lowland',
  },
  // 1: 森林
  {
    name: '森林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 37, varH: 6,
    terrain: T(),
    vegetation: V({ treeType: ['oak', 'birch'], treeAttempts: 12, flowers: [B.FLOWER_RED, B.FLOWER_YELLOW], flowerChance: 0.03, grassChance: 0.05 }),
    climate: { cont: 0.48, temp: 0.48, moist: 0.55, pv: 0 },
    depth: 'lowland',
  },
  // 2: 沙漠
  {
    name: '沙漠', surface: B.SAND, sub: B.SAND, underground: B.SANDSTONE,
    baseH: 34, varH: 4,
    terrain: T(),
    vegetation: V({ treeType: 'cactus', treeAttempts: 3, isDry: true }),
    climate: { cont: 0.48, temp: 0.80, moist: 0.10, pv: 0 },
    depth: 'lowland',
  },
  // 3: 针叶林
  {
    name: '针叶林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 39, varH: 7,
    terrain: T(),
    vegetation: V({ treeType: 'spruce', treeAttempts: 10, grassChance: 0.04, canSnow: true }),
    climate: { cont: 0.48, temp: 0.28, moist: 0.55, pv: 0 },
    depth: 'lowland',
  },
  // 4: 苔原
  {
    name: '苔原', surface: B.SNOW_BLOCK, sub: B.DIRT, underground: B.STONE,
    baseH: 36, varH: 5,
    terrain: T(),
    vegetation: V({ treeType: 'spruce', treeAttempts: 1, grassChance: 0.01, canSnow: true }),
    climate: { cont: 0.48, temp: 0.18, moist: 0.35, pv: 0 },
    depth: 'lowland',
  },
  // 5: 丛林
  {
    name: '丛林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 39, varH: 8,
    terrain: T(),
    vegetation: V({ treeType: ['jungle', 'jungle_bush'], treeAttempts: 20, flowers: [B.FLOWER_RED], flowerChance: 0.02, grassChance: 0.1 }),
    climate: { cont: 0.48, temp: 0.75, moist: 0.78, pv: 0 },
    depth: 'lowland',
  },
  // 6: 稀树草原
  {
    name: '稀树草原', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 35, varH: 4,
    terrain: T(),
    vegetation: V({ treeType: 'oak', treeAttempts: 1, flowers: [B.FLOWER_YELLOW], flowerChance: 0.04, grassChance: 0.12, isDry: true }),
    climate: { cont: 0.48, temp: 0.68, moist: 0.30, pv: 0 },
    depth: 'lowland',
  },
  // 7: 沼泽
  {
    name: '沼泽', surface: B.GRASS, sub: B.MUD, underground: B.STONE,
    baseH: 31, varH: 1,
    terrain: T({ swampClamp: true, detailAmp: 1 }),
    vegetation: V({ treeType: 'swamp_oak', treeAttempts: 4, grassChance: 0.08, isSwamp: true }),
    climate: { cont: 0.48, temp: 0.52, moist: 0.88, pv: 0 },
    depth: 'lowland',
  },
  // 8: 石峰 (Stony Peaks - 圆顶山)
  {
    name: '石峰', surface: B.STONE, sub: B.STONE, underground: B.STONE,
    baseH: 65, varH: 18,
    terrain: T({ ridgedAmp: 15, ridgedFreq: 0.004, ridgedOct: 4, ridgedAmp2: 5, ridgedFreq2: 0.012, ridgedOct2: 2 }),
    vegetation: V({ treeType: 'spruce', treeAttempts: 2, grassChance: 0.02, isMountain: true }),
    climate: { cont: 0.75, temp: 0.62, moist: 0.25, pv: 0.30 },
    depth: 'mountain',
  },
  // 9: 海洋
  {
    name: '海洋', surface: B.SAND, sub: B.SAND, underground: B.STONE,
    baseH: 16, varH: 5,
    terrain: T(),
    vegetation: V({ isOcean: true }),
    climate: { cont: 0.22, temp: 0.50, moist: 0.50, pv: 0 },
    depth: 'ocean',
  },
  // 10: 海滩
  {
    name: '海滩', surface: B.SAND, sub: B.SAND, underground: B.STONE,
    baseH: 31, varH: 1,
    terrain: T(),
    vegetation: V(),
    climate: { cont: 0.34, temp: 0.50, moist: 0.30, pv: 0 },
    depth: 'beach',
  },
  // 11: 蘑菇岛
  {
    name: '蘑菇岛', surface: B.MYCELIUM, sub: B.DIRT, underground: B.STONE,
    baseH: 35, varH: 5,
    terrain: T(),
    vegetation: V({ treeType: 'mushroom', treeAttempts: 4, grassChance: 0.03, isMushroom: true }),
    climate: { cont: 0.52, temp: 0.48, moist: 0.55, pv: 0.25 },
    depth: 'lowland',
  },
  // 12: 繁花森林
  {
    name: '繁花森林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 36, varH: 6,
    terrain: T(),
    vegetation: V({ treeType: ['oak', 'birch'], treeAttempts: 6, flowers: [B.FLOWER_RED, B.FLOWER_YELLOW], flowerChance: 0.15, grassChance: 0.05 }),
    climate: { cont: 0.48, temp: 0.50, moist: 0.55, pv: 0.35 },
    depth: 'lowland',
  },
  // 13: 白桦林
  {
    name: '白桦林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 37, varH: 6,
    terrain: T(),
    vegetation: V({ treeType: 'birch', treeAttempts: 10, flowers: [B.FLOWER_YELLOW], flowerChance: 0.03, grassChance: 0.04 }),
    climate: { cont: 0.48, temp: 0.48, moist: 0.55, pv: 0.15 },
    depth: 'lowland',
  },
  // 14: 黑森林
  {
    name: '黑森林', surface: B.PODZOL, sub: B.DIRT, underground: B.STONE,
    baseH: 38, varH: 7,
    terrain: T(),
    vegetation: V({ treeType: 'dark_oak', treeAttempts: 10, grassChance: 0.01, isDark: true }),
    climate: { cont: 0.48, temp: 0.45, moist: 0.60, pv: -0.35 },
    depth: 'lowland',
  },
  // 15: 樱花林
  {
    name: '樱花林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 36, varH: 5,
    terrain: T(),
    vegetation: V({ treeType: 'cherry', treeAttempts: 8, flowers: [B.FLOWER_RED], flowerChance: 0.05, grassChance: 0.04 }),
    climate: { cont: 0.48, temp: 0.52, moist: 0.55, pv: -0.15 },
    depth: 'lowland',
  },
  // 16: 深海
  {
    name: '深海', surface: B.CLAY, sub: B.SAND, underground: B.STONE,
    baseH: 8, varH: 4,
    terrain: T(),
    vegetation: V({ isOcean: true, isDeepOcean: true }),
    climate: { cont: 0.08, temp: 0.50, moist: 0.50, pv: 0 },
    depth: 'ocean',
  },
  // 17: 暖海
  {
    name: '暖海', surface: B.SAND, sub: B.SAND, underground: B.STONE,
    baseH: 20, varH: 4,
    terrain: T(),
    vegetation: V({ isOcean: true, isWarmOcean: true }),
    climate: { cont: 0.22, temp: 0.80, moist: 0.50, pv: 0 },
    depth: 'ocean',
  },
  // 18: 冻洋
  {
    name: '冻洋', surface: B.PACKED_ICE, sub: B.SAND, underground: B.STONE,
    baseH: 14, varH: 4,
    terrain: T(),
    vegetation: V({ isOcean: true, isFrozenOcean: true }),
    climate: { cont: 0.18, temp: 0.20, moist: 0.40, pv: 0 },
    depth: 'ocean',
  },
  // 19: 草甸 (Meadow - 山脚花海)
  {
    name: '草甸', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 45, varH: 8,
    terrain: T({ detailAmp: 5 }),
    vegetation: V({ treeType: 'oak', treeAttempts: 2, flowers: [B.FLOWER_RED, B.FLOWER_YELLOW], flowerChance: 0.12, grassChance: 0.15 }),
    climate: { cont: 0.68, temp: 0.50, moist: 0.45, pv: -0.30 },
    depth: 'mountain',
  },
  // 20: 树林山脚 (Grove - 云杉斜坡)
  {
    name: '树林山脚', surface: B.PODZOL, sub: B.DIRT, underground: B.STONE,
    baseH: 48, varH: 10,
    terrain: T({ detailAmp: 5 }),
    vegetation: V({ treeType: 'spruce', treeAttempts: 8, grassChance: 0.03, canSnow: true }),
    climate: { cont: 0.68, temp: 0.28, moist: 0.55, pv: -0.10 },
    depth: 'mountain',
  },
  // 21: 雪坡 (Snowy Slopes)
  {
    name: '雪坡', surface: B.SNOW_BLOCK, sub: B.DIRT, underground: B.STONE,
    baseH: 55, varH: 12,
    terrain: T({ ridgedAmp: 10, ridgedFreq: 0.005, ridgedOct: 3 }),
    vegetation: V({ treeType: 'spruce', treeAttempts: 1, canSnow: true, isMountain: true }),
    climate: { cont: 0.72, temp: 0.18, moist: 0.40, pv: 0.10 },
    depth: 'mountain',
  },
  // 22: 尖峰 (Jagged Peaks - 锯齿山)
  {
    name: '尖峰', surface: B.STONE, sub: B.STONE, underground: B.STONE,
    baseH: 75, varH: 30,
    terrain: T({ ridgedAmp: 40, ridgedFreq: 0.003, ridgedOct: 5, ridgedAmp2: 15, ridgedFreq2: 0.01, ridgedOct2: 3, detailAmp: 5 }),
    vegetation: V({ isMountain: true }),
    climate: { cont: 0.80, temp: 0.40, moist: 0.30, pv: 0.70 },
    depth: 'mountain',
  },
  // 23: 冰封山峰 (Frozen Peaks)
  {
    name: '冰封山峰', surface: B.PACKED_ICE, sub: B.STONE, underground: B.STONE,
    baseH: 70, varH: 22,
    terrain: T({ ridgedAmp: 25, ridgedFreq: 0.004, ridgedOct: 4, ridgedAmp2: 10, ridgedFreq2: 0.012, ridgedOct2: 2 }),
    vegetation: V({ canSnow: true, isMountain: true }),
    climate: { cont: 0.78, temp: 0.15, moist: 0.35, pv: 0.50 },
    depth: 'mountain',
  },
  // 24: 火山 (Volcano)
  {
    name: '火山', surface: B.STONE, sub: B.STONE, underground: B.STONE,
    baseH: 60, varH: 15,
    terrain: T({ ridgedAmp: 30, ridgedFreq: 0.003, ridgedOct: 4, ridgedAmp2: 12, ridgedFreq2: 0.01, ridgedOct2: 2, volcanoCrater: true }),
    vegetation: V({ isVolcano: true, isMountain: true }),
    climate: { cont: 0.85, temp: 0.92, moist: 0.08, pv: 0.50 },
    depth: 'mountain',
  },
  // 25: 魔法森林 (Enchanted Forest)
  {
    name: '魔法森林', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 38, varH: 6,
    terrain: T(),
    vegetation: V({ treeType: ['oak', 'birch'], treeAttempts: 8, flowers: [B.FLOWER_RED, B.FLOWER_YELLOW], flowerChance: 0.08, grassChance: 0.06, isEnchanted: true }),
    climate: { cont: 0.48, temp: 0.55, moist: 0.65, pv: 0.55 },
    depth: 'lowland',
  },
  // 26: 迷雾高地 (Misty Highlands)
  {
    name: '迷雾高地', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 50, varH: 10,
    terrain: T({ ridgedAmp: 8, ridgedFreq: 0.005, ridgedOct: 3, detailAmp: 5 }),
    vegetation: V({ treeType: 'spruce', treeAttempts: 3, grassChance: 0.10, isMisty: true }),
    climate: { cont: 0.60, temp: 0.40, moist: 0.70, pv: -0.20 },
    depth: 'highland',
  },
  // 27: 石化森林 (Petrified Forest)
  {
    name: '石化森林', surface: B.COARSE_DIRT, sub: B.STONE, underground: B.STONE,
    baseH: 36, varH: 5,
    terrain: T(),
    vegetation: V({ treeType: 'petrified', treeAttempts: 6, isPetrified: true }),
    climate: { cont: 0.48, temp: 0.65, moist: 0.12, pv: -0.45 },
    depth: 'lowland',
  },
  // 28: 绿洲 (Oasis)
  {
    name: '绿洲', surface: B.GRASS, sub: B.DIRT, underground: B.STONE,
    baseH: 32, varH: 2,
    terrain: T(),
    vegetation: V({ treeType: 'oak', treeAttempts: 3, flowers: [B.FLOWER_YELLOW], flowerChance: 0.05, grassChance: 0.10, isOasis: true }),
    climate: { cont: 0.42, temp: 0.80, moist: 0.90, pv: -0.30 },
    depth: 'lowland',
  },
  // 29: 冰刺平原 (Ice Spikes)
  {
    name: '冰刺平原', surface: B.SNOW_BLOCK, sub: B.PACKED_ICE, underground: B.STONE,
    baseH: 36, varH: 4,
    terrain: T(),
    vegetation: V({ canSnow: true, isIceSpikes: true }),
    climate: { cont: 0.48, temp: 0.10, moist: 0.40, pv: 0.50 },
    depth: 'lowland',
  },
  // 30: 红木林 (Redwood Forest)
  {
    name: '红木林', surface: B.PODZOL, sub: B.DIRT, underground: B.STONE,
    baseH: 40, varH: 8,
    terrain: T({ detailAmp: 5 }),
    vegetation: V({ treeType: 'redwood', treeAttempts: 5, grassChance: 0.03, isRedwood: true }),
    climate: { cont: 0.52, temp: 0.55, moist: 0.72, pv: 0.10 },
    depth: 'lowland',
  },
  // 31: 荒原 (Wasteland)
  {
    name: '荒原', surface: B.COARSE_DIRT, sub: B.GRAVEL, underground: B.STONE,
    baseH: 33, varH: 3,
    terrain: T({ detailAmp: 2, microAmp: 0.8 }),
    vegetation: V({ isWasteland: true }),
    climate: { cont: 0.48, temp: 0.68, moist: 0.05, pv: -0.55 },
    depth: 'lowland',
  },
];