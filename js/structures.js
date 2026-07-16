// ============================================================
// OurCraft - 结构生成系统 (16种西幻风格建筑/遗迹)
// ============================================================
import * as C from './config.js';
import { RNG } from './noise.js';

// ---- 辅助函数 ----
function fill(world, x1, y1, z1, x2, y2, z2, id) {
  for (let y = y1; y <= y2; y++)
    for (let z = z1; z <= z2; z++)
      for (let x = x1; x <= x2; x++)
        world.setBlock(x, y, z, id, false);
}

function shell(world, x1, y1, z1, x2, y2, z2, id) {
  // 空心盒: 仅外壳
  for (let y = y1; y <= y2; y++)
    for (let z = z1; z <= z2; z++)
      for (let x = x1; x <= x2; x++) {
        if (x === x1 || x === x2 || y === y1 || y === y2 || z === z1 || z === z2)
          world.setBlock(x, y, z, id, false);
      }
}

function set(world, x, y, z, id) { world.setBlock(x, y, z, id, false); }

// 简单屋顶(三角)
function roof(world, cx, cy, cz, w, d, id) {
  for (let i = 0; i <= Math.floor(w / 2); i++) {
    for (let z = cz - d; z <= cz + d; z++) {
      for (let x = cx - (w - i); x <= cx + (w - i); x++) {
        set(world, x, cy + i, z, id);
      }
    }
  }
}

// 门窗开口
function doorWay(world, x, y, z) {
  set(world, x, y, z, C.B.AIR, false);
  set(world, x, y + 1, z, C.B.AIR, false);
}
function window(world, x, y, z) {
  set(world, x, y, z, C.B.GLASS, false);
}

// ============================================================
// 1. 城镇 Town
// ============================================================
function buildTown(world, x, y, z, rng) {
  const R = 12;
  // 地面铺石
  fill(world, x - R, y - 1, z - R, x + R, y - 1, z + R, C.B.STONE_BRICKS);
  // 中央喷泉
  fill(world, x - 2, y, z - 2, x + 2, y, z + 2, C.B.WATER);
  shell(world, x - 3, y - 1, z - 3, x + 3, y + 2, z + 3, C.B.STONE_BRICKS);
  fill(world, x - 2, y, z - 2, x + 2, y, z + 2, C.B.WATER);
  set(world, x, y + 1, z, C.B.GLOWSTONE);
  // 周围4座房子
  const houses = [[x - 9, z - 9], [x + 6, z - 9], [x - 9, z + 6], [x + 6, z + 6]];
  for (const [hx, hz] of houses) buildHouse(world, hx, y, hz, rng);
  // 城墙
  const wallH = 4;
  for (let i = -R; i <= R; i++) {
    set(world, x + i, y, z - R, C.B.STONE_BRICKS);
    set(world, x + i, y + 1, z - R, C.B.STONE_BRICKS);
    set(world, x + i, y + 2, z - R, C.B.STONE_BRICKS);
    set(world, x + i, y + wallH, z - R, C.B.STONE_BRICKS);
    set(world, x + i, y, z + R, C.B.STONE_BRICKS);
    set(world, x + i, y + 1, z + R, C.B.STONE_BRICKS);
    set(world, x + i, y + 2, z + R, C.B.STONE_BRICKS);
    set(world, x + i, y + wallH, z + R, C.B.STONE_BRICKS);
    set(world, x - R, y, z + i, C.B.STONE_BRICKS);
    set(world, x - R, y + 1, z + i, C.B.STONE_BRICKS);
    set(world, x - R, y + 2, z + i, C.B.STONE_BRICKS);
    set(world, x - R, y + wallH, z + i, C.B.STONE_BRICKS);
    set(world, x + R, y, z + i, C.B.STONE_BRICKS);
    set(world, x + R, y + 1, z + i, C.B.STONE_BRICKS);
    set(world, x + R, y + 2, z + i, C.B.STONE_BRICKS);
    set(world, x + R, y + wallH, z + i, C.B.STONE_BRICKS);
  }
  // 城门
  doorWay(world, x, y + 1, z - R);
  doorWay(world, x, y + 1, z + R);
  // 旗帜
  set(world, x, y + 5, z, C.B.WOOL_RED);
}

