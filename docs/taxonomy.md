# 分类学：如何给一个 code2anything 工作定位

任何一个「代码生成 X」的系统都可以沿四个正交轴定位。本仓库的 demo 与追踪的前沿工作都映射在这四轴上。

## 轴一：输出模态（What）

| 模态 | 不可编辑形态 | 代码形态 | 代码优势 |
| --- | --- | --- | --- |
| 视频 | mp4 / 帧序列 | Manim / Remotion / 时间轴 DSL | 元素级修改、参数化、可重渲染 |
| 3D | 三角网格 | OpenSCAD / CadQuery / bpy | B-Rep、可加工、约束驱动 |
| 矢量图 | PNG / 位图 | SVG | 无限缩放、分层可编辑 |
| 音频 | wav / mp3（波形） | pattern / 乐谱 / DSP 图 | 确定性、可分析、可混音编辑 |
| UI | 截图 / 设计稿 | HTML / React | 可运行、可交互、可测试 |
| Shader | 位图 / 视频帧 | GLSL 片段（f(uv, t) → 像素） | 逐像素可编辑、参数化、GPU 实时重渲染 |

## 轴二：代码表示（How）

1. **宿主通用语言**：Python（Manim、CadQuery）、JavaScript（Remotion、Web Audio）、Haskell（Tidal）。
   - 优点：LLM 语料充足；缺点：自由度大、约束弱。
2. **领域 DSL**：pattern 字符串（Strudel）、SVG 语法、ABC 乐谱。
   - 优点：token 效率高、约束内建；缺点：语料少、模型需要专门训练。
3. **结构化数据 + 解释器**：JSON 场景图 → 渲染器。
   - 优点：最可控、最容易验证；缺点：表达能力受限于解释器。
   - 本仓库的多个 demo 采用这一层（如 code2video 的逐帧函数本质是「时间轴 DSL 的退化形态」，code2music 是 pattern DSL）。

## 轴三：运行时（Where）

| 运行时 | 特点 | 代表 |
| --- | --- | --- |
| 浏览器 | 零安装、单文件分发、易演示 | 本仓库全部 demo、Strudel、Remotion（部分） |
| 本地 Python | 生态成熟、渲染重 | Manim、CadQuery、Blender |
| 云端 GPU | 大模型 + 大渲染 | Code2Video 流水线 |
| 游戏 / DCC 引擎 | 实时、可交互 | Blender bpy、Unity/UE 脚本 |

**本仓库的取舍**：一律选浏览器。理由见 [manifesto.md](manifesto.md) 原则三——零构建是抗腐烂的最强手段。代价是放弃重度渲染能力，接受 Canvas/WebGL 的表现上限。

## 轴四：验证回路（Verify）

从弱到强：

0. **无验证**：一次生成，直接交付。（2024 年之前的常态）
1. **执行验证**：代码能否无错运行。BenchCAD 的 VSR、CAD-Coder 的 VSR。
2. **渲染验证**：渲染结果是否满足几何/布局约束（无遮挡、无越界、对比度达标）。Code2Video 的 Critic 用 VLM 做这一层。
3. **语义验证**：产物是否传达了预期知识/意图。MMMC 的 TeachQuiz——让 VLM 只看视频答题。
4. **人类盲评**：Code2Video 对代理粒度、物理模拟、提示增强三因素做了盲测人类评估。
5. **下游 / 物理验证**：产物进入真实下游流程仍可靠。PhysCAD 让生成的 CadQuery 模型经过体网格与静态有限元分析，用求解器收敛、安全系数与位移限值（Strict Static Pass）判定是否可用——它不严格位于 1–4 的线性阶梯上（更接近与它们正交的一层），但把「程序正确」推进到「物理可用」。

