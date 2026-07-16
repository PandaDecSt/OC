# OurCraft 专业音效制作方案

## 一、专业音效制作工具（推荐）

### 1. GameSynth（专业级）
- **官网**: https://game-synth.com
- **价格**: $299 (标准版) / $599 (完整版)
- **特点**:
  - 专为游戏音效设计的程序化音频工具
  - 130+ 种模块可自由组合
  - 内置 Impact、Whoosh、Footsteps、Weather 等专用模型
  - 支持导出到 Wwise、FMOD、Unity
  - 可自动生成声音变体

### 2. Weaponiser（Krotos）
- **官网**: https://www.krotosaudio.com/weaponiser/
- **价格**: $399
- **特点**:
  - 专业武器/战斗音效设计
  - 4层引擎（Onset/Body/Thump/Tail）
  - 内置合成器引擎
  - MIDI触发，支持实时预览

### 3. Dehumaniser 2（怪物音效）
- **官网**: https://www.krotosaudio.com/dehumaniser-2/
- **价格**: $199
- **特点**:
  - 专业生物/怪物声音设计
  - 100+ 预设
  - 实时人声处理
  - 适合僵尸、龙、外星生物等

### 4. 专业DAW软件
| 软件 | 价格 | 适合场景 |
|------|------|---------|
| Reaper | $60 | 性价比最高，全功能 |
| FL Studio | $99起 | 电子音乐/音效 |
| Ableton Live | $99起 | 实时表演/声音设计 |
| Logic Pro | $199 | Mac用户首选 |

### 5. 免费开源工具
| 工具 | 说明 |
|------|------|
| Audacity | 基础音频编辑 |
| LMMS | 免费DAW |
| SunVox | 模块化合成器 |
| VCV Rack | 虚拟模块合成器 |

---

## 二、高质量免费音效资源（CC0可商用）

### 🏆 顶级资源

#### 1. Kenney Audio Packs
- **网址**: https://kenney.nl/assets?type=audio
- **协议**: CC0（完全免费商用）
- **推荐包**:
  - `Impact Sounds` - 打击音效
  - `UI Audio` - 界面音效
  - `RPG Audio` - RPG游戏音效
  - `Sci-Fi Audio` - 科幻音效
  - `Transition Sounds` - 转场音效

#### 2. Freesound
- **网址**: https://freesound.org
- **协议**: 多种CC协议（注意选择CC0）
- **资源量**: 60万+ 音效
- **搜索技巧**: 搜 "footsteps grass" "sword hit" "zombie moan" 等

#### 3. 小森平免费音效
- **网址**: https://taira-komori.jpn.org/freesoundcn.html
- **协议**: CC0
- **资源量**: 1800+ 种
- **特点**: 中文界面，日本录制高质量音效

#### 4. Mixkit
- **网址**: https://mixkit.co/free-sound-effects/
- **协议**: 免费商用
- **特点**: 分类清晰，质量高

#### 5. Pixabay Sound Effects
- **网址**: https://pixabay.com/sound-effects/
- **协议**: 免版税
- **资源量**: 12万+

### 🎮 游戏专用资源

| 网站 | 特色 | 链接 |
|------|------|------|
| OpenGameArt | 游戏资产社区 | opengameart.org |
| itch.io Game Assets | 独立游戏素材 | itch.io/game-assets |
| GameAudioTable | 游戏音频资源汇总 | gameaudiotable.com |

---

## 三、OurCraft 音效资源清单

### 按优先级分类

#### P0 - 核心必做（20个）
```
玩家:
1. footstep_grass.wav    - 草地脚步
2. footstep_stone.wav    - 石头脚步  
3. footstep_wood.wav     - 木头脚步
4. footstep_sand.wav     - 沙地脚步
5. footstep_snow.wav     - 雪地脚步
6. jump.wav              - 跳跃
7. land_light.wav        - 轻着陆
8. land_heavy.wav        - 重着陆
9. hurt.wav              - 受伤
10. death.wav            - 死亡

方块:
11. block_break_stone.wav - 破坏石头
12. block_break_wood.wav  - 破坏木头
13. block_break_dirt.wav  - 破坏泥土
14. block_place.wav       - 放置方块
15. item_pickup.wav       - 拾取物品

战斗:
16. swing.wav             - 挥击
17. hit_flesh.wav         - 击中肉体
18. hit_metal.wav         - 击中金属
19. bow_shoot.wav         - 弓箭射击
20. arrow_hit.wav         - 箭矢命中
```

