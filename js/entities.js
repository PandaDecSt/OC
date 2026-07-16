// ============================================================
// OurCraft - 实体系统 (NPC / 动物 / 怪物 / 人类)
// 实现 3D 网格构建、AI 行为、AABB 物理碰撞与区块生成
// ============================================================
import * as THREE from 'three';
import * as C from './config.js';
import { RNG } from './noise.js';

// ============================================================
// 全局参数
// ============================================================

// 昼夜循环参数 (与世界时间刻对齐, 一天 = 24000 刻)
const DAY_LENGTH = 24000;
const NIGHT_START = 13000;   // 夜晚开始
const NIGHT_END = 23000;     // 夜晚结束
const WATER_LEVEL = 32;      // 水位高度 (与 biomes.js 保持一致)

// 每区块最大生成实体数
const MAX_SPAWN_PER_CHUNK = 4;
// 附近实体过多时不再生成
const MAX_NEARBY_ENTITIES = 14;
const NEARBY_CHECK_RADIUS = 48;

// ============================================================
// 辅助函数: 材质缓存与方块构建
// ============================================================

// 按颜色缓存 MeshLambertMaterial, 避免重复创建大量材质对象
const _matCache = new Map();
function mat(color) {
  if (!_matCache.has(color)) {
    _matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  }
  return _matCache.get(color);
}

// 发光材质缓存 (MeshBasicMaterial 不受光照影响, 用于萤火虫/火球等)
const _glowCache = new Map();
function glowMat(color) {
  if (!_glowCache.has(color)) {
    _glowCache.set(color, new THREE.MeshBasicMaterial({ color }));
  }
  return _glowCache.get(color);
}

// 向组中添加一个方块网格 (中心位于 x,y,z), 返回该网格
function addBox(group, w, h, d, x, y, z, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

// 添加一个圆锥体网格 (用于巫师帽等)
function addCone(group, r, h, x, y, z, color) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mat(color));
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

// 添加一个圆环网格 (用于天使光环等)
function addTorus(group, r, tube, x, y, z, color, rotX) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 14), mat(color));
  mesh.position.set(x, y, z);
  if (rotX) mesh.rotation.x = rotX;
  group.add(mesh);
  return mesh;
}

// 添加一个发光球体
function addGlowSphere(group, r, x, y, z, color) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), glowMat(color));
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

// 安全获取玩家位置
function playerPos(player) {
  return player && player.position ? player.position : null;
}

// 安全获取任意目标位置 (玩家或实体)
function targetPos(target) {
  if (!target) return null;
  if (target.position) return target.position;
  return null;
}

// 对玩家造成伤害 (兼容多种玩家 API)
function damagePlayer(player, amount) {
  if (!player) return;
  if (typeof player.damage === 'function') player.damage(amount);
  else if (typeof player.takeDamage === 'function') player.takeDamage(amount);
  else if (typeof player.hurt === 'function') player.hurt(amount);
  else if (typeof player.health === 'number') player.health -= amount;
}

// 判断当前是否为夜晚
function isNight(time) {
  const t = ((time % DAY_LENGTH) + DAY_LENGTH) % DAY_LENGTH;
  return t >= NIGHT_START && t <= NIGHT_END;
}

// ============================================================
// 网格构建器: 通用形状
// ============================================================

// 通用四足动物网格 (身体 + 头 + 4 条腿), 头朝向 +Z (前方)
function buildQuadruped(g, o) {
  const bl = o.bodyLen, bh = o.bodyH, bw = o.bodyW, lh = o.legH, hs = o.headSize;
  const col = o.color, hcol = o.headColor || col, lcol = o.legColor || col;
  const bodyY = lh + bh / 2;
  // 身体
  addBox(g, bw, bh, bl, 0, bodyY, 0, col);
  // 头部 (前方 +Z)
  const headY = bodyY + bh * 0.12;
  addBox(g, hs, hs, hs, 0, headY, bl / 2 + hs / 2 - 0.05, hcol);
  // 四条腿
  const lx = bw / 2 - 0.12, lz = bl / 2 - 0.15;
  addBox(g, 0.18, lh, 0.18, -lx, lh / 2, lz, lcol);
  addBox(g, 0.18, lh, 0.18, lx, lh / 2, lz, lcol);
  addBox(g, 0.18, lh, 0.18, -lx, lh / 2, -lz, lcol);
  addBox(g, 0.18, lh, 0.18, lx, lh / 2, -lz, lcol);
}

// 通用人形网格 (头/身/双臂/双腿), 面朝 +Z, 脚底位于 y=0
function buildHumanoid(g, o) {
  const scale = o.scale ?? 1;
  const skin = o.skin ?? 0xf0c0a0;
  const headColor = o.head ?? skin;
  const bodyColor = o.body ?? 0x3366cc;
  const armsColor = o.arms ?? bodyColor;
  const legsColor = o.legs ?? 0x222266;
  const eye = o.eye ?? 0x111111;

  const legH = 0.7 * scale, bodyH = 0.6 * scale, headH = 0.5 * scale;
  const legY = legH / 2;
  const bodyY = legH + bodyH / 2;
  const headY = legH + bodyH + headH / 2;

  // 头部
  addBox(g, headH, headH, headH, 0, headY, 0, headColor);
  // 眼睛 (+Z 面)
  addBox(g, 0.08 * scale, 0.08 * scale, 0.05, -0.12 * scale, headY + 0.05 * scale, headH / 2 + 0.01, eye);
  addBox(g, 0.08 * scale, 0.08 * scale, 0.05, 0.12 * scale, headY + 0.05 * scale, headH / 2 + 0.01, eye);
  // 身体
  addBox(g, 0.5 * scale, bodyH, 0.25 * scale, 0, bodyY, 0, bodyColor);
  // 双臂
  addBox(g, 0.2 * scale, bodyH, 0.25 * scale, -0.35 * scale, bodyY, 0, armsColor);
  addBox(g, 0.2 * scale, bodyH, 0.25 * scale, 0.35 * scale, bodyY, 0, armsColor);
  // 双腿
  addBox(g, 0.22 * scale, legH, 0.25 * scale, -0.13 * scale, legY, 0, legsColor);
  addBox(g, 0.22 * scale, legH, 0.25 * scale, 0.13 * scale, legY, 0, legsColor);
}

// ============================================================
// 网格构建器: 动物
// ============================================================

// 猪 - 粉色, 短腿
function buildPig(g) {
  buildQuadruped(g, { bodyLen: 0.9, bodyH: 0.5, bodyW: 0.55, legH: 0.3, headSize: 0.45, color: 0xe8a0b0, headColor: 0xe8a0b0 });
  // 猪鼻子
  addBox(g, 0.26, 0.18, 0.1, 0, 0.55, 0.78, 0xd88090);
  // 眼睛
  addBox(g, 0.06, 0.06, 0.04, -0.12, 0.62, 0.62, 0x222222);
  addBox(g, 0.06, 0.06, 0.04, 0.12, 0.62, 0.62, 0x222222);
}