// 通用小屋
function buildHouse(world, x, y, z, rng) {
  const w = 4, d = 4, h = 4;
  shell(world, x, y, z, x + w, y + h, z + d, C.B.PLANKS_OAK);
  fill(world, x, y, z, x + w, y, z + d, C.B.PLANKS_OAK);
  roof(world, x + w / 2, y + h + 1, z + d / 2, w, d / 2, C.B.WOOD_STAIRS);
  doorWay(world, x + 2, y + 1, z);
  window(world, x, y + 2, z + 2);
  window(world, x + w, y + 2, z + 2);
  set(world, x + 1, y + 1, z + 1, C.B.TORCH);
  set(world, x + 3, y + 1, z + 3, C.B.BED);
  set(world, x + 1, y + 1, z + 3, C.B.CRAFTING_TABLE);
}

// ============================================================
// 2. 村庄 Village
// ============================================================
function buildVillage(world, x, y, z, rng) {
  // 3-5座小屋围绕水井
  const wellX = x, wellZ = z;
  fill(world, wellX - 1, y - 3, wellZ - 1, wellX + 1, y, wellZ + 1, C.B.WATER);
  shell(world, wellX - 2, y, wellZ - 2, wellX + 2, y + 3, wellZ + 2, C.B.COBBLESTONE);
  fill(world, wellX - 1, y - 3, wellZ - 1, wellX + 1, y, wellZ + 1, C.B.WATER);
  set(world, wellX, y + 4, wellZ, C.B.WOOL_GREEN);
  // 路径
  fill(world, x - 8, y - 1, z, x + 8, y - 1, z, C.B.GRAVEL);
  fill(world, x, y - 1, z - 8, x, y - 1, z + 8, C.B.GRAVEL);
  // 农舍
  buildHouse(world, x - 8, y, z - 6, rng);
  buildHouse(world, x + 5, y, z - 6, rng);
  buildHouse(world, x - 8, y, z + 4, rng);
}

// ============================================================
// 3. 港口 Port
// ============================================================
function buildPort(world, x, y, z, rng) {
  // 栈桥
  fill(world, x - 2, y - 1, z, x + 8, y - 1, z + 6, C.B.PLANKS_OAK);
  for (let i = -2; i <= 8; i += 2)
    for (let j = 0; j <= 6; j += 2)
      set(world, x + i, y - 3, z + j, C.B.LOG_OAK);
  // 货箱
  set(world, x + 2, y, z + 1, C.B.CRATE);
  set(world, x + 2, y + 1, z + 1, C.B.CRATE);
  set(world, x + 4, y, z + 3, C.B.BARREL);
  set(world, x + 5, y, z + 2, C.B.CRATE);
  // 小船
  shell(world, x + 6, y, z + 2, x + 9, y + 1, z + 4, C.B.PLANKS_SPRUCE);
  set(world, x + 7, y + 2, z + 3, C.B.LOG_OAK);
  // 灯塔
  buildLighthouse(world, x - 4, y, z + 3, rng);
}

// ============================================================
// 4. 公会大厅 Guild Hall
// ============================================================
function buildGuild(world, x, y, z, rng) {
  const w = 10, d = 8, h = 6;
  shell(world, x, y, z, x + w, y + h, z + d, C.B.STONE_BRICKS);
  fill(world, x, y, z, x + w, y, z + d, C.B.STONE_BRICKS);
  // 二楼地板
  fill(world, x, y + 3, z, x + w, y + 3, z + d, C.B.PLANKS_OAK);
  // 大门
  doorWay(world, x + w / 2, y + 1, z);
  set(world, x + w / 2, y + 3, z, C.B.GLOWSTONE);
  // 窗户
  for (let i = 1; i < w; i += 2) {
    window(world, x + i, y + 2, z);
    window(world, x + i, y + 5, z);
  }
  // 旗帜
  for (let i = 1; i < w; i += 3) set(world, x + i, y + 6, z, C.B.BANNER);
  // 会议桌
  fill(world, x + 2, y + 1, z + 2, x + 8, y + 1, z + 6, C.B.PLANKS_OAK);
  // 武器架/宝箱
  set(world, x + 1, y + 1, z + 1, C.B.CHEST);
  set(world, x + 9, y + 1, z + 1, C.B.ANVIL);
  set(world, x + 1, y + 1, z + 7, C.B.CRAFTING_TABLE);
  set(world, x + 9, y + 1, z + 7, C.B.FURNACE);
  // 火把照明
  set(world, x + 1, y + 2, z + 1, C.B.TORCH);
  set(world, x + 9, y + 2, z + 7, C.B.TORCH);
  set(world, x + 5, y + 4, z + 1, C.B.LANTERN);
}

