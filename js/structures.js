// ============================================================
// OurCraft - 结构生成系统 (分级放置 + 地形适配 + 合理建筑)
// ============================================================
import * as C from './config.js';
import { RNG } from './noise.js';

const B = C.B;

// ---- 结构大小分类 ----
const SIZE_LARGE = 0;
const SIZE_MEDIUM = 1;
const SIZE_SMALL = 2;

const SIZE_CONFIG = {
  [SIZE_LARGE]: { chance: 0.015, minDist: 64 },
  [SIZE_MEDIUM]: { chance: 0.04, minDist: 40 },
  [SIZE_SMALL]: { chance: 0.08, minDist: 24 },
};

const placedStructures = [];

// ---- 辅助函数 ----
function set(world, x, y, z, id) {
  if (y < 0 || y >= C.CHUNK_HEIGHT) return;
  world.setBlock(x, y, z, id, false);
}

function fill(world, x1, y1, z1, x2, y2, z2, id) {
  for (let y = y1; y <= y2; y++)
    for (let z = z1; z <= z2; z++)
      for (let x = x1; x <= x2; x++)
        set(world, x, y, z, id);
}

function hollowBox(world, x1, y1, z1, x2, y2, z2, wallId, floorId) {
  for (let y = y1; y <= y2; y++)
    for (let z = z1; z <= z2; z++)
      for (let x = x1; x <= x2; x++) {
        if (x === x1 || x === x2 || z === z1 || z === z2 || y === y1 || y === y2)
          set(world, x, y, z, wallId);
        else
          set(world, x, y, z, B.AIR);
      }
  if (floorId) fill(world, x1, y1, z1, x2, y1, z2, floorId);
}

function gableRoof(world, x1, y1, z1, x2, z2, id) {
  const w = x2 - x1;
  const halfW = Math.floor(w / 2);
  for (let i = 0; i <= halfW; i++) {
    const lx = x1 + (halfW - i);
    const rx = x1 + (halfW + i);
    if (w % 2 === 0 && i > 0) {
      for (let z = z1; z <= z2; z++) {
        set(world, lx, y1 + i, z, id);
        set(world, rx + 1, y1 + i, z, id);
      }
    } else {
      for (let z = z1; z <= z2; z++) {
        set(world, lx, y1 + i, z, id);
        if (lx !== rx) set(world, rx, y1 + i, z, id);
      }
    }
  }
}

function doorWay(world, x, y, z) {
  set(world, x, y, z, B.AIR);
  set(world, x, y + 1, z, B.AIR);
}

function window2(world, x, y, z) {
  set(world, x, y, z, B.GLASS);
  set(world, x, y + 1, z, B.GLASS);
}

function flatFloor(world, x1, y, z1, x2, z2, id) {
  fill(world, x1, y, z1, x2, y, z2, id);
}

function spiralStairs(world, cx, y0, y1, cz, radius, id) {
  const steps = y1 - y0;
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const sx = cx + Math.round(Math.cos(angle) * radius);
    const sz = cz + Math.round(Math.sin(angle) * radius);
    set(world, sx, y0 + i, sz, id);
  }
}

function flattenGround(world, x, z, w, d, targetY) {
  for (let dz = -1; dz <= d + 1; dz++) {
    for (let dx = -1; dx <= w + 1; dx++) {
      const wx = x + dx;
      const wz = z + dz;
      for (let y = targetY; y < targetY + 15; y++) {
        set(world, wx, y, wz, B.AIR);
      }
      for (let y = targetY - 1; y >= targetY - 3; y--) {
        set(world, wx, y, wz, B.DIRT);
      }
    }
  }
}

function sampleAvgHeight(chunk, lx, lz, w, d) {
  const CS = C.CHUNK_SIZE;
  let total = 0, count = 0;
  for (let dz = 0; dz < d; dz += 2) {
    for (let dx = 0; dx < w; dx += 2) {
      const sx = Math.min(lx + dx, CS - 1);
      const sz = Math.min(lz + dz, CS - 1);
      total += chunk.heightMap[sx + sz * CS];
      count++;
    }
  }
  return count > 0 ? Math.floor(total / count) : chunk.heightMap[lx + lz * CS];
}

// ============================================================
// 1. 城镇 Town (LARGE)
// ============================================================
function buildTown(world, x, y, z, rng) {
  const R = 12;
  fill(world, x - R, y - 1, z - R, x + R, y - 1, z + R, B.STONE_BRICKS);

  fill(world, x - 2, y, z - 2, x + 2, y, z + 2, B.WATER);
  for (let dy = 0; dy <= 2; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      set(world, x + dx, y + dy, z - 3, B.STONE_BRICKS);
      set(world, x + dx, y + dy, z + 3, B.STONE_BRICKS);
    }
    for (let dz = -2; dz <= 2; dz++) {
      set(world, x - 3, y + dy, z + dz, B.STONE_BRICKS);
      set(world, x + 3, y + dy, z + dz, B.STONE_BRICKS);
    }
  }
  fill(world, x - 2, y, z - 2, x + 2, y, z + 2, B.WATER);
  set(world, x, y + 3, z, B.GLOWSTONE);

  const houses = [[x - 9, z - 9], [x + 6, z - 9], [x - 9, z + 6], [x + 6, z + 6]];
  for (const [hx, hz] of houses) buildSmallHouse(world, hx, y, hz, rng);

  const wallH = 5;
  for (let i = -R; i <= R; i++) {
    for (let dy = 0; dy < wallH; dy++) {
      set(world, x + i, y + dy, z - R, B.STONE_BRICKS);
      set(world, x + i, y + dy, z + R, B.STONE_BRICKS);
      set(world, x - R, y + dy, z + i, B.STONE_BRICKS);
      set(world, x + R, y + dy, z + i, B.STONE_BRICKS);
    }
    if (i % 3 === 0 && i > -R && i < R) {
      set(world, x + i, y + wallH, z - R, B.STONE_BRICKS);
      set(world, x + i, y + wallH, z + R, B.STONE_BRICKS);
      set(world, x - R, y + wallH, z + i, B.STONE_BRICKS);
      set(world, x + R, y + wallH, z + i, B.STONE_BRICKS);
    }
  }
  doorWay(world, x - 1, y + 1, z - R);
  doorWay(world, x, y + 1, z - R);
  doorWay(world, x - 1, y + 1, z + R);
  doorWay(world, x, y + 1, z + R);
  set(world, x, y + wallH + 1, z, B.WOOL_RED);
}

