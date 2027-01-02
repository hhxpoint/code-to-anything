# code → anything

**代码即通用中间表示 —— Code as the universal intermediate representation.**

视频 · 3D/CAD · 音乐 · 矢量图 · UI · 着色器 —— 用程序描述，用程序生成，用程序验证。

[在线演示](https://hhxpoint.github.io/code-to-anything/) · [宣言](docs/manifesto.md) · [前沿全景](docs/landscape.md) · [分类学](docs/taxonomy.md) · [路线图](docs/roadmap.md) · [每日日志](docs/journal/)

---

## 为什么是 code？

2025–2026 年，生成范式正在从「生成像素 / 网格」迁移到「生成程序」：

- **Code2Video**（arXiv [2510.01174](https://arxiv.org/abs/2510.01174)）用 Planner → Coder → Critic 智能体链把知识点编译成 Manim 代码，渲染为教学视频；
- **Coda-DaVinci**（arXiv [2611.26595](https://arxiv.org/abs/2611.26595), 2026-11）让智能体先编写 3D 代理（proxy）代码再引导视频生成；
- **CAD-Coder / BenchCAD** 用 CadQuery 代码生成可编辑、可加工的 CAD 模型，而非不可编辑的三角网格；
- **Qwen-SVG**（2026-12-11）用一个 SVG 文件同时承载矢量图形、CSS 关键帧动画和 JS 重建的音频——代码开始成为**统一的多模态表示**。

本仓库的观点：**code 是最紧凑、可编辑、可验证、可确定性渲染的通用中间表示**。我们追踪 code→X 的前沿，并把每个方向落成一个**在浏览器里一分钟就能跑起来的单文件 demo**。

## 演示（纯前端 · 无构建 · 无 API Key）

| Demo | 方向 | 一句话 | 入口 |
| --- | --- | --- | --- |
| **code2video** | 代码 → 视频 | 时间轴函数 DSL 逐帧渲染 Canvas 动画，可导出 WebM；预设关键帧的绘图指令序列（记录式假 ctx）以 sha256 锁定进回归 | [demos/code2video](demos/code2video/) |
| **code23d** | 代码 → 3D / CAD | 参数化中空花瓶（闭合旋转体）与齿轮代码 → Three.js 网格 → 确定性质检（水密 / 退化面 / 非流形诊断（重复面 vs 真非流形边 + 首个坐标）/ 体积 / 表面积 / 重心 / PLA 质量估算 / 按高度 8 层质量分布）→ 导出可 3D 打印的 STL | [demos/code23d](demos/code23d/) |
| **code2music** | 代码 → 音频 | 16 步 pattern DSL → 离线合成 WAV；步进网格与代码双向同步；`transpose` 移调同步反映到音频与 ABC 乐谱；工程可与 JSON 往返 | [demos/code2music](demos/code2music/) |
| **code2svg** | 代码 → 矢量图 | 种子化流场直接生成可编辑的 SVG 海报；三支纯函数笔触（line / ribbon / bead，`marks(pts, w, op, color) → SVG 元素`，同一种子轨迹不变、只换落墨）＋ Custom 自定义笔触程序（页面内直接改写 marks 函数体，`compileBrush` 编译与可读报错、失败保留上一张图）；页面内纯 JS SHA-256 内容指纹，Node 回归锁定同一值（浏览器与 Node 逐字节一致） | [demos/code2svg](demos/code2svg/) |
| **code2ui** | 代码 → 界面 | 声明式 UI DSL（卡片 / 行 / 统计 / 进度条 / 表单）经纯函数编译为语义化 HTML，`token` 覆盖主题令牌，预览即导出；DSL ⇄ JSON AST 往返；`buildPrompt()` 生成可喂给 LLM 的组件库提示词 | [demos/code2ui](demos/code2ui/) |
| **code2shader** | 代码 → 着色器 | GLSL 片段着色器（`u_res` / `u_time`）经 WebGL 编译为逐像素画面，`pixel = f(code, t)`；编译错误行号映射回用户代码，源码指纹 sha256 由 Node 回归锁定；3 个预设，导出 PNG | [demos/code2shader](demos/code2shader/) |

每个 demo 都是一个 `index.html`：改代码 → 立即重渲染 → 导出产物。渲染是 `f(code, t)` 的纯函数，同样的输入永远得到同样的输出。

## 本地运行

任意静态服务器即可（three.js 使用 ES Module，需要 http 而不是 file://）：

```bash
cd code-to-anything
python -m http.server 8000
# 打开 http://localhost:8000
```

也可以直接部署到任何静态托管——仓库自带 GitHub Pages 工作流（[.github/workflows/pages.yml](.github/workflows/pages.yml)），推送 `main` 即自动发布。

## 验证

零依赖静态门禁——HTML 结构、内联脚本语法、import map、本地链接、HTTP 200（Node ≥ 18），外加**纯函数回归**（从 demo 内联脚本的 `// <pure>` 块提取 `parse` / `compile` / `buildAbc` / `recordFrame` / `buildFragment` / `marks` / `compileBrush` 等纯函数，在 Node 中校验确定性哈希、JSON 往返、移调反算、关键帧绘图指令流、笔触编译错误与错误用例）：

```bash
node tools/check.mjs
```

每次 push / PR 由 [.github/workflows/verify.yml](.github/workflows/verify.yml) 自动运行；截图哈希回归见[路线图](docs/roadmap.md)。

## 仓库结构

```
code-to-anything/
├── index.html                # 首页：demo 画廊 + 导航
├── demos/
│   ├── code2video/           # 代码 → 视频（Canvas + MediaRecorder）
│   ├── code23d/              # 代码 → 3D/CAD（Three.js + STL 导出）
│   ├── code2music/           # 代码 → 音频（OfflineAudioContext + ABC 乐谱 + WAV）
│   ├── code2svg/             # 代码 → 矢量图（流场生成 SVG）
│   ├── code2ui/              # 代码 → 界面（声明式 UI DSL 编译为 HTML）
│   └── code2shader/          # 代码 → 着色器（GLSL 片段 + WebGL 逐像素画面）
├── docs/
│   ├── manifesto.md          # 宣言：为什么 code 是通用中间表示
│   ├── landscape.md          # 前沿全景：code→video / 3D / SVG / music / UI / shader
│   ├── taxonomy.md           # 分类学：输出模态 × 表示 × 运行时 × 验证回路
│   ├── roadmap.md            # 路线图
│   └── journal/              # 每日研究日志（YYYY-MM-DD.md）
├── tools/
│   ├── check.mjs             # 零依赖静态门禁（结构 / 语法 / 链接 / HTTP / 回归）
│   └── regress.mjs           # 纯函数回归（提取 demo 的 <pure> 块在 Node 中断言）
└── .github/workflows/        # Pages 部署 + 静态门禁 CI
```

## 每日自动迭代

本仓库接入了一个**每天早上 11:00 自动运行**的维护任务：

1. 检索 code→X 方向的最新进展（论文 / 工具），核实来源后写入当日日志；
2. 每次只做一个**小而完整**的改进（新 demo / demo 增强 / 文档补充），保持可审查；
3. 跑 `node tools/check.mjs` 通过后，自动提交并推送。

日志即历史，见 [docs/journal/](docs/journal/)。设计原则与取舍见 [docs/manifesto.md](docs/manifesto.md)。

## 路线图（简版）

- **v0.1**（2026-12-13）：4 个单文件 demo + 文档体系 + 每日自动化
- **v0.2**：LLM 在环（自带 Key 的场景生成与自动修复）、渲染差分评测脚本
- **v0.3**：Code2Video / CAD-Coder 的复现笔记与小型基准

详见 [docs/roadmap.md](docs/roadmap.md)。

## License

[MIT](LICENSE) © 2026 hhxpoint