本仓库的 demo 目前处在第 1–2 层之间（编译错误会显示、渲染结果肉眼可查；code23d 的网格质检——水密 / 退化面（忽略并计数）/ 非流形诊断（重复面 vs 真非流形边 + 首个坐标）/ 体积 / 表面积 / 质量估算 / 重心 / 按高度 8 层质量分布与重心高度——已把「几何合法 + 初步物理量 + 局部证据」机器化，Code2Object 的发现「高保真既不保证干净拓扑，也不保证可靠语义编辑」正说明这一层需要独立度量，JunctionAgent 的「IoU / Chamfer 看不见接缝错误、要逐接缝给证据」进一步说明全局分数之外还需要指向盲区的局部证据，CADre 让前沿 LLM 写程序去「量」CAD 几何则说明程序化的局部证据比给模型加一个 3D 模态更划算；code2video 的关键帧帧指令序列哈希把预设渲染的绘图调用流机器化；code2svg 的页面内纯 JS SHA-256 内容指纹与 Node 回归锁定同一值，浏览器与 Node 对同一输入生成逐字节一致的 SVG，三支纯函数笔触（line / ribbon / bead）在同一轨迹上只换落墨、各自哈希锁定，另有页面内可改写的自定义笔触程序（`compileBrush` 语法 / 返回值 / 运行三类可读错误、失败保留上一张图，输出同样进哈希锁）；code2shader 把编译反馈（驱动日志行号映射回用户代码行）与源码指纹回归用于 GLSL 片段着色器），roadmap 中计划补充自动化截图比对（渲染差分）。

## 定位表：本仓库与前沿工作