function buildSmallHouse(world, x, y, z, rng) {
  const w = 5, d = 5, h = 4;
  hollowBox(world, x, y, z, x + w, y + h, z + d, B.PLANKS_OAK, B.PLANKS_OAK);
  gableRoof(world, x, y + h + 1, z, x + w, z + d, B.WOOD_STAIRS);
  doorWay(world, x + 2, y + 1, z);
  window2(world, x, y + 2, z + 2);
  window2(world, x + w, y + 2, z + 2);
  set(world, x + 1, y + 1, z + 1, B.TORCH);
  set(world, x + 3, y + 1, z + 3, B.BED);
  set(world, x + 1, y + 1, z + 3, B.CRAFTING_TABLE);
  set(world, x + 4, y + 1, z + 1, B.CHEST);
}

// ============================================================
// 2. 村庄 Village (MEDIUM)
// ============================================================
function buildVillage(world, x, y, z, rng) {
  fill(world, x - 2, y, z - 2, x + 2, y + 3, z + 2, B.COBBLESTONE);
  fill(world, x - 1, y, z - 1, x + 1, y + 2, z + 1, B.WATER);
  set(world, x, y + 4, z, B.WOOD_STAIRS);

  fill(world, x - 10, y - 1, z, x + 10, y - 1, z, B.GRAVEL);
  fill(world, x, y - 1, z - 10, x, y - 1, z + 10, B.GRAVEL);

  const positions = [[x - 8, z - 6], [x + 5, z - 6], [x - 8, z + 4], [x + 5, z + 4]];
  for (const [hx, hz] of positions) {
    if (rng.chance(0.7)) buildSmallHouse(world, hx, y, hz, rng);
  }
}

// ============================================================
// 3. 港口 Port (MEDIUM)
// ============================================================
function buildPort(world, x, y, z, rng) {
  fill(world, x - 2, y - 1, z, x + 8, y - 1, z + 6, B.PLANKS_OAK);
  for (let i = -2; i <= 8; i += 3)
    for (let j = 0; j <= 6; j += 3)
      set(world, x + i, y - 3, z + j, B.LOG_OAK);

  set(world, x + 2, y, z + 1, B.CRATE);
  set(world, x + 2, y + 1, z + 1, B.CRATE);
  set(world, x + 4, y, z + 3, B.BARREL);
  set(world, x + 5, y, z + 2, B.CRATE);

  hollowBox(world, x + 6, y, z + 2, x + 9, y + 1, z + 4, B.PLANKS_SPRUCE, B.PLANKS_SPRUCE);
  set(world, x + 7, y + 2, z + 3, B.LOG_OAK);

  buildLighthouse(world, x - 4, y, z + 3, rng);
}

// ============================================================
// 4. 公会大厅 Guild Hall (LARGE)
// ============================================================
function buildGuild(world, x, y, z, rng) {
  const w = 10, d = 8, h = 6;
  hollowBox(world, x, y, z, x + w, y + h, z + d, B.STONE_BRICKS, B.STONE_BRICKS);

  flatFloor(world, x + 1, y + 3, z + 1, x + w - 1, z + d - 1, B.PLANKS_OAK);

  for (let dx = 2; dx <= w - 2; dx += 3) {
    for (let dy = y + 1; dy <= y + h; dy++) {
      set(world, x + dx, dy, z, B.STONE_BRICKS);
    }
  }

  doorWay(world, x + Math.floor(w / 2), y + 1, z);
  doorWay(world, x + Math.floor(w / 2) - 1, y + 1, z);
  set(world, x + Math.floor(w / 2), y + 3, z, B.GLOWSTONE);

  for (let i = 1; i < w; i += 3) {
    window2(world, x + i, y + 2, z);
    window2(world, x + i, y + 5, z);
  }

  fill(world, x + 2, y + 1, z + 2, x + 8, y + 1, z + 4, B.PLANKS_OAK);
  set(world, x + 1, y + 1, z + 1, B.CHEST);
  set(world, x + 9, y + 1, z + 1, B.ANVIL);
  set(world, x + 1, y + 1, z + 7, B.CRAFTING_TABLE);
  set(world, x + 9, y + 1, z + 7, B.FURNACE);
  set(world, x + 1, y + 2, z + 1, B.TORCH);
  set(world, x + 9, y + 2, z + 7, B.TORCH);
  set(world, x + 5, y + 4, z + 1, B.LANTERN);

  for (let i = 1; i < w; i += 4) set(world, x + i, y + h + 1, z, B.BANNER);
}

