// ============================================================
// OurCraft - 方块定义与纹理图集生成
// ============================================================
import * as C from './config.js';

const TS = 16;          // 单纹理像素大小
const COLS = 16;        // 图集每行列数

// ---- 颜色工具 ----
function hex2rgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgb2hex(r, g, b) {
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}
function shade(hex, amt) {
  const [r, g, b] = hex2rgb(hex);
  return rgb2hex(
    Math.max(0, Math.min(255, r + amt)),
    Math.max(0, Math.min(255, g + amt)),
    Math.max(0, Math.min(255, b + amt))
  );
}
function px(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}
function noiseFill(ctx, ox, oy, base, variance) {
  for (let y = 0; y < TS; y++)
    for (let x = 0; x < TS; x++)
      px(ctx, ox + x, oy + y, shade(base, Math.floor((Math.random() - 0.5) * variance)));
}

// ---- 纹理生成器 ----
const TEXGEN = {
  dirt(c) {
    return (ctx, ox, oy) => noiseFill(ctx, ox, oy, c, 30);
  },
  grass_top(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 35);
      for (let i = 0; i < 12; i++)
        px(ctx, ox + (Math.random() * TS | 0), oy + (Math.random() * TS | 0), shade(c, -25));
    };
  },
  grass_side(dirtC, grassC) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, dirtC, 25);
      // 顶部草条
      for (let x = 0; x < TS; x++) {
        const h = 3 + (Math.random() * 3 | 0);
        for (let y = 0; y < h; y++)
          px(ctx, ox + x, oy + y, shade(grassC, (Math.random() - 0.5) * 30));
      }
    };
  },
  log_top(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 15);
      const cx = 8, cy = 8;
      for (let y = 0; y < TS; y++)
        for (let x = 0; x < TS; x++) {
          const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
          if (d > 2 && d % 3 < 1) px(ctx, ox + x, oy + y, shade(c, -20));
        }
    };
  },
  log_side(c, dark) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 18);
      for (let x = 0; x < TS; x += 3) {
        for (let y = 0; y < TS; y++)
          if (Math.random() > 0.4) px(ctx, ox + x, oy + y, dark);
      }
    };
  },
  leaves(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 45);
      for (let i = 0; i < 15; i++)
        px(ctx, ox + (Math.random() * TS | 0), oy + (Math.random() * TS | 0), shade(c, -40));
      // 一些透明孔
      for (let i = 0; i < 6; i++)
        px(ctx, ox + (Math.random() * TS | 0), oy + (Math.random() * TS | 0), 'rgba(0,0,0,0.15)');
    };
  },
  ore(stoneC, oreC) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, stoneC, 20);
      const spots = [[3, 4], [9, 3], [6, 8], [11, 10], [4, 12], [10, 7]];
      for (const [sx, sy] of spots) {
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if (Math.random() > 0.3) px(ctx, ox + sx + dx, oy + sy + dy, shade(oreC, (Math.random() - 0.5) * 30));
      }
    };
  },
  liquid(c) {
    return (ctx, ox, oy) => {
      for (let y = 0; y < TS; y++)
        for (let x = 0; x < TS; x++) {
          const w = Math.sin(x * 0.8 + y * 0.5) * 10;
          px(ctx, ox + x, oy + y, shade(c, w | 0));
        }
    };
  },
  brick(c, mortar) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 15);
      ctx.fillStyle = mortar;
      // 水平缝
      for (let y = 0; y < TS; y += 4)
        for (let x = 0; x < TS; x++) px(ctx, ox + x, oy + y, mortar);
      // 垂直缝 (交错)
      for (let y = 0; y < TS; y += 4) {
        const offset = (y / 4) % 2 === 0 ? 0 : 4;
        for (let x = offset; x < TS; x += 8)
          for (let dy = 0; dy < 4; dy++) px(ctx, ox + x, oy + y + dy, mortar);
      }
    };
  },
  glass(c) {
    return (ctx, ox, oy) => {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(ox, oy, TS, TS);
      ctx.fillStyle = c;
      for (let x = 0; x < TS; x++) { px(ctx, ox + x, oy, c); px(ctx, ox + x, oy + TS - 1, c); }
      for (let y = 0; y < TS; y++) { px(ctx, ox, oy + y, c); px(ctx, ox + TS - 1, oy + y, c); }
      px(ctx, ox + 3, oy + 3, 'rgba(255,255,255,0.4)');
      px(ctx, ox + 4, oy + 4, 'rgba(255,255,255,0.3)');
    };
  },
  cross(c) {
    return (ctx, ox, oy) => {
      // 透明背景, X形植物
      for (let i = 0; i < TS; i++) {
        px(ctx, ox + i, oy + i, shade(c, (Math.random() - 0.5) * 25));
        px(ctx, ox + (TS - 1 - i), oy + i, shade(c, (Math.random() - 0.5) * 25));
      }
    };
  },
  cobble(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, shade(c, -20), 20);
      const blocks = [[0, 0, 6, 5], [7, 0, 5, 4], [0, 6, 4, 5], [5, 5, 6, 6], [12, 5, 4, 4], [0, 12, 5, 4], [6, 12, 5, 4], [12, 10, 4, 6]];
      for (const [bx, by, bw, bh] of blocks) {
        const sc = shade(c, (Math.random() - 0.5) * 30);
        for (let y = 0; y < bh; y++)
          for (let x = 0; x < bw; x++)
            if (bx + x < TS && by + y < TS) px(ctx, ox + bx + x, oy + by + y, sc);
      }
    };
  },
  planks(c, dark) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 15);
      for (let y = 0; y < TS; y += 4)
        for (let x = 0; x < TS; x++) px(ctx, ox + x, oy + y, dark);
      // 木板纹理
      for (let y = 0; y < TS; y++)
        for (let x = 0; x < TS; x++)
          if (Math.random() > 0.85) px(ctx, ox + x, oy + y, shade(c, -10));
    };
  },
  glow(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 20);
      for (let i = 0; i < 8; i++)
        px(ctx, ox + (Math.random() * TS | 0), oy + (Math.random() * TS | 0), '#ffffff');
    };
  },
  wool(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 12);
      for (let i = 0; i < 20; i++)
        px(ctx, ox + (Math.random() * TS | 0), oy + (Math.random() * TS | 0), shade(c, -15));
    };
  },
  sandstone(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 12);
      for (let x = 0; x < TS; x++) { px(ctx, ox + x, oy + 0, shade(c, -20)); px(ctx, ox + x, oy + 8, shade(c, -15)); }
    };
  },
  snow(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 10);
      for (let i = 0; i < 5; i++)
        px(ctx, ox + (Math.random() * TS | 0), oy + (Math.random() * TS | 0), '#ffffff');
    };
  },
  ice(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 15);
      for (let i = 0; i < 4; i++) {
        const x = Math.random() * TS | 0, y = Math.random() * TS | 0;
        px(ctx, ox + x, oy + y, 'rgba(255,255,255,0.4)');
      }
    };
  },
  flat(c, v = 20) {
    return (ctx, ox, oy) => noiseFill(ctx, ox, oy, c, v);
  },
  netherrack(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 40);
      for (let i = 0; i < 8; i++)
        px(ctx, ox + (Math.random() * TS | 0), oy + (Math.random() * TS | 0), shade(c, -30));
    };
  },
  end_stone(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 18);
      for (let i = 0; i < 6; i++)
        px(ctx, ox + (Math.random() * TS | 0), oy + (Math.random() * TS | 0), shade(c, -15));
    };
  },
  portal(c) {
    return (ctx, ox, oy) => {
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillRect(ox, oy, TS, TS);
      for (let i = 0; i < TS; i++) {
        const v = Math.sin(i * 0.8) * 0.5 + 0.5;
        px(ctx, ox + i, oy + i, shade(c, v * 40 - 20));
        px(ctx, ox + (TS - 1 - i), oy + i, shade(c, v * 40 - 20));
      }
    };
  },
  bookshelf(plankC, bookC) {
    return (ctx, ox, oy) => {
      TEXGEN.planks(plankC, shade(plankC, -30))(ctx, ox, oy);
      const bookColors = ['#8B0000', '#000080', '#006400', '#4B0082', '#8B4513'];
      for (let row = 0; row < 2; row++) {
        const by = 2 + row * 6;
        let bx = 1;
        while (bx < 15) {
          const bw = 1 + (Math.random() * 2 | 0);
          const bc = bookColors[Math.random() * bookColors.length | 0];
          for (let x = 0; x < bw && bx + x < 15; x++)
            for (let y = 0; y < 4; y++) px(ctx, ox + bx + x, oy + by + y, bc);
          bx += bw + 1;
        }
      }
    };
  },
  furnace(c) {
    return (ctx, ox, oy) => {
      noiseFill(ctx, ox, oy, c, 15);
      // 开口
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(ox + 4, oy + 6, 8, 6);
      px(ctx, ox + 6, oy + 8, '#ff6600');
      px(ctx, ox + 7, oy + 9, '#ff9900');
    };
  },
  crafting(plankC) {
    return (ctx, ox, oy) => {
      TEXGEN.planks(plankC, shade(plankC, -30))(ctx, ox, oy);
      ctx.fillStyle = '#5a3a1a';
      ctx.fillRect(ox + 3, oy + 3, 4, 4);
      ctx.fillRect(ox + 9, oy + 3, 4, 4);
      ctx.fillRect(ox + 3, oy + 9, 4, 4);
      ctx.fillRect(ox + 9, oy + 9, 4, 4);
    };
  },
};