#### P1 - 重要补充（30个）
```
怪物:
21. zombie_ambient.wav    - 僵尸环境音
22. zombie_hurt.wav       - 僵尸受伤
23. zombie_death.wav      - 僵尸死亡
24. skeleton_rattle.wav   - 骷髅嘎吱
25. spider_hiss.wav       - 蜘蛛嘶嘶
26. enderman_teleport.wav - 末影人瞬移
27. blaze_fire.wav        - 烈焰人火焰
28. creeper_hiss.wav      - 苦力怕嘶嘶

动物:
29. pig_idle.wav          - 猪闲逛
30. cow_idle.wav          - 牛闲逛
31. sheep_idle.wav        - 羊闲逛
32. chicken_idle.wav      - 鸡闲逛
33. wolf_howl.wav         - 狼嚎
34. horse_gallop.wav      - 马奔跑

UI:
35. ui_click.wav          - 点击
36. ui_hover.wav          - 悬停
37. ui_open.wav           - 菜单打开
38. ui_close.wav          - 菜单关闭
39. ui_equip.wav          - 装备物品
40. ui_unequip.wav        - 卸下物品
41. level_up.wav          - 升级
42. achievement.wav       - 成就解锁

环境:
43. water_splash.wav      - 入水
44. water_swim.wav        - 游泳
45. water_bubble.wav      - 水泡
46. lava_sizzle.wav       - 岩浆滋滋
47. fire_crackle.wav      - 篝火噼啪
48. wind_gust.wav         - 阵风
```

#### P2 - 丰富体验（20个）
```
结构:
49. chest_open.wav        - 宝箱开启
50. chest_close.wav       - 宝箱关闭
51. door_open_wood.wav    - 木门打开
52. door_close_wood.wav   - 木门关闭
53. door_open_iron.wav    - 铁门打开
54. furnace_crack.wav     - 熔炉噼啪
55. anvil_use.wav         - 铁砧使用
56. enchant_success.wav   - 附魔成功
57. portal_activate.wav   - 传送门激活

战斗:
58. fireball_launch.wav   - 火球发射
59. fireball_explode.wav  - 火球爆炸
60. shield_block.wav      - 盾牌格挡
61. sword_swing.wav       - 剑挥舞
62. axe_swing.wav         - 斧头挥舞

特殊:
63. portal_travel.wav     - 传送门穿越
64. experience_orb.wav    - 经验球
65. totem_activate.wav    - 图腾激活
```

---

## 四、音效制作工作流

### 推荐流程
```
1. 下载基础音效（从上面的免费资源）
      ↓
2. 导入DAW（Reaper/FL Studio）
      ↓  
3. 后期处理（降噪、EQ、压缩）
      ↓
4. 变体生成（变速、变调、叠加）
      ↓
5. 导出格式（OGG 160kbps）
      ↓
6. 集成到游戏
```

### 格式规范
| 参数 | 推荐值 |
|------|--------|
| 格式 | OGG Vorbis |
| 采样率 | 44100 Hz |
| 比特率 | 160-192 kbps |
| 声道 | 立体声（环境音）/ 单声道（短音效） |

---

## 五、快速开始方案

### 方案A：纯免费（0成本）
1. 下载 Kenney Audio Packs
2. 用 Audacity 编辑
3. 足够小型项目使用

### 方案B：低成本（$60）
1. 购买 Reaper（$60）
2. 下载 Kenney + Freesound 资源
3. 专业级工作流

### 方案C：专业级（$500+）
1. 购买 GameSynth（$299）
2. 购买 Weaponiser（$399）
3. 程序化生成 + 专业设计

---

## 六、下一步行动

1. **立即可做**: 访问 https://kenney.nl/assets?type=audio 下载音效包
2. **短期**: 用 Audacity 处理下载的音效，生成变体
3. **长期**: 考虑购买 GameSynth 做程序化音效
