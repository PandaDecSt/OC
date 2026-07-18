// ============================================================
// OurCraft - 游戏配置常量
// ============================================================

// 世界/区块参数
export const CHUNK_SIZE = 16;          // 区块宽深 (X, Z)
export const CHUNK_HEIGHT = 96;        // 区块高度 (Y)
export const RENDER_DISTANCE = 5;      // 渲染半径(区块)
export const WORLD_SEED = 1337;        // 默认世界种子

// 玩家参数
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_WIDTH = 0.6;
export const PLAYER_EYE = 1.6;
export const GRAVITY = 28;
export const JUMP_VELOCITY = 9.2;
export const WALK_SPEED = 6.5;
export const SPRINT_SPEED = 12;
export const FLY_SPEED = 20;
export const REACH_DISTANCE = 6;
export const FOV_NORMAL = 75;
export const FOV_SPRINT = 90;
export const SPRINT_FOV_LERP = 8;
export const DOUBLE_W_WINDOW = 0.35;
export const BLOCK_INTERACT_CD = 0.05;

// 维度 ID
export const DIM = {
  OVERWORLD: 0,
  NETHER: 1,
  END: 2,
  HEAVEN: 3,
  TWILIGHT: 4,
};

export const DIM_NAMES = {
  0: '主世界',
  1: '地狱',
  2: '末地群岛',
  3: '天堂',
  4: '暮色森林',
};

// 生物群系 ID (主世界32种)
export const BIOME = {
  PLAINS: 0,          // 平原
  FOREST: 1,          // 森林
  DESERT: 2,          // 沙漠
  TAIGA: 3,           // 针叶林
  TUNDRA: 4,          // 苔原(雪原)
  JUNGLE: 5,          // 丛林
  SAVANNA: 6,         // 稀树草原
  SWAMP: 7,           // 沼泽
  STONY_PEAKS: 8,     // 石峰(圆顶山)
  OCEAN: 9,           // 海洋
  BEACH: 10,          // 海滩
  MUSHROOM: 11,       // 蘑菇岛
  FLOWER_FOREST: 12,  // 繁花森林
  BIRCH_FOREST: 13,   // 白桦林
  DARK_FOREST: 14,    // 黑森林
  CHERRY_GROVE: 15,   // 樱花林
  DEEP_OCEAN: 16,     // 深海
  WARM_OCEAN: 17,     // 暖海
  FROZEN_OCEAN: 18,   // 冻洋
  MEADOW: 19,         // 草甸(山脚花海)
  GROVE: 20,          // 树林山脚(云杉斜坡)
  SNOWY_SLOPES: 21,   // 雪坡
  JAGGED_PEAKS: 22,   // 尖峰(锯齿山)
  FROZEN_PEAKS: 23,   // 冰封山峰
  VOLCANO: 24,        // 火山
  ENCHANTED_FOREST: 25, // 魔法森林
  MISTY_HIGHLANDS: 26, // 迷雾高地
  PETRIFIED_FOREST: 27, // 石化森林
  OASIS: 28,          // 绿洲
  ICE_SPIKES: 29,     // 冰刺平原
  REDWOOD_FOREST: 30, // 红木林
  WASTELAND: 31,      // 荒原
};

export const BIOME_NAMES = {
  0: '平原', 1: '森林', 2: '沙漠', 3: '针叶林',
  4: '苔原', 5: '丛林', 6: '稀树草原', 7: '沼泽',
  8: '石峰', 9: '海洋', 10: '海滩', 11: '蘑菇岛',
  12: '繁花森林', 13: '白桦林', 14: '黑森林', 15: '樱花林',
  16: '深海', 17: '暖海', 18: '冻洋',
  19: '草甸', 20: '树林山脚', 21: '雪坡', 22: '尖峰',
  23: '冰封山峰', 24: '火山', 25: '魔法森林', 26: '迷雾高地',
  27: '石化森林', 28: '绿洲', 29: '冰刺平原', 30: '红木林',
  31: '荒原',
};

// 结构 ID
export const STRUCT = {
  TOWN: 0,            // 城镇
  VILLAGE: 1,         // 村庄
  PORT: 2,            // 港口
  GUILD: 3,           // 公会大厅
  TEMPLE: 4,          // 神庙
  TOWER: 5,           // 巫师塔
  RUIN: 6,            // 遗迹废墟
  DUNGEON: 7,         // 地下城入口
  SHRINE: 8,          // 神龛
  WATCHTOWER: 9,      // 瞭望塔
  FARMHOUSE: 10,      // 农舍
  BLACKSMITH: 11,     // 铁匠铺
  LIGHTHOUSE: 12,     // 灯塔
  PYRAMID: 13,        // 沙漠金字塔
  WITCH_HUT: 14,      // 巫女小屋
  TAVERN: 15,         // 酒馆
  OUTPOST: 16,        // 哨站
  DRAGON_LAIR: 17,    // 龙巢
  ENCHANTED_TOWER: 18, // 魔法塔
  FROST_TEMPLE: 19,   // 冰霜神殿
  TREEHOUSE: 20,      // 树屋
  BATTLEFIELD: 21,    // 古战场
  DESERT_WELL: 22,    // 沙漠水井
};