// ============================================================
// 5. 神庙 Temple
// ============================================================
function buildTemple(world, x, y, z, rng) {
  // 基座
  fill(world, x - 6, y - 1, z - 6, x + 6, y - 1, z + 6, C.B.STONE_BRICKS);
  // 8根柱子
  const cols = [[-5, -5], [0, -5], [5, -5], [-5, 0], [5, 0], [-5, 5], [0, 5], [5, 5]];
  for (const [dx, dz] of cols) {
    for (let dy = 0; dy < 6; dy++) set(world, x + dx, y + dy, z + dz, C.B.STONE_BRICKS);
  }
  // 屋顶
  fill(world, x - 6, y + 6, z - 6, x + 6, y + 6, z + 6, C.B.STONE_BRICKS);
  fill(world, x - 5, y + 7, z - 5, x + 5, y + 7, z + 5, C.B.STONE_BRICKS);
  // 祭坛
  fill(world, x - 1, y, z - 1, x + 1, y, z + 1, C.B.GOLD_BLOCK);
  set(world, x, y + 1, z, C.B.ENCHANTING_TABLE);
  // 火把
  for (const [dx, dz] of cols) set(world, x + dx, y + 6, z + dz, C.B.TORCH);
  // 入口
  doorWay(world, x, y + 1, z - 6);
}

// ============================================================
// 6. 巫师塔 Wizard Tower
// ============================================================
function buildWizardTower(world, x, y, z, rng) {
  const r = 4, h = 18;
  // 圆形塔(用方块近似)
  for (let dy = 0; dy < h; dy++) {
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > r - 1 && d <= r) set(world, x + dx, y + dy, z + dz, C.B.STONE_BRICKS);
      }
  }
  // 楼层地板
  for (let fy = 0; fy < h; fy += 6) {
    for (let dz = -r + 1; dz <= r - 1; dz++)
      for (let dx = -r + 1; dx <= r - 1; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d <= r - 1.5) set(world, x + dx, y + fy, z + dz, C.B.PLANKS_SPRUCE);
      }
  }
  // 尖顶
  for (let i = 0; i < 4; i++) {
    for (let dz = -r + i; dz <= r - i; dz++)
      for (let dx = -r + i; dx <= r - i; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > r - i - 1 && d <= r - i) set(world, x + dx, y + h + i, z + dz, C.B.PLANKS_SPRUCE);
      }
  }
  // 内部陈设
  set(world, x, y + 1, z, C.B.BOOKSHELF);
  set(world, x + 1, y + 1, z, C.B.BOOKSHELF);
  set(world, x, y + 1, z + 1, C.B.BREWING_STAND);
  set(world, x, y + 1, z - 1, C.B.CAULDRON);
  set(world, x, y + 7, z, C.B.ENCHANTING_TABLE);
  set(world, x, y + 7, z + 1, C.B.GLOWSTONE);
  set(world, x, y + 13, z, C.B.CHEST);
  // 门
  doorWay(world, x, y + 1, z + r);
  // 窗户
  for (let fy = 2; fy < h; fy += 4) set(world, x, y + fy, z + r, C.B.GLASS);
}