// ============================================================
// 5. 神庙 Temple (MEDIUM)
// ============================================================
function buildTemple(world, x, y, z, rng) {
  fill(world, x - 6, y - 1, z - 6, x + 6, y - 1, z + 6, B.STONE_BRICKS);
  fill(world, x - 7, y - 2, z - 7, x + 7, y - 2, z + 7, B.STONE_BRICKS);

  const cols = [[-5, -5], [0, -5], [5, -5], [-5, 0], [5, 0], [-5, 5], [0, 5], [5, 5]];
  for (const [dx, dz] of cols) {
    for (let dy = 0; dy < 6; dy++) set(world, x + dx, y + dy, z + dz, B.STONE_BRICKS);
  }

  fill(world, x - 6, y + 6, z - 6, x + 6, y + 6, z + 6, B.STONE_BRICKS);
  fill(world, x - 5, y + 7, z - 5, x + 5, y + 7, z + 5, B.STONE_BRICKS);
  fill(world, x - 4, y + 8, z - 4, x + 4, y + 8, z + 4, B.STONE_BRICKS);

  fill(world, x - 1, y, z - 1, x + 1, y, z + 1, B.GOLD_BLOCK);
  set(world, x, y + 1, z, B.ENCHANTING_TABLE);

  for (const [dx, dz] of cols) set(world, x + dx, y + 6, z + dz, B.TORCH);

  doorWay(world, x, y + 1, z - 6);
  doorWay(world, x - 1, y + 1, z - 6);
}

// ============================================================
// 6. 巫师塔 Wizard Tower (MEDIUM)
// ============================================================
function buildWizardTower(world, x, y, z, rng) {
  const r = 4, h = 18;

  for (let dy = 0; dy < h; dy++) {
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > r - 1 && d <= r) set(world, x + dx, y + dy, z + dz, B.STONE_BRICKS);
      }
  }

  for (let fy = 0; fy < h; fy += 6) {
    for (let dz = -r + 1; dz <= r - 1; dz++)
      for (let dx = -r + 1; dx <= r - 1; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d <= r - 1.5) set(world, x + dx, y + fy, z + dz, B.PLANKS_SPRUCE);
      }
    spiralStairs(world, x, y + fy + 1, y + fy + 5, z, 2, B.PLANKS_SPRUCE);
  }

  for (let i = 0; i < 4; i++) {
    for (let dz = -r + i; dz <= r - i; dz++)
      for (let dx = -r + i; dx <= r - i; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > r - i - 1 && d <= r - i) set(world, x + dx, y + h + i, z + dz, B.PLANKS_SPRUCE);
      }
  }

  set(world, x, y + 1, z, B.BOOKSHELF);
  set(world, x + 1, y + 1, z, B.BOOKSHELF);
  set(world, x - 1, y + 1, z, B.BOOKSHELF);
  set(world, x, y + 1, z + 1, B.BREWING_STAND);
  set(world, x, y + 1, z - 1, B.CAULDRON);
  set(world, x, y + 7, z, B.ENCHANTING_TABLE);
  set(world, x, y + 7, z + 1, B.GLOWSTONE);
  set(world, x, y + 13, z, B.CHEST);

  doorWay(world, x, y + 1, z + r);
  for (let fy = 2; fy < h; fy += 4) {
    set(world, x, y + fy, z + r, B.GLASS);
    set(world, x, y + fy, z - r, B.GLASS);
    set(world, x + r, y + fy, z, B.GLASS);
    set(world, x - r, y + fy, z, B.GLASS);
  }
}

// ============================================================
// 7. 遗迹废墟 Ruin (SMALL)
// ============================================================
function buildRuin(world, x, y, z, rng) {
  const walls = [[-4, -4, 4, -4], [-4, 4, 4, 4], [-4, -4, -4, 4], [4, -4, 4, 4]];
  for (const [x1, z1, x2, z2] of walls) {
    const len = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1));
    for (let i = 0; i <= len; i++) {
      const px = x1 + (x2 - x1) * i / len;
      const pz = z1 + (z2 - z1) * i / len;
      const h = rng.int(1, 5);
      for (let dy = 0; dy < h; dy++)
        set(world, x + px, y + dy, z + pz, rng.chance(0.5) ? B.MOSSY_COBBLE : B.COBBLESTONE);
    }
  }
  for (let i = 0; i < 4; i++) {
    const cx = x + rng.int(-3, 3), cz = z + rng.int(-3, 3);
    const ch = rng.int(1, 3);
    for (let dy = 0; dy < ch; dy++) set(world, cx, y + dy, cz, B.STONE_BRICKS);
  }
  set(world, x, y, z, B.CHEST);
  set(world, x, y + 2, z, B.TORCH);
}

// ============================================================
// 8. 地下城入口 Dungeon (MEDIUM)
// ============================================================
function buildDungeon(world, x, y, z, rng) {
  hollowBox(world, x - 3, y, z - 3, x + 3, y + 4, z + 3, B.STONE_BRICKS, B.STONE_BRICKS);
  fill(world, x - 3, y, z - 3, x + 3, y + 4, z - 3, B.MOSSY_COBBLE);

  for (let i = 0; i < 8; i++) {
    fill(world, x - 1, y - i, z, x + 1, y - i, z, B.AIR);
    fill(world, x - 1, y - i - 1, z, x + 1, y - i - 1, z, B.MOSSY_COBBLE);
  }
  set(world, x, y - 8, z, B.CHEST);
  set(world, x, y + 4, z - 3, B.TORCH);
  set(world, x - 3, y + 2, z, B.TORCH);
  set(world, x + 3, y + 2, z, B.TORCH);

  doorWay(world, x, y + 1, z + 3);
}