// 方块 ID (全局唯一)
export const B = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  SAND: 5,
  WATER: 6,
  LOG_OAK: 7,
  LEAVES_OAK: 8,
  SNOW: 9,
  ICE: 10,
  BEDROCK: 11,
  COAL_ORE: 12,
  IRON_ORE: 13,
  GOLD_ORE: 14,
  DIAMOND_ORE: 15,
  GRAVEL: 16,
  CLAY: 17,
  LOG_BIRCH: 18,
  LEAVES_BIRCH: 19,
  LOG_SPRUCE: 20,
  LEAVES_SPRUCE: 21,
  LOG_JUNGLE: 22,
  LEAVES_JUNGLE: 23,
  CACTUS: 24,
  PUMPKIN: 25,
  FLOWER_RED: 26,
  FLOWER_YELLOW: 27,
  MUSHROOM: 28,
  TALL_GRASS: 29,
  SANDSTONE: 30,
  RED_SAND: 31,
  TERRACOTTA: 32,
  SNOW_BLOCK: 33,
  PACKED_ICE: 34,
  MOSSY_COBBLE: 35,
  BOOKSHELF: 36,
  CRAFTING_TABLE: 37,
  FURNACE: 38,
  PLANKS_OAK: 39,
  PLANKS_BIRCH: 40,
  PLANKS_SPRUCE: 41,
  GLASS: 42,
  BRICK: 43,
  STONE_BRICKS: 44,
  TORCH: 45,
  GLOWSTONE: 46,
  OBSIDIAN: 47,
  NETHERRACK: 48,
  SOUL_SAND: 49,
  LAVA: 50,
  NETHER_BRICKS: 51,
  QUARTZ_ORE: 52,
  MAGMA: 53,
  END_STONE: 54,
  PURPUR: 55,
  END_PORTAL: 56,
  CLOUD: 57,
  HOLY_STONE: 58,
  ANGELIC_LOG: 59,
  ANGELIC_LEAVES: 60,
  LIGHT_STONE: 61,
  TWILIGHT_LOG: 62,
  TWILIGHT_LEAVES: 63,
  MOSS_STONE: 64,
  FIREFLY_LOG: 65,
  DARKWOOD: 66,
  TWILIGHT_GRASS: 67,
  PLANKS_DARK: 68,
  GOLD_BLOCK: 69,
  IRON_BLOCK: 70,
  DIAMOND_BLOCK: 71,
  WOOL_WHITE: 72,
  WOOL_RED: 73,
  WOOL_BLUE: 74,
  WOOL_GREEN: 75,
  WOOL_BLACK: 76,
  WOOL_YELLOW: 77,
  MYCELIUM: 78,
  RED_MUSHROOM_BLOCK: 79,
  BROWN_MUSHROOM_BLOCK: 80,
  CHERRY_LOG: 81,
  CHERRY_LEAVES: 82,
  MUD: 83,
  COARSE_DIRT: 84,
  PODZOL: 85,
  BAMBOO: 86,
  LILY_PAD: 87,
  SEA_LANTERN: 88,
  PRISMARINE: 89,
  COBBLE_WALL: 90,
  WOOD_STAIRS: 91,
  BANNER: 92,
  BARREL: 93,
  CRATE: 94,
  HAY: 95,
  FARMLAND: 96,
  CROP_WHEAT: 97,
  LANTERN: 98,
  CAMPFIRE: 99,
  BELL: 100,
  AMETHYST: 101,
  RUBY_ORE: 102,
  SAPPHIRE_ORE: 103,
  MARBLE: 104,
  GRANITE: 105,
  DIORITE: 106,
  ANDESITE: 107,
  DEEPSLATE: 108,
  BED: 109,
  CHEST: 110,
  ANVIL: 111,
  CAULDRON: 112,
  BREWING_STAND: 113,
  ENCHANTING_TABLE: 114,
  NETHER_PORTAL: 115,
  END_PORTAL_FRAME: 116,
  TWILIGHT_PORTAL: 117,
  HEAVEN_PORTAL: 118,
};

export const BLOCK_COUNT = 120;

// 方块属性快捷查询
export function isSolid(id) {
  if (id === B.AIR || id === B.WATER || id === B.LAVA) return false;
  if (isCross(id)) return false;
  if (id === B.TORCH || id === B.LILY_PAD || id === B.CAMPFIRE ||
      id === B.FLOWER_RED || id === B.FLOWER_YELLOW || id === B.MUSHROOM) return false;
  return true;
}
export function isTransparent(id) {
  return id === B.AIR || id === B.WATER || id === B.LEAVES_OAK ||
    id === B.LEAVES_BIRCH || id === B.LEAVES_SPRUCE || id === B.LEAVES_JUNGLE ||
    id === B.LEAVES_JUNGLE || id === B.ANGELIC_LEAVES || id === B.TWILIGHT_LEAVES ||
    id === B.CHERRY_LEAVES || id === B.GLASS || id === B.ICE || id === B.TORCH ||
    id === B.FLOWER_RED || id === B.FLOWER_YELLOW || id === B.TALL_GRASS ||
    id === B.MUSHROOM || id === B.BAMBOO || id === B.LILY_PAD || id === B.CAMPFIRE;
}
export function isLiquid(id) {
  return id === B.WATER || id === B.LAVA;
}
export function isCross(id) {
  // 交叉形状植物 (花朵、草等)
  return id === B.FLOWER_RED || id === B.FLOWER_YELLOW || id === B.TALL_GRASS ||
    id === B.MUSHROOM || id === B.BAMBOO;
}