// ============================================================
// 7. 遗迹废墟 Ruin
// ============================================================
function buildRuin(world, x, y, z, rng) {
  // 破碎墙壁
  const walls = [[-4, -4, 4, -4], [-4, 4, 4, 4], [-4, -4, -4, 4], [4, -4, 4, 4]];
  for (const [x1, z1, x2, z2] of walls) {
    const len = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1));
    for (let i = 0; i <= len; i++) {
      const px = x1 + (x2 - x1) * i / len;
      const pz = z1 + (z2 - z1) * i / len;
      const h = rng.int(1, 4);
      for (let dy = 0; dy < h; dy++)
        set(world, x + px, y + dy, z + pz, rng.chance(0.5) ? C.B.MOSSY_COBBLE : C.B.COBBLESTONE);
    }
  }
  // 倒塌的柱子
  for (let i = 0; i < 3; i++) {
    const cx = x + rng.int(-3, 3), cz = z + rng.int(-3, 3);
    set(world, cx, y, cz, C.B.STONE_BRICKS);
    if (rng.chance(0.5)) set(world, cx, y + 1, cz, C.B.STONE_BRICKS);
  }
  // 宝箱
  set(world, x, y, z, C.B.CHEST);
  set(world, x, y + 2, z, C.B.TORCH);
}

// ============================================================
// 8. 地下城入口 Dungeon Entrance
// ============================================================
function buildDungeon(world, x, y, z, rng) {
  // 入口建筑
  shell(world, x - 3, y, z - 3, x + 3, y + 4, z + 3, C.B.STONE_BRICKS);
  fill(world, x - 3, y, z - 3, x + 3, y, z + 3, C.B.STONE_BRICKS);
  // 向下挖的楼梯
  for (let i = 0; i < 8; i++) {
    fill(world, x - 1, y - i, z, x + 1, y - i, z, C.B.AIR);
    fill(world, x - 1, y - i - 1, z, x + 1, y - i - 1, z, C.B.MOSSY_COBBLE);
  }
  // 苔石墙
  fill(world, x - 3, y, z - 3, x + 3, y + 4, z - 3, C.B.MOSSY_COBBLE);
  // 宝箱与刷怪感
  set(world, x, y - 8, z, C.B.CHEST);
  set(world, x + 2, y - 8, z, C.B.MOSSY_COBBLE);
  set(world, x - 2, y - 8, z, C.B.MOSSY_COBBLE);
  // 火把
  set(world, x, y + 4, z - 3, C.B.TORCH);
  set(world, x - 3, y + 2, z, C.B.TORCH);
  set(world, x + 3, y + 2, z, C.B.TORCH);
}

// ============================================================
// 9. 神龛 Shrine
// ============================================================
function buildShrine(world, x, y, z, rng) {
  // 小型基座
  fill(world, x - 2, y - 1, z - 2, x + 2, y - 1, z + 2, C.B.STONE_BRICKS);
  fill(world, x - 1, y, z - 1, x + 1, y, z + 1, C.B.STONE_BRICKS);
  // 中心光石
  set(world, x, y + 1, z, C.B.GLOWSTONE);
  set(world, x, y + 2, z, C.B.LIGHT_STONE);
  // 柱子
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    set(world, x + dx, y, z + dz, C.B.STONE_BRICKS);
    set(world, x + dx, y + 1, z + dz, C.B.STONE_BRICKS);
    set(world, x + dx, y + 2, z + dz, C.B.GLOWSTONE);
  }
  // 花朵装饰
  for (let i = 0; i < 6; i++) {
    const dx = rng.int(-3, 3), dz = rng.int(-3, 3);
    set(world, x + dx, y, z + dz, rng.pick([C.B.FLOWER_RED, C.B.FLOWER_YELLOW]));
  }
}

// ============================================================
// 10. 瞭望塔 Watchtower
// ============================================================
function buildWatchtower(world, x, y, z, rng) {
  // 4x4塔身
  shell(world, x, y, z, x + 3, y + 8, z + 3, C.B.PLANKS_SPRUCE);
  fill(world, x, y, z, x + 3, y, z + 3, C.B.PLANKS_SPRUCE);
  // 观景平台
  fill(world, x - 1, y + 8, z - 1, x + 4, y + 8, z + 4, C.B.PLANKS_SPRUCE);
  // 围栏
  for (let i = -1; i <= 4; i++) {
    set(world, x + i, y + 9, z - 1, C.B.COBBLE_WALL);
    set(world, x + i, y + 9, z + 4, C.B.COBBLE_WALL);
    set(world, x - 1, y + 9, z + i, C.B.COBBLE_WALL);
    set(world, x + 4, y + 9, z + i, C.B.COBBLE_WALL);
  }
  // 屋顶
  fill(world, x, y + 10, z, x + 3, y + 10, z + 3, C.B.WOOD_STAIRS);
  set(world, x + 1, y + 11, z + 1, C.B.WOOL_RED);
  // 入口
  doorWay(world, x + 1, y + 1, z);
  // 火把
  set(world, x, y + 4, z, C.B.TORCH);
  set(world, x + 3, y + 4, z + 3, C.B.TORCH);
}