// 牛 - 棕色带白斑, 体型较大
function buildCow(g) {
  buildQuadruped(g, { bodyLen: 1.0, bodyH: 0.6, bodyW: 0.6, legH: 0.45, headSize: 0.45, color: 0x6b4226, headColor: 0x4a2a18, legColor: 0x4a2a18 });
  // 白色斑块
  addBox(g, 0.3, 0.62, 0.3, 0.15, 0.78, 0.1, 0xeeeeee);
  addBox(g, 0.25, 0.62, 0.25, -0.2, 0.78, -0.2, 0xeeeeee);
  // 牛角
  addBox(g, 0.08, 0.12, 0.08, -0.18, 1.02, 0.55, 0xdddddd);
  addBox(g, 0.08, 0.12, 0.08, 0.18, 1.02, 0.55, 0xdddddd);
}

// 羊 - 白色蓬松身体
function buildSheep(g) {
  buildQuadruped(g, { bodyLen: 0.85, bodyH: 0.55, bodyW: 0.55, legH: 0.35, headSize: 0.32, color: 0xeeeeee, headColor: 0xd8c8b8, legColor: 0xd8c8b8 });
  // 额外蓬松的羊毛
  addBox(g, 0.62, 0.45, 0.9, 0, 0.78, 0, 0xf5f5f5);
  addBox(g, 0.5, 0.3, 0.4, 0, 0.95, 0, 0xffffff);
}

// 鸡 - 小型白色, 移动迅速
function buildChicken(g) {
  addBox(g, 0.3, 0.3, 0.35, 0, 0.45, 0, 0xffffff);     // 身体
  addBox(g, 0.22, 0.22, 0.22, 0, 0.72, 0.22, 0xffffff); // 头
  addBox(g, 0.08, 0.08, 0.1, 0, 0.72, 0.38, 0xff9900);  // 喙
  addBox(g, 0.06, 0.06, 0.05, -0.08, 0.76, 0.25, 0x111111); // 眼
  addBox(g, 0.06, 0.06, 0.05, 0.08, 0.76, 0.25, 0x111111);
  addBox(g, 0.08, 0.1, 0.06, 0, 0.6, 0.26, 0xff0000);   // 肉垂
  addBox(g, 0.06, 0.22, 0.06, -0.08, 0.11, 0, 0xff9900); // 腿
  addBox(g, 0.06, 0.22, 0.06, 0.08, 0.11, 0, 0xff9900);
}

// 狼 - 灰色, 中立, 被攻击后会敌对
function buildWolf(g) {
  buildQuadruped(g, { bodyLen: 0.75, bodyH: 0.4, bodyW: 0.4, legH: 0.35, headSize: 0.35, color: 0x888888, headColor: 0x777777, legColor: 0x666666 });
  // 耳朵
  addBox(g, 0.08, 0.14, 0.08, -0.12, 0.86, 0.32, 0x666666);
  addBox(g, 0.08, 0.14, 0.08, 0.12, 0.86, 0.32, 0x666666);
  // 尾巴
  addBox(g, 0.12, 0.12, 0.28, 0, 0.58, -0.42, 0x888888);
  // 眼睛 (琥珀色)
  addBox(g, 0.06, 0.06, 0.04, -0.1, 0.58, 0.32, 0xffaa00);
  addBox(g, 0.06, 0.06, 0.04, 0.1, 0.58, 0.32, 0xffaa00);
}

// 马 - 棕色, 体型大
function buildHorse(g) {
  buildQuadruped(g, { bodyLen: 1.2, bodyH: 0.7, bodyW: 0.55, legH: 0.7, headSize: 0.4, color: 0x7a4a20, headColor: 0x6a3a18, legColor: 0x5a2a10 });
  // 脖子
  addBox(g, 0.3, 0.5, 0.3, 0, 1.3, 0.55, 0x7a4a20);
  // 鬃毛
  addBox(g, 0.1, 0.45, 0.35, 0, 1.35, 0.38, 0x222222);
  // 尾巴
  addBox(g, 0.12, 0.45, 0.12, 0, 0.95, -0.62, 0x222222);
}

// ============================================================
// 网格构建器: 怪物
// ============================================================

// 僵尸 - 绿色, 行动缓慢
function buildZombie(g) {
  buildHumanoid(g, { skin: 0x4a7a3a, body: 0x3a5a2a, arms: 0x3a5a2a, legs: 0x2a3a4a, eye: 0x000000 });
  // 前伸的手臂 (僵尸经典姿势)
  const arm = g.children[5]; // 右臂 (构建顺序中第6个)
  if (arm) arm.rotation.x = -Math.PI / 2;
}

// 骷髅 - 白色, 远程攻击
function buildSkeleton(g) {
  buildHumanoid(g, { skin: 0xeeeeee, body: 0xcccccc, arms: 0xcccccc, legs: 0xbbbbbb, eye: 0x000000 });
  // 弓 (手持细长方块)
  addBox(g, 0.05, 0.4, 0.05, 0.45, 1.0, 0.1, 0x6a4a1a);
}

// 蜘蛛 - 黑色, 速度快, 可爬墙
function buildSpider(g) {
  // 身体
  addBox(g, 0.5, 0.4, 0.7, 0, 0.35, 0, 0x1a1a1a);
  // 头
  addBox(g, 0.4, 0.35, 0.4, 0, 0.35, 0.5, 0x0a0a0a);
  // 红色眼睛
  addBox(g, 0.08, 0.06, 0.05, -0.1, 0.4, 0.7, 0xff0000);
  addBox(g, 0.08, 0.06, 0.05, 0.1, 0.4, 0.7, 0xff0000);
  // 8 条腿 (左右各 4)
  const legs = [
    [-0.3, 0.35], [-0.3, 0.12], [-0.3, -0.12], [-0.3, -0.35],
    [0.3, 0.35], [0.3, 0.12], [0.3, -0.12], [0.3, -0.35],
  ];
  for (const [x, z] of legs) {
    const dir = x > 0 ? 1 : -1;
    addBox(g, 0.32, 0.08, 0.08, x + dir * 0.16, 0.14, z, 0x1a1a1a);
  }
}

// 末影人 - 高挑黑色, 稀有, 可瞬移
function buildEnderman(g) {
  buildHumanoid(g, { scale: 1.4, skin: 0x111111, body: 0x0a0a0a, arms: 0x0a0a0a, legs: 0x0a0a0a, eye: 0xff00ff });
  // 紫色发光眼睛 (覆盖默认眼睛颜色)
  addBox(g, 0.1, 0.05, 0.06, -0.18, 2.62, 0.36, 0xff00ff);
  addBox(g, 0.1, 0.05, 0.06, 0.18, 2.62, 0.36, 0xff00ff);
}

