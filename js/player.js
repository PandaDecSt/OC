// ============================================================
// OurCraft - 玩家系统 (第一人称控制, 物理, 交互)
// ============================================================
import * as THREE from 'three';
import * as C from './config.js';
import { BLOCKS } from './blocks.js';

export class Player {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.position = new THREE.Vector3(8.5, 50, 8.5);
    this.velocity = new THREE.Vector3();
    this.rotation = { yaw: 0, pitch: 0 };
    this.onGround = false;
    this.flying = false;
    this.sprinting = false;
    this.sneaking = false;
    this.health = 20;
    this.maxHealth = 20;
    this.hunger = 20;
    this.maxHunger = 20;
    this.selectedSlot = 0;
    this.inventory = this._initInventory();
    this.breakingBlock = null;
    this.breakProgress = 0;
    this.placeCooldown = 0;
    this.fallDistance = 0;
    this.inWater = false;
    this.air = 300;
    this.maxAir = 300;

    // 手部模型
    this.handMesh = this._createHand();
    this.blockHighlight = this._createBlockHighlight();

    // 预分配临时对象，避免每帧 GC
    this._eyePos = new THREE.Vector3();
    this._lookDir = new THREE.Vector3(0, 0, -1);
    this._lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._moveDir = new THREE.Vector3();
    this._yAxis = new THREE.Vector3(0, 1, 0);
  }

  _initInventory() {
    // 快捷栏 9 格 + 背包 27 格
    const slots = new Array(36).fill(null);
    // 初始物品
    slots[0] = { id: C.B.GRASS, count: 64 };
    slots[1] = { id: C.B.STONE, count: 64 };
    slots[2] = { id: C.B.PLANKS_OAK, count: 64 };
    slots[3] = { id: C.B.TORCH, count: 32 };
    slots[4] = { id: C.B.GLASS, count: 32 };
    slots[5] = { id: C.B.WOOD_STAIRS, count: 32 };
    slots[6] = { id: C.B.CHEST, count: 8 };
    slots[7] = { id: C.B.CRAFTING_TABLE, count: 4 };
    slots[8] = { id: C.B.GLOWSTONE, count: 16 };
    return slots;
  }

  _createHand() {
    const geo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
    const mat = new THREE.MeshLambertMaterial({ color: 0xE8B890 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0.5, -0.5, -0.8);
    mesh.rotation.set(0, 0, 0);
    this.camera.add(mesh);
    return mesh;
  }

  _createBlockHighlight() {
    const geo = new THREE.BoxGeometry(1.002, 1.002, 1.002);
    const edges = new THREE.EdgesGeometry(geo);
    const mat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5 });
    const mesh = new THREE.LineSegments(edges, mat);
    mesh.visible = false;
    return mesh;
  }

  getEyePosition() {
    this._eyePos.set(this.position.x, this.position.y + C.PLAYER_EYE, this.position.z);
    return this._eyePos;
  }

  getLookDirection() {
    this._lookDir.set(0, 0, -1);
    this._lookEuler.set(this.rotation.pitch, this.rotation.yaw, 0, 'YXZ');
    this._lookDir.applyEuler(this._lookEuler);
    return this._lookDir;
  }

  updateCamera() {
    this._eyePos.set(this.position.x, this.position.y + C.PLAYER_EYE, this.position.z);
    this.camera.position.copy(this._eyePos);
    this.camera.rotation.set(this.rotation.pitch, this.rotation.yaw, 0, 'YXZ');
  }

  update(dt, input) {
    this._unstuck();


    // 处理输入移动
    this._moveDir.set(0, 0, 0);
    if (input.forward) this._moveDir.z -= 1;
    if (input.back) this._moveDir.z += 1;
    if (input.left) this._moveDir.x -= 1;
    if (input.right) this._moveDir.x += 1;

    if (this._moveDir.lengthSq() > 0) {
      this._moveDir.normalize();
      this._moveDir.applyAxisAngle(this._yAxis, this.rotation.yaw);
      const speed = this.flying ? C.FLY_SPEED : (this.sprinting ? C.SPRINT_SPEED : C.WALK_SPEED);
      const sneakMult = this.sneaking && !this.flying ? 0.4 : 1;
      this.velocity.x = this._moveDir.x * speed * sneakMult;
      this.velocity.z = this._moveDir.z * speed * sneakMult;
    } else {
      this.velocity.x *= 0.7;
      this.velocity.z *= 0.7;
    }

    // 跳跃 / 飞行
    if (this.flying) {
      if (input.jump) this.velocity.y = C.FLY_SPEED * 0.6;
      else if (input.sneak) this.velocity.y = -C.FLY_SPEED * 0.6;
      else this.velocity.y *= 0.8;
    } else {
      if (input.jump && this.onGround) {
        this.velocity.y = C.JUMP_VELOCITY;
        this.onGround = false;
      }
      // 检查是否在水中
      if (this.inWater) {
        this.velocity.y *= 0.8;
        if (input.jump) this.velocity.y = 4;
        this.velocity.x *= 0.8;
        this.velocity.z *= 0.8;
      } else {
        this.velocity.y -= C.GRAVITY * dt;
      }
    }

    // 物理: 逐轴移动+碰撞
    this._moveAxis('x', this.velocity.x * dt);
    this._moveAxis('z', this.velocity.z * dt);
    const prevY = this.position.y;
    this._moveAxis('y', this.velocity.y * dt);

    // 坠落伤害
    if (this.velocity.y < 0 && !this.flying && !this.inWater) {
      this.fallDistance += -this.velocity.y * dt;
    }
    if (this.onGround) {
      if (this.fallDistance > 4 && !this.inWater) {
        const dmg = Math.floor(this.fallDistance - 3);
        if (dmg > 0) this.health = Math.max(0, this.health - dmg);
      }
      this.fallDistance = 0;
    }

    // 检查是否在水中
    const feetBlock = this.world.getBlock(
      Math.floor(this.position.x),
      Math.floor(this.position.y + 0.2),
      Math.floor(this.position.z)
    );
    this.inWater = feetBlock === C.B.WATER;
    if (this.inWater) this.fallDistance = 0;

    // 检查是否在岩浆中
    if (feetBlock === C.B.LAVA) {
      this.health = Math.max(0, this.health - 2);
    }

    // 淹水
    const headBlock = this.world.getBlock(
      Math.floor(this.position.x),
      Math.floor(this.position.y + C.PLAYER_EYE),
      Math.floor(this.position.z)
    );
    if (headBlock === C.B.WATER) {
      this.air--;
      if (this.air <= 0) {
        this.air = 0;
        this.health = Math.max(0, this.health - 1);
      }
    } else {
      this.air = this.maxAir;
    }

    // 饥饿消耗
    this.hunger = Math.max(0, this.hunger - dt * 0.15);
    if (this.hunger <= 0) {
      this.health = Math.max(0, this.health - dt * 0.5);
    } else if (this.hunger > 16 && this.health < this.maxHealth) {
      this.health = Math.min(this.maxHealth, this.health + dt * 0.5);
    }

    if (this.health <= 0) {
      this.respawn();
    }

    // 冷却
    if (this.placeCooldown > 0) this.placeCooldown -= dt;

    // 手部动画
    this._updateHandAnimation(dt, input);

    this.updateCamera();
  }

  _unstuck() {
    const w = C.PLAYER_WIDTH / 2;
    const h = C.PLAYER_HEIGHT;
    const eps = 0.0001;
    for (let attempt = 0; attempt < 20; attempt++) {
      if (this.position.y + h >= C.CHUNK_HEIGHT) break;
      const x0 = Math.floor(this.position.x - w);
      const x1 = Math.floor(this.position.x + w - eps);
      const y0 = Math.floor(this.position.y);
      const y1 = Math.floor(this.position.y + h - eps);
      const z0 = Math.floor(this.position.z - w);
      const z1 = Math.floor(this.position.z + w - eps);
      let stuck = false;
      for (let x = x0; x <= x1 && !stuck; x++)
        for (let y = y0; y <= y1 && !stuck; y++)
          for (let z = z0; z <= z1 && !stuck; z++)
            if (C.isSolid(this.world.getBlock(x, y, z))) stuck = true;
      if (!stuck) return;
      this.position.y = Math.floor(this.position.y) + 1;
    }
    this.velocity.set(0, 0, 0);
  }

  _moveAxis(axis, amount) {
    if (amount === 0) return;
    const w = C.PLAYER_WIDTH / 2;
    const h = C.PLAYER_HEIGHT;
    const eps = 0.0001;
    const old = this.position[axis];
    this.position[axis] += amount;

    const min = {
      x: this.position.x - w,
      y: this.position.y,
      z: this.position.z - w,
    };
    const max = {
      x: this.position.x + w,
      y: this.position.y + h,
      z: this.position.z + w,
    };

    const x0 = Math.floor(min.x), x1 = Math.floor(max.x - eps);
    const y0 = Math.floor(min.y), y1 = Math.floor(max.y - eps);
    const z0 = Math.floor(min.z), z1 = Math.floor(max.z - eps);

    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          const block = this.world.getBlock(x, y, z);
          if (!C.isSolid(block)) continue;
          // 碰撞
          if (axis === 'y') {
            if (amount > 0) {
              this.position.y = y - h;
              this.velocity.y = 0;
            } else {
              this.position.y = y + 1;
              this.velocity.y = 0;
              this.onGround = true;
            }
          } else if (axis === 'x') {
            if (amount > 0) this.position.x = x - w - eps;
            else this.position.x = x + 1 + w + eps;
            this.velocity.x = 0;
          } else {
            if (amount > 0) this.position.z = z - w - eps;
            else this.position.z = z + 1 + w + eps;
            this.velocity.z = 0;
          }
          return;
        }
      }
    }
    if (axis === 'y' && amount < 0) this.onGround = false;
  }

  _updateHandAnimation(dt, input) {
    // 行走时手部摆动
    if (input.forward || input.back || input.left || input.right) {
      const t = performance.now() * 0.008;
      this.handMesh.position.x = 0.5 + Math.sin(t) * 0.03;
      this.handMesh.position.y = -0.5 + Math.abs(Math.cos(t)) * 0.03;
    } else {
      this.handMesh.position.x = 0.5;
      this.handMesh.position.y = -0.5;
    }
    // 挖掘动画
    if (input.mouseLeft) {
      this.handMesh.rotation.x = -0.8;
    } else {
      this.handMesh.rotation.x *= 0.8;
    }
  }

  // 方块交互
  raycastBlock() {
    const origin = this.getEyePosition();
    const dir = this.getLookDirection();
    return this.world.raycast(origin, dir, C.REACH_DISTANCE);
  }

  breakBlock(world) {
    if (this.placeCooldown > 0) return;
    const hit = this.raycastBlock();
    if (!hit) return;
    const blockId = world.getBlock(hit.x, hit.y, hit.z);
    world.setBlock(hit.x, hit.y, hit.z, C.B.AIR, true);
    // 添加到物品栏
    this._addToInventory(blockId, 1);
    this.placeCooldown = 0.18;
  }

  placeBlock(world) {
    if (this.placeCooldown > 0) return;
    const slot = this.inventory[this.selectedSlot];
    if (!slot || slot.count <= 0) return;
    const hit = this.raycastBlock();
    if (!hit) return;

    // 检查放置位置不与玩家重叠
    const px = Math.floor(this.position.x);
    const py = Math.floor(this.position.y);
    const pz = Math.floor(this.position.z);
    if (hit.px === px && (hit.py === py || hit.py === py + 1) && hit.pz === pz) return;

    world.setBlock(hit.px, hit.py, hit.pz, slot.id, true);
    slot.count--;
    if (slot.count <= 0) this.inventory[this.selectedSlot] = null;
    this.placeCooldown = 0.2;
  }

  _addToInventory(blockId, count) {
    // 先尝试堆叠
    for (let i = 0; i < 36; i++) {
      const s = this.inventory[i];
      if (s && s.id === blockId && s.count < 64) {
        s.count += count;
        return;
      }
    }
    // 找空槽
    for (let i = 0; i < 36; i++) {
      if (!this.inventory[i]) {
        this.inventory[i] = { id: blockId, count };
        return;
      }
    }
  }

  selectSlot(slot) {
    this.selectedSlot = Math.max(0, Math.min(8, slot));
  }

  cycleSlot(dir) {
    let s = this.selectedSlot + dir;
    if (s < 0) s = 8;
    if (s > 8) s = 0;
    this.selectedSlot = s;
  }

  takeDamage(amount) {
    this.health = Math.max(0, this.health - amount);
    if (this.health <= 0) this.respawn();
  }

  respawn() {
    this.health = this.maxHealth;
    this.hunger = this.maxHunger;
    this.air = this.maxAir;
    this.fallDistance = 0;
    const spawn = this.world.findSpawnPoint();
    this.position.set(spawn.x, spawn.y, spawn.z);
    this.velocity.set(0, 0, 0);
  }

  toggleFly() {
    this.flying = !this.flying;
    this.velocity.y = 0;
  }
}
