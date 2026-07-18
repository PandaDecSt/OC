import * as C from './config.js';
import { B } from './config.js';
import { RNG } from './noise.js';
import { BIOME_DEFS } from './biome_registry.js';

const WATER_LEVEL = 32;

function smoothstep(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

function coordHash(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return (h & 0x7fffffff) / 0x7fffffff;
}

export const BIOME_DATA = BIOME_DEFS;

// ---- 气候噪声通道 ----
function getClimate(noise, x, z) {
  const continentalness = (noise.fbm2D(x * 0.001, z * 0.001, 3) + 1) / 2;
  const erosion = (noise.fbm2D(x * 0.004 + 200, z * 0.004 + 200, 4) + 1) / 2;
  const temperature = (noise.fbm2D(x * 0.002, z * 0.002, 3) + 1) / 2;
  const moisture = (noise.fbm2D(x * 0.002 + 500, z * 0.002 + 500, 3) + 1) / 2;
  const weirdness = noise.fbm2D(x * 0.003 + 400, z * 0.003 + 400, 3);
  const pv = 1 - Math.abs(3 * Math.abs(weirdness) - 2);
  return { continentalness, erosion, temperature, moisture, pv };
}

// ---- 气候距离选择 (数据驱动: 找最近气候中心) ----
const DEPTH_CANDIDATES = { ocean: [], beach: [], lowland: [], highland: [], mountain: [] };
for (let i = 0; i < BIOME_DEFS.length; i++) {
  const d = BIOME_DEFS[i].depth;
  if (DEPTH_CANDIDATES[d]) DEPTH_CANDIDATES[d].push(i);
}

function getDepthCategory(cont) {
  if (cont < 0.25) return 'ocean';
  if (cont < 0.30) return 'ocean';
  if (cont < 0.38) return 'beach';
  if (cont < 0.55) return 'lowland';
  if (cont < 0.65) return 'highland';
  return 'mountain';
}

const CLIMATE_WEIGHTS = {
  ocean:    { cont: 1.0, temp: 3.0, moist: 1.0, pv: 0.2 },
  beach:    { cont: 2.0, temp: 1.0, moist: 1.0, pv: 0.2 },
  lowland:  { cont: 1.0, temp: 2.0, moist: 2.0, pv: 1.5 },
  highland: { cont: 1.5, temp: 2.0, moist: 1.5, pv: 2.0 },
  mountain: { cont: 1.0, temp: 1.5, moist: 1.0, pv: 3.0 },
};

export function getBiomeAt(noise, x, z) {
  const climate = getClimate(noise, x, z);
  const depth = getDepthCategory(climate.continentalness);
  const candidates = DEPTH_CANDIDATES[depth];
  const w = CLIMATE_WEIGHTS[depth];

  let bestId = candidates[0];
  let bestDist = Infinity;

  for (const id of candidates) {
    const bc = BIOME_DEFS[id].climate;
    const dCont = (climate.continentalness - bc.cont) * w.cont;
    const dTemp = (climate.temperature - bc.temp) * w.temp;
    const dMoist = (climate.moisture - bc.moist) * w.moist;
    const dPv = (climate.pv - bc.pv) * w.pv;
    const dist = dCont * dCont + dTemp * dTemp + dMoist * dMoist + dPv * dPv;
    if (dist < bestDist) {
      bestDist = dist;
      bestId = id;
    }
  }

  return bestId;
}

// ---- 样条映射 ----
function continentalnessOffset(c) {
  if (c < 0.15) return -30;
  if (c < 0.25) return -30 + (c - 0.15) / 0.10 * 16;
  if (c < 0.35) return -14 + (c - 0.25) / 0.10 * 18;
  if (c < 0.50) return 4 + (c - 0.35) / 0.15 * 10;
  if (c < 0.70) return 14 + (c - 0.50) / 0.20 * 12;
  return 26 + (c - 0.70) / 0.30 * 14;
}

function erosionFactor(e) {
  if (e < 0.20) return 1.0;
  if (e < 0.40) return 1.0 - (e - 0.20) / 0.20 * 0.15;
  if (e < 0.70) return 0.85 - (e - 0.40) / 0.30 * 0.15;
  return 0.70 - (e - 0.70) / 0.30 * 0.20;
}

function pvOffset(pv) {
  if (pv < -0.4) return -10;
  if (pv < -0.1) return -10 + (pv + 0.4) / 0.30 * 6;
  if (pv < 0.3) return -4 + (pv + 0.1) / 0.40 * 8;
  if (pv < 0.7) return 4 + (pv - 0.3) / 0.40 * 10;
  return 14 + (pv - 0.7) / 0.30 * 12;
}

// ---- 原始高度 (数据驱动地形剖面) ----
function computeRawHeight(biomeId, noise, x, z, climate) {
  const bd = BIOME_DEFS[biomeId];
  const tp = bd.terrain;
  if (!climate) climate = getClimate(noise, x, z);

  const cOff = continentalnessOffset(climate.continentalness);
  const eFact = erosionFactor(climate.erosion);
  const pOff = pvOffset(climate.pv);

  let h = bd.baseH + cOff + pOff;

  h += noise.fbm2D(x * 0.005, z * 0.005, 4) * bd.varH * eFact;
  h += noise.fbm2D(x * 0.02, z * 0.02, 2) * tp.detailAmp * eFact;
  h += noise.noise2D(x * 0.08, z * 0.08) * tp.microAmp;

  if (tp.ridgedAmp > 0) {
    h += noise.ridged2D(x * tp.ridgedFreq, z * tp.ridgedFreq, tp.ridgedOct) * tp.ridgedAmp * eFact;
  }
  if (tp.ridgedAmp2 > 0) {
    h += noise.ridged2D(x * tp.ridgedFreq2, z * tp.ridgedFreq2, tp.ridgedOct2) * tp.ridgedAmp2 * eFact;
  }

  if (tp.volcanoCrater && h > bd.baseH + 10) {
    const craterN = noise.noise2D(x * 0.02, z * 0.02);
    if (craterN > -0.3) {
      h -= (h - bd.baseH - 10) * 0.6;
    }
  }

  if (tp.swampClamp) {
    h = Math.max(h, WATER_LEVEL - 1);
  }

  return Math.max(1, Math.min(C.CHUNK_HEIGHT - 5, h));
}

// ---- 地形高度 (8方向平滑过渡) ----
export function getHeightAt(biomeId, noise, x, z) {
  const blendR = 12;
  const climate = getClimate(noise, x, z);
  const h = computeRawHeight(biomeId, noise, x, z, climate);
  let totalH = h * 12;
  let totalW = 12;

  const offsets = [
    [-blendR, 0], [blendR, 0], [0, -blendR], [0, blendR],
    [-blendR, -blendR], [blendR, -blendR],
    [-blendR, blendR], [blendR, blendR],
    [-blendR / 2, 0], [blendR / 2, 0],
    [0, -blendR / 2], [0, blendR / 2],
    [-blendR * 0.7, -blendR * 0.7], [blendR * 0.7, -blendR * 0.7],
    [-blendR * 0.7, blendR * 0.7], [blendR * 0.7, blendR * 0.7],
  ];

  for (const [dx, dz] of offsets) {
    const nbid = getBiomeAt(noise, x + dx, z + dz);
    const nh = computeRawHeight(nbid, noise, x, z, climate);
    const dist = Math.sqrt(dx * dx + dz * dz);
    const w = smoothstep(1 - dist / (blendR * 1.8)) * 2;
    totalH += nh * w;
    totalW += w;
  }

  return Math.floor(totalH / totalW);
}

// ---- 地表方块过渡 ----
function getBlendedSurface(noise, x, z, biomeId) {
  const bd = BIOME_DEFS[biomeId];
  let surface = bd.surface;
  let sub = bd.sub;

  const r = 5;
  const neighbors = [
    getBiomeAt(noise, x + r, z), getBiomeAt(noise, x - r, z),
    getBiomeAt(noise, x, z + r), getBiomeAt(noise, x, z - r),
    getBiomeAt(noise, x + r, z + r), getBiomeAt(noise, x - r, z - r),
    getBiomeAt(noise, x + r, z - r), getBiomeAt(noise, x - r, z + r),
  ];

  let sandW = 0, grassW = 0, snowW = 0, myceliumW = 0, podzolW = 0;
  for (const nbid of neighbors) {
    const ns = BIOME_DEFS[nbid].surface;
    if (ns === B.SAND) sandW++;
    else if (ns === B.SNOW_BLOCK || ns === B.PACKED_ICE) snowW++;
    else if (ns === B.MYCELIUM) myceliumW++;
    else if (ns === B.PODZOL) podzolW++;
    else if (ns === B.GRASS || ns === B.DIRT) grassW++;
  }

  const isSandy = surface === B.SAND;
  const isGrassy = surface === B.GRASS;
  const isSnowy = surface === B.SNOW_BLOCK || surface === B.PACKED_ICE;
  const isMyc = surface === B.MYCELIUM;
  const isPod = surface === B.PODZOL;

  if (isSandy && grassW >= 3) { surface = B.DIRT; sub = B.DIRT; }
  else if (isSandy && grassW >= 2) { sub = B.DIRT; }
  else if (isGrassy && sandW >= 3) { surface = B.DIRT; sub = B.DIRT; }
  else if (isGrassy && sandW >= 2) { surface = B.COARSE_DIRT; }
  else if (isGrassy && snowW >= 3) { surface = B.DIRT; sub = B.DIRT; }
  else if (isSnowy && grassW >= 3) { surface = B.DIRT; sub = B.DIRT; }
  else if (isSnowy && grassW >= 2) { sub = B.DIRT; }
  else if (isMyc && grassW >= 4) { surface = B.DIRT; }
  else if (isPod && grassW >= 4) { surface = B.DIRT; }
  else if (isGrassy && myceliumW >= 3) { surface = B.COARSE_DIRT; }
  else if (isGrassy && podzolW >= 3) { surface = B.COARSE_DIRT; }

  return { surface, sub };
}

// ---- 洞穴检测 ----
function isCave(noise, x, y, z, surfaceH) {
  if (y < 5 || y > surfaceH - 6) return false;
  if (y <= WATER_LEVEL + 2) return false;

  const cheese = noise.noise3D(x * 0.05, y * 0.05, z * 0.05);
  if (cheese > 0.62) return true;

  const n1 = noise.noise3D(x * 0.025, y * 0.025, z * 0.025);
  const n2 = noise.noise3D(x * 0.025 + 100, y * 0.025 + 100, z * 0.025 + 100);
  if (Math.abs(n1) + Math.abs(n2) < 0.12 && y < surfaceH - 8) return true;

  return false;
}

// ---- 区块地形生成 ----
export function generateTerrain(chunk, noise) {
  const baseX = chunk.cx * C.CHUNK_SIZE;
  const baseZ = chunk.cz * C.CHUNK_SIZE;
  const CS = C.CHUNK_SIZE;
  const CH = C.CHUNK_HEIGHT;
  const CSS = CS * CS;

  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const biomeId = getBiomeAt(noise, wx, wz);
      const bd = BIOME_DEFS[biomeId];
      const veg = bd.vegetation;
      chunk.biomeMap[lx + lz * CS] = biomeId;

      let h = getHeightAt(biomeId, noise, wx, wz);

      const riverNoise = noise.fbm2D(wx * 0.003 + 1000, wz * 0.003 + 1000, 3);
      const riverDist = Math.abs(riverNoise);
      const widthVar = noise.noise2D(wx * 0.01 + 2000, wz * 0.01 + 2000) * 0.015;
      const riverCenter = 0.012 + widthVar;
      const riverEdge = 0.055 + widthVar * 2.5;
      const isLandRiver = !veg.isOcean && biomeId !== C.BIOME.BEACH &&
        !veg.isSwamp && !veg.isMountain;
      let riverFactor = 1;
      if (riverDist < riverEdge && isLandRiver) {
        if (riverDist <= riverCenter) {
          riverFactor = 0;
        } else {
          riverFactor = smoothstep((riverDist - riverCenter) / (riverEdge - riverCenter));
        }
        const depthVar = 2 + Math.floor((noise.noise2D(wx * 0.02 + 3000, wz * 0.02 + 3000) + 1) * 2);
        const riverBed = WATER_LEVEL - depthVar;
        h = riverBed + (h - riverBed) * riverFactor;
      }

      chunk.heightMap[lx + lz * CS] = h;

      const blended = getBlendedSurface(noise, wx, wz, biomeId);
      let surfaceBlock = blended.surface;
      let subBlock = blended.sub;
      if (riverFactor < 0.3) { surfaceBlock = B.CLAY; subBlock = B.SAND; }
      else if (riverFactor < 0.6) { surfaceBlock = B.SAND; subBlock = B.SAND; }

      // 火山地表: 岩浆/黑曜石/岩浆块
      if (veg.isVolcano) {
        const vN = noise.noise2D(wx * 0.05, wz * 0.05);
        if (h > bd.baseH + 5 && vN > 0.3) {
          surfaceBlock = B.OBSIDIAN;
        } else if (h > bd.baseH + 3 && vN > 0.1) {
          surfaceBlock = B.MAGMA;
        } else {
          surfaceBlock = B.STONE;
          subBlock = B.STONE;
        }
      }

      for (let y = 0; y < CH; y++) {
        let block = B.AIR;
        if (y === 0) {
          block = B.BEDROCK;
        } else if (y < h - 4) {
          block = bd.underground;
          if (y < 16 && noise.noise3D(wx * 0.1, y * 0.1, wz * 0.1) > 0.55) {
            const oreR = coordHash(wx, y, wz);
            if (y < 8 && oreR < 0.3) block = B.DIAMOND_ORE;
            else if (y < 24 && oreR < 0.55) block = B.GOLD_ORE;
            else block = B.IRON_ORE;
          } else if (noise.noise3D(wx * 0.08, y * 0.08, wz * 0.08) > 0.6) {
            block = B.COAL_ORE;
          }
        } else if (y < h - 1) {
          block = subBlock;
        } else if (y < h) {
          block = surfaceBlock;
          if (veg.canSnow && y >= WATER_LEVEL && riverFactor >= 0.6) block = B.SNOW_BLOCK;
          if (h <= WATER_LEVEL && surfaceBlock !== B.SAND && surfaceBlock !== B.CLAY && surfaceBlock !== B.MAGMA && surfaceBlock !== B.OBSIDIAN) block = B.SAND;
        } else if (y <= WATER_LEVEL && y >= h) {
          if (veg.isVolcano && h > bd.baseH + 5) {
            block = B.LAVA;
          } else {
            block = B.WATER;
          }
        }
        chunk.data[lx + lz * CS + y * CSS] = block;
      }
    }
  }

  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const h = chunk.heightMap[lx + lz * CS];
      const maxCarve = Math.min(h - 6, CH - 1);

      for (let y = 5; y < maxCarve; y++) {
        if (y <= WATER_LEVEL + 2) continue;
        const idx = lx + lz * CS + y * CSS;
        const cur = chunk.data[idx];
        if (cur === B.AIR || cur === B.WATER || cur === B.BEDROCK || cur === B.LAVA) continue;
        if (isCave(noise, wx, y, wz, h)) {
          chunk.data[idx] = B.AIR;
        }
      }
    }
  }

  chunk.generated = true;
}