// ---- 纹理定义表 ----
// 每项: [key, generator参数...]
const TEX_KEYS = [];
const TEX_FUNCS = [];
let _texIdx = 0;

function defTex(genFn) {
  TEX_FUNCS[_texIdx] = genFn;
  return _texIdx++;
}

// 注册所有纹理
const T = {};
T.dirt = defTex(TEXGEN.dirt('#8B5A2B'));
T.grass_top = defTex(TEXGEN.grass_top('#5D9B3A'));
T.grass_side = defTex(TEXGEN.grass_side('#8B5A2B', '#5D9B3A'));
T.stone = defTex(TEXGEN.flat('#888888', 25));
T.cobble = defTex(TEXGEN.cobble('#7a7a7a'));
T.sand = defTex(TEXGEN.flat('#E8D896', 18));
T.water = defTex(TEXGEN.liquid('#3060C0'));
T.log_oak_top = defTex(TEXGEN.log_top('#6B4F2A'));
T.log_oak_side = defTex(TEXGEN.log_side('#6B4F2A', '#5a3f1a'));
T.leaves_oak = defTex(TEXGEN.leaves('#3a7a20'));
T.snow = defTex(TEXGEN.snow('#F0F0F5'));
T.ice = defTex(TEXGEN.ice('#90C0E0'));
T.bedrock = defTex(TEXGEN.flat('#3a3a3a', 30));
T.coal_ore = defTex(TEXGEN.ore('#888888', '#1a1a1a'));
T.iron_ore = defTex(TEXGEN.ore('#888888', '#C8A060'));
T.gold_ore = defTex(TEXGEN.ore('#888888', '#FCD040'));
T.diamond_ore = defTex(TEXGEN.ore('#888888', '#40E0D0'));
T.gravel = defTex(TEXGEN.flat('#7a6a5a', 35));
T.clay = defTex(TEXGEN.flat('#A0A0B0', 12));
T.log_birch_top = defTex(TEXGEN.log_top('#D4C8A0'));
T.log_birch_side = defTex(TEXGEN.log_side('#D4C8A0', '#9a8a5a'));
T.leaves_birch = defTex(TEXGEN.leaves('#8AB050'));
T.log_spruce_top = defTex(TEXGEN.log_top('#4a3820'));
T.log_spruce_side = defTex(TEXGEN.log_side('#4a3820', '#3a2a15'));
T.leaves_spruce = defTex(TEXGEN.leaves('#2a5a1a'));
T.log_jungle_top = defTex(TEXGEN.log_top('#5a3a1a'));
T.log_jungle_side = defTex(TEXGEN.log_side('#5a3a1a', '#4a2a0a'));
T.leaves_jungle = defTex(TEXGEN.leaves('#3a8a20'));
T.cactus = defTex(TEXGEN.flat('#3a7a3a', 20));
T.pumpkin = defTex(TEXGEN.flat('#E08020', 20));
T.flower_red = defTex(TEXGEN.cross('#E02020'));
T.flower_yellow = defTex(TEXGEN.cross('#F0E020'));
T.mushroom = defTex(TEXGEN.cross('#C02020'));
T.tall_grass = defTex(TEXGEN.cross('#5a9a30'));
T.sandstone = defTex(TEXGEN.sandstone('#E8D896'));
T.red_sand = defTex(TEXGEN.flat('#C06030', 18));
T.terracotta = defTex(TEXGEN.flat('#A05530', 15));
T.snow_block = defTex(TEXGEN.snow('#F0F0F5'));
T.packed_ice = defTex(TEXGEN.ice('#60A0D0'));
T.mossy_cobble = defTex(TEXGEN.cobble('#5a7a4a'));
T.bookshelf = defTex(TEXGEN.bookshelf('#B08050', '#8B0000'));
T.crafting = defTex(TEXGEN.crafting('#B08050'));
T.furnace = defTex(TEXGEN.furnace('#888888'));
T.planks_oak = defTex(TEXGEN.planks('#B08050', '#8a6030'));
T.planks_birch = defTex(TEXGEN.planks('#D0B878', '#a08850'));
T.planks_spruce = defTex(TEXGEN.planks('#6a4a28', '#4a3018'));
T.glass = defTex(TEXGEN.glass('#A0C0E0'));
T.brick = defTex(TEXGEN.brick('#A04020', '#d0c8b8'));
T.stone_bricks = defTex(TEXGEN.brick('#7a7a7a', '#606060'));
T.torch = defTex(TEXGEN.cross('#FFC040'));
T.glowstone = defTex(TEXGEN.glow('#E8C040'));
T.obsidian = defTex(TEXGEN.flat('#1a0a2a', 20));
T.netherrack = defTex(TEXGEN.netherrack('#6a2020'));
T.soul_sand = defTex(TEXGEN.flat('#4a3a2a', 25));
T.lava = defTex(TEXGEN.liquid('#E04020'));
T.nether_bricks = defTex(TEXGEN.brick('#3a1a1a', '#2a0a0a'));
T.quartz_ore = defTex(TEXGEN.ore('#6a2020', '#E8E8E0'));
T.magma = defTex(TEXGEN.glow('#C04020'));
T.end_stone = defTex(TEXGEN.end_stone('#D8D0A0'));
T.purpur = defTex(TEXGEN.flat('#A070A0', 18));
T.end_portal = defTex(TEXGEN.portal('#200030'));
T.cloud = defTex(TEXGEN.flat('#F0F0FF', 8));
T.holy_stone = defTex(TEXGEN.flat('#E8E8F0', 12));
T.angelic_log_top = defTex(TEXGEN.log_top('#E8D8A0'));
T.angelic_log_side = defTex(TEXGEN.log_side('#E8D8A0', '#C8B870'));
T.angelic_leaves = defTex(TEXGEN.leaves('#C0D880'));
T.light_stone = defTex(TEXGEN.glow('#FFF0C0'));
T.twilight_log_top = defTex(TEXGEN.log_top('#5a3a5a'));
T.twilight_log_side = defTex(TEXGEN.log_side('#5a3a5a', '#4a2a4a'));
T.twilight_leaves = defTex(TEXGEN.leaves('#6a3a8a'));
T.moss_stone = defTex(TEXGEN.flat('#4a5a3a', 20));
T.firefly_log_top = defTex(TEXGEN.log_top('#3a2a1a'));
T.firefly_log_side = defTex(TEXGEN.log_side('#3a2a1a', '#2a1a0a'));
T.darkwood = defTex(TEXGEN.flat('#2a1a1a', 15));
T.twilight_grass_top = defTex(TEXGEN.grass_top('#7a5a8a'));
T.twilight_grass_side = defTex(TEXGEN.grass_side('#5a3a4a', '#7a5a8a'));
T.planks_dark = defTex(TEXGEN.planks('#3a2a1a', '#2a1a0a'));
T.gold_block = defTex(TEXGEN.flat('#FCD040', 12));
T.iron_block = defTex(TEXGEN.flat('#D0D0D8', 10));
T.diamond_block = defTex(TEXGEN.flat('#40E0D0', 10));
T.wool_white = defTex(TEXGEN.wool('#E8E8E8'));
T.wool_red = defTex(TEXGEN.wool('#C02020'));
T.wool_blue = defTex(TEXGEN.wool('#2040C0'));
T.wool_green = defTex(TEXGEN.wool('#40A040'));
T.wool_black = defTex(TEXGEN.wool('#1a1a1a'));
T.wool_yellow = defTex(TEXGEN.wool('#E0C020'));
T.mycelium_top = defTex(TEXGEN.grass_top('#8a6a7a'));
T.mycelium_side = defTex(TEXGEN.grass_side('#6a4a5a', '#8a6a7a'));
T.red_mushroom_block = defTex(TEXGEN.flat('#C02020', 20));
T.brown_mushroom_block = defTex(TEXGEN.flat('#8a6a3a', 20));
T.cherry_log_top = defTex(TEXGEN.log_top('#D8A0A0'));
T.cherry_log_side = defTex(TEXGEN.log_side('#D8A0A0', '#B0807a'));
T.cherry_leaves = defTex(TEXGEN.leaves('#F0A0B0'));
T.mud = defTex(TEXGEN.flat('#4a3a2a', 18));
T.coarse_dirt = defTex(TEXGEN.flat('#7a5a3a', 30));
T.podzol_top = defTex(TEXGEN.flat('#8a6a3a', 15));
T.podzol_side = defTex(TEXGEN.grass_side('#8B5A2B', '#8a6a3a'));
T.bamboo = defTex(TEXGEN.log_side('#5a8a2a', '#4a7a1a'));
T.lily_pad = defTex(TEXGEN.flat('#3a8a3a', 15));
T.sea_lantern = defTex(TEXGEN.glow('#80E0D0'));
T.prismarine = defTex(TEXGEN.flat('#40A090', 20));
T.cobble_wall = defTex(TEXGEN.cobble('#7a7a7a'));
T.wood_stairs = defTex(TEXGEN.planks('#B08050', '#8a6030'));
T.banner = defTex(TEXGEN.wool('#C02020'));
T.barrel = defTex(TEXGEN.planks('#8a6030', '#6a4020'));
T.crate = defTex(TEXGEN.planks('#B08050', '#8a6030'));
T.hay = defTex(TEXGEN.flat('#D0B020', 20));
T.farmland = defTex(TEXGEN.flat('#5a3a1a', 12));
T.crop_wheat = defTex(TEXGEN.cross('#D0A020'));
T.lantern = defTex(TEXGEN.cross('#FFC040'));
T.campfire = defTex(TEXGEN.cross('#FF6020'));
T.bell = defTex(TEXGEN.flat('#E0A020', 12));
T.amethyst = defTex(TEXGEN.glow('#A040C0'));
T.ruby_ore = defTex(TEXGEN.ore('#888888', '#E02040'));
T.sapphire_ore = defTex(TEXGEN.ore('#888888', '#2040E0'));
T.marble = defTex(TEXGEN.flat('#E0E0E8', 8));
T.granite = defTex(TEXGEN.flat('#A07060', 18));
T.diorite = defTex(TEXGEN.flat('#C0C0B8', 12));
T.andesite = defTex(TEXGEN.flat('#888878', 15));
T.deepslate = defTex(TEXGEN.flat('#3a3a3a', 15));
T.bed = defTex(TEXGEN.wool('#C02020'));
T.chest = defTex(TEXGEN.planks('#8a6030', '#6a4020'));
T.anvil = defTex(TEXGEN.flat('#3a3a3a', 10));
T.cauldron = defTex(TEXGEN.flat('#3a3a3a', 10));
T.brewing_stand = defTex(TEXGEN.flat('#3a3a3a', 10));
T.enchanting_table = defTex(TEXGEN.flat('#2a0a2a', 15));
T.nether_portal = defTex(TEXGEN.portal('#600080'));
T.end_portal_frame = defTex(TEXGEN.end_stone('#D8D0A0'));
T.twilight_portal = defTex(TEXGEN.portal('#400060'));
T.heaven_portal = defTex(TEXGEN.portal('#8080FF'));