// ============================================================
// 9. 神龛 Shrine (SMALL)
// ============================================================
function buildShrine(world, x, y, z, rng) {
  fill(world, x - 2, y - 1, z - 2, x + 2, y - 1, z + 2, B.STONE_BRICKS);
  fill(world, x - 1, y, z - 1, x + 1, y, z + 1, B.STONE_BRICKS);
  set(world, x, y + 1, z, B.GLOWSTONE);
  set(world, x, y + 2, z, B.LIGHT_STONE);

  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    set(world, x + dx, y, z + dz, B.STONE_BRICKS);
    set(world, x + dx, y + 1, z + dz, B.STONE_BRICKS);
    set(world, x + dx, y + 2, z + dz, B.GLOWSTONE);
  }

  for (let i = 0; i < 6; i++) {
    const dx = rng.int(-3, 3), dz = rng.int(-3, 3);
    set(world, x + dx, y, z + dz, rng.pick([B.FLOWER_RED, B.FLOWER_YELLOW]));
  }
}

// ============================================================
// 10. 瞭望塔 Watchtower (SMALL)
// ============================================================
function buildWatchtower(world, x, y, z, rng) {
  const w = 4, h = 10;
  hollowBox(world, x, y, z, x + w - 1, y + h, z + w - 1, B.PLANKS_SPRUCE, B.PLANKS_SPRUCE);

  for (let dy = 1; dy < h; dy += 2) {
    set(world, x + 1, y + dy, z + 1, B.PLANKS_SPRUCE);
  }

  fill(world, x - 1, y + h + 1, z - 1, x + w, y + h + 1, z + w, B.PLANKS_SPRUCE);

  for (let i = -1; i <= w; i++) {
    set(world, x + i, y + h + 2, z - 1, B.COBBLE_WALL);
    set(world, x + i, y + h + 2, z + w, B.COBBLE_WALL);
    set(world, x - 1, y + h + 2, z + i, B.COBBLE_WALL);
    set(world, x + w, y + h + 2, z + i, B.COBBLE_WALL);
  }

  gableRoof(world, x - 1, y + h + 3, z - 1, x + w, z + w, B.WOOD_STAIRS);

  doorWay(world, x + 1, y + 1, z);
  set(world, x + 2, y + h, z + 2, B.CHEST);
  set(world, x + 1, y + 5, z, B.TORCH);
  set(world, x + 2, y + h + 1, z + 2, B.TORCH);
}

// ============================================================
// 11. 农舍 Farmhouse (SMALL)
// ============================================================
function buildFarmhouse(world, x, y, z, rng) {
  const w = 6, d = 6, h = 4;
  hollowBox(world, x, y, z, x + w, y + h, z + d, B.PLANKS_OAK, B.PLANKS_OAK);
  gableRoof(world, x, y + h + 1, z, x + w, z + d, B.WOOD_STAIRS);

  fill(world, x + 1, y + 1, z + 1, x + 2, y + h - 1, z + d - 1, B.AIR);
  fill(world, x + 3, y + 1, z + 1, x + w - 1, y + h - 1, z + d - 1, B.AIR);

  doorWay(world, x + 2, y + 1, z);
  window2(world, x, y + 2, z + 2);
  window2(world, x + w, y + 2, z + 2);

  set(world, x + 1, y + 1, z + 1, B.BED);
  set(world, x + 4, y + 1, z + 1, B.CRAFTING_TABLE);
  set(world, x + 5, y + 1, z + 1, B.CHEST);
  set(world, x + 3, y + 1, z + 4, B.FURNACE);
  set(world, x + 1, y + 2, z + 3, B.TORCH);

  fill(world, x, y, z + d + 1, x + w, y, z + d + 7, B.FARMLAND);
  for (let dz = d + 2; dz <= d + 7; dz++)
    for (let dx = 1; dx <= w - 1; dx++)
      set(world, x + dx, y + 1, z + dz, B.CROP_WHEAT);

  set(world, x + w + 1, y, z + d + 4, B.HAY);
  set(world, x + w + 1, y + 1, z + d + 4, B.HAY);
  fill(world, x + 3, y, z + d + 1, x + 3, y, z + d + 1, B.WATER);
}

// ============================================================
// 12. 铁匠铺 Blacksmith (SMALL)
// ============================================================
function buildBlacksmith(world, x, y, z, rng) {
  const w = 7, d = 7, h = 5;
  hollowBox(world, x, y, z, x + w, y + h, z + d, B.COBBLESTONE, B.COBBLESTONE);
  gableRoof(world, x, y + h + 1, z, x + w, z + d, B.STONE_BRICKS);

  doorWay(world, x + 3, y + 1, z);
  doorWay(world, x + 4, y + 1, z);

  fill(world, x + 1, y + 1, z + 1, x + 2, y + 2, z + 2, B.STONE_BRICKS);
  set(world, x + 1, y + 3, z + 1, B.LAVA);
  set(world, x + 2, y + 3, z + 2, B.MAGMA);
  set(world, x + 1, y + 3, z + 2, B.AIR);
  set(world, x + 2, y + 3, z + 1, B.AIR);

  set(world, x + 5, y + 1, z + 1, B.ANVIL);
  set(world, x + 6, y + 1, z + 1, B.CHEST);
  set(world, x + 5, y + 1, z + 3, B.CRAFTING_TABLE);
  set(world, x + 6, y + 1, z + 3, B.FURNACE);

  for (let dy = 1; dy <= 6; dy++)
    set(world, x + w, y + h + dy, z + d, B.STONE_BRICKS);
  set(world, x + w, y + h + 7, z + d, B.GLOWSTONE);

  window2(world, x + 3, y + 2, z);
  window2(world, x + 4, y + 2, z);
  set(world, x + 1, y + 2, z + 4, B.TORCH);
}

