// ============================================================
// OurCraft - 主游戏循环 (场景/输入/UI/昼夜/维度切换)
// ============================================================
import * as THREE from 'three';
import * as C from './config.js';
import { World } from './world.js';
import { Player } from './player.js';
import { DIM_CONFIGS } from './dimensions.js';
import { BLOCKS, getAtlasCanvas, getBlockIconURL } from './blocks.js';
import * as Storage from './storage.js';

// 主世界配置
const OVERWORLD_CONFIG = {
  dimension: C.DIM.OVERWORLD,
  skyColor: 0x87CEEB,
  fogColor: 0xC8D8E8,
  fogDensity: 0.008,
  ambientLight: 0.55,
  sunColor: 0xFFFFE0,
  sunIntensity: 0.8,
  waterLevel: 32,
  hasSky: true,
  gravity: 1.0,
};

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.running = false;
    this.lastTime = 0;
    this.seed = C.WORLD_SEED;
    this.currentDim = C.DIM.OVERWORLD;

    // 输入状态
    this.input = {
      forward: false, back: false, left: false, right: false,
      jump: false, sneak: false, sprint: false,
      mouseLeft: false, mouseRight: false,
    };

    this._initRenderer();
    this._initScene();
    this._initWorld(C.DIM.OVERWORLD);
    this._initPlayer();
    this._initLights();
    this._initInput();
    this._initUI();

    // 坐标显示更新计时器
    this._uiUpdateTimer = 0;
    this._autoSaveTimer = 0;
    this._storageReady = false;

    window.locate = (name) => this._locateBiome(name);
    window.tp = (name) => this._teleportBiome(name);
  }

  _locateBiome(name) {
    const targetId = Object.entries(C.BIOME_NAMES).find(([id, n]) => n === name);
    if (!targetId) {
      console.log('未知群系，可用: ' + Object.values(C.BIOME_NAMES).join(', '));
      return null;
    }
    const tid = parseInt(targetId[0]);
    const px = Math.floor(this.player.position.x);
    const pz = Math.floor(this.player.position.z);
    for (let r = 16; r < 16000; r += 64) {
      for (let a = 0; a < 360; a += 5) {
        const rad = a * Math.PI / 180;
        const sx = px + Math.floor(Math.cos(rad) * r);
        const sz = pz + Math.floor(Math.sin(rad) * r);
        const bid = this.world.getBiomeAt(sx, sz);
        if (bid === tid) {
          const h = this.world.getHeightAt(sx, sz);
          console.log(`[locate] ${name} 在 (${sx}, ${sz}), 高度 ${h}, 距离 ${r}`);
          return { x: sx, z: sz, h, dist: r };
        }
      }
    }
    console.log(`[locate] 16000格内未找到 ${name}`);
    return null;
  }

  _teleportBiome(name) {
    const loc = this._locateBiome(name);
    if (!loc) return;
    this.player.position.set(loc.x, Math.max(loc.h + 3, 34), loc.z);
    console.log(`[tp] 已传送到 ${name} (${loc.x}, ${loc.z})`);
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(OVERWORLD_CONFIG.skyColor);
    this.scene.fog = new THREE.FogExp2(OVERWORLD_CONFIG.fogColor, OVERWORLD_CONFIG.fogDensity);

    this.camera = new THREE.PerspectiveCamera(
      75, window.innerWidth / window.innerHeight, 0.1, 500
    );
  }

  _getDimConfig(dim) {
    if (dim === C.DIM.OVERWORLD) return OVERWORLD_CONFIG;
    return DIM_CONFIGS[dim];
  }

  _initWorld(dim) {
    const config = this._getDimConfig(dim);
    if (this.world) this.world.clear();
    this.world = new World(this.scene, this.seed, config);
    this.currentDim = dim;

    // 设置天空/雾
    this.scene.background = new THREE.Color(config.skyColor);
    this.scene.fog = new THREE.FogExp2(config.fogColor, config.fogDensity || 0.008);
  }

  _initPlayer() {
    this.player = new Player(this.camera, this.world);
    const spawn = this.world.findSpawnPoint();
    this.player.position.set(spawn.x, spawn.y, spawn.z);
    this.camera.add(this.player.blockHighlight);
    this.scene.add(this.camera);
  }

  _initLights() {
    this.ambientLight = new THREE.AmbientLight(0xffffff, OVERWORLD_CONFIG.ambientLight);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(OVERWORLD_CONFIG.sunColor, OVERWORLD_CONFIG.sunIntensity);
    this.sunLight.position.set(50, 100, 30);
    this.scene.add(this.sunLight);

    this.hemisphereLight = new THREE.HemisphereLight(0x88aaff, 0x554433, 0.3);
    this.scene.add(this.hemisphereLight);
  }

  _updateLights() {
    const config = this._getDimConfig(this.currentDim);
    this.ambientLight.intensity = config.ambientLight;
    this.sunLight.color.setHex(config.sunColor);
    this.sunLight.intensity = config.sunIntensity;

    // 昼夜循环 (仅主世界和有天空的维度)
    if (config.hasSky) {
      const t = this.world.time;
      const dayFactor = Math.sin(t * 0.05) * 0.5 + 0.5;
      this.sunLight.intensity = config.sunIntensity * (0.2 + dayFactor * 0.8);
      this.ambientLight.intensity = config.ambientLight * (0.4 + dayFactor * 0.6);

      // 太阳位置
      const angle = t * 0.05;
      this.sunLight.position.set(
        Math.cos(angle) * 100,
        Math.sin(angle) * 100 + 20,
        30
      );
    }
  }

  _initInput() {
    // 键盘
    window.addEventListener('keydown', (e) => this._onKeyDown(e));
    window.addEventListener('keyup', (e) => this._onKeyUp(e));

    // 鼠标
    this.canvas.addEventListener('click', () => {
      if (!document.pointerLockElement) {
        this.canvas.requestPointerLock();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked) return;
      const sens = 0.002;
      const ax = Math.abs(e.movementX);
      const ay = Math.abs(e.movementY);
      const mx = Math.sign(e.movementX) * (ax <= 40 ? ax : 40 + (ax - 40) * 0.15);
      const my = Math.sign(e.movementY) * (ay <= 40 ? ay : 40 + (ay - 40) * 0.15);
      this.player.rotation.yaw -= mx * sens;
      this.player.rotation.pitch -= my * sens;
      this.player.rotation.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.player.rotation.pitch));
    });

    document.addEventListener('mousedown', (e) => {
      if (!this.pointerLocked) return;
      if (e.button === 0) {
        this.input.mouseLeft = true;
        this.player.breakBlock(this.world);
        this.player._interactCd = C.BLOCK_INTERACT_CD;
      } else if (e.button === 2) {
        this.input.mouseRight = true;
        this.player.placeBlock(this.world);
        this.player._interactCd = C.BLOCK_INTERACT_CD;
      }
    });

    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.input.mouseLeft = false;
      if (e.button === 2) this.input.mouseRight = false;
    });

    document.addEventListener('contextmenu', (e) => e.preventDefault());

    // 滚轮切换槽位
    window.addEventListener('wheel', (e) => {
      if (!this.pointerLocked) return;
      this.player.cycleSlot(e.deltaY > 0 ? 1 : -1);
      this._updateHotbar();
    });

    // 窗口大小
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _onKeyDown(e) {
    switch (e.code) {
      case 'KeyW':
        this.input.forward = true;
        const now = performance.now() / 1000;
        if (now - this.player._lastWPress < C.DOUBLE_W_WINDOW) {
          this.player._doubleWSprint = true;
          this.player.sprinting = true;
        }
        this.player._lastWPress = now;
        break;
      case 'KeyS': this.input.back = true; break;
      case 'KeyA': this.input.left = true; break;
      case 'KeyD': this.input.right = true; break;
      case 'Space': this.input.jump = true; e.preventDefault(); break;
      case 'ShiftLeft': this.input.sneak = true; break;
      case 'ControlLeft': case 'ControlRight': this.input.sprint = true; e.preventDefault(); break;
      case 'KeyF': this.player.toggleFly(); break;
      case 'Digit1': case 'Digit2': case 'Digit3':
      case 'Digit4': case 'Digit5': case 'Digit6':
      case 'Digit7': case 'Digit8': case 'Digit9':
        this.player.selectSlot(parseInt(e.code.slice(5)) - 1);
        this._updateHotbar();
        break;
      case 'KeyG':
        this._switchDimension((this.currentDim + 1) % 5);
        break;
      case 'KeyH':
        // 切换到指定维度
        this._showDimMenu();
        break;
      case 'KeyE':
        this._toggleInventory();
        break;
      case 'KeyR':
        // 随机传送
        this._teleportRandom();
        break;
      case 'F3':
        // 调试: 输出区块状态
        e.preventDefault();
        this._debugChunks();
        break;
    }
  }

  _onKeyUp(e) {
    switch (e.code) {
      case 'KeyW': this.input.forward = false; break;
      case 'KeyS': this.input.back = false; break;
      case 'KeyA': this.input.left = false; break;
      case 'KeyD': this.input.right = false; break;
      case 'Space': this.input.jump = false; break;
      case 'ShiftLeft': this.input.sneak = false; break;
      case 'ControlLeft': case 'ControlRight': this.input.sprint = false; break;
    }
  }

  _switchDimension(dim) {
    if (dim === this.currentDim) return;
    this._savePlayerState();
    Storage.flush();
    this._initWorld(dim);
    this.player.world = this.world;
    const spawn = this.world.findSpawnPoint();
    this.player.position.set(spawn.x, spawn.y, spawn.z);
    this.player.velocity.set(0, 0, 0);
    this._updateLights();
    this._showDimMessage();
  }

  _teleportRandom() {
    const x = (Math.random() - 0.5) * 200;
    const z = (Math.random() - 0.5) * 200;
    const h = this.world.getHeightAt(Math.floor(x), Math.floor(z));
    this.player.position.set(x + 0.5, h + 2, z + 0.5);
    this.player.velocity.set(0, 0, 0);
  }

  _debugChunks() {
    const pcx = Math.floor(this.player.position.x / C.CHUNK_SIZE);
    const pcz = Math.floor(this.player.position.z / C.CHUNK_SIZE);
    const info = this.world.debugChunkStatus(pcx, pcz);
    console.group(`[Debug Chunks] Player chunk: (${pcx}, ${pcz})`);
    console.log(`Total loaded: ${info.totalChunks}, Pending: ${info.pendingCount}, Pending unload: ${info.pendingUnloadCount}`);
    const noMesh = info.chunks.filter(c => c.generated && !c.hasMesh);
    const emptyMesh = info.chunks.filter(c => c.hasMesh && c.opaqueVerts === 0 && c.transVerts === 0 && c.crossVerts === 0);
    const withMesh = info.chunks.filter(c => c.hasMesh && (c.opaqueVerts > 0 || c.transVerts > 0 || c.crossVerts > 0));
    const waterChunks = info.chunks.filter(c => c.transVerts > 0);
    console.log(`With mesh: ${withMesh.length}, Generated but no mesh: ${noMesh.length}, Has mesh but 0 verts: ${emptyMesh.length}`);
    if (waterChunks.length > 0) {
      console.log('Water chunks:', waterChunks.map(c => `(${c.cx},${c.cz}) transVerts=${c.transVerts} worldX=${c.cx*16}~${c.cx*16+15} worldZ=${c.cz*16}~${c.cz*16+15}`));
    } else {
      console.log('No water chunks found');
    }
    if (noMesh.length > 0) {
      console.log('Generated but no mesh:', noMesh.map(c => `(${c.cx},${c.cz}) d2=${c.d2}`));
    }
    if (emptyMesh.length > 0) {
      console.log('Has mesh but 0 verts:', emptyMesh.map(c => `(${c.cx},${c.cz}) d2=${c.d2}`));
    }
    console.log('All chunks (by distance):', info.chunks.map(c =>
      `(${c.cx},${c.cz}) gen=${c.generated} dirty=${c.dirty} mesh=${c.hasMesh} verts=[${c.opaqueVerts},${c.transVerts},${c.crossVerts}]`
    ));
    console.groupEnd();
  }

  _teleportToChunk(cx, cz) {
    const wx = cx * C.CHUNK_SIZE + 8;
    const wz = cz * C.CHUNK_SIZE + 8;
    const h = this.world.getHeightAt(wx, wz);
    this.player.position.set(wx + 0.5, h + 2, wz + 0.5);
    this.player.velocity.set(0, 0, 0);
    console.log(`Teleported to chunk (${cx},${cz}), world pos (${wx},${h + 2},${wz})`);
  }

  _showDimMenu() {
    const dims = [
      { id: 0, name: '主世界', key: '1' },
      { id: 1, name: '地狱', key: '2' },
      { id: 2, name: '末地群岛', key: '3' },
      { id: 3, name: '天堂', key: '4' },
      { id: 4, name: '暮色森林', key: '5' },
    ];
    let html = '<div class="dim-menu-title">选择维度</div>';
    for (const d of dims) {
      html += `<div class="dim-menu-item" data-dim="${d.id}"><span class="dim-key">${d.key}</span> ${d.name}</div>`;
    }
    this.dimMenuEl.innerHTML = html;
    this.dimMenuEl.style.display = 'block';

    const handler = (e) => {
      if (e.key >= '1' && e.key <= '5') {
        this._switchDimension(parseInt(e.key) - 1);
        this.dimMenuEl.style.display = 'none';
        window.removeEventListener('keydown', handler);
      } else if (e.key === 'Escape') {
        this.dimMenuEl.style.display = 'none';
        window.removeEventListener('keydown', handler);
      }
    };
    window.addEventListener('keydown', handler);
  }

  _showDimMessage() {
    const name = C.DIM_NAMES[this.currentDim];
    this.dimToastEl.textContent = `进入: ${name}`;
    this.dimToastEl.style.opacity = '1';
    setTimeout(() => { this.dimToastEl.style.opacity = '0'; }, 2500);
  }

  _toggleInventory() {
    if (this.invEl.style.display === 'block') {
      this.invEl.style.display = 'none';
      this._cursorSlot = null;
      if (this.pointerLocked) this.canvas.requestPointerLock();
    } else {
      document.exitPointerLock();
      this._renderInventory();
      this.invEl.style.display = 'block';
    }
  }

  _initUI() {
    // 创建 UI 元素
    this.uiRoot = document.getElementById('ui');

    // 准星
    this.crosshair = document.createElement('div');
    this.crosshair.className = 'crosshair';
    this.uiRoot.appendChild(this.crosshair);

    // 快捷栏
    this.hotbarEl = document.createElement('div');
    this.hotbarEl.className = 'hotbar';
    this.uiRoot.appendChild(this.hotbarEl);
    this._initHotbarDOM();

    // 状态栏 (生命/饥饿)
    this.statsEl = document.createElement('div');
    this.statsEl.className = 'stats';
    this.uiRoot.appendChild(this.statsEl);
    this._initStatsDOM();

    // 信息栏
    this.infoEl = document.createElement('div');
    this.infoEl.className = 'info-panel';
    this.uiRoot.appendChild(this.infoEl);
    this._initInfoDOM();

    // 维度提示
    this.dimToastEl = document.createElement('div');
    this.dimToastEl.className = 'dim-toast';
    this.uiRoot.appendChild(this.dimToastEl);

    // 维度菜单
    this.dimMenuEl = document.createElement('div');
    this.dimMenuEl.className = 'dim-menu';
    this.dimMenuEl.style.display = 'none';
    this.uiRoot.appendChild(this.dimMenuEl);

    // 背包
    this.invEl = document.createElement('div');
    this.invEl.className = 'inventory';
    this.invEl.style.display = 'none';
    this.uiRoot.appendChild(this.invEl);

    // 拖拽光标物品
    this._cursorSlot = null;
    this._cursorEl = document.createElement('div');
    this._cursorEl.className = 'cursor-item';
    this._cursorEl.style.display = 'none';
    this.uiRoot.appendChild(this._cursorEl);
    document.addEventListener('mousemove', (e) => {
      if (this._cursorSlot) {
        this._cursorEl.style.left = (e.clientX + 12) + 'px';
        this._cursorEl.style.top = (e.clientY + 12) + 'px';
      }
    });

    // 加载提示
    this.loadingEl = document.createElement('div');
    this.loadingEl.className = 'loading';
    this.loadingEl.textContent = '生成世界中...';
    this.uiRoot.appendChild(this.loadingEl);

    // 帮助面板 (仅初始化一次，不频繁更新)
    this.helpEl = document.createElement('div');
    this.helpEl.className = 'help-panel';
    this.helpEl.innerHTML = `
      <div class="help-title">OurCraft 操作说明</div>
      <div class="help-row"><kbd>WASD</kbd> 移动</div>
      <div class="help-row"><kbd>空格</kbd> 跳跃 / 向上飞</div>
      <div class="help-row"><kbd>Shift</kbd> 蹲下 / 向下飞</div>
      <div class="help-row"><kbd>Ctrl</kbd> / <kbd>双击W</kbd> 加速冲刺</div>
      <div class="help-row"><kbd>F</kbd> 切换飞行模式</div>
      <div class="help-row"><kbd>鼠标左键</kbd> 破坏方块</div>
      <div class="help-row"><kbd>鼠标右键</kbd> 放置方块</div>
      <div class="help-row"><kbd>滚轮</kbd> / <kbd>1-9</kbd> 切换物品</div>
      <div class="help-row"><kbd>E</kbd> 打开背包</div>
      <div class="help-row"><kbd>H</kbd> 维度传送菜单</div>
      <div class="help-row"><kbd>G</kbd> 切换下一个维度</div>
      <div class="help-row"><kbd>R</kbd> 随机传送</div>
      <div class="help-row"><kbd>点击屏幕</kbd> 锁定鼠标视角</div>
    `;
    this.uiRoot.appendChild(this.helpEl);
    setTimeout(() => { this.helpEl.style.opacity = '0'; }, 8000);

    // 设置方块图标的纹理图集 URL
    const atlasCanvas = getAtlasCanvas();
    const atlasURL = atlasCanvas.toDataURL();
    document.documentElement.style.setProperty('--atlas-url', `url(${atlasURL})`);
  }

  _initStatsDOM() {
    const heartsDiv = document.createElement('div');
    heartsDiv.className = 'hearts';
    this._heartEls = [];
    for (let i = 0; i < 10; i++) {
      const span = document.createElement('span');
      span.className = 'heart';
      span.textContent = '\u2665';
      heartsDiv.appendChild(span);
      this._heartEls.push(span);
    }
    this.statsEl.appendChild(heartsDiv);

    const hungerDiv = document.createElement('div');
    hungerDiv.className = 'hunger-icons';
    this._hungerEls = [];
    for (let i = 0; i < 10; i++) {
      const span = document.createElement('span');
      span.className = 'hunger-icon';
      span.textContent = '\uD83C\uDF57';
      hungerDiv.appendChild(span);
      this._hungerEls.push(span);
    }
    this.statsEl.appendChild(hungerDiv);

    this._airDiv = document.createElement('div');
    this._airDiv.className = 'air-icons';
    this._airDiv.style.display = 'none';
    this._airEls = [];
    for (let i = 0; i < 10; i++) {
      const span = document.createElement('span');
      span.className = 'air-icon';
      span.textContent = '\u25CB';
      this._airDiv.appendChild(span);
      this._airEls.push(span);
    }
    this.statsEl.appendChild(this._airDiv);
  }

  _initInfoDOM() {
    this._infoRows = {};
    const labels = ['维度', '坐标', '群系', '时间', '实体', 'FPS', '区块'];
    for (const label of labels) {
      const row = document.createElement('div');
      row.className = 'info-row';
      const lbl = document.createElement('span');
      lbl.className = 'info-label';
      lbl.textContent = label;
      const val = document.createElement('span');
      row.appendChild(lbl);
      row.appendChild(document.createTextNode(' '));
      row.appendChild(val);
      this.infoEl.appendChild(row);
      this._infoRows[label] = val;
    }
  }

  _initHotbarDOM() {
    this._hotbarSlotEls = [];
    for (let i = 0; i < 9; i++) {
      const slot = document.createElement('div');
      slot.className = 'hotbar-slot';
      slot.dataset.slot = i;
      slot.addEventListener('click', () => {
        this.player.selectSlot(i);
        this._updateHotbar();
      });
      const key = document.createElement('span');
      key.className = 'slot-key';
      key.textContent = i + 1;
      slot.appendChild(key);
      this.hotbarEl.appendChild(slot);
      this._hotbarSlotEls.push({ el: slot, icon: null, count: null, key, blockId: -1 });
    }
  }

  _updateHotbar() {
    for (let i = 0; i < 9; i++) {
      const slot = this.player.inventory[i];
      const info = this._hotbarSlotEls[i];
      const isSelected = i === this.player.selectedSlot;
      const bid = slot ? slot.id : -1;
      info.el.className = 'hotbar-slot' + (isSelected ? ' selected' : '');

      if (bid !== info.blockId) {
        info.blockId = bid;
        if (info.icon) { info.icon.remove(); info.icon = null; }
        if (slot) {
          const iconDiv = document.createElement('div');
          iconDiv.className = 'block-icon-3d';
          iconDiv.style.backgroundImage = `url(${getBlockIconURL(slot.id)})`;
          info.el.insertBefore(iconDiv, info.key);
          info.icon = iconDiv;
        }
      }

      if (slot) {
        if (!info.count) {
          const countSpan = document.createElement('span');
          countSpan.className = 'slot-count';
          info.el.insertBefore(countSpan, info.key);
          info.count = countSpan;
        }
        info.count.textContent = slot.count;
        info.count.style.display = '';
      } else if (info.count) {
        info.count.style.display = 'none';
      }
    }
  }

  _slotHtml(i, extraClass) {
    const slot = this.player.inventory[i];
    const blockName = slot ? BLOCKS[slot.id]?.name || '' : '';
    const icon = slot ? this._getBlockIcon(slot.id) : '';
    return `<div class="inv-slot${extraClass ? ' ' + extraClass : ''}" data-slot="${i}" title="${blockName}">
      ${icon}
      ${slot ? `<span class="slot-count">${slot.count}</span>` : ''}
    </div>`;
  }

  _renderInventory() {
    let html = '<div class="inv-title">背包</div>';
    html += '<div class="inv-section-label">背包</div>';
    html += '<div class="inv-grid">';
    for (let i = 9; i < 36; i++) {
      html += this._slotHtml(i);
    }
    html += '</div>';
    html += '<div class="inv-section-label">快捷栏</div>';
    html += '<div class="inv-grid inv-hotbar-row">';
    for (let i = 0; i < 9; i++) {
      const sel = i === this.player.selectedSlot ? ' inv-selected' : '';
      html += this._slotHtml(i, sel ? 'inv-selected' : '');
    }
    html += '</div>';
    this.invEl.innerHTML = html;
    this._bindInvSlotEvents();
  }

  _bindInvSlotEvents() {
    this.invEl.querySelectorAll('.inv-slot').forEach(el => {
      const idx = parseInt(el.dataset.slot);
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        if (e.button === 0) this._invLeftClick(idx);
        else if (e.button === 1) this._invMiddleClick(idx);
      });
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this._invRightClick(idx);
      });
    });
  }

  _invLeftClick(idx) {
    const inv = this.player.inventory;
    if (!this._cursorSlot) {
      if (inv[idx]) {
        this._cursorSlot = { id: inv[idx].id, count: inv[idx].count };
        inv[idx] = null;
      }
    } else {
      if (!inv[idx]) {
        inv[idx] = { id: this._cursorSlot.id, count: this._cursorSlot.count };
        this._cursorSlot = null;
      } else if (inv[idx].id === this._cursorSlot.id) {
        const space = 64 - inv[idx].count;
        const add = Math.min(space, this._cursorSlot.count);
        inv[idx].count += add;
        this._cursorSlot.count -= add;
        if (this._cursorSlot.count <= 0) this._cursorSlot = null;
      } else {
        const tmp = { id: inv[idx].id, count: inv[idx].count };
        inv[idx] = { id: this._cursorSlot.id, count: this._cursorSlot.count };
        this._cursorSlot = tmp;
      }
    }
    this._refreshInventoryUI();
  }

  _invRightClick(idx) {
    const inv = this.player.inventory;
    if (!this._cursorSlot) {
      if (inv[idx] && inv[idx].count > 1) {
        const half = Math.ceil(inv[idx].count / 2);
        this._cursorSlot = { id: inv[idx].id, count: half };
        inv[idx].count -= half;
      } else if (inv[idx]) {
        this._cursorSlot = { id: inv[idx].id, count: inv[idx].count };
        inv[idx] = null;
      }
    } else {
      if (!inv[idx] && this._cursorSlot.count > 0) {
        inv[idx] = { id: this._cursorSlot.id, count: 1 };
        this._cursorSlot.count--;
        if (this._cursorSlot.count <= 0) this._cursorSlot = null;
      } else if (inv[idx] && inv[idx].id === this._cursorSlot.id && inv[idx].count < 64 && this._cursorSlot.count > 0) {
        inv[idx].count++;
        this._cursorSlot.count--;
        if (this._cursorSlot.count <= 0) this._cursorSlot = null;
      }
    }
    this._refreshInventoryUI();
  }

  _invMiddleClick(idx) {
    const inv = this.player.inventory;
    if (inv[idx] && !this._cursorSlot) {
      this._cursorSlot = { id: inv[idx].id, count: inv[idx].count };
    }
    this._refreshInventoryUI();
  }

  _refreshInventoryUI() {
    this._updateHotbar();
    if (this.invEl.style.display === 'block') this._renderInventory();
    this._updateCursorEl();
  }

  _updateCursorEl() {
    if (this._cursorSlot) {
      const icon = this._getBlockIcon(this._cursorSlot.id);
      this._cursorEl.innerHTML = icon + `<span class="slot-count">${this._cursorSlot.count}</span>`;
      this._cursorEl.style.display = 'block';
    } else {
      this._cursorEl.style.display = 'none';
    }
  }

  _getBlockIcon(blockId) {
    const b = BLOCKS[blockId];
    if (!b) return '';
    const url = getBlockIconURL(blockId);
    return `<div class="block-icon-3d" style="background-image:url(${url})"></div>`;
  }

  _updateStats() {
    const hearts = Math.ceil(this.player.health / 2);
    for (let i = 0; i < 10; i++) {
      this._heartEls[i].className = 'heart' + (i < hearts ? ' full' : '');
    }
    const hunger = Math.ceil(this.player.hunger / 2);
    for (let i = 0; i < 10; i++) {
      this._hungerEls[i].className = 'hunger-icon' + (i < hunger ? ' full' : '');
    }
    if (this.player.air < this.player.maxAir) {
      const bubbles = Math.ceil(this.player.air / 30);
      this._airDiv.style.display = '';
      for (let i = 0; i < 10; i++) {
        this._airEls[i].className = 'air-icon' + (i < bubbles ? ' full' : '');
      }
    } else {
      this._airDiv.style.display = 'none';
    }
  }

  _updateInfo() {
    this._infoRows['维度'].textContent = C.DIM_NAMES[this.currentDim];
    this._infoRows['坐标'].textContent =
      this.player.position.x.toFixed(1) + ', ' +
      this.player.position.y.toFixed(1) + ', ' +
      this.player.position.z.toFixed(1);
    const biomeId = this.world.getBiomeAt(Math.floor(this.player.position.x), Math.floor(this.player.position.z));
    this._infoRows['群系'].textContent = C.BIOME_NAMES[biomeId] || '未知';
    const time = Math.floor(this.world.time % 1000) / 1000;
    this._infoRows['时间'].textContent = time < 0.25 || time > 0.75 ? '夜晚' : '白天';
    this._infoRows['实体'].textContent = this.world.entityList.length;
    this._infoRows['FPS'].textContent = this._fps || 0;
    this._infoRows['区块'].textContent = this.world.chunks.size;
  }

  _updateBlockHighlight() {
    const hit = this.player.raycastBlock();
    if (hit) {
      this.player.blockHighlight.visible = true;
      this.player.blockHighlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else {
      this.player.blockHighlight.visible = false;
    }
  }

  async start() {
    this.running = true;
    this.lastTime = performance.now();
    this._fpsAccum = 0;
    this._fpsCount = 0;
    this._fps = 60;
    this._autoSaveTimer = 0;
    await Storage.init();
    this._storageReady = true;
    this._restorePlayer();
    this._loop();
  }

  async _restorePlayer() {
    if (!this._storageReady) return;
    const state = await Storage.loadPlayer(this.seed);
    if (!state) return;
    this.player.position.set(state.px ?? 8.5, state.py ?? 50, state.pz ?? 8.5);
    this.player.rotation.yaw = state.yaw ?? 0;
    this.player.rotation.pitch = state.pitch ?? 0;
    this.player.health = state.hp ?? 20;
    this.player.hunger = state.hunger ?? 20;
    this.player.air = state.air ?? 300;
    this.player.flying = state.fly ?? false;
    this.player.selectedSlot = state.slot ?? 0;
    if (state.inv) {
      for (let i = 0; i < 36; i++) {
        this.player.inventory[i] = state.inv[i] ? { id: state.inv[i].id, count: state.inv[i].count } : null;
      }
    }
    this._updateHotbar();
  }

  async _savePlayerState() {
    if (!this._storageReady) return;
    const inv = this.player.inventory.map(s => s ? { id: s.id, count: s.count } : null);
    await Storage.savePlayer(this.seed, {
      px: +this.player.position.x.toFixed(2),
      py: +this.player.position.y.toFixed(2),
      pz: +this.player.position.z.toFixed(2),
      yaw: +this.player.rotation.yaw.toFixed(4),
      pitch: +this.player.rotation.pitch.toFixed(4),
      hp: this.player.health,
      hunger: this.player.hunger,
      air: this.player.air,
      fly: this.player.flying,
      slot: this.player.selectedSlot,
      dim: this.currentDim,
      inv,
    });
  }

  _loop() {
    if (!this.running) return;
    requestAnimationFrame(() => this._loop());

    const now = performance.now();
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (dt > 0.1) dt = 0.1;

    // FPS 计算
    this._fpsAccum += dt;
    this._fpsCount++;
    if (this._fpsAccum >= 0.5) {
      this._fps = Math.round(this._fpsCount / this._fpsAccum);
      this._fpsAccum = 0;
      this._fpsCount = 0;
    }

    // 更新世界时间
    this.world.time += dt;


    // 更新玩家
    this.player.update(dt, this.input);

    // 持续方块交互 (按住鼠标)
    if (this.pointerLocked) {
      if (this.input.mouseLeft) {
        if (this.player._interactCd <= 0) {
          this.player.breakBlock(this.world);
          this.player._interactCd = C.BLOCK_INTERACT_CD;
          this._updateHotbar();
        }
      }
      if (this.input.mouseRight) {
        if (this.player._interactCd <= 0) {
          this.player.placeBlock(this.world);
          this.player._interactCd = C.BLOCK_INTERACT_CD;
          this._updateHotbar();
        }
      }
      if (this.player._interactCd > 0) this.player._interactCd -= dt;
    } else {
      if (this.player._interactCd > 0) this.player._interactCd -= dt;
    }

    // 更新世界 (区块加载/卸载)
    this.world.update(this.player.position.x, this.player.position.z);

    // 更新实体
    this.world.updateEntities(dt, this.player);

    // 更新光照
    this._updateLights();

    // 方块高亮
    this._updateBlockHighlight();

    // UI 更新 (每 0.2 秒)
    this._uiUpdateTimer += dt;
    if (this._uiUpdateTimer >= 0.2) {
      this._uiUpdateTimer = 0;
      this._updateStats();
      this._updateInfo();

    }

    // 自动保存 (每 30 秒)
    this._autoSaveTimer += dt;
    if (this._autoSaveTimer >= 30) {
      this._autoSaveTimer = 0;
      this._savePlayerState();
      Storage.flush();
    }

    // 隐藏加载提示
    if (this.world.chunks.size > 4 && this.loadingEl.style.display !== 'none') {
      this.loadingEl.style.display = 'none';
    }

    // 渲染
    this.renderer.render(this.scene, this.camera);
  }

  stop() {
    this.running = false;
  }
}