export const TEX_COUNT = _texIdx;

// ---- 方块数据表 ----
// [name, texTop, texSide, texBottom, solid, opaque, liquid, light, cross]
function blk(name, tex, solid = 1, opaque = 1, liquid = 0, light = 0, cross = 0) {
  const top = typeof tex === 'object' ? tex.top : tex;
  const side = typeof tex === 'object' ? tex.side : tex;
  const bottom = typeof tex === 'object' ? tex.bottom : tex;
  return { name, top, side, bottom, solid, opaque, liquid, light, cross };
}

export const BLOCKS = [];
BLOCKS[C.B.AIR] = blk('空气', T.dirt, 0, 0, 0, 0, 0);
BLOCKS[C.B.GRASS] = blk('草方块', { top: T.grass_top, side: T.grass_side, bottom: T.dirt });
BLOCKS[C.B.DIRT] = blk('泥土', T.dirt);
BLOCKS[C.B.STONE] = blk('石头', T.stone);
BLOCKS[C.B.COBBLESTONE] = blk('圆石', T.cobble);
BLOCKS[C.B.SAND] = blk('沙子', T.sand);
BLOCKS[C.B.WATER] = blk('水', T.water, 0, 0, 1, 0, 0);
BLOCKS[C.B.LOG_OAK] = blk('橡木原木', { top: T.log_oak_top, side: T.log_oak_side, bottom: T.log_oak_top });
BLOCKS[C.B.LEAVES_OAK] = blk('橡树叶', T.leaves_oak, 1, 1, 0, 0, 0);
BLOCKS[C.B.SNOW] = blk('雪层', T.snow);
BLOCKS[C.B.ICE] = blk('冰', T.ice, 1, 0, 0, 0, 0);
BLOCKS[C.B.BEDROCK] = blk('基岩', T.bedrock);
BLOCKS[C.B.COAL_ORE] = blk('煤矿石', T.coal_ore);
BLOCKS[C.B.IRON_ORE] = blk('铁矿石', T.iron_ore);
BLOCKS[C.B.GOLD_ORE] = blk('金矿石', T.gold_ore);
BLOCKS[C.B.DIAMOND_ORE] = blk('钻石矿石', T.diamond_ore);
BLOCKS[C.B.GRAVEL] = blk('沙砾', T.gravel);
BLOCKS[C.B.CLAY] = blk('粘土', T.clay);
BLOCKS[C.B.LOG_BIRCH] = blk('白桦原木', { top: T.log_birch_top, side: T.log_birch_side, bottom: T.log_birch_top });
BLOCKS[C.B.LEAVES_BIRCH] = blk('白桦叶', T.leaves_birch, 1, 1);
BLOCKS[C.B.LOG_SPRUCE] = blk('云杉原木', { top: T.log_spruce_top, side: T.log_spruce_side, bottom: T.log_spruce_top });
BLOCKS[C.B.LEAVES_SPRUCE] = blk('云杉叶', T.leaves_spruce, 1, 1);
BLOCKS[C.B.LOG_JUNGLE] = blk('丛林原木', { top: T.log_jungle_top, side: T.log_jungle_side, bottom: T.log_jungle_top });
BLOCKS[C.B.LEAVES_JUNGLE] = blk('丛林叶', T.leaves_jungle, 1, 1);
BLOCKS[C.B.CACTUS] = blk('仙人掌', T.cactus);
BLOCKS[C.B.PUMPKIN] = blk('南瓜', T.pumpkin);
BLOCKS[C.B.FLOWER_RED] = blk('红花', T.flower_red, 0, 0, 0, 0, 1);
BLOCKS[C.B.FLOWER_YELLOW] = blk('黄花', T.flower_yellow, 0, 0, 0, 0, 1);
BLOCKS[C.B.MUSHROOM] = blk('蘑菇', T.mushroom, 0, 0, 0, 0, 1);
BLOCKS[C.B.TALL_GRASS] = blk('高草', T.tall_grass, 0, 0, 0, 0, 1);
BLOCKS[C.B.SANDSTONE] = blk('砂岩', T.sandstone);
BLOCKS[C.B.RED_SAND] = blk('红沙', T.red_sand);
BLOCKS[C.B.TERRACOTTA] = blk('陶瓦', T.terracotta);
BLOCKS[C.B.SNOW_BLOCK] = blk('雪块', T.snow_block);
BLOCKS[C.B.PACKED_ICE] = blk('浮冰', T.packed_ice, 1, 0);
BLOCKS[C.B.MOSSY_COBBLE] = blk('苔石', T.mossy_cobble);
BLOCKS[C.B.BOOKSHELF] = blk('书架', T.bookshelf);
BLOCKS[C.B.CRAFTING_TABLE] = blk('工作台', T.crafting);
BLOCKS[C.B.FURNACE] = blk('熔炉', T.furnace, 1, 1, 0, 1);
BLOCKS[C.B.PLANKS_OAK] = blk('橡木板', T.planks_oak);
BLOCKS[C.B.PLANKS_BIRCH] = blk('白桦板', T.planks_birch);
BLOCKS[C.B.PLANKS_SPRUCE] = blk('云杉板', T.planks_spruce);
BLOCKS[C.B.GLASS] = blk('玻璃', T.glass, 1, 0);
BLOCKS[C.B.GLASS].transparent = true;