// ============================================================
// 13. 灯塔 Lighthouse (MEDIUM)
// ============================================================
function buildLighthouse(world, x, y, z, rng) {
  const h = 16, baseR = 4;

  for (let dy = 0; dy < h; dy++) {
    const cr = Math.max(2, baseR - Math.floor(dy / 5));
    for (let dz = -cr; dz <= cr; dz++)
      for (let dx = -cr; dx <= cr; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > cr - 1 && d <= cr)
          set(world, x + dx, y + dy, z + dz, (dy % 4 < 2) ? B.WOOL_WHITE : B.WOOL_RED);
      }
  }

  for (let fy = 0; fy < h; fy += 5) {
    const cr = Math.max(2, baseR - Math.floor(fy / 5));
    for (let dz = -cr + 1; dz <= cr - 1; dz++)
      for (let dx = -cr + 1; dx <= cr - 1; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d <= cr - 1.5) set(world, x + dx, y + fy, z + dz, B.PLANKS_SPRUCE);
      }
    spiralStairs(world, x, y + fy + 1, y + fy + 4, z, 1, B.PLANKS_SPRUCE);
  }

  hollowBox(world, x - 2, y + h, z - 2, x + 2, y + h + 3, z + 2, B.GLASS, B.GLASS);
  fill(world, x - 1, y + h + 1, z - 1, x + 1, y + h + 2, z + 1, B.SEA_LANTERN);
  set(world, x, y + h + 3, z, B.GLOWSTONE);

  doorWay(world, x, y + 1, z + baseR);
}

// ============================================================
// 14. 沙漠金字塔 Pyramid (MEDIUM)
// ============================================================
function buildPyramid(world, x, y, z, rng) {
  const size = 8;
  for (let layer = 0; layer < size; layer++) {
    const half = size - layer;
    for (let dz = -half; dz <= half; dz++)
      for (let dx = -half; dx <= half; dx++)
        set(world, x + dx, y + layer, z + dz, B.SANDSTONE);
  }

  fill(world, x - 2, y + 2, z - 2, x + 2, y + 5, z + 2, B.AIR);
  fill(world, x - 2, y + 2, z - 2, x + 2, y + 2, z + 2, B.SANDSTONE);

  set(world, x, y + 3, z, B.CHEST);
  set(world, x - 2, y + 4, z, B.TORCH);
  set(world, x + 2, y + 4, z, B.TORCH);

  fill(world, x - 1, y + 1, z, x + 1, y + 1, z, B.TERRACOTTA);
}

// ============================================================
// 15. 巫女小屋 Witch Hut (SMALL)
// ============================================================
function buildWitchHut(world, x, y, z, rng) {
  const legH = 4;
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]])
    for (let dy = -legH; dy < 0; dy++)
      set(world, x + dx, y + dy, z + dz, B.LOG_SPRUCE);

  const fy = y;
  hollowBox(world, x - 2, fy, z - 2, x + 2, fy + 3, z + 2, B.PLANKS_SPRUCE, B.PLANKS_SPRUCE);

  for (let i = 0; i <= 3; i++) {
    const r = 3 - i;
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++)
        if (Math.abs(dx) === r || Math.abs(dz) === r || (dx === 0 && dz === 0) || i === 3)
          set(world, x + dx, fy + 4 + i, z + dz, B.PLANKS_SPRUCE);
  }

  set(world, x - 1, fy + 1, z - 1, B.CAULDRON);
  set(world, x + 1, fy + 1, z - 1, B.BREWING_STAND);
  set(world, x, fy + 1, z + 1, B.CHEST);
  set(world, x, fy + 2, z, B.TORCH);

  doorWay(world, x, fy + 1, z + 2);
  set(world, x - 3, fy, z, B.MUSHROOM);
  set(world, x + 3, fy, z, B.MUSHROOM);
}

// ============================================================
// 16. 酒馆 Tavern (MEDIUM)
// ============================================================
function buildTavern(world, x, y, z, rng) {
  const w = 9, d = 7, h = 5;
  hollowBox(world, x, y, z, x + w, y + h, z + d, B.PLANKS_OAK, B.PLANKS_OAK);
  gableRoof(world, x, y + h + 1, z, x + w, z + d, B.WOOD_STAIRS);

  doorWay(world, x + 4, y + 1, z);
  doorWay(world, x + 5, y + 1, z);
  set(world, x + 4, y + 3, z, B.GLOWSTONE);

  fill(world, x + 1, y + 1, z + 1, x + 7, y + 1, z + 1, B.PLANKS_SPRUCE);
  set(world, x + 2, y + 1, z, B.BARREL);
  set(world, x + 6, y + 1, z, B.BARREL);

  set(world, x + 2, y + 1, z + 3, B.CRAFTING_TABLE);
  set(world, x + 5, y + 1, z + 3, B.CRAFTING_TABLE);
  set(world, x + 2, y + 1, z + 5, B.CRAFTING_TABLE);
  set(world, x + 5, y + 1, z + 5, B.CRAFTING_TABLE);

  flatFloor(world, x + 1, y + 3, z + 1, x + w - 1, z + d - 1, B.PLANKS_OAK);

  set(world, x + 1, y + 4, z + 2, B.BED);
  set(world, x + w - 1, y + 4, z + 2, B.BED);
  set(world, x + 1, y + 4, z + d - 1, B.BED);
  set(world, x + w - 1, y + 4, z + d - 1, B.BED);
  set(world, x + Math.floor(w / 2), y + 4, z + Math.floor(d / 2), B.LANTERN);

  for (let i = 1; i < w; i += 3) {
    window2(world, x + i, y + 2, z);
    window2(world, x + i, y + 4, z);
    window2(world, x + i, y + 2, z + d);
  }

  set(world, x, y + h + 1, z + Math.floor(d / 2), B.BANNER);
  set(world, x + w, y + h + 1, z + Math.floor(d / 2), B.BANNER);
}