// ============================================================
// 11. 农舍 Farmhouse
// ============================================================
function buildFarmhouse(world, x, y, z, rng) {
  // 房子
  shell(world, x, y, z, x + 5, y + 3, z + 5, C.B.PLANKS_OAK);
  fill(world, x, y, z, x + 5, y, z + 5, C.B.PLANKS_OAK);
  roof(world, x + 2, y + 4, z + 2, 2, 2, C.B.WOOD_STAIRS);
  doorWay(world, x + 2, y + 1, z);
  window(world, x, y + 2, z + 2);
  set(world, x + 1, y + 1, z + 1, C.B.BED);
  set(world, x + 4, y + 1, z + 1, C.B.CRAFTING_TABLE);
  // 农田
  fill(world, x, y, z + 6, x + 5, y, z + 11, C.B.FARMLAND);
  for (let dz = 7; dz <= 11; dz++)
    for (let dx = 1; dx <= 4; dx++)
      set(world, x + dx, y + 1, z + dz, C.B.CROP_WHEAT);
  // 干草与水
  set(world, x + 6, y, z + 8, C.B.HAY);
  set(world, x + 6, y + 1, z + 8, C.B.HAY);
  set(world, x + 3, y, z + 6, C.B.WATER);
}

// ============================================================
// 12. 铁匠铺 Blacksmith
// ============================================================
function buildBlacksmith(world, x, y, z, rng) {
  shell(world, x, y, z, x + 6, y + 4, z + 6, C.B.COBBLESTONE);
  fill(world, x, y, z, x + 6, y, z + 6, C.B.COBBLESTONE);
  roof(world, x + 3, y + 5, z + 3, 3, 3, C.B.STONE_BRICKS);
  doorWay(world, x + 3, y + 1, z);
  // 熔炉区
  fill(world, x + 1, y + 1, z + 1, x + 2, y + 2, z + 2, C.B.STONE_BRICKS);
  set(world, x + 1, y + 3, z + 1, C.B.LAVA);
  set(world, x + 2, y + 3, z + 2, C.B.MAGMA);
  // 铁砧与宝箱
  set(world, x + 4, y + 1, z + 1, C.B.ANVIL);
  set(world, x + 5, y + 1, z + 1, C.B.CHEST);
  set(world, x + 4, y + 1, z + 3, C.B.CRAFTING_TABLE);
  set(world, x + 5, y + 1, z + 3, C.B.FURNACE);
  // 烟囱
  for (let dy = 0; dy < 6; dy++)
    shell(world, x + 5, y + 4 + dy, z + 5, x + 6, y + 4 + dy, z + 6, C.B.STONE_BRICKS);
  set(world, x + 5, y + 10, z + 5, C.B.GLOWSTONE);
}

// ============================================================
// 13. 灯塔 Lighthouse
// ============================================================
function buildLighthouse(world, x, y, z, rng) {
  const h = 16, r = 3;
  for (let dy = 0; dy < h; dy++) {
    const cr = Math.max(1, r - Math.floor(dy / 6));
    for (let dz = -cr; dz <= cr; dz++)
      for (let dx = -cr; dx <= cr; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > cr - 1 && d <= cr)
          set(world, x + dx, y + dy, z + dz, (dy % 4 < 2) ? C.B.WOOL_WHITE : C.B.WOOL_RED);
      }
  }
  // 顶部灯室
  shell(world, x - 2, y + h, z - 2, x + 2, y + h + 3, z + 2, C.B.GLASS);
  fill(world, x - 1, y + h + 1, z - 1, x + 1, y + h + 2, z + 1, C.B.SEA_LANTERN);
  set(world, x, y + h + 3, z, C.B.GLOWSTONE);
  // 门
  doorWay(world, x, y + 1, z + r);
}