BLOCKS[C.B.BRICK] = blk('红砖', T.brick);
BLOCKS[C.B.STONE_BRICKS] = blk('石砖', T.stone_bricks);
BLOCKS[C.B.TORCH] = blk('火把', T.torch, 0, 0, 0, 14, 1);
BLOCKS[C.B.GLOWSTONE] = blk('荧石', T.glowstone, 1, 1, 0, 15);
BLOCKS[C.B.OBSIDIAN] = blk('黑曜石', T.obsidian);
BLOCKS[C.B.NETHERRACK] = blk('下界岩', T.netherrack);
BLOCKS[C.B.SOUL_SAND] = blk('灵魂沙', T.soul_sand);
BLOCKS[C.B.LAVA] = blk('岩浆', T.lava, 0, 0, 1, 8, 0);
BLOCKS[C.B.NETHER_BRICKS] = blk('下界砖', T.nether_bricks);
BLOCKS[C.B.QUARTZ_ORE] = blk('石英矿石', T.quartz_ore);
BLOCKS[C.B.MAGMA] = blk('岩浆块', T.magma, 1, 1, 0, 10);
BLOCKS[C.B.END_STONE] = blk('末地石', T.end_stone);
BLOCKS[C.B.PURPUR] = blk('紫珀块', T.purpur);
BLOCKS[C.B.END_PORTAL] = blk('末地传送门', T.end_portal, 0, 0, 0, 0, 0);
BLOCKS[C.B.CLOUD] = blk('云方块', T.cloud, 1, 0);
BLOCKS[C.B.HOLY_STONE] = blk('圣石', T.holy_stone);
BLOCKS[C.B.ANGELIC_LOG] = blk('天使原木', { top: T.angelic_log_top, side: T.angelic_log_side, bottom: T.angelic_log_top });
BLOCKS[C.B.ANGELIC_LEAVES] = blk('天使叶', T.angelic_leaves, 1, 1);
BLOCKS[C.B.LIGHT_STONE] = blk('光明石', T.light_stone, 1, 1, 0, 15);
BLOCKS[C.B.TWILIGHT_LOG] = blk('暮色原木', { top: T.twilight_log_top, side: T.twilight_log_side, bottom: T.twilight_log_top });
BLOCKS[C.B.TWILIGHT_LEAVES] = blk('暮色叶', T.twilight_leaves, 1, 1);
BLOCKS[C.B.MOSS_STONE] = blk('苔石', T.moss_stone);
BLOCKS[C.B.FIREFLY_LOG] = blk('萤火原木', { top: T.firefly_log_top, side: T.firefly_log_side, bottom: T.firefly_log_top });
BLOCKS[C.B.DARKWOOD] = blk('暗木', T.darkwood);
BLOCKS[C.B.TWILIGHT_GRASS] = blk('暮色草', { top: T.twilight_grass_top, side: T.twilight_grass_side, bottom: T.dirt });
BLOCKS[C.B.PLANKS_DARK] = blk('暗木板', T.planks_dark);
BLOCKS[C.B.GOLD_BLOCK] = blk('金块', T.gold_block);
BLOCKS[C.B.IRON_BLOCK] = blk('铁块', T.iron_block);
BLOCKS[C.B.DIAMOND_BLOCK] = blk('钻石块', T.diamond_block);
BLOCKS[C.B.WOOL_WHITE] = blk('白色羊毛', T.wool_white);
BLOCKS[C.B.WOOL_RED] = blk('红色羊毛', T.wool_red);
BLOCKS[C.B.WOOL_BLUE] = blk('蓝色羊毛', T.wool_blue);
BLOCKS[C.B.WOOL_GREEN] = blk('绿色羊毛', T.wool_green);
BLOCKS[C.B.WOOL_BLACK] = blk('黑色羊毛', T.wool_black);
BLOCKS[C.B.WOOL_YELLOW] = blk('黄色羊毛', T.wool_yellow);
BLOCKS[C.B.MYCELIUM] = blk('菌丝', { top: T.mycelium_top, side: T.mycelium_side, bottom: T.dirt });
BLOCKS[C.B.RED_MUSHROOM_BLOCK] = blk('红色蘑菇块', T.red_mushroom_block);
BLOCKS[C.B.BROWN_MUSHROOM_BLOCK] = blk('棕色蘑菇块', T.brown_mushroom_block);
BLOCKS[C.B.CHERRY_LOG] = blk('樱花原木', { top: T.cherry_log_top, side: T.cherry_log_side, bottom: T.cherry_log_top });
BLOCKS[C.B.CHERRY_LEAVES] = blk('樱花叶', T.cherry_leaves, 1, 1);
BLOCKS[C.B.MUD] = blk('泥巴', T.mud);
BLOCKS[C.B.COARSE_DIRT] = blk('砂土', T.coarse_dirt);
BLOCKS[C.B.PODZOL] = blk('灰化土', { top: T.podzol_top, side: T.podzol_side, bottom: T.dirt });
BLOCKS[C.B.BAMBOO] = blk('竹子', T.bamboo, 1, 0, 0, 0, 0);
BLOCKS[C.B.LILY_PAD] = blk('睡莲', T.lily_pad, 0, 0, 0, 0, 0);
BLOCKS[C.B.SEA_LANTERN] = blk('海晶灯', T.sea_lantern, 1, 1, 0, 15);
BLOCKS[C.B.PRISMARINE] = blk('海晶石', T.prismarine);
BLOCKS[C.B.COBBLE_WALL] = blk('圆石墙', T.cobble_wall);
BLOCKS[C.B.WOOD_STAIRS] = blk('木楼梯', T.wood_stairs);
BLOCKS[C.B.BANNER] = blk('旗帜', T.banner, 1, 0);
BLOCKS[C.B.BARREL] = blk('木桶', T.barrel);
BLOCKS[C.B.CRATE] = blk('板条箱', T.crate);
BLOCKS[C.B.HAY] = blk('干草', T.hay);
BLOCKS[C.B.FARMLAND] = blk('农田', T.farmland);
BLOCKS[C.B.CROP_WHEAT] = blk('小麦', T.crop_wheat, 0, 0, 0, 0, 1);
BLOCKS[C.B.LANTERN] = blk('灯笼', T.lantern, 0, 0, 0, 14, 1);
BLOCKS[C.B.CAMPFIRE] = blk('篝火', T.campfire, 0, 0, 0, 12, 1);
BLOCKS[C.B.BELL] = blk('铜钟', T.bell);
BLOCKS[C.B.AMETHYST] = blk('紫水晶', T.amethyst, 1, 1, 0, 8);
BLOCKS[C.B.RUBY_ORE] = blk('红宝石矿石', T.ruby_ore);
BLOCKS[C.B.SAPPHIRE_ORE] = blk('蓝宝石矿石', T.sapphire_ore);
BLOCKS[C.B.MARBLE] = blk('大理石', T.marble);
BLOCKS[C.B.GRANITE] = blk('花岗岩', T.granite);
BLOCKS[C.B.DIORITE] = blk('闪长岩', T.diorite);
BLOCKS[C.B.ANDESITE] = blk('安山岩', T.andesite);
BLOCKS[C.B.DEEPSLATE] = blk('深板岩', T.deepslate);
BLOCKS[C.B.BED] = blk('床', T.bed, 1, 0);
BLOCKS[C.B.CHEST] = blk('宝箱', T.chest, 1, 1);
BLOCKS[C.B.ANVIL] = blk('铁砧', T.anvil);
BLOCKS[C.B.CAULDRON] = blk('坩埚', T.cauldron);
BLOCKS[C.B.BREWING_STAND] = blk('酿造台', T.brewing_stand);
BLOCKS[C.B.ENCHANTING_TABLE] = blk('附魔台', T.enchanting_table, 1, 1, 0, 5);
BLOCKS[C.B.NETHER_PORTAL] = blk('下界传送门', T.nether_portal, 0, 0, 0, 0, 0);
BLOCKS[C.B.END_PORTAL_FRAME] = blk('末地传送门框', T.end_portal_frame);
BLOCKS[C.B.TWILIGHT_PORTAL] = blk('暮色传送门', T.twilight_portal, 0, 0, 0, 0, 0);
BLOCKS[C.B.HEAVEN_PORTAL] = blk('天堂传送门', T.heaven_portal, 0, 0, 0, 0, 0);