// ---- 树木最大半径 ----
const TREE_MAX_RADIUS = 3;

// ---- 收集树的所有方块 ----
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
  } else if (type === 'redwood') {
    const h = rng.int(18, 28);
    for (let i = 0; i < h; i++) {
      set(0, i, 0, B.LOG_OAK);
      set(1, i, 0, B.LOG_OAK);
      set(0, i, 1, B.LOG_OAK);
      set(1, i, 1, B.LOG_OAK);
    }
    for (let dy = h - 6; dy <= h + 2; dy++) {
      const r = dy >= h ? 2 : 4;
      for (let dx = -r; dx <= r + 1; dx++)
        for (let dz = -r; dz <= r + 1; dz++) {
          if (dx >= 0 && dx <= 1 && dz >= 0 && dz <= 1 && dy < h) continue;
          const d = Math.max(Math.abs(dx - 0.5), Math.abs(dz - 0.5));
          if (d > r + 0.5) continue;
          if (d > r - 0.5 && rng.chance(0.4)) continue;
          set(dx, dy, dz, B.LEAVES_OAK);
        }
    }
  } else if (type === 'petrified') {
    const h = rng.int(4, 9);
    for (let i = 0; i < h; i++) {
      set(0, i, 0, rng.chance(0.5) ? B.STONE : B.COBBLESTONE);
    }
    if (rng.chance(0.4)) {
      for (let dy = Math.floor(h * 0.6); dy <= h + 1; dy++) {
        for (let dx = -1; dx <= 1; dx++)
          for (let dz = -1; dz <= 1; dz++)
            if (rng.chance(0.5))
              set(dx, dy, dz, B.ANDESITE);
      }
    }
  }

  return blocks;
}