// 烈焰人 - 黄色, 地狱特有, 悬浮并发射火球
function buildBlaze(g) {
  addBox(g, 0.4, 0.4, 0.4, 0, 1.2, 0, 0xffcc00);   // 头
  addBox(g, 0.35, 0.5, 0.35, 0, 0.7, 0, 0xff9900);  // 身体
  // 围绕身体的火棒
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    addBox(g, 0.12, 0.4, 0.12, Math.cos(a) * 0.38, 0.7, Math.sin(a) * 0.38, 0xff6600);
  }
  // 底部光晕
  addBox(g, 0.3, 0.1, 0.3, 0, 0.4, 0, 0xffee44);
}

// 僵尸猪人 - 粉色, 地狱, 中立直到被激怒
function buildZombiePigman(g) {
  buildHumanoid(g, { skin: 0xe89c9c, body: 0x884422, arms: 0x884422, legs: 0x6a3318, eye: 0x000000 });
  // 金色剑
  addBox(g, 0.06, 0.5, 0.06, 0.45, 1.0, 0.1, 0xffdd44);
}

// ============================================================
// 网格构建器: NPC
// ============================================================

// 村民 - 棕色长袍, 四处走动, 可交易
function buildVillager(g) {
  buildHumanoid(g, { skin: 0xf0c090, body: 0x8a5a2a, arms: 0x8a5a2a, legs: 0x6a4a1a, eye: 0x222222 });
  // 头巾
  addBox(g, 0.52, 0.12, 0.52, 0, 1.55, 0, 0x6a4a1a);
}

// 守卫 - 铁甲, 巡逻并防御
function buildGuard(g) {
  buildHumanoid(g, { skin: 0xf0c090, body: 0xbbbbbb, arms: 0xaaaaaa, legs: 0x888888, eye: 0x222222 });
  // 头盔
  addBox(g, 0.54, 0.18, 0.54, 0, 1.62, 0, 0xcccccc);
  // 铁剑
  addBox(g, 0.07, 0.6, 0.07, 0.45, 1.0, 0.1, 0xdddddd);
}

// 商人 - 彩色衣服, 留在建筑附近
function buildMerchant(g) {
  buildHumanoid(g, { skin: 0xf0c090, body: 0xcc3344, arms: 0xddaa22, legs: 0x554488, eye: 0x222222 });
  // 帽子
  addBox(g, 0.52, 0.14, 0.52, 0, 1.56, 0, 0xddaa22);
  // 背包
  addBox(g, 0.3, 0.35, 0.15, 0, 1.05, -0.2, 0x554488);
}

// 巫师 - 紫色长袍, 留在巫师塔
function buildWizard(g) {
  buildHumanoid(g, { skin: 0xe0c0a0, body: 0x6633aa, arms: 0x6633aa, legs: 0x442288, eye: 0x88ff88 });
  // 尖顶帽
  addCone(g, 0.3, 0.55, 0, 1.7, 0, 0x4400aa);
  addBox(g, 0.56, 0.1, 0.56, 0, 1.5, 0, 0x4400aa);
  // 法杖
  addBox(g, 0.06, 0.9, 0.06, 0.42, 1.0, 0.1, 0x6a4a1a);
  addGlowSphere(g, 0.1, 0.42, 1.5, 0.1, 0x88ffff);
}

// 铁匠 NPC - 深色围裙, 留在铁匠铺
function buildBlacksmith(g) {
  buildHumanoid(g, { skin: 0xd8a878, body: 0x554433, arms: 0x886644, legs: 0x332211, eye: 0x222222 });
  // 围裙
  addBox(g, 0.4, 0.5, 0.05, 0, 1.0, 0.15, 0x2a2a2a);
  // 大胡子
  addBox(g, 0.3, 0.18, 0.08, 0, 1.32, 0.22, 0x884422);
  // 锤子
  addBox(g, 0.06, 0.5, 0.06, 0.45, 1.0, 0.1, 0x6a4a1a);
  addBox(g, 0.18, 0.12, 0.12, 0.45, 1.3, 0.1, 0x444444);
}

// 天使 - 白金配色, 天堂维度, 飞行
function buildAngel(g) {
  buildHumanoid(g, { skin: 0xffe0c0, body: 0xffffff, arms: 0xffffff, legs: 0xeeeeee, eye: 0x4488ff });
  // 翅膀
  addBox(g, 0.06, 0.5, 0.55, -0.45, 1.05, -0.15, 0xffffff);
  addBox(g, 0.06, 0.5, 0.55, 0.45, 1.05, -0.15, 0xffffff);
  // 金色光环
  addTorus(g, 0.28, 0.04, 0, 1.85, 0, 0xffcc44, Math.PI / 2);
}

// 萤火虫 - 小型发光, 暮色森林, 飞行
function buildFirefly(g) {
  addGlowSphere(g, 0.13, 0, 0.13, 0, 0xffff66);
  // 翅膀
  addBox(g, 0.16, 0.02, 0.1, 0, 0.2, 0, 0xaaffaa);
  // 微光点
  addGlowSphere(g, 0.05, 0, 0.13, 0.32, 0x88ff88);
}

// ============================================================
// 网格构建器: 弹射物
// ============================================================

// 箭矢
function buildArrow(g) {
  addBox(g, 0.05, 0.05, 0.6, 0, 0, 0, 0x8a5a2a);   // 箭杆
  addBox(g, 0.1, 0.1, 0.1, 0, 0, 0.36, 0xaaaaaa);   // 箭头
  addBox(g, 0.14, 0.14, 0.05, 0, 0, -0.32, 0xeeeeee); // 羽毛
}

// 火球
function buildFireball(g) {
  addGlowSphere(g, 0.22, 0, 0, 0, 0xff6600);
  addGlowSphere(g, 0.12, 0.18, 0.1, 0, 0xffee44);
}

// ============================================================
// 实体类型注册表
// 定义每种实体的属性、网格构建器、AI 类型与生成条件
// ============================================================