// ============================================================
// 14. 沙漠金字塔 Desert Pyramid
// ============================================================
function buildPyramid(world, x, y, z, rng) {
  const size = 8;
  for (let layer = 0; layer < size; layer++) {
    const half = size - layer;
    for (let dz = -half; dz <= half; dz++)
      for (let dx = -half; dx <= half; dx++) {
        if (Math.abs(dx) <= half && Math.abs(dz) <= half)
          set(world, x + dx, y + layer, z + dz, C.B.SANDSTONE);
      }
  }
  // 内部墓室
  fill(world, x - 2, y + 2, z - 2, x + 2, y + 4, z + 2, C.B.AIR);
  set(world, x, y + 2, z, C.B.CHEST);
  set(world, x - 2, y + 3, z, C.B.TORCH);
  set(world, x + 2, y + 3, z, C.B.TORCH);
  // 陷阱感
  set(world, x, y + 1, z - 2, C.B.TERRACOTTA);
}

// ============================================================
// 15. 巫女小屋 Witch Hut
// ============================================================
function buildWitchHut(world, x, y, z, rng) {
  // 高脚屋
  set(world, x - 2, y - 3, z - 2, C.B.LOG_SPRUCE);
  set(world, x + 2, y - 3, z - 2, C.B.LOG_SPRUCE);
  set(world, x - 2, y - 3, z + 2, C.B.LOG_SPRUCE);
  set(world, x + 2, y - 3, z + 2, C.B.LOG_SPRUCE);
  // 屋身
  shell(world, x - 2, y, z - 2, x + 2, y + 3, z + 2, C.B.PLANKS_SPRUCE);
  fill(world, x - 2, y, z - 2, x + 2, y, z + 2, C.B.PLANKS_SPRUCE);
  // 尖顶
  for (let i = 0; i <= 3; i++) {
    for (let dz = -3 + i; dz <= 3 - i; dz++)
      for (let dx = -3 + i; dx <= 3 - i; dx++)
        set(world, x + dx, y + 3 + i, z + dz, C.B.PLANKS_SPRUCE);
  }
  // 内部
  set(world, x - 1, y + 1, z - 1, C.B.CAULDRON);
  set(world, x + 1, y + 1, z - 1, C.B.BREWING_STAND);
  set(world, x, y + 1, z + 1, C.B.CHEST);
  set(world, x, y + 2, z, C.B.TORCH);
  // 蘑菇装饰
  set(world, x - 3, y, z, C.B.MUSHROOM);
  set(world, x + 3, y, z, C.B.MUSHROOM);
}

// ============================================================
// 16. 酒馆 Tavern
// ============================================================
function buildTavern(world, x, y, z, rng) {
  shell(world, x, y, z, x + 8, y + 4, z + 6, C.B.PLANKS_OAK);
  fill(world, x, y, z, x + 8, y, z + 6, C.B.PLANKS_OAK);
  roof(world, x + 4, y + 5, z + 3, 4, 3, C.B.WOOD_STAIRS);
  // 大门
  doorWay(world, x + 4, y + 1, z);
  set(world, x + 4, y + 3, z, C.B.GLOWSTONE);
  // 吧台
  fill(world, x + 1, y + 1, z + 1, x + 6, y + 1, z + 1, C.B.PLANKS_SPRUCE);
  set(world, x + 2, y + 1, z, C.B.BARREL);
  set(world, x + 5, y + 1, z, C.B.BARREL);
  // 桌椅
  set(world, x + 2, y + 1, z + 4, C.B.CRAFTING_TABLE);
  set(world, x + 6, y + 1, z + 4, C.B.CRAFTING_TABLE);
  // 二楼卧室
  fill(world, x, y + 3, z, x + 8, y + 3, z + 6, C.B.PLANKS_OAK);
  set(world, x + 1, y + 4, z + 1, C.B.BED);
  set(world, x + 7, y + 4, z + 1, C.B.BED);
  set(world, x + 4, y + 4, z + 3, C.B.LANTERN);
  // 窗户
  for (let i = 1; i < 8; i += 2) {
    window(world, x + i, y + 2, z);
    window(world, x + i, y + 4, z);
    window(world, x + i, y + 2, z + 6);
  }
  // 旗帜
  set(world, x, y + 5, z + 3, C.B.BANNER);
  set(world, x + 8, y + 5, z + 3, C.B.BANNER);
}

