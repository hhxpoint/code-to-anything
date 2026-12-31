# 路线图

> 原则：每个版本必须是**可运行**的增量。版本号只记录是「承诺已兑现」，不是愿望清单。

## v0.1 — 地基（2026-12-13，已发布）

- [x] 4 个单文件 demo：code2video / code23d / code2music / code2svg
- [x] 文档体系：宣言、前沿全景、分类学、路线图、每日日志模板
- [x] 首页 demo 画廊（静态、无构建）
- [x] GitHub Pages 自动部署
- [x] 每日 11:00 自动维护任务（调研 → 日志 → 小增量 → 推送）

## v0.2 — 闭环（预计 2026-12 ~ 2027-01）

- [ ] **渲染差分评测**：对每个 demo 引入「固定输入 → 截图 → 像素哈希」，CI 中比对，防止自动化改坏 demo。这是把 demo 从「第 1 层验证」推到「第 2 层」的第一步。
  - [x] 2026-12-14：静态门禁先行——结构 / 内联脚本语法 / import map / 本地链接 / HTTP 200（[`tools/check.mjs`](../tools/check.mjs) + [`.github/workflows/verify.yml`](../.github/workflows/verify.yml)）。
  - [x] 2026-12-20：纯函数回归——从 demo 内联脚本的 `// <pure>` 块提取 `parse` / `compile` / `buildAbc` 等纯函数，在 Node 中校验确定性哈希、JSON 往返、移调 ABC→MIDI 反算与错误用例（[`tools/regress.mjs`](../tools/regress.mjs)，随 `tools/check.mjs` 运行，46 项检查）。
  - [x] 2026-12-26：code2video 确定性帧指令哈希——记录式假 ctx 在 Node 中重放预设 `render(ctx, t, W, H, U)`，把 t = 0 / 0.5 / 0.9 关键帧的绘图指令序列 sha256 与条数锁进回归（[`tools/regress.mjs`](../tools/regress.mjs)）。
  - [ ] 截图哈希：待评估离线 Chromium / Playwright 方案。
- [ ] **LLM 在环 playground**（可选、自带 API Key、浏览器直连）：用户给一句需求 → 模型生成 demo 的脚本 → 渲染预览 → 报错自动回灌修复。这是 Code2Video 闭环的最小复刻。
- [ ] code2video 支持场景时间轴编辑（拖动关键帧 → 序列化回代码）。

## v0.3 — 复现与基准（预计 2027-Q1）

- [ ] Code2Video 的 MMMC 子集复现笔记：从 Planner 提示词到 Critic 评审的完整拆解。
- [ ] CAD-Coder / BenchCAD 的「执行验证」数据管道设计文档：如何自动判断一段 CadQuery 代码是否产出合法实体。
- [ ] 新模态试水：code→shader（GLSL 片段做 2D 视觉效果）、code→图表动画。
  - [x] 2026-12-31：code2shader demo——GLSL 片段着色器（`u_res` / `u_time`）经 WebGL1 编译为逐像素画面，3 个确定性预设、编译日志行号映射回用户代码、源码指纹回归锁定（[`demos/code2shader`](../demos/code2shader/)，门禁 310 项）。

## v1.0 — agent 流水线参考实现（择机）

- [ ] planner → coder → critic 三智能体的开源参考实现（可在浏览器或本地 LLM 运行），以本仓库的 demo 渲染器作为执行环境。
- [ ] 产物规范：每个 artifact 附带「代码源 + 渲染结果 + 验证记录」三元组，作为 code2anything 的标准交付形态。

## 不做清单

明确不做，避免范围蔓延：

- 不做重渲染器（不引入 Blender / 原生 Vulkan 后端）；浏览器是硬约束。
- 不做通用模型训练；只做闭环、复现与评测工程。
- 不追求 demo 数量；每个 demo 的存在理由是「演示一个论点」，论点被覆盖就停止加码。