const ENTITY_TYPES = {
  // ---- 动物 (主世界, 被动) ----
  pig: {
    name: '猪', width: 0.7, height: 0.8, health: 10, speed: 1.8,
    isAnimal: true, aiType: 'wander', buildMesh: buildPig,
    spawn: { dim: [C.DIM.OVERWORLD], biomes: [C.BIOME.PLAINS, C.BIOME.FOREST, C.BIOME.FLOWER_FOREST, C.BIOME.BIRCH_FOREST, C.BIOME.CHERRY_GROVE, C.BIOME.SAVANNA], weight: 12 },
  },
  cow: {
    name: '牛', width: 0.8, height: 1.05, health: 12, speed: 1.6,
    isAnimal: true, aiType: 'wander', buildMesh: buildCow,
    spawn: { dim: [C.DIM.OVERWORLD], biomes: [C.BIOME.PLAINS, C.BIOME.FOREST, C.BIOME.TAIGA, C.BIOME.FLOWER_FOREST, C.BIOME.SAVANNA, C.BIOME.JUNGLE], weight: 10 },
  },
  sheep: {
    name: '羊', width: 0.7, height: 0.95, health: 10, speed: 1.7,
    isAnimal: true, aiType: 'wander', buildMesh: buildSheep,
    spawn: { dim: [C.DIM.OVERWORLD], biomes: [C.BIOME.PLAINS, C.BIOME.FOREST, C.BIOME.MOUNTAINS, C.BIOME.FLOWER_FOREST, C.BIOME.BIRCH_FOREST, C.BIOME.SAVANNA], weight: 10 },
  },
  chicken: {
    name: '鸡', width: 0.4, height: 0.7, health: 6, speed: 2.4,
    isAnimal: true, aiType: 'wander', buildMesh: buildChicken,
    spawn: { dim: [C.DIM.OVERWORLD], biomes: [C.BIOME.JUNGLE, C.BIOME.FOREST, C.BIOME.PLAINS, C.BIOME.BIRCH_FOREST, C.BIOME.FLOWER_FOREST], weight: 9 },
  },
  wolf: {
    name: '狼', width: 0.5, height: 0.75, health: 12, speed: 2.6,
    isAnimal: true, neutralHostile: true, aiType: 'neutral', buildMesh: buildWolf,
    detectRange: 14, attackRange: 1.4, attackDamage: 3, attackInterval: 1.0,
    spawn: { dim: [C.DIM.OVERWORLD], biomes: [C.BIOME.TAIGA, C.BIOME.TUNDRA, C.BIOME.FOREST, C.BIOME.BIRCH_FOREST], weight: 6 },
  },
  horse: {
    name: '马', width: 0.8, height: 1.6, health: 16, speed: 2.2,
    isAnimal: true, aiType: 'wander', buildMesh: buildHorse,
    spawn: { dim: [C.DIM.OVERWORLD], biomes: [C.BIOME.PLAINS, C.BIOME.SAVANNA, C.BIOME.MOUNTAINS], weight: 6 },
  },

  // ---- 怪物 (敌对, 夜晚或特定维度) ----
  zombie: {
    name: '僵尸', width: 0.6, height: 1.8, health: 16, speed: 1.5,
    isHostile: true, aiType: 'hostile_melee', buildMesh: buildZombie,
    detectRange: 18, attackRange: 1.6, attackDamage: 4, attackInterval: 1.0,
    spawn: { dim: [C.DIM.OVERWORLD], nightOnly: true, weight: 12 },
  },
  skeleton: {
    name: '骷髅', width: 0.6, height: 1.8, health: 12, speed: 1.8,
    isHostile: true, aiType: 'hostile_ranged', buildMesh: buildSkeleton,
    detectRange: 20, idealRange: 9, rangedType: 'arrow', rangedDamage: 3, attackInterval: 1.8,
    spawn: { dim: [C.DIM.OVERWORLD], nightOnly: true, weight: 8 },
  },
  spider: {
    name: '蜘蛛', width: 0.9, height: 0.6, health: 12, speed: 3.0,
    isHostile: true, aiType: 'hostile_melee', canClimb: true, buildMesh: buildSpider,
    detectRange: 16, attackRange: 1.3, attackDamage: 3, attackInterval: 0.8,
    spawn: { dim: [C.DIM.OVERWORLD], nightOnly: true, weight: 9 },
  },
  enderman: {
    name: '末影人', width: 0.6, height: 2.6, health: 30, speed: 2.0,
    isHostile: true, aiType: 'teleport', buildMesh: buildEnderman,
    detectRange: 20, attackRange: 1.8, attackDamage: 6, attackInterval: 1.2, teleportInterval: 4,
    spawn: { dim: [C.DIM.OVERWORLD, C.DIM.END], nightOnly: true, weight: 1 },
  },
  blaze: {
    name: '烈焰人', width: 0.8, height: 1.5, health: 16, speed: 1.6,
    isHostile: true, aiType: 'fly_ranged', flying: true, buildMesh: buildBlaze,
    detectRange: 18, idealRange: 6, rangedType: 'fireball', rangedDamage: 4, attackInterval: 2.0,
    spawn: { dim: [C.DIM.NETHER], weight: 8 },
  },
  zombie_pigman: {
    name: '僵尸猪人', width: 0.6, height: 1.8, health: 20, speed: 1.8,
    isHostile: false, neutralHostile: true, aiType: 'neutral', buildMesh: buildZombiePigman,
    detectRange: 16, attackRange: 1.6, attackDamage: 5, attackInterval: 1.0,
    spawn: { dim: [C.DIM.NETHER], weight: 10 },
  },

  // ---- NPC (人形, 出没于建筑附近) ----
  villager: {
    name: '村民', width: 0.6, height: 1.8, health: 14, speed: 1.4,
    isNPC: true, aiType: 'wander', buildMesh: buildVillager,
    spawn: { dim: [C.DIM.OVERWORLD], biomes: [C.BIOME.PLAINS, C.BIOME.FOREST, C.BIOME.SAVANNA, C.BIOME.FLOWER_FOREST], weight: 3 },
  },
  guard: {
    name: '守卫', width: 0.6, height: 1.8, health: 24, speed: 1.8,
    isNPC: true, aiType: 'patrol', buildMesh: buildGuard,
    attackRange: 1.5, attackDamage: 5, attackInterval: 0.9, patrolRadius: 12,
    spawn: { dim: [C.DIM.OVERWORLD], biomes: [C.BIOME.PLAINS, C.BIOME.FOREST, C.BIOME.SAVANNA], weight: 2 },
  },
  merchant: {
    name: '商人', width: 0.6, height: 1.8, health: 16, speed: 1.3,
    isNPC: true, aiType: 'stay', buildMesh: buildMerchant, stayRadius: 5,
    spawn: { dim: [C.DIM.OVERWORLD], biomes: [C.BIOME.PLAINS, C.BIOME.FOREST, C.BIOME.SAVANNA], weight: 1 },
  },
  wizard: {
    name: '巫师', width: 0.6, height: 1.8, health: 18, speed: 1.2,
    isNPC: true, aiType: 'stay', buildMesh: buildWizard, stayRadius: 4,
    spawn: { dim: [C.DIM.OVERWORLD], biomes: [C.BIOME.FOREST, C.BIOME.DARK_FOREST, C.BIOME.MOUNTAINS], weight: 1 },
  },
  blacksmith: {
    name: '铁匠', width: 0.6, height: 1.8, health: 20, speed: 1.3,
    isNPC: true, aiType: 'stay', buildMesh: buildBlacksmith, stayRadius: 4,
    spawn: { dim: [C.DIM.OVERWORLD], biomes: [C.BIOME.PLAINS, C.BIOME.MOUNTAINS, C.BIOME.SAVANNA], weight: 1 },
  },
  angel: {
    name: '天使', width: 0.6, height: 1.9, health: 30, speed: 2.2,
    isNPC: true, aiType: 'fly', flying: true, buildMesh: buildAngel, flyRadius: 14,
    spawn: { dim: [C.DIM.HEAVEN], weight: 6 },
  },
  firefly: {
    name: '萤火虫', width: 0.25, height: 0.3, health: 2, speed: 1.5,
    isNPC: true, aiType: 'fly', flying: true, buildMesh: buildFirefly, flyRadius: 8,
    spawn: { dim: [C.DIM.TWILIGHT], weight: 14 },
  },

  // ---- 弹射物 (由远程实体发射) ----
  arrow: {
    name: '箭矢', width: 0.1, height: 0.1, health: 1, speed: 0,
    aiType: 'projectile', buildMesh: buildArrow,
  },
  fireball: {
    name: '火球', width: 0.4, height: 0.4, health: 1, speed: 0,
    aiType: 'projectile', buildMesh: buildFireball,
  },
};