// ---- 纹理图集生成 ----
let _atlasCanvas = null;
let _atlasCtx = null;
let _atlasTexture = null;

export function getAtlasCanvas() {
  if (_atlasCanvas) return _atlasCanvas;
  const rows = Math.ceil(TEX_COUNT / COLS);
  const canvas = document.createElement('canvas');
  canvas.width = COLS * TS;
  canvas.height = rows * TS;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < TEX_COUNT; i++) {
    const ox = (i % COLS) * TS;
    const oy = Math.floor(i / COLS) * TS;
    TEX_FUNCS[i](ctx, ox, oy);
  }
  _atlasCanvas = canvas;
  _atlasCtx = ctx;
  return canvas;
}

function _getAtlasCtx() {
  if (!_atlasCtx) getAtlasCanvas();
  return _atlasCtx;
}

export function getFaceTex(blockId, face) {
  const b = BLOCKS[blockId];
  if (!b) return 0;
  if (face === 2) return b.top;   // +Y top
  if (face === 3) return b.bottom; // -Y bottom
  return b.side;                   // sides
}

// UV 偏移 (用于纹理动画, 如水)
export function getUV(texIdx) {
  const u0 = (texIdx % COLS) / COLS;
  const v0 = Math.floor(texIdx / COLS) / Math.ceil(TEX_COUNT / COLS);
  const du = 1 / COLS;
  const dv = 1 / Math.ceil(TEX_COUNT / COLS);
  return { u0, v0, u1: u0 + du, v1: v0 + dv };
}