| 工作 | 模态 | 表示 | 运行时 | 验证回路 |
| --- | --- | --- | --- | --- |
| Code2Video | 视频 | Manim/Python | 云端 Python | 执行 + VLM Critic + TeachQuiz |
| Coda-DaVinci | 视频 | 3D proxy 代码 + 渲染代码 | 云端 | 代理仿真 + 视频评估 |
| Program2Video | 视频 | 视觉程序 DSL | 编译器 + 视频扩散模型 | 控制精度 + VLM 评审 |
| FrontierCutBench | 视频 | 可编辑视频工程（Code2Video / 程序化创作 / 真实剪辑） | 编码与剪辑智能体 + 渲染管线 | 三层评分（L1 程序化 / L2 参考 + 缺陷 / L3 量表） |
| Code2Video-Compass | 视频（T2V / I2V / V2V） | 可执行程序 | MLLM + 代码渲染 | 双层评测：12 项客观指标 + 5 项 MLLM 主观指标 |
| VE-Coder | 视频编辑 | 编码智能体编排：视频生成模型 + 任务程序 + 编辑状态 | 编码智能体（Codex 等）+ Seedance 后端 | 视觉检查 + 交付要求 + 内容保持（含时间线平移片段） |
| Nano Code2Video（Nanolize） | 视频（Blender 代码 → 成片） | Blender / Python / GLSL / Three.js / C++ 程序 + 镜头表 | 单智能体 skill + Slurm 多智能体 harness | 镜头合同 + 盲审预览 + 校验和绑定 + 运动 / 数据检查；nanolize 用冻结行为检查验证重写 |
| FrontierAnimation | 动画（2D/3D） | 多渲染栈的可执行动画工程 | 编码智能体（代码 → 渲染 → 检查循环） | 前置条件门控量表 + 锚定视觉质量分级（1,437 条二元标准） |
| Code as Memory | 视频 / 场景记忆 | 紧凑场景代码（隐式世界记忆）+ 冻结视频模型 | 编码智能体 + 代理渲染 + 视频扩散 | 代理视频约束生成 + 长程重访自一致性（PSNR / SSIM） |
| World2Code | 视频 / 世界模型 | 视频扩散（粗粒度事件代理）+ 逆代码世界模型（可执行世界：物理属性 / 交互规则 / 智能体策略） | 编码智能体 + 视频扩散 + 物理验证 | 几何重建 + 语义推理 + 基于物理的验证；交互式 3D 世界（定性） |
| ProxyAnything | 视频 / 世界模型（代理合成） | Video-to-Proxy 模型 + 代码渲染代理（含 Three.js） | 冻结视频生成器 + 渲染器 | Core150 相对深度误差 −45.3%；50 个未见 Three.js 场景零样本：相机方向 99.2% / 语义编辑 87.8% |
| Code2World2Action（Coding-WAM） | 机器人动作（经世界模型） | 场景物理孪生 + 任务程序 + twin video | 编码智能体 + WAM | 孪生内代码试错与物理验证；RoboTwin 2.0 7 个未见过任务 61.6%（人类视频 54.6%）；真机 24/30 |
| PixelWorld | 视频（像素编程） | 纯 Python 程序：计算动力学并直接输出 RGB 帧 | LLM 写代码并执行（无物理引擎 / 3D 渲染器 / 扩散模型） | 9 个基准主指标超扩散与混合基线；成本低于商业视频 API；物理一致性 |
| Video-as-Code（VaC） | 视频（视频 → 代码压缩） | 编码智能体写的 3D 场景程序 + 连续场景参数 + 神经纹理 / 共享神经着色器 | 编码智能体 + 可微渲染器（两级优化） | UVG / HEVC-B 0.010–0.015 bpp 下 LPIPS / DISTS / FID 最低，PSNR +3.48–4.14 dB |
| CodeWorld-Bench | 视频（code-to-video 流水线） | 可编辑参考程序 + 统一引导（guide）渲染 | 编码智能体 + 视频生成器 | 任务满足度 + 引导保真度；无贴图自建引导 +25.17 分（参考引导增益的 2/3）；单事件编辑对照 31/40 vs 0/40 |
| UniPR | 全模态（文 / 图 / 视频 / 音频 / 3D / 文档） | 统一程序化表示 P=(D,G,I)：声明层（事实 / 实体 / 关系 / 共享时钟定时事件）+ 实现层（场景 / 音频 / 版式代码） | 单个预训练多模态模型（免训练：反编译 / 编译 / 跨轮修订） | 跨模态 / 跨轮 / 跨时间一致性（多米诺计数误差 0% vs 37–66%；UniM-90 相对 SQCS 80.7；RealUnify Direct 83.9 / Stepwise 84.6） |
| Beating Neural Nets with Code（Heuristic Learning） | 图像 / 控制 / 棋类（代码即策略） | 纯 Python / C++ 程序（无神经网络、无梯度下降） | 编码智能体（GPT-6.2/6.3 Astra max）改写代码 + 本地评测 | 标准集实测：ImageNet-1K 66.0% top-1（超 AlexNet）/ Atari 104 + MuJoCo 11 / 围棋对 Pachi 500 75% / CIFAR-100 72.07%（超 ResNet-20）；四项视觉任务 CNN 仍胜 |
| CAD-Coder | CAD | CadQuery | 本地 Python | 执行（VSR） |
| BenchCAD | CAD | CadQuery | 本地 Python | 执行验证的数据集本身 |
| PhysCAD | CAD | CadQuery + 体网格 + 静态有限元 | 本地管线（执行 → 网格 → FEA） | 执行 + 几何一致 + Strict Static Pass；FEA 结果转 DPO 偏好 |
| Code2Object | 3D（程序化建模） | 可执行 3D 代码（艺术家级程序化建模）+ 几何优化 / 多边形引导修复 | 前沿 MLLM + agentic harness（可选 skill memory） | 三级评测：17 项质量 + 3 项效率指标（几何保真 / 网格质量 / 执行级代码质量） |
| CADre | CAD（逆向工程） | CAD 程序 + 程序化几何检查（读 / 估尺寸 / 渲染） | 多智能体（前沿 LLM + Python 环境 + 渲染器） | 不训练 3D 编码器；最难的形状上比 SOTA 最高 +39 IoU 点 |
| Claude 3D Builds（Beta） | CAD / 3D 打印 | 可编辑 3D 模型 Artifact（对话内生成） | Claude 聊天产品（Opus 5.6 / Sonnet 5.6） | 爆炸图 + 基础物理 / 应力估算（近似）+ STL / 3MF / STEP 导出；BenchCAD 2.1 厂商自报 91.4% |
| Code Any Shape | 3D / CAD（图 → 几何程序） | GeoFunc（86 词 / 11 族，规范化纯函数语言）+ Blender 执行 | 4B VLM 单次前向 + SFT + 分层执行 grounded RL | 执行 + Chamfer < 0.02 判解决；CAS-Bench 80.7% vs 47.5%；3.2 s / 形状、成本约 1/200 |
| Geo2FEA | CAD / 网格（FEA 前处理） | 几何修复 / 去特征 / 网格生成操作 | 通用 LLM 智能体 + 确定性工具 | 确定性验证门 + 审计记录 + 无反转单元网格 |
| JunctionAgent（Where Ribs Meet Walls） | CAD（扫描 → 可编辑程序） | CadQuery 程序 + 逐接缝证据 | 编码智能体 + 免训练接缝对比工具 | 逐接缝判定（可裁决 / 数据不足）+ TWJ 基准（接缝错误 615 → 217，-65%） |
| CADFlow | CAD（专业工作流） | 原生 CAD 环境中的多步操作（图纸 / 规格书 / 现有工程） | 多模态智能体（12 个前沿模型） | 显式约束的程序化检查 + 独立智能体检查（功能 / 工程 / 视觉质量） |
| 3AGameFactory-VFX | 3D 特效（VFX） | 封闭词表 effect tree（特效树） | 微调开源 LLM / 编码智能体 + 确定性执行器（UE Niagara / Unity / Godot） | 语法约束 + 100% 编译渲染 + VFX-Bench（只看渲染视频对照 per-prompt checklist） |
| 3DGameAgentBench | 3D 游戏（多轮需求变更） | 浏览器可执行 3D 游戏 | 编码智能体 | 按请求历史跨构建重放测试（末轮 + 仍生效的历史需求） |
| BlenderWorks | 3D（Blender 工程：Build / Animate / Revise） | Blender 可执行工程（建模 / 程序化动画 / 诊断修复） | 多模态编码智能体 | Bind-then-Probe：505 项可执行检查（3D 几何 / 运动学 / 基线保持 / 正交形态）；最强模型完整解决 49.3% |
| Qwen-SVG | 图+动+声 | SVG + CSS + JS | 浏览器 | 渲染（视觉比对） |
| CEVR | 图像/场景 | 场景构建 + 渲染代码 | 编码智能体 + Blender/Canvas harness | 渲染反馈 + VLM 评审 + 分布指标 |
| VS-Code Bench | 图像/视频/像素任务 | 可执行视觉程序（SVG/Pillow/Blender） | 编码智能体 + 视觉生成模型同框评测 | 任务源派生指标 + 对比专用模型 |
| LedgerSVG | SVG（含编辑） | SVG 代码 + 需求账本 | 多模态模型 + 蒸馏 4B 裁判 | 账本式全量目标保持（当前目标 + 历史已达标项） |
| F³SVG | SVG | SVG 代码 + 检索记忆（Panoramic / Spotlight） | 冻结自回归解码器 + 记忆模块 | 渲染（MMSVGBench 质量指标） |
| 结构视觉程序综合综述（TVCG） | SVG/矢量图 | 结构化视觉程序 | 综述：生成/重建/编辑/动画 | 指标能力盘点 + 最低报告标准 |
| FudeScript | 矢量图（绘图语言） | 程序化画笔（brush = 短程序，path → marks）+ 图即程序 | 封闭 JS 语法解释器（浏览器 / npm 库） | 重画逐像素一致（原环境 23/23、浏览器 22/23）；程序体积比 PNG 小 19–243× |
| DreamDraw v40 | 矢量图（文生 SVG） | 无序 path token 集合（rectified flow，420M Transformer） | 开放权重 + 推理代码（GitHub / HuggingFace） | MMSVG-Bench 清晰率 32% vs OmniSVG-8B 15%；12 人盲测 86–89% 偏好（图标 54% 无偏好） |
| ShaderArt | Shader（图像 → GLSL） | GLSL 片段 + ShadeSet（18 万 shader 与渲染对） | Qwen2.5-VL-7B + LoRA + GRPO（render-and-compare CLIP 奖励） | 渲染反馈进训练；CLIP 距离 −61.1%、逐像素 L1 −30.7% vs GPT-5.5 |
| MatDuet | Shader / 程序化材质 | 可执行 Blender 程序化材质（结构与参数均可编辑） | 编码智能体 + 可微渲染器 + 微调视频生成器（虚拟测角反射仪） | 离散程序修订与连续参数拟合交替；LPIPS −9.3–26.1% vs 各数据集最强基线 |
| OpenUI | UI / 交互消息 | OpenUI Lang（组件库 + 类型契约） | 多前端运行时 + 聊天平台 | 组件白名单约束 + 流式渲染 |
| OpenAI Intelligent UI | UI | 类 MDX：Markdown + JSX 原语 + JS | 服务端编译器 + 客户端沙箱 + 原生渲染器 | 沙箱隔离 + 流式可交互 |
| OGen | UI | 设计系统本体（知识图谱）+ 组件注册表 + 受约束规格 | 端侧小模型 + 渲染运行时 | 本体确定性骨架 + 注册表校验 + 显式回退 |
| OmniSyntax | 图/视频/音频/3D/机器人 | 可执行程序（多模态统一） | 编码智能体 + 运行时 | 只运行程序的重建验证 |
| StarVector | SVG | SVG | 本地推理 | 图像相似度指标 |
| Strudel | 音乐 | pattern DSL | 浏览器 | 听觉（人类） |
| YuE2 | 音乐（符号 + 音频） | ABC 乐谱（旋律 + 和声，符号规划）+ 语义 token + 声学 latent | AR-NAR MoT + 48 kHz 解码器 | 专家盲听偏好 + WildSongBench / MARBLE / 转谱基准；乐谱可编辑可校验 |
| ARRANGE | 音乐+人声 | Score Canvas（音符/音节/发音）+ 确定性脚本 | 本地脚本 + 开源音频模型 | 局部编辑精确变更正确率 |
| PMA | 音乐（器乐制作） | 符号工程表示 + 24 个 MCP 音乐制作工具调用 | 通用 LLM 智能体 + 确定性渲染器 | 交付混音音轨 + 可编辑工程；20 条 brief 四项指标均分第二；结构检查 14/23 |
| SpeechScript | 语音（TTS） | 可读声学控制程序（时长 / 音高 / 源电平 / 共振峰）+ 可微源-滤波渲染器 | 0.8B 纯文本 LM + ~1M 参数渲染器 | 改控制量即重渲染不重跑 LM；LJSpeech WER 1.34% |
| GroovaMusic | 音乐（多模态 → 歌） | ABC 乐谱（生成 / 核验 / 纠正，ABC-based CoT）+ 连续音乐表示 | Composer（推理 harness）+ Producer（自回归文生音乐） | ABC 乐谱核验纠错 + 客观指标 + 内部专家主观评分（摘要未给榜单数字） |
| Coding2Anything（综述） | 七域（SE/Web/文档/音视频/CAD/具身/科研） | 可执行程序 / DSL / 声明式规格 | 领域工具 + 智能体执行环境 | 执行验证 + 编辑一致性 + 复用迁移 |
| Visual Coding（综述） | 六类视觉产物（Web / 科学可视化 / 图形 / CAD 与 3D / 动画与游戏 / 文档设计） | 可执行视觉程序 / 声明式规格 / 原生对象模型 | 学习策略 + 可执行表示 + 运行时 harness | 综述：validation gates / recovery / verification 等 harness 机制比较（105 篇工作） |
| **code2video（本仓库）** | 视频 | 逐帧函数（时间轴 DSL） | 浏览器 | 确定性渲染 + 关键帧帧指令序列 sha256 回归（记录式假 ctx）+ 肉眼核对 |
| **code23d（本仓库）** | CAD | 参数化 JS + Three.js | 浏览器 | 重建无错 + 确定性物理质检（水密 / 退化面忽略并计数 / 非流形诊断（重复面 vs 真非流形边 + 首个坐标）/ 体积 / 表面积 / 重心 / PLA 质量估算 / 按高度 8 层质量分布 + 重心高度）+ STL 导出；默认花瓶（中空闭合旋转体）与齿轮都是水密实体 |
| **code2music（本仓库）** | 音频 | 16 步 pattern DSL + 工程 JSON | 浏览器 | 离线确定性渲染（采样一致）+ JSON 往返 |
| **code2svg（本仓库）** | 矢量图 | 种子化流场直接生成 SVG + 三支纯函数笔触（line / ribbon / bead：marks(pts, w, op, color) → SVG 元素）+ 页面内可改写的自定义笔触程序（compileBrush）+ 纯 JS sha256 指纹 | 浏览器 | SVG 结构断言 + 内置三笔触与自定义笔触内容哈希锁定（Node 与浏览器逐字节一致）+ 同轨迹换笔触不变量 |
| **code2ui（本仓库）** | UI | 声明式 UI DSL + 令牌覆盖 + 组件库提示词 | 浏览器 | 编译期校验 + 零脚本 HTML 哈希回归 |
| **code2shader（本仓库）** | Shader | GLSL 片段（u_res / u_time）+ 统一头部 | 浏览器 WebGL1（固定 640×640 画布） | 编译状态 + 驱动日志行号映射回用户代码 + 源码指纹 sha256 回归锁定 |

## 使用方式

评估一个新工作（论文或产品）时，按四轴填表。若在「表示」轴上停留在不可编辑形态，或在「验证」轴上停在 0 层，则不应进入本仓库 demo 队列——无论它的演示视频多好看。这条规则直接来自 [manifesto.md](manifesto.md) 的四问过滤器。