// ============================================================
// 实体基类
// ============================================================

export class Entity {
  constructor(type, x, y, z) {
    this.id = 0;                          // 由 world.spawnEntity 分配
    this.type = type;                     // 实体类型字符串
    this.position = new THREE.Vector3(x, y, z);
    this.velocity = new THREE.Vector3();
    this.rotation = 0;                    // 偏航角 (绕 Y 轴)
    this.health = 10;
    this.maxHealth = 10;
    this.dead = false;
    this.mesh = new THREE.Group();        // THREE.js 3D 网格
    this.width = 0.6;
    this.height = 1.8;
    this.onGround = false;
    this.state = 'idle';                  // idle, wander, chase, flee, attack
    this.stateTimer = 0;
    this.target = null;
    this.attackCooldown = 0;
    this.isHostile = false;
    this.isAnimal = false;
    this.isNPC = false;
    this.name = '';

    // 衍生属性 (由 createEntity 根据类型设置)
    this.speed = 2;
    this.aiType = 'wander';
    this.flying = false;
    this.canClimb = false;
    this.neutralHostile = false;          // 中立但被激怒后会敌对
    this.detectRange = 16;
    this.attackRange = 1.5;
    this.attackDamage = 2;
    this.attackInterval = 1;
    this.idealRange = 8;
    this.rangedType = 'arrow';
    this.rangedDamage = 3;
    this.teleportTimer = 0;               // 末影人瞬移计时
    this.patrolRadius = 10;
    this.stayRadius = 4;
    this.flyRadius = 12;
    this.targetY = y;                     // 飞行目标高度
    this.spawnX = x;                      // 出生点 (巡逻/停留用)
    this.spawnY = y;
    this.spawnZ = z;
    this.hurtTimer = 0;                   // 受伤闪烁计时
    this.lifetime = 0;                    // 弹射物存活时间
    this.damageAmount = 0;                // 弹射物伤害值
  }

  // ---- 主更新: AI + 物理 + 网格同步 ----
  update(dt, world, player) {
    if (this.dead) return;

    // 弹射物走特殊路径 (直线飞行 + 寿命/碰撞)
    if (this.aiType === 'projectile') {
      this._updateProjectile(dt, world, player);
      return;
    }

    this.stateTimer -= dt;
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.teleportTimer > 0) this.teleportTimer -= dt;
    if (this.hurtTimer > 0) this.hurtTimer -= dt;

    // AI 决策 (设置水平速度与朝向)
    this._aiUpdate(dt, world, player);

    // 物理: 重力 + 轴向碰撞
    if (!this.flying) {
      this.velocity.y -= C.GRAVITY * dt;
    }
    this._physics(dt, world);

    // 网格同步
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;