export const ATLAS_COLS = COLS;
export const ATLAS_ROWS = () => Math.ceil(TEX_COUNT / COLS);

// ---- 斜二测 3D 方块图标烘焙 ----
const ICON_SIZE = 32;
const _iconCache = new Map();

function _sampleTex(texIdx, su, sv) {
  const ctx = _getAtlasCtx();
  const col = texIdx % COLS;
  const row = Math.floor(texIdx / COLS);
  const px0 = Math.floor(col * TS + su * TS);
  const py0 = Math.floor(row * TS + sv * TS);
  const d = ctx.getImageData(px0, py0, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
}

function _drawIsoFace(c, points, texIdx, shadeR, shadeG, shadeB) {
  const atlas = getAtlasCanvas();
  const col = texIdx % COLS;
  const row = Math.floor(texIdx / COLS);
  const minX = Math.min(...points.map(p => p[0]));
  const maxX = Math.max(...points.map(p => p[0]));
  const minY = Math.min(...points.map(p => p[1]));
  const maxY = Math.max(...points.map(p => p[1]));
  for (let py = Math.floor(minY); py <= Math.ceil(maxY); py++) {
    for (let px = Math.floor(minX); px <= Math.ceil(maxX); px++) {
      let cx = px + 0.5, cy = py + 0.5;
      let u = -1, v = -1;
      if (points.length === 4) {
        const [p0, p1, p2, p3] = points;
        const dx1 = p1[0] - p0[0], dy1 = p1[1] - p0[1];
        const dx2 = p3[0] - p0[0], dy2 = p3[1] - p0[1];
        const det = dx1 * dy2 - dy1 * dx2;
        if (Math.abs(det) > 0.01) {
          const rx = cx - p0[0], ry = cy - p0[1];
          const s = (rx * dy2 - ry * dx2) / det;
          const t = (dx1 * ry - dy1 * rx) / det;
          if (s >= -0.01 && s <= 1.01 && t >= -0.01 && t <= 1.01) {
            u = s; v = t;
          }
        }
      }
      if (u >= 0 && v >= 0) {
        const [r, g, b, a] = _sampleTex(texIdx, u, v);
        if (a > 64) {
          const idx = (py * ICON_SIZE + px) * 4;
          c.data[idx] = Math.min(255, r * shadeR) | 0;
          c.data[idx + 1] = Math.min(255, g * shadeG) | 0;
          c.data[idx + 2] = Math.min(255, b * shadeB) | 0;
          c.data[idx + 3] = 255;
        }
      }
    }
  }
}

export function bakeBlockIcon(blockId) {
  if (_iconCache.has(blockId)) return _iconCache.get(blockId);
  const b = BLOCKS[blockId];
  if (!b || b.cross) {
    const canvas = document.createElement('canvas');
    canvas.width = ICON_SIZE;
    canvas.height = ICON_SIZE;
    const ctx = canvas.getContext('2d');
    if (b && b.cross) {
      const atlas = getAtlasCanvas();
      const texIdx = b.side;
      const col = texIdx % COLS;
      const row = Math.floor(texIdx / COLS);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(atlas, col * TS, row * TS, TS, TS, 4, 4, ICON_SIZE - 8, ICON_SIZE - 8);
    }
    _iconCache.set(blockId, canvas);
    return canvas;
  }

  const canvas = document.createElement('canvas');
  canvas.width = ICON_SIZE;
  canvas.height = ICON_SIZE;
  const c = canvas.getContext('2d');
  const imgData = c.createImageData(ICON_SIZE, ICON_SIZE);

  const S = ICON_SIZE;
  const topY = 4;
  const midY = 12;
  const botY = 20;
  const leftX = 4;
  const rightX = S - 4;
  const centerX = S / 2;
  const depth = 8;

  const topFace = [
    [centerX, topY],
    [rightX, midY],
    [centerX, botY],
    [leftX, midY],
  ];
  const leftFace = [
    [leftX, midY],
    [centerX, botY],
    [centerX, botY + depth],
    [leftX, midY + depth],
  ];
  const rightFace = [
    [centerX, botY],
    [rightX, midY],
    [rightX, midY + depth],
    [centerX, botY + depth],
  ];

  _drawIsoFace(imgData, leftFace, b.side, 0.6, 0.6, 0.6);
  _drawIsoFace(imgData, rightFace, b.side, 0.8, 0.8, 0.8);
  _drawIsoFace(imgData, topFace, b.top, 1.0, 1.0, 1.0);

  c.putImageData(imgData, 0, 0);
  _iconCache.set(blockId, canvas);
  return canvas;
}

const _iconURLCache = new Map();

export function getBlockIconURL(blockId) {
  if (_iconURLCache.has(blockId)) return _iconURLCache.get(blockId);
  const c = bakeBlockIcon(blockId);
  const url = c.toDataURL();
  _iconURLCache.set(blockId, url);
  return url;
}