// ============================================================
// 17. 哨站 Outpost (SMALL)
// ============================================================
function buildOutpost(world, x, y, z, rng) {
  const w = 4, h = 5;
  hollowBox(world, x, y, z, x + w - 1, y + h, z + w - 1, B.PLANKS_OAK, B.PLANKS_OAK);

  fill(world, x, y + h + 1, z, x + w - 1, y + h + 1, z + w - 1, B.PLANKS_OAK);
  gableRoof(world, x, y + h + 2, z, x + w - 1, z + w - 1, B.WOOD_STAIRS);

  doorWay(world, x + 1, y + 1, z);
  set(world, x + 2, y + 1, z + 1, B.CHEST);
  set(world, x + 1, y + 1, z + 2, B.CRAFTING_TABLE);
  set(world, x + 1, y + 2, z, B.TORCH);
  window2(world, x + w - 1, y + 2, z + 1);
}

// ============================================================
// 17. 龙巢 Dragon's Lair (LARGE) - 火山
// ============================================================
function buildDragonLair(world, x, y, z, rng) {
  const r = 8;
  for (let dy = 0; dy < 6; dy++) {
    const cr = r - Math.floor(dy / 2);
    for (let dz = -cr; dz <= cr; dz++)
      for (let dx = -cr; dx <= cr; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > cr - 1 && d <= cr) set(world, x + dx, y + dy, z + dz, B.OBSIDIAN);
      }
  }
  fill(world, x - 5, y, z - 5, x + 5, y, z + 5, B.OBSIDIAN);
  fill(world, x - 4, y + 1, z - 4, x + 4, y + 5, z + 4, B.AIR);
  fill(world, x - 3, y + 1, z - 3, x + 3, y + 1, z + 3, B.LAVA);
  fill(world, x - 2, y + 1, z - 2, x + 2, y + 1, z + 2, B.MAGMA);

  fill(world, x - 1, y + 6, z - 1, x + 1, y + 6, z + 1, B.AIR);
  for (let i = 0; i < 4; i++) {
    const dx = rng.int(-3, 3), dz = rng.int(-3, 3);
    set(world, x + dx, y + 5, z + dz, B.GOLD_BLOCK);
  }
  set(world, x, y + 5, z, B.CHEST);
  set(world, x + 3, y + 5, z, B.CHEST);
  set(world, x - 3, y + 5, z, B.GLOWSTONE);
  set(world, x, y + 5, z + 3, B.GLOWSTONE);
}

// ============================================================
// 18. 魔法塔 Enchanted Tower (MEDIUM) - 魔法森林
// ============================================================
function buildEnchantedTower(world, x, y, z, rng) {
  const r = 3, h = 14;
  for (let dy = 0; dy < h; dy++) {
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > r - 1 && d <= r) set(world, x + dx, y + dy, z + dz, B.PRISMARINE);
      }
  }
  for (let fy = 0; fy < h; fy += 5) {
    for (let dz = -r + 1; dz <= r - 1; dz++)
      for (let dx = -r + 1; dx <= r - 1; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d <= r - 1.5) set(world, x + dx, y + fy, z + dz, B.PLANKS_BIRCH);
      }
    spiralStairs(world, x, y + fy + 1, y + fy + 4, z, 1, B.PLANKS_BIRCH);
  }
  for (let i = 0; i < 3; i++) {
    const cr = r - i;
    for (let dz = -cr; dz <= cr; dz++)
      for (let dx = -cr; dx <= cr; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > cr - 1 && d <= cr) set(world, x + dx, y + h + i, z + dz, B.PRISMARINE);
      }
  }
  set(world, x, y + h + 3, z, B.AMETHYST);
  set(world, x, y + 1, z, B.ENCHANTING_TABLE);
  set(world, x + 1, y + 1, z, B.BOOKSHELF);
  set(world, x - 1, y + 1, z, B.BOOKSHELF);
  set(world, x, y + 6, z, B.BREWING_STAND);
  set(world, x, y + 11, z, B.CHEST);
  doorWay(world, x, y + 1, z + r);
  for (let fy = 2; fy < h; fy += 3) {
    set(world, x, y + fy, z + r, B.GLASS);
    set(world, x, y + fy, z - r, B.GLASS);
    set(world, x + r, y + fy, z, B.GLASS);
    set(world, x - r, y + fy, z, B.GLASS);
  }
}