// ============================================================
// 额外结构: 哨站 Outpost
// ============================================================
function buildOutpost(world, x, y, z, rng) {
  shell(world, x, y, z, x + 3, y + 5, z + 3, C.B.PLANKS_OAK);
  fill(world, x, y, z, x + 3, y, z + 3, C.B.PLANKS_OAK);
  fill(world, x, y + 5, z, x + 3, y + 5, z + 3, C.B.PLANKS_OAK);
  doorWay(world, x + 1, y + 1, z);
  set(world, x + 1, y + 2, z, C.B.TORCH);
  set(world, x + 1, y + 5, z + 1, C.B.CHEST);
}

// ---- 结构注册表 ----
const STRUCTURES = [
  { type: 0, weight: 3, biomes: [0, 1, 6], build: buildTown },
  { type: 1, weight: 8, biomes: [0, 1, 6, 12, 13], build: buildVillage },
  { type: 2, weight: 5, biomes: [9, 10], build: buildPort },
  { type: 3, weight: 3, biomes: [0, 1, 12], build: buildGuild },
  { type: 4, weight: 4, biomes: [0, 1, 8, 12], build: buildTemple },
  { type: 5, weight: 4, biomes: [1, 12, 14], build: buildWizardTower },
  { type: 6, weight: 6, biomes: [0, 1, 8], build: buildRuin },
  { type: 7, weight: 3, biomes: [1, 8, 14], build: buildDungeon },
  { type: 8, weight: 5, biomes: [0, 12, 15], build: buildShrine },
  { type: 9, weight: 5, biomes: [0, 3, 6, 8], build: buildWatchtower },
  { type: 10, weight: 8, biomes: [0, 1, 3, 6, 13], build: buildFarmhouse },
  { type: 11, weight: 5, biomes: [0, 1, 6, 8], build: buildBlacksmith },
  { type: 12, weight: 4, biomes: [9, 10], build: buildLighthouse },
  { type: 13, weight: 4, biomes: [2, 6], build: buildPyramid },
  { type: 14, weight: 4, biomes: [7], build: buildWitchHut },
  { type: 15, weight: 5, biomes: [0, 1, 6, 13], build: buildTavern },
  { type: 16, weight: 6, biomes: [0, 1, 3, 6], build: buildOutpost },
];

// ---- 主生成入口 ----
export function generateStructures(world, chunk, noise) {
  const baseX = chunk.cx * C.CHUNK_SIZE;
  const baseZ = chunk.cz * C.CHUNK_SIZE;
  const CS = C.CHUNK_SIZE;

  // 确定性决定该区块是否生成结构
  const chunkSeed = (chunk.cx * 73856093) ^ (chunk.cz * 19349663) ^ (world.seed);
  const rng = new RNG(chunkSeed);

  // 约 12% 的区块生成结构
  if (!rng.chance(0.12)) return;

  // 在区块内选择一个位置
  const lx = rng.int(2, CS - 3);
  const lz = rng.int(2, CS - 3);
  const wx = baseX + lx;
  const wz = baseZ + lz;

  // 获取生物群系
  const biomeId = chunk.getBiome(lx, lz);
  const h = chunk.heightMap[lx + lz * CS];
  if (h <= 28) return; // 不在水下生成

  // 过滤可用结构
  const available = STRUCTURES.filter(s => s.biomes.includes(biomeId));
  if (available.length === 0) return;

  // 加权随机选择
  let total = 0;
  for (const s of available) total += s.weight;
  let r = rng.range(0, total);
  let chosen = available[0];
  for (const s of available) {
    r -= s.weight;
    if (r <= 0) { chosen = s; break; }
  }

  // 生成结构
  chosen.build(world, wx, h + 1, wz, rng);
}
