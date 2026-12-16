# 奇幻小镇（Fantasy Town 3D）开发文档

本文档记录 **奇幻小镇** 的整体技术架构、渲染管线、资产管线（Asset-First）、核心系统实现以及跨平台桌面打包方案。

---

## 1. 项目文件结构

为兼顾单文件离线可执行与 GitHub 仓库托管限制（单文件 < 25 MB），仓库采用「核心入口 + 分片内嵌资产」结构：

```text
FantasyTown-Repo/
├── index.html          # 游戏主入口（完整 HTML/CSS 与 00_core ~ 90_main 全部业务模块）
├── assets_part1.js     # 内嵌 Base64 资源分片 1（PBR 贴图与 CC0 .glb 模型）
├── assets_part2.js     # 内嵌 Base64 资源分片 2
├── assets_part3.js     # 内嵌 Base64 资源分片 3
├── assets_part4.js     # 内嵌 Base64 资源分片 4
├── assets_part5.js     # 内嵌 Base64 资源分片 5
├── main.js             # Electron 主进程（内置 127.0.0.1 随机端口 HTTP 服务托管游戏）
├── package.json        # Electron & electron-builder 打包配置（macOS arm64 / Windows x64）
├── README.md           # 项目说明与操作手册
└── DEVELOPMENT.md      # 本文档
```

---

## 2. 核心架构与代码模块划分

`index.html` 内所有运行时逻辑挂载在全局命名空间 `AR` 下，共分为 11 个逻辑模块（**注意**：严禁直接引用未定义的全局 `THREE`，所有 Three.js 类统一通过 `00_core.js` 中的别名如 `V3`、`M4`、`QUAT`、`GROUP`、`MESH`、`SHMAT`、`BASICMAT` 访问）：

| 模块标识 | 核心职责 |
| :--- | :--- |
| **`00_core.js`** | Three.js 别名封装、确定性伪随机数 `arRng`、环形坐标矩阵 `arRingMatrix`、全局 Uniforms 与街道几何常量 |
| **`10_shader.js`** | 自定义 GLSL 着色器：三通道 PBR 表面着色器 `AR_SURF_VS/FS`（法线/粗糙度贴图、菲涅耳反射、昼夜光照）、海浪反射与体积烟火着色器 |
| **`20_assets.js`** | 资产解码与加载管线：`arAssetUrl`、`arLoadTexture`、`arLoadGLB`（纯 JS glTF 2.0 二进制解析器）、`arCloneGLB` 与材质注册表 `AR.MAT_DEFS` |
| **`30_world.js`** | 环形岛屿与 4 条通海码头生成、10 类 GTA 风格可进入店铺（内外门扇/立体招牌/室内外 `.glb` 陈设）、路灯/停放车辆/树林/环山 |
| **`40_kevin.js`** | 玩家作战基地（实拍风景画廊、全息洲际导弹控制台、发射井、SAM 炮塔、安全屏障）与敌方 `RED SHADOW` 大本营 |
| **`50_sky_weather.js`** | 动态天空穹顶、太阳/月亮/星辰、雨雪雾粒子与手动天气控制系统（默认 `clear` 晴天） |
| **`55_audio.js`** | 纯 Web Audio API 程序化音效合成：枪械/RPG/爆炸/防空警报/引擎声/车载多频道电台/脚步与环境风声 |
| **`60_traffic_samurai.js`** | 街道交通流（最多 3 辆车循环行驶）与公平人形恐怖分子 AI（视野锥 + 建筑遮挡射线检测 + 弹道散布 + 驾驶车辆） |
| **`65_combat.js`** | 单兵武器视图模型（步枪/AWM 狙击/RPG）、射线/抛射物命中判定、建筑与车辆损毁燃烧特效、洲际导弹与防空拦截、`AR.INF` 无限火力 |
| **`68_naval_air.js`** | 3 艘外海舰艇（邮轮/驱逐舰/航空母舰）、F-35 战斗机与小羚羊直升机、纯物理自由落体炸弹、CCIP 落点预测圈与自动防空火炮 |
| **`70_render.js`** | WebGL2 渲染器、ACES Filmic 色调映射、TAA/后处理管线、实时方向阴影与水面镜面反射 |
| **`80_player.js`** | 玩家移动与碰撞、汽车/舰船/战机/直升机物理、真实 3D 座舱系统、高空弹射与 3D 翼伞滑翔着陆 |
| **`90_main.js`** | 启动流程、动态 HUD、迷你地图、导弹雷达模态框、暂停系统（`P`/`Esc`）、开发者终端（`X`）与主循环 |

---

## 3. 重点系统实现细节