// ============================================================
// 19. 冰霜神殿 Frost Temple (MEDIUM) - 冰刺平原
// ============================================================
function buildFrostTemple(world, x, y, z, rng) {
  fill(world, x - 5, y - 1, z - 5, x + 5, y - 1, z + 5, B.PACKED_ICE);
  const cols = [[-4, -4], [0, -4], [4, -4], [-4, 0], [4, 0], [-4, 4], [0, 4], [4, 4]];
  for (const [dx, dz] of cols) {
    for (let dy = 0; dy < 5; dy++) set(world, x + dx, y + dy, z + dz, B.PACKED_ICE);
  }
  fill(world, x - 5, y + 5, z - 5, x + 5, y + 5, z + 5, B.PACKED_ICE);
  fill(world, x - 4, y + 6, z - 4, x + 4, y + 6, z + 4, B.PACKED_ICE);
  fill(world, x - 3, y + 7, z - 3, x + 3, y + 7, z + 3, B.ICE);
  fill(world, x - 2, y + 8, z - 2, x + 2, y + 8, z + 2, B.PACKED_ICE);

  fill(world, x - 3, y, z - 3, x + 3, y + 4, z + 3, B.AIR);
  fill(world, x - 1, y, z - 1, x + 1, y, z + 1, B.ICE);
  set(world, x, y + 1, z, B.SEA_LANTERN);
  set(world, x - 2, y + 1, z + 2, B.CHEST);
  set(world, x + 2, y + 1, z - 2, B.CHEST);
  for (const [dx, dz] of cols) set(world, x + dx, y + 5, z + dz, B.SEA_LANTERN);
  doorWay(world, x, y + 1, z - 5);
  doorWay(world, x - 1, y + 1, z - 5);
}

// ============================================================
// 20. 树屋 Treehouse (SMALL) - 红木林
// ============================================================
function buildTreehouse(world, x, y, z, rng) {
  const trunkH = 8;
  for (let i = 0; i < trunkH; i++) {
    set(world, x, y + i, z, B.LOG_OAK);
    set(world, x + 1, y + i, z, B.LOG_OAK);
    set(world, x, y + i, z + 1, B.LOG_OAK);
    set(world, x + 1, y + i, z + 1, B.LOG_OAK);
  }
  const fy = y + trunkH;
  hollowBox(world, x - 2, fy, z - 2, x + 3, fy + 3, z + 3, B.PLANKS_OAK, B.PLANKS_OAK);
  for (let dy = -1; dy <= 3; dy++) {
    for (let dx = -3; dx <= 4; dx++) {
      for (let dz = -4; dz <= 5; dz++) {
        const dist = Math.abs(dx) + Math.abs(dz);
        if (dist <= 5 && rng.chance(0.6))
          set(world, x + dx, fy + 4 + (dz > 2 ? 1 : 0), z + dz, B.LEAVES_OAK);
      }
    }
  }
  doorWay(world, x, fy + 1, z - 2);
  set(world, x, fy + 1, z, B.CRAFTING_TABLE);
  set(world, x + 2, fy + 1, z + 1, B.BED);
  set(world, x - 1, fy + 1, z + 1, B.CHEST);
  set(world, x + 1, fy + 2, z, B.TORCH);
  for (let i = 0; i < trunkH - 1; i += 2) {
    set(world, x + 2, y + i + 1, z, B.PLANKS_OAK);
  }
}

// ============================================================
// 21. 古战场 Ancient Battlefield (MEDIUM) - 荒原
// ============================================================
function buildBattlefield(world, x, y, z, rng) {
  fill(world, x - 8, y - 1, z - 8, x + 8, y - 1, z + 8, B.COARSE_DIRT);
  for (let i = 0; i < 6; i++) {
    const sx = x + rng.int(-6, 6);
    const sz = z + rng.int(-6, 6);
    const sh = rng.int(1, 4);
    for (let dy = 0; dy < sh; dy++)
      set(world, sx, y + dy, sz, rng.chance(0.5) ? B.COBBLESTONE : B.STONE_BRICKS);
  }
  for (let i = 0; i < 3; i++) {
    const wx = x + rng.int(-5, 5);
    const wz = z + rng.int(-5, 5);
    set(world, wx, y, wz, B.COBBLE_WALL);
    set(world, wx, y + 1, wz, B.COBBLE_WALL);
    if (rng.chance(0.5)) set(world, wx, y + 2, wz, B.COBBLE_WALL);
  }
  set(world, x, y, z, B.ANVIL);
  set(world, x + 2, y, z, B.CHEST);
  set(world, x - 2, y, z, B.BARREL);
  set(world, x, y + 1, z + 3, B.BANNER);
  set(world, x, y + 1, z - 3, B.BANNER);
  for (let i = 0; i < 4; i++) {
    const gx = x + rng.int(-4, 4);
    const gz = z + rng.int(-4, 4);
    set(world, gx, y, gz, B.GRAVEL);
  }
}

// ============================================================
// 22. 沙漠水井 Desert Well (SMALL) - 绿洲/沙漠
// ============================================================
function buildDesertWell(world, x, y, z, rng) {
  fill(world, x - 2, y - 1, z - 2, x + 2, y - 1, z + 2, B.SANDSTONE);
  fill(world, x - 1, y, z - 1, x + 1, y, z + 1, B.WATER);
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    set(world, x + dx, y, z + dz, B.SANDSTONE);
    set(world, x + dx, y + 1, z + dz, B.SANDSTONE);
    set(world, x + dx, y + 2, z + dz, B.SANDSTONE);
  }
  fill(world, x - 2, y + 3, z - 2, x + 2, y + 3, z + 2, B.SANDSTONE);
  set(world, x, y + 4, z, B.SANDSTONE);
}