    // 受伤时闪烁
    this.mesh.visible = this.hurtTimer <= 0 || Math.sin(this.hurtTimer * 30) > 0;
  }

  // ---- 物理: 逐轴移动 + AABB 碰撞 ----
  _physics(dt, world) {
    this.onGround = false;
    // 顺序: X -> Z -> Y (便于正确处理碰撞响应)
    this._moveAxis(world, 'x', this.velocity.x * dt);
    this._moveAxis(world, 'z', this.velocity.z * dt);
    this._moveAxis(world, 'y', this.velocity.y * dt);
    // 限制最大下落速度
    if (this.velocity.y < -55) this.velocity.y = -55;
  }

  // 检测实体 AABB 是否与任何固体方块相交
  _checkCollision(world) {
    const half = this.width / 2;
    const minX = Math.floor(this.position.x - half);
    const maxX = Math.floor(this.position.x + half - 0.0001);
    const minY = Math.floor(this.position.y);
    const maxY = Math.floor(this.position.y + this.height - 0.0001);
    const minZ = Math.floor(this.position.z - half);
    const maxZ = Math.floor(this.position.z + half - 0.0001);
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          if (C.isSolid(world.getBlock(x, y, z))) {
            return { x, y, z };
          }
        }
      }
    }
    return null;
  }

  // 沿单一轴移动并处理碰撞回弹
  _moveAxis(world, axis, delta) {
    if (delta === 0) return;
    this.position[axis] += delta;
    const hit = this._checkCollision(world);
    if (!hit) return;

    const half = this.width / 2;
    if (axis === 'x') {
      this.position.x = delta > 0 ? hit.x - half - 0.0001 : hit.x + 1 + half + 0.0001;
      this.velocity.x = 0;
    } else if (axis === 'y') {
      if (delta > 0) {
        this.position.y = hit.y - this.height - 0.0001;
      } else {
        this.position.y = hit.y + 1;
        this.onGround = true;
      }
      this.velocity.y = 0;
    } else { // z
      this.position.z = delta > 0 ? hit.z - half - 0.0001 : hit.z + 1 + half + 0.0001;
      this.velocity.z = 0;
    }
  }

  // 检测正前方是否有墙 (用于跳跃/爬墙)
  _blockedInFront(world) {
    const fx = Math.floor(this.position.x + Math.sin(this.rotation) * (this.width / 2 + 0.15));
    const fz = Math.floor(this.position.z + Math.cos(this.rotation) * (this.width / 2 + 0.15));
    const fy = Math.floor(this.position.y + 0.1);
    return C.isSolid(world.getBlock(fx, fy, fz));
  }

  // ---- AI 调度 ----
  _aiUpdate(dt, world, player) {
    switch (this.aiType) {
      case 'wander': this._aiWander(dt, world, player); break;
      case 'hostile_melee': this._aiHostileMelee(dt, world, player); break;
      case 'hostile_ranged': this._aiHostileRanged(dt, world, player); break;
      case 'neutral': this._aiNeutral(dt, world, player); break;
      case 'patrol': this._aiPatrol(dt, world, player); break;
      case 'stay': this._aiStay(dt, world, player); break;
      case 'fly': this._aiFly(dt, world, player); break;
      case 'fly_ranged': this._aiFlyRanged(dt, world, player); break;
      case 'teleport': this._aiTeleport(dt, world, player); break;
      default: this._aiWander(dt, world, player); break;
    }
  }

  // 闲逛 AI (动物/村民/弹射物空闲)
  _aiWander(dt, world, player) {
    // 被攻击后处于逃跑状态
    if (this.state === 'flee' && this.target) {
      this._doFlee(dt, this.target);
      return;
    }
    if (this.stateTimer <= 0) {
      if (this.state === 'idle') {
        this.state = 'wander';
        this.stateTimer = 2 + Math.random() * 4;
        this.rotation = Math.random() * Math.PI * 2;
      } else {
        this.state = 'idle';
        this.stateTimer = 2 + Math.random() * 5;
      }
    }
    if (this.state === 'wander') {
      this.velocity.x = Math.sin(this.rotation) * this.speed;
      this.velocity.z = Math.cos(this.rotation) * this.speed;
      // 被墙挡住时随机转向
      if (this.onGround && this._blockedInFront(world)) {
        this.rotation += (Math.random() - 0.5) * Math.PI;
      }
    } else {
      this.velocity.x = 0;
      this.velocity.z = 0;
    }
  }

  // 逃跑行为
  _doFlee(dt, target) {
    const tp = targetPos(target);
    if (!tp) { this.state = 'idle'; this.stateTimer = 2; return; }
    const dx = this.position.x - tp.x;
    const dz = this.position.z - tp.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.001) { this.rotation = Math.random() * Math.PI * 2; }
    else this.rotation = Math.atan2(dx, dz);
    const sp = this.speed * 1.5; // 逃跑时速度更快
    this.velocity.x = d > 0.001 ? (dx / d) * sp : Math.sin(this.rotation) * sp;
    this.velocity.z = d > 0.001 ? (dz / d) * sp : Math.cos(this.rotation) * sp;
    if (this.stateTimer <= 0) {
      this.state = 'idle';
      this.stateTimer = 3;
      this.target = null;
    }
  }

  // 近战敌对 AI (僵尸/蜘蛛)
  _aiHostileMelee(dt, world, player) {
    const tp = playerPos(player);
    if (!tp) { this._aiWander(dt, world, player); return; }
    const dx = tp.x - this.position.x;
    const dz = tp.z - this.position.z;
    const distSq = dx * dx + dz * dz;
    const detectSq = this.detectRange * this.detectRange;

    if (distSq < detectSq) {
      this.target = player;
      this.state = 'chase';
    }

    if (this.state === 'chase' && this.target) {
      const d = Math.sqrt(distSq);
      this.rotation = (d > 0.001) ? Math.atan2(dx, dz) : this.rotation;
      if (d > this.attackRange) {
        // 朝玩家移动
        this.velocity.x = (dx / d) * this.speed;
        this.velocity.z = (dz / d) * this.speed;
        // 蜘蛛爬墙: 前方有墙则向上
        if (this.canClimb) {
          const fx = Math.floor(this.position.x + (dx / d) * 0.6);
          const fz = Math.floor(this.position.z + (dz / d) * 0.6);
          const fy = Math.floor(this.position.y + 0.5);
          if (C.isSolid(world.getBlock(fx, fy, fz))) {
            this.velocity.y = 4.5;
          }
        }
        // 被墙挡住时跳跃
        if (this.onGround && this._blockedInFront(world)) {
          this.velocity.y = 8.2;
        }
      } else {
        // 进入攻击范围
        this.velocity.x = 0;
        this.velocity.z = 0;
        this.state = 'attack';
        if (this.attackCooldown <= 0) {
          damagePlayer(player, this.attackDamage);
          this.attackCooldown = this.attackInterval;
        }
      }
    } else {
      this._aiWander(dt, world, player);
    }
  }

  // 远程敌对 AI (骷髅: 保持距离并射击)
  _aiHostileRanged(dt, world, player) {
    const tp = playerPos(player);
    if (!tp) { this._aiWander(dt, world, player); return; }
    const dx = tp.x - this.position.x;
    const dz = tp.z - this.position.z;
    const d = Math.hypot(dx, dz);
    if (d < this.detectRange) this.target = player;

    if (this.target && d < this.detectRange) {
      this.rotation = (d > 0.001) ? Math.atan2(dx, dz) : this.rotation;
      if (d < this.idealRange - 1) {
        // 太近, 后撤
        this.velocity.x = -(dx / d) * this.speed;
        this.velocity.z = -(dz / d) * this.speed;
      } else if (d > this.idealRange + 1) {
        // 太远, 靠近
        this.velocity.x = (dx / d) * this.speed * 0.7;
        this.velocity.z = (dz / d) * this.speed * 0.7;
      } else {
        this.velocity.x = 0;
        this.velocity.z = 0;
      }
      // 射击
      if (this.attackCooldown <= 0) {
        this._shootAt(world, new THREE.Vector3(tp.x, tp.y + 1, tp.z));
        this.attackCooldown = this.attackInterval;
      }
    } else {
      this._aiWander(dt, world, player);
    }
  }

  // 中立 AI (狼/僵尸猪人: 平时闲逛, 被激怒后追击)
  _aiNeutral(dt, world, player) {
    if (this.isHostile && this.target) {
      this._aiHostileMelee(dt, world, player);
    } else {
      this._aiWander(dt, world, player);
    }
  }

  // 巡逻 AI (守卫: 在出生点附近巡逻, 攻击附近敌对实体)
  _aiPatrol(dt, world, player) {
    // 优先攻击附近的敌对实体
    const nearby = world.getNearbyEntities(this.position.x, this.position.y, this.position.z, 10);
    let enemy = null;
    for (const e of nearby) {
      if (e === this || e.dead) continue;
      if (e.isHostile) { enemy = e; break; }
    }
    if (enemy) {
      const dx = enemy.position.x - this.position.x;
      const dz = enemy.position.z - this.position.z;
      const d = Math.hypot(dx, dz);
      this.rotation = (d > 0.001) ? Math.atan2(dx, dz) : this.rotation;
      if (d > this.attackRange) {
        this.velocity.x = (dx / d) * this.speed;
        this.velocity.z = (dz / d) * this.speed;
      } else {
        this.velocity.x = 0;
        this.velocity.z = 0;
        if (this.attackCooldown <= 0) {
          enemy.damage(this.attackDamage, this);
          this.attackCooldown = this.attackInterval;
        }
      }
      return;
    }
    // 普通巡逻
    if (this.stateTimer <= 0) {
      this.state = (this.state === 'idle') ? 'wander' : 'idle';
      this.stateTimer = 3 + Math.random() * 4;
      if (this.state === 'wander') this.rotation = Math.random() * Math.PI * 2;
    }
    if (this.state === 'wander') {
      // 限制在巡逻半径内
      const dx = this.position.x - this.spawnX;
      const dz = this.position.z - this.spawnZ;
      if (dx * dx + dz * dz > this.patrolRadius * this.patrolRadius) {
        this.rotation = Math.atan2(-dx, -dz);
      }
      this.velocity.x = Math.sin(this.rotation) * this.speed;
      this.velocity.z = Math.cos(this.rotation) * this.speed;
    } else {
      this.velocity.x = 0;
      this.velocity.z = 0;
    }
  }

  // 停留 AI (商人/巫师/铁匠: 在出生点小范围活动)
  _aiStay(dt, world, player) {
    if (this.stateTimer <= 0) {
      if (this.state === 'idle') {
        this.state = 'wander';
        this.stateTimer = 2 + Math.random() * 3;
        this.rotation = Math.random() * Math.PI * 2;
      } else {
        this.state = 'idle';
        this.stateTimer = 3 + Math.random() * 5;
      }
    }
    if (this.state === 'wander') {
      const dx = this.position.x - this.spawnX;
      const dz = this.position.z - this.spawnZ;
      if (dx * dx + dz * dz > this.stayRadius * this.stayRadius) {
        this.rotation = Math.atan2(-dx, -dz); // 朝出生点走回
      }
      this.velocity.x = Math.sin(this.rotation) * this.speed;
      this.velocity.z = Math.cos(this.rotation) * this.speed;
    } else {
      this.velocity.x = 0;
      this.velocity.z = 0;
    }
  }

  // 飞行 AI (天使/萤火虫: 在空中游荡)
  _aiFly(dt, world, player) {
    if (this.stateTimer <= 0) {
      this.state = 'wander';
      this.stateTimer = 2 + Math.random() * 4;
      this.rotation = Math.random() * Math.PI * 2;
      this.targetY = this.spawnY + (Math.random() * 6 - 2);
    }
    if (this.state === 'wander') {
      this.velocity.x = Math.sin(this.rotation) * this.speed;
      this.velocity.z = Math.cos(this.rotation) * this.speed;
      // 朝目标高度靠近并轻微浮动
      const dy = this.targetY - this.position.y;
      this.velocity.y = Math.max(-2.5, Math.min(2.5, dy * 2 + Math.sin(world.time * 0.05 + this.id) * 0.6));
      // 限制在飞行半径内
      const dx = this.position.x - this.spawnX;
      const dz = this.position.z - this.spawnZ;
      if (dx * dx + dz * dz > this.flyRadius * this.flyRadius) {
        this.rotation = Math.atan2(-dx, -dz);
      }
    } else {
      this.velocity.x = 0;
      this.velocity.z = 0;
      this.velocity.y = Math.sin(world.time * 0.05 + this.id) * 0.5;
    }
  }

  // 飞行远程 AI (烈焰人: 悬浮并发射火球)
  _aiFlyRanged(dt, world, player) {
    const tp = playerPos(player);
    if (!tp) { this._aiFly(dt, world, player); return; }
    const dx = tp.x - this.position.x;
    const dz = tp.z - this.position.z;
    const d = Math.hypot(dx, dz);
    if (d < this.detectRange) {
      this.target = player;
      this.rotation = (d > 0.001) ? Math.atan2(dx, dz) : this.rotation;
      // 保持理想距离
      if (d > this.idealRange + 1) {
        this.velocity.x = (dx / d) * this.speed;
        this.velocity.z = (dz / d) * this.speed;
      } else if (d < this.idealRange - 1) {
        this.velocity.x = -(dx / d) * this.speed;
        this.velocity.z = -(dz / d) * this.speed;
      } else {
        this.velocity.x *= 0.4;
        this.velocity.z *= 0.4;
      }
      // 悬浮在玩家上方
      const targetFlyY = tp.y + 2.5;
      this.velocity.y = Math.max(-2.5, Math.min(2.5, (targetFlyY - this.position.y) * 2));
      // 发射火球
      if (this.attackCooldown <= 0) {
        this._shootAt(world, new THREE.Vector3(tp.x, tp.y + 1, tp.z));
        this.attackCooldown = this.attackInterval;
      }
    } else {
      this._aiFly(dt, world, player);
    }
  }

  // 瞬移 AI (末影人: 瞬移接近并近战)
  _aiTeleport(dt, world, player) {
    const tp = playerPos(player);
    if (!tp) { this._aiWander(dt, world, player); return; }
    const dx = tp.x - this.position.x;
    const dz = tp.z - this.position.z;
    const d = Math.hypot(dx, dz);

    if (d < this.detectRange) this.target = player;

    if (this.target && d < this.detectRange) {
      // 周期性瞬移到玩家附近
      if (this.teleportTimer <= 0 && d > 3) {
        const ang = Math.random() * Math.PI * 2;
        const r = 2.5 + Math.random() * 2;
        const tx = Math.floor(tp.x + Math.cos(ang) * r);
        const tz = Math.floor(tp.z + Math.sin(ang) * r);
        // 寻找合适的落脚高度
        let ty = Math.floor(tp.y);
        for (let i = 0; i < 12; i++) {
          if (C.isSolid(world.getBlock(tx, ty, tz)) &&
              !C.isSolid(world.getBlock(tx, ty + 1, tz)) &&
              !C.isSolid(world.getBlock(tx, ty + 2, tz))) {
            break;
          }
          ty--;
          if (ty < 1) { ty = Math.floor(tp.y); break; }
        }
        this.position.set(tx + 0.5, ty + 1, tz + 0.5);
        this.velocity.set(0, 0, 0);
        this.teleportTimer = 4;
        return;
      }
      // 走向玩家并攻击
      this.rotation = (d > 0.001) ? Math.atan2(dx, dz) : this.rotation;
      if (d > this.attackRange) {
        this.velocity.x = (dx / d) * this.speed;
        this.velocity.z = (dz / d) * this.speed;
        if (this.onGround && this._blockedInFront(world)) this.velocity.y = 8.2;
      } else {
        this.velocity.x = 0;
        this.velocity.z = 0;
        if (this.attackCooldown <= 0) {
          damagePlayer(player, this.attackDamage);
          this.attackCooldown = this.attackInterval;
        }
      }
    } else {
      this._aiWander(dt, world, player);
    }
  }

  // ---- 弹射物更新 ----
  _updateProjectile(dt, world, player) {
    this.lifetime -= dt;
    if (this.lifetime <= 0) { this.dead = true; return; }

    // 直线飞行 (火球无重力, 箭矢轻微下坠)
    if (this.type === 'arrow') {
      this.velocity.y -= C.GRAVITY * 0.15 * dt;
    }
    this.position.addScaledVector(this.velocity, dt);

    // 与方块碰撞则消失
    if (C.isSolid(world.getBlock(Math.floor(this.position.x), Math.floor(this.position.y), Math.floor(this.position.z)))) {
      this.dead = true;
      return;
    }
    // 命中玩家则造成伤害
    const tp = playerPos(player);
    if (tp) {
      const dy = this.position.y - tp.y;
      if (Math.abs(dy) < 1.5) {
        const dx = this.position.x - tp.x;
        const dz = this.position.z - tp.z;
        if (dx * dx + dz * dz < 0.7) {
          damagePlayer(player, this.damageAmount || 2);
          this.dead = true;
          return;
        }
      }
    }
    // 网格同步
    this.mesh.position.copy(this.position);
    if (this.type === 'arrow') {
      this.mesh.rotation.y = Math.atan2(this.velocity.x, this.velocity.z);
    }
  }

  // ---- 发射弹射物 ----
  _shootAt(world, targetVec) {
    const dir = new THREE.Vector3().subVectors(targetVec, this.position).normalize();
    const speed = (this.rangedType === 'fireball') ? 9 : 14;
    const proj = createEntity(this.rangedType, this.position.x, this.position.y + this.height * 0.55, this.position.z);
    proj.velocity.copy(dir).multiplyScalar(speed);
    proj.lifetime = 3.5;
    proj.damageAmount = this.rangedDamage;
    world.spawnEntity(proj);
  }

  // ---- 受到伤害 ----
  damage(amount, source) {
    if (this.dead) return;
    this.health -= amount;
    this.hurtTimer = 0.5;
    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
      return;
    }
    // 受击反应 (中立可激怒优先于动物逃跑)
    if (this.neutralHostile) {
      // 中立生物被激怒, 转为敌对并追击攻击者
      this.isHostile = true;
      this.target = source;
      this.state = 'chase';
      this.stateTimer = 12;
    } else if (this.isAnimal) {
      // 动物逃跑
      this.state = 'flee';
      this.stateTimer = 5;
      this.target = source;
    } else if (this.isHostile) {
      // 敌对生物锁定攻击者
      this.target = source;
      this.state = 'chase';
    }
  }

  // 距离目标平方
  distanceSqTo(target) {
    const tp = targetPos(target);
    if (!tp) return Infinity;
    return this.position.distanceToSquared(tp);
  }

  // 朝向目标
  faceTarget(target) {
    const tp = targetPos(target);
    if (!tp) return;
    this.rotation = Math.atan2(tp.x - this.position.x, tp.z - this.position.z);
  }

  // 清理资源
  dispose() {
    this.mesh.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
    });
  }
}