// ---- 将收集的树方块写入世界 ----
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

// ---- 延迟补放 ----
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

// ---- 植被/装饰生成 ----
export function generateFeatures(world, chunk, noise) {
  const baseX = chunk.cx * C.CHUNK_SIZE;
  const baseZ = chunk.cz * C.CHUNK_SIZE;
  const CS = C.CHUNK_SIZE;
  const TREE_SPACING = 4;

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
      const bd = BIOME_DEFS[biomeId];
      const veg = bd.vegetation;
      if (!veg.treeType || veg.treeAttempts <= 0) continue;

      const h = chunk.heightMap[lx + lz * CS];
      if (h <= WATER_LEVEL) continue;

      const surfaceBlock = chunk.getBlock(lx, h - 1, lz);
      if (surfaceBlock !== B.GRASS && surfaceBlock !== B.DIRT &&
          surfaceBlock !== B.PODZOL && surfaceBlock !== B.COARSE_DIRT &&
          surfaceBlock !== B.SAND && surfaceBlock !== B.MYCELIUM &&
          surfaceBlock !== B.STONE && surfaceBlock !== B.COBBLESTONE) continue;

      const densityNoise = (noise.noise2D(wx * 0.01, wz * 0.01) + 1) / 2;
      const effectiveAttempts = veg.treeAttempts * (0.5 + densityNoise);
      if (!cellRng.chance(effectiveAttempts / (CS / GRID_SIZE * CS / GRID_SIZE))) continue;

      let tooClose = false;
      for (const [tx, tz] of placedTrees) {
        if (Math.abs(wx - tx) < TREE_SPACING && Math.abs(wz - tz) < TREE_SPACING) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const types = Array.isArray(veg.treeType) ? veg.treeType : [veg.treeType];
      if (types.length === 0) continue;
      const treeType = types[cellRng.int(0, types.length - 1)];
      const treeRng = new RNG((wx * 73856093) ^ (wz * 19349663) ^ (h * 83492791));

      const treeBlocks = collectTreeBlocks(wx, h, wz, treeType, treeRng);
      commitTreeBlocks(world, chunk, treeBlocks);
      placedTrees.push([wx, wz]);
    }
  }

  // 冰刺生成
  const biomeCenter = chunk.getBiome(Math.floor(CS / 2), Math.floor(CS / 2));
  if (BIOME_DEFS[biomeCenter].vegetation.isIceSpikes) {
    for (let i = 0; i < 3; i++) {
      const sx = chunkRng.int(2, CS - 3);
      const sz = chunkRng.int(2, CS - 3);
      const sh = chunk.heightMap[sx + sz * CS];
      if (sh <= WATER_LEVEL) continue;
      const spikeH = chunkRng.int(5, 15);
      const baseR = chunkRng.int(1, 2);
      const wx = baseX + sx;
      const wz = baseZ + sz;
      for (let dy = 0; dy < spikeH; dy++) {
        const r = Math.max(0, baseR - Math.floor(dy * baseR / spikeH));
        for (let dx = -r; dx <= r; dx++)
          for (let dz = -r; dz <= r; dz++) {
            if (Math.abs(dx) + Math.abs(dz) <= r + 1) {
              world.setBlock(wx + dx, sh + dy, wz + dz, B.PACKED_ICE, false);
            }
          }
      }
    }
  }

  // 魔法森林荧光石
  if (BIOME_DEFS[biomeCenter].vegetation.isEnchanted) {
    for (let i = 0; i < 4; i++) {
      const gx = chunkRng.int(1, CS - 2);
      const gz = chunkRng.int(1, CS - 2);
      const gh = chunk.heightMap[gx + gz * CS];
      if (gh <= WATER_LEVEL) continue;
      world.setBlock(baseX + gx, gh + 1, baseZ + gz, B.GLOWSTONE, false);
    }
  }

  // 绿洲水池
  if (BIOME_DEFS[biomeCenter].vegetation.isOasis) {
    const ox = Math.floor(CS / 2);
    const oz = Math.floor(CS / 2);
    const oh = chunk.heightMap[ox + oz * CS];
    if (oh > WATER_LEVEL - 2 && oh <= WATER_LEVEL + 2) {
      for (let dx = -2; dx <= 2; dx++)
        for (let dz = -2; dz <= 2; dz++) {
          if (Math.abs(dx) + Math.abs(dz) <= 3) {
            const lx = ox + dx;
            const lz = oz + dz;
            if (lx >= 0 && lx < CS && lz >= 0 && lz < CS) {
              world.setBlock(baseX + lx, oh - 1, baseZ + lz, B.WATER, false);
            }
          }
        }
    }
  }

  // 逐格装饰
  for (let lz = 0; lz < CS; lz++) {
    for (let lx = 0; lx < CS; lx++) {
      const wx = baseX + lx;
      const wz = baseZ + lz;
      const biomeId = chunk.getBiome(lx, lz);
      const bd = BIOME_DEFS[biomeId];
      const veg = bd.vegetation;
      const h = chunk.heightMap[lx + lz * CS];
      if (h <= WATER_LEVEL) continue;

      const rng = new RNG((wx * 73856093) ^ (wz * 19349663) ^ (h * 83492791));

      if (veg.flowers.length > 0 && rng.chance(veg.flowerChance)) {
        const surfaceBlock = chunk.getBlock(lx, h - 1, lz);
        if (surfaceBlock === B.GRASS || surfaceBlock === B.DIRT ||
            surfaceBlock === B.PODZOL || surfaceBlock === B.COARSE_DIRT) {
          const flower = rng.pick(veg.flowers);
          world.setBlock(wx, h, wz, flower, false);
        }
      }

      if (rng.chance(veg.grassChance)) {
        const surfaceBlock = chunk.getBlock(lx, h - 1, lz);
        if (surfaceBlock === B.GRASS || surfaceBlock === B.DIRT ||
            surfaceBlock === B.PODZOL || surfaceBlock === B.COARSE_DIRT ||
            surfaceBlock === B.FARMLAND) {
          world.setBlock(wx, h, wz, B.TALL_GRASS, false);
        }
      }

      if (veg.canSnow && rng.chance(0.3) && h > WATER_LEVEL + 5) {
        world.setBlock(wx, h, wz, B.SNOW, false);
      }

      if (biomeId === C.BIOME.DESERT && rng.chance(0.005)) {
        world.setBlock(wx, h, wz, B.PUMPKIN, false);
      }

      if (veg.isMushroom && rng.chance(0.05)) {
        world.setBlock(wx, h, wz, B.MUSHROOM, false);
      }

      if (veg.isWasteland && rng.chance(0.02)) {
        world.setBlock(wx, h, wz, B.COBBLESTONE, false);
      }
    }
  }
}

export { WATER_LEVEL };