// ============================================================
// 结构注册表 (含大小分类)
// ============================================================
const STRUCTURES = [
  { type: 0, size: SIZE_LARGE, weight: 3, biomes: [0, 1, 6, 19], build: buildTown, footprint: [26, 26] },
  { type: 1, size: SIZE_MEDIUM, weight: 8, biomes: [0, 1, 6, 12, 13, 25], build: buildVillage, footprint: [22, 22] },
  { type: 2, size: SIZE_MEDIUM, weight: 5, biomes: [9, 10, 16, 17, 18], build: buildPort, footprint: [14, 10] },
  { type: 3, size: SIZE_LARGE, weight: 3, biomes: [0, 1, 12, 25], build: buildGuild, footprint: [12, 10] },
  { type: 4, size: SIZE_MEDIUM, weight: 4, biomes: [0, 1, 8, 12, 22, 23], build: buildTemple, footprint: [15, 15] },
  { type: 5, size: SIZE_MEDIUM, weight: 4, biomes: [1, 12, 14, 25], build: buildWizardTower, footprint: [10, 10] },
  { type: 6, size: SIZE_SMALL, weight: 6, biomes: [0, 1, 8, 21, 22, 27, 31], build: buildRuin, footprint: [10, 10] },
  { type: 7, size: SIZE_MEDIUM, weight: 3, biomes: [1, 8, 14, 22, 27], build: buildDungeon, footprint: [8, 8] },
  { type: 8, size: SIZE_SMALL, weight: 5, biomes: [0, 12, 15, 19, 25], build: buildShrine, footprint: [7, 7] },
  { type: 9, size: SIZE_SMALL, weight: 5, biomes: [0, 3, 6, 8, 20, 21, 26], build: buildWatchtower, footprint: [7, 7] },
  { type: 10, size: SIZE_SMALL, weight: 8, biomes: [0, 1, 3, 6, 13, 19, 28], build: buildFarmhouse, footprint: [9, 14] },
  { type: 11, size: SIZE_SMALL, weight: 5, biomes: [0, 1, 6, 8, 26], build: buildBlacksmith, footprint: [9, 9] },
  { type: 12, size: SIZE_MEDIUM, weight: 4, biomes: [9, 10, 16, 17, 18], build: buildLighthouse, footprint: [10, 10] },
  { type: 13, size: SIZE_MEDIUM, weight: 4, biomes: [2, 6, 28], build: buildPyramid, footprint: [18, 18] },
  { type: 14, size: SIZE_SMALL, weight: 4, biomes: [7], build: buildWitchHut, footprint: [8, 8] },
  { type: 15, size: SIZE_MEDIUM, weight: 5, biomes: [0, 1, 6, 13, 25, 28], build: buildTavern, footprint: [11, 9] },
  { type: 16, size: SIZE_SMALL, weight: 6, biomes: [0, 1, 3, 6, 20, 26, 31], build: buildOutpost, footprint: [6, 6] },
  { type: 17, size: SIZE_LARGE, weight: 2, biomes: [24], build: buildDragonLair, footprint: [18, 18] },
  { type: 18, size: SIZE_MEDIUM, weight: 3, biomes: [25], build: buildEnchantedTower, footprint: [10, 10] },
  { type: 19, size: SIZE_MEDIUM, weight: 3, biomes: [29], build: buildFrostTemple, footprint: [12, 12] },
  { type: 20, size: SIZE_SMALL, weight: 5, biomes: [30], build: buildTreehouse, footprint: [8, 8] },
  { type: 21, size: SIZE_MEDIUM, weight: 3, biomes: [31], build: buildBattlefield, footprint: [18, 18] },
  { type: 22, size: SIZE_SMALL, weight: 6, biomes: [2, 28], build: buildDesertWell, footprint: [6, 6] },
];

// ---- 主生成入口 ----
export function generateStructures(world, chunk, noise) {
  const baseX = chunk.cx * C.CHUNK_SIZE;
  const baseZ = chunk.cz * C.CHUNK_SIZE;
  const CS = C.CHUNK_SIZE;

  const chunkSeed = (chunk.cx * 73856093) ^ (chunk.cz * 19349663) ^ (world.seed);
  const rng = new RNG(chunkSeed);

  const biomeId = chunk.getBiome
    ? chunk.getBiome(Math.floor(CS / 2), Math.floor(CS / 2))
    : 0;
  const available = STRUCTURES.filter(s => s.biomes.includes(biomeId));
  if (available.length === 0) return;

  for (const struct of available) {
    const cfg = SIZE_CONFIG[struct.size];
    if (!rng.chance(cfg.chance)) continue;

    const lx = rng.int(3, CS - 4);
    const lz = rng.int(3, CS - 4);
    const wx = baseX + lx;
    const wz = baseZ + lz;

    const structBiomeId = chunk.getBiome(lx, lz);
    if (!struct.biomes.includes(structBiomeId)) continue;

    const h = chunk.heightMap[lx + lz * CS];
    const WATER_LEVEL = 32;
    if (h <= WATER_LEVEL) continue;

    const bd = C.BIOME_NAMES[structBiomeId];
    const isOceanBiome = structBiomeId === C.BIOME.OCEAN || structBiomeId === C.BIOME.DEEP_OCEAN ||
      structBiomeId === C.BIOME.WARM_OCEAN || structBiomeId === C.BIOME.FROZEN_OCEAN;
    if (isOceanBiome && struct.type !== 2 && struct.type !== 12) continue;

    let tooClose = false;
    for (const [px, pz] of placedStructures) {
      const dist = Math.sqrt((wx - px) ** 2 + (wz - pz) ** 2);
      if (dist < cfg.minDist) { tooClose = true; break; }
    }
    if (tooClose) continue;

    placedStructures.push([wx, wz]);
    if (placedStructures.length > 200) placedStructures.splice(0, 50);

    struct.build(world, wx, h + 1, wz, rng);
    break;
  }
}