// ============================================================
// 工厂函数: 按类型创建实体
// ============================================================

export function createEntity(type, x, y, z) {
  const def = ENTITY_TYPES[type];
  if (!def) throw new Error('未知实体类型: ' + type);

  const e = new Entity(type, x, y, z);
  // 基础属性
  e.name = def.name;
  e.width = def.width;
  e.height = def.height;
  e.health = def.health;
  e.maxHealth = def.health;
  e.speed = def.speed;
  // 分类标志
  e.isAnimal = !!def.isAnimal;
  e.isHostile = !!def.isHostile;
  e.isNPC = !!def.isNPC;
  e.neutralHostile = !!def.neutralHostile;
  // 行为属性
  e.aiType = def.aiType || 'wander';
  e.flying = !!def.flying;
  e.canClimb = !!def.canClimb;
  e.detectRange = def.detectRange ?? 16;
  e.attackRange = def.attackRange ?? 1.5;
  e.attackDamage = def.attackDamage ?? 2;
  e.attackInterval = def.attackInterval ?? 1;
  e.idealRange = def.idealRange ?? 8;
  e.rangedType = def.rangedType ?? 'arrow';
  e.rangedDamage = def.rangedDamage ?? 3;
  e.teleportInterval = def.teleportInterval ?? 4;
  e.patrolRadius = def.patrolRadius ?? 10;
  e.stayRadius = def.stayRadius ?? 4;
  e.flyRadius = def.flyRadius ?? 12;
  // 出生点
  e.spawnX = x; e.spawnY = y; e.spawnZ = z;
  e.targetY = y;
  // 构建网格
  def.buildMesh(e.mesh);
  return e;
}