### 3.1 Asset-First 资产管线与 `window.embedded`
- 全部 191 项资源均源自 **Poly Haven CC0** 与开源 `.glb` 模型库，内嵌为 Base64 Data URL，实现完全离线运行。
- **建筑外立面与室内外资产**：
  - 5 套新增三通道 PBR 墙体材质：`brick_4`（红砖）、`corrugated_iron_02`（波纹钢）、`concrete_tile_facade`（现代幕墙）、`marble_01`（大理石）、`clay_plaster`（暖色灰泥）。
  - 室内外真实 `.glb` 家具与街景：`shelf`, `bookshelf`, `sofa`, `armchair`, `coffee_cart`, `table_round`, `office_desk`, `bar_chair`, `cabinet`, `wine`, `bed`, `boombox`, `planter_box`, `potted_plant`, `mil_crate`, `statue`, `lantern`, `ac`, `trash`, `bench`, `barrier`, `barrel`。
- **海空军事资产**：
  - 战机：`f-35.glb`（加载时旋转 `Math.PI / 2` 使 `+X` 机头精确对齐 `-Z` 前进方向）。
  - 直升机：`GAZL.glb`（小羚羊武装直升机，移除夜间易发白的伪光盘，直接展示真实旋翼）。
  - 导弹/炸弹：`aim-9.glb`。

### 3.2 真实 3D 汽车第一视角与方向盘轴心修正
1. **坐进真实 `glb/car` 车厢**：
   - `20_assets.js` 中将 `car` 的非玻璃材质设为 `DOUBLE` 双面渲染避免内壁穿模剔除，并跳过 `BodyWindshield` 前挡风玻璃网格，保证正前方视野无遮挡。
   - `80_player.js` 第一视角直接保持 `car.mesh.visible = true`，将摄像机置于真实驾驶座头部位置 `(0, 1.06, -0.18)`，并贴合真实车顶与中控台坐标叠加 80 颗劳斯莱斯星空顶星点、中控经典指针表与实时数字仪表屏（`AR.dashTex`）。
2. **真实方向盘回正与转向柱轴线旋转**：
   - 解析 `glb/car` 原始节点发现 `InteriorSteeringCylinder` 带有 `-15°` 预偏转，在 `arLoadGLB` 中右乘 `makeRotationY(Math.PI / 12)` 归零回正。
   - 仅将 `InteriorSteering(Wheel|Emblem|Cylinder)` 挂载至独立 `steerPivot`（固定底座与拨杆静止），在驾驶帧循环中沿真实转向柱 `21.68°` 倾角轴 `STEER_AXIS` 通过 `quaternion.setFromAxisAngle` 实时旋转。

### 3.3 飞机鼠标控制、第三视角与高空跳伞
- **鼠标直接控制**：在 `applyLook` 与触摸 `pointermove` 中拦截 `P.craft.kind === 'jet' | 'heli'`，将指针位移映射为平滑偏航 `yaw`、俯仰 `pitch` 与滚转倾角 `airMouseX`。
- **高空弹射与 3D 降落伞**：高度 `> 12m` 时按 `E` 弹射离机；无人战机受重力滑翔坠毁后自动刷新回航母甲板。玩家进入自由落体后按 `空格`（或低空自动触发备用伞）展开 3D 翼伞，支持 `WASD` + 鼠标滑翔控制及 `V` 键第一/第三视角切换，可安全降落至舰船甲板、海岛/码头或海面救援。

### 3.4 暂停系统、自动巡航与开发者终端
- **暂停（`P` / `Esc`）**：显示 `#pauseOverlay`，释放指针锁定、冻结 `frame(now)` 物理与计时增量并自动静音。
- **自动巡航（`U`）**：巡航状态下解除视角回正限制实现 360° 自由观望，并允许直接使用步枪/狙击开镜/RPG 射击与换弹。
- **开发者终端（`X`）**：打开 `#devModal` 时屏蔽游戏快捷键冒泡并强制锁定输入框焦点，支持 `HS`（清除敌人）、`SH`（传送航母）、`INF`（全局无限弹药与零冷却）。

---

## 4. 桌面端打包方案（Electron）

- `main.js` 使用 Node 原生 `http.createServer` 在 `127.0.0.1` 随机空闲端口托管本地静态文件，彻底规避 `file://` 下 Pointer Lock 与 WebGL 限制。
- `package.json` 设置 `asar: false` 避免大体积内嵌资源从归档流式解压卡顿；通过 `electron-builder` 分别产出免签名 macOS `arm64` `.app` 与 Windows `x64` `portable` 单文件 `.exe`。