// ============================================================
// 区块实体生成
// ============================================================

// 收集在某维度/群系/时段可生成的候选实体
function getCandidates(dim, biome, nightTime) {
  const result = [];
  for (const [type, def] of Object.entries(ENTITY_TYPES)) {
    const s = def.spawn;
    if (!s) continue;
    // 弹射物等无 spawn 字段的不参与自然生成
    if (s.dim && !s.dim.includes(dim)) continue;
    if (s.nightOnly && !nightTime) continue;
    if (s.dayOnly && nightTime) continue;
    if (s.biomes && !s.biomes.includes(biome)) continue;
    result.push({ type, weight: s.weight });
  }
  return result;
}

// 加权随机选择
function weightedPick(rng, candidates) {
  let total = 0;
  for (const c of candidates) total += c.weight;
  if (total <= 0) return null;
  let r = rng.range(0, total);
  for (const c of candidates) {
    r -= c.weight;
    if (r <= 0) return c.type;
  }
  return candidates[candidates.length - 1].type;
}

// 为指定区块生成实体 (确定性: 基于区块坐标与世界种子)
export function spawnEntitiesForChunk(world, chunk) {
  // 用区块坐标 + 世界种子构造确定性随机源
  const seed = (chunk.cx * 73856093) ^ (chunk.cz * 19349663) ^ ((world.seed || 0) * 2654435761);
  const rng = new RNG(Math.abs(seed) % 2147483647 || 1);

  const dim = world.dimension;
  const nightTime = isNight(world.time);

  // 附近实体过多则跳过
  const cx = chunk.cx * C.CHUNK_SIZE + C.CHUNK_SIZE / 2;
  const cz = chunk.cz * C.CHUNK_SIZE + C.CHUNK_SIZE / 2;
  const nearby = world.getNearbyEntities(cx, 0, cz, NEARBY_CHECK_RADIUS);
  if (nearby.length >= MAX_NEARBY_ENTITIES) return;

  // 本区块生成数量 (1 ~ MAX_SPAWN_PER_CHUNK)
  const maxSpawn = rng.int(1, MAX_SPAWN_PER_CHUNK);
  let spawned = 0;

  for (let attempt = 0; attempt < 8 && spawned < maxSpawn; attempt++) {
    const lx = rng.int(0, C.CHUNK_SIZE - 1);
    const lz = rng.int(0, C.CHUNK_SIZE - 1);
    const biome = chunk.getBiome(lx, lz);
    const h = chunk.heightMap[lx + lz * C.CHUNK_SIZE];
    if (h <= 0 || h >= C.CHUNK_HEIGHT - 3) continue;

    const wx = chunk.cx * C.CHUNK_SIZE + lx + 0.5;
    const wz = chunk.cz * C.CHUNK_SIZE + lz + 0.5;
    const wy = h + 1;

    // 不在水中/岩浆中生成
    const ground = world.getBlock(Math.floor(wx), h, Math.floor(wz));
    if (C.isLiquid(ground)) continue;
    // 上方需有足够空间
    const above1 = world.getBlock(Math.floor(wx), h + 1, Math.floor(wz));
    const above2 = world.getBlock(Math.floor(wx), h + 2, Math.floor(wz));
    if (C.isSolid(above1) || C.isSolid(above2)) continue;

    // 收集候选实体
    const candidates = getCandidates(dim, biome, nightTime);
    if (candidates.length === 0) continue;

    // 加权随机选择类型
    const type = weightedPick(rng, candidates);
    if (!type) continue;

    // 生成实体
    const entity = createEntity(type, wx, wy, wz);
    world.spawnEntity(entity);
    spawned++;
  }
}

export { ENTITY_TYPES };
