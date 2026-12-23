# 前沿全景：code → X（2026-12 快照）

> 本文是持续更新的知识地图。每条目记录：代表工作、代码表示、运行时、验证回路、以及对「code as IR」论点的意义。
> 更新规则：新增条目必须附可核查来源；被推翻的判断保留并标注，不静默删除。

## 0. 统一视角：Coding2Anything 综述

- **Coding2Anything: Code as an Interface for Generation**（[arXiv 2612.11844](https://arxiv.org/abs/2612.11844)，v1 2026-12-06 / v2 2026-12-10，Ke Wang 等 25 位作者）：把「编码智能体把代码生成扩展到软件开发之外」统一为一个生产范式——**代码是生成与控制的接口**：生成的代码规定领域工具执行哪些操作、以什么顺序、在什么条件下执行。综述覆盖七个领域：软件工程、Web 应用与软件操作、文档/设计/数据表达、音频与视频、CAD 与 3D 设计、游戏/具身/仿真、科研工作流与形式化推理；图 1 时间线收录 2021–2026 年 92 个条目（39 个系统/方法 + 53 个基准），另有 129 条基准登记册。全文围绕三个论断组织：① 代码能扩大智能体可完成的任务集合；② 可编辑程序能改善跨修订的表现（改动只影响相关依赖，仍有效的需求被保留）；③ 编码的收益取决于任务与执行系统（需在模型、工具、预算可控下比较接口差异）。评测目标拆成程序正确性、产物质量、交互成功、**编辑一致性**与长程完成五类，并明确区分「执行成功」与「任务完成」。
  - 意义：本仓库「code 是通用中间产物」论点第一次被写成覆盖七域的系统综述与基准地图，且其核心问题——「用户改了参数之后，程序能否在保留既有约束的前提下修订结果」——正是本仓库 demo 的回归准则（改 `transpose`、改 `token`、改网格参数，其余输出不漂移）。七域也提示了本仓库尚未覆盖的模态：文档/数据、游戏/具身、科研工作流。

## 1. code → 视频

代码生成视频有两条独立的历史脉络，最近在智能体框架处汇合：

**工具脉络**（人工写代码）：

- **Manim**（3Blue1Brown）：Python 数学动画引擎，社区最大的程序化教学视频生态。Code2Video 选择它作为渲染后端正是因为其生态成熟。
- **Remotion**：用 React 组件描述视频，把 Web 前端生态直接变成视频渲染管线。

**智能体脉络**（模型写代码）：

- **Code2Video**（NUS Show Lab，arXiv [2510.01174](https://arxiv.org/abs/2510.01174)，2025-10，[项目页](https://showlab.github.io/Code2Video/)）：
  三智能体流水线——Planner 把课程组织成叙事，Coder 生成 Manim 代码（带作用域级自动修复），Critic 用 VLM + 视觉锚点提示精修画面布局。同时发布 **MMMC** 基准（多学科教育视频数据集）和 **TeachQuiz** 指标（在知识「遗忘」后让 VLM 看生成视频答题，衡量视频是否真的传达了知识）。相对直接代码生成提升约 40%。
- **Coda-DaVinci**（arXiv [2611.26595](https://arxiv.org/abs/2611.26595)，2026-11-21）：
  把 Code2Video 推到「代理引导」形态——智能体先编写 3D proxy 代码（可渲染的几何代理）来显式控制结构与动态，再引导最终视频生成；任务自适应地在「代理引导」与「代码直渲」之间选择。
- **Video-Coder**（arXiv [2611.09894](https://arxiv.org/abs/2611.09894)，2026-11-06）：
  第一个用强化学习训练「写代码 → 执行 → 看渲染」视频生成智能体的工作，配套 Video-Coder-SFT-6k / RL-2k 数据集。
- **Program2Video**（[arXiv 2612.13678](https://arxiv.org/abs/2612.13678)，2026-12-08；[项目页](https://program2video.github.io/)）：
  用自研 DSL 写紧凑的**视觉程序**控制视频生成。编译器从程序计算运动并栅格化为可预览、可编辑的控制视频，再交给视频扩散模型；身份、位置、运动、时序、堆叠顺序、镜头运动等异构控制被编译进同一套共享词汇。训练数据来自确定性执行的运动图形模板（可精确得到每个实体的几何与时序），用 LoRA 微调预训练视频 DiT。只用运动图形训练即可迁移到真实视频与编辑；在 Physics-IQ Verified 上把基座 Wan 2.2 提升 +12 分；代码与基准待录用后发布。
- **FrontierCutBench**（[arXiv 2612.29424](https://arxiv.org/abs/2612.29424)，2026-12-17；[项目页](https://lab.einsia.ai/frontiercutbench)）：端到端视频制作智能体基准——225 个真实任务、9 个类别，覆盖真实素材的后期剪辑与前沿 Code2Video / 程序化创作，要求交付可编辑工程。任务按真值可判定性分三层：L1 确定性任务按精确目标程序化评分，L2 参考引导任务（参考检查 + 独立缺陷扣分），L3 开放任务用证据锚定的评分量表对齐人工判断。评测 13 个智能体，无一综合达到 60/100；Manus 2.0 总分第一，GPT-6.3-astra 与 Gemini 4 Neon 紧随，分别擅长创意叙事剪辑、精确修复与 Code2Video 合成、跨层均衡执行。对绝大多数被测智能体，**程序化视频创作稳定优于真实素材后期与长程剪辑**，细粒度时空精度与持续叙事控制是主要瓶颈。
- **GPT-6.3 Astra 的代码驱动视频/3D**（[澎湃报道转载](https://m.toutiao.com/article/7719533448309817896/)、[实测](https://ai-bot.cn/gpt-6-3-astra-review/)、[圆明园案例报道](https://m.163.com/dy/article/LE7GK37F053469LG.html)，2026-12-11 发布，12-15 前后出圈）：据多家媒体报道，这一代通用模型不直接输出像素，而是写代码调用 Blender / Three.js 渲染——游戏制作人冯骥的短片《差一点》由 GPT-6.3 Ultra 档位用时 53 分钟写代码操控 Blender 完成建模、打光、渲染与配乐合成；另有创作者用 24 小时、约 30 亿 Token 以代码搭景复原圆明园（属媒体转述与个人实测，OpenAI 官方发布页未在本次检索中核实）。
- **Seed 2.2 Preview**（[IT时代网转载](https://view.inews.qq.com/k/20261214A0FDN600)、[ITBEAR](https://m.itbear.com.cn/html/2026-12/1627453.html)，2026-12-14）：字节豆包工作上线预览版模型，新增音频输入；官方称面向专业工作的智能体能力中，游戏开发、Code to Video 与 3D 建模进步显著（参数与跑分尚未公布）。

**对论点的意义**：视频是「不可编辑像素」的极端案例。Code2Video 用一个 4 问过滤器全部通过的方式赢下它——代码源可编辑、渲染反馈可修复、Manim 渲染确定性、token 粒度对应元素级修改。**教学视频是这个范式的最佳试验田，因为「结构化知识」天然适合代码。**

## 2. code → 3D / CAD

- **OpenSCAD / CadQuery / build123d**：程序化 CAD 的三个事实标准。产物是 B-Rep（边界表示），可直接导出 STEP 进入 CAM / CNC 流程。
- **CAD-Coder**（arXiv [2505.08686](https://arxiv.org/abs/2505.08686)）：文本引导的 CAD 代码生成；其开源 VLM 变体做「渲染图 → CadQuery 代码」，并发布了 GenCAD-Code 数据集。核心指标之一是 **VSR**（代码有效生成率）——生成的脚本能否无错运行。
- **BenchCAD**（arXiv [2605.10865](https://arxiv.org/abs/2605.10865)，2026-05）：17,900 个**执行验证过**的 CadQuery 程序、106 个工业零件族（锥齿轮、压缩弹簧、麻花钻……）的统一基准。结论很清醒：前沿模型大多只能恢复粗略外形，难以生成忠实的参数化程序——常见失败是用「简单草图拉伸」替代扫描、放样、扭转拉伸等必要操作。
- **Blender Python + BlenderMCP**：智能体通过 MCP 直接操控 Blender，场景即代码（bpy 脚本）。视频方向的 3D proxy 路线（Coda-DaVinci）与此同源。
- **InCoder-32B**（2026-08）：面向工业代码（Verilog / CUDA / 固件 / CadQuery）的代码基础模型，在 CAD-Coder 与 KernelBench 上领先开源同行。
- **DraftForge**（[arXiv 2612.23643](https://arxiv.org/abs/2612.23643)，2026-12-15；数据集 [HuggingFace](https://huggingface.co/datasets/dattasid/draftforge-cad-engineering-drawings)）：二维带尺寸工程图 → 可执行 CadQuery 代码的合成数据集——24,457 张多视图图纸（22,171 干净版 + 2,186 重绘「脏」版 + 100 附加图纸），覆盖 18,476 个零件、20 个机械零件族。关键设计：每个脚本都是**照着图纸写**的，脚本里的每个数值都是图纸上印出的数字或其表达式；同一零件可用多种正确标注方式，脚本随之不同，迫使模型真正读图而非背标注模板。
- **DraftCAD-Bench**（[arXiv 2612.18046](https://arxiv.org/abs/2612.18046)，2026-12-11）：面向「多视图带尺寸工程图 → 参数化 CAD 程序」的基准——从 114,049 个授权工业源文件中筛出 9,512 组已验证三元组（图纸、专家编写的 [build123d](https://github.com/gumyr/build123d) 程序、参考 STEP 实体），所有参考程序均可执行。一个用例算「解出」须同时通过：程序能运行、导出合法几何、与参考实体的体积 IoU 超阈值；另设执行前的数值一致度 DimF1 与构造结构评分。执行仍是主要瓶颈：在通过代码级检查的 647 个首试 build123d 输出中，243 个（37.6%）无法执行；最多三次尝试下，18.0% 的图纸击败全部 10 个被测系统。
- **3D Coding 综述**（[arXiv 2612.17181](https://arxiv.org/abs/2612.17181)，v1 2026-12-10 / v2 2026-12-14，115 页；[项目页](https://halley-lab.github.io/3d-coding)）：把「3D 编码」统一表述为用可执行程序表示空间与动态内容——分类覆盖草图、参数化 CAD、程序化几何、着色器、关节物理、交互场景、动画脚本与世界状态转移；梳理代码预训练、SFT、执行引导 RL、可微/符号搜索到多轮编码智能体与 Code World Model 的方法谱系；编目 50 个语料/数据集与 71 个基准，指出让分数难以比较的四个混杂因素（执行过滤、额外目标线索、共享程序模板、几何归一化），并提出「编辑后程序是否保持设计意图」的反事实协议。
- **SenseNova 6.9 Flash**（[官方发布（转载）](https://m.sohu.com/a/1116246267_115865)、[ITBEAR](https://m.itbear.com.cn/html/2026-12/1631742.html)、[新浪科技（转载）](https://emcreative.eastmoney.com/app_fortune/article/index.html?artCode=20261215174401641117300)，2026-12-15/16）：商汤日日新模型，采用理解与生成统一架构；与 Blender 协同按描述构建三维场景，交付的是**可二次编辑的三维工程**而非静态画面，同时支持通过代码生成视频（Code2Video）；演示包括从空地逐层搭建建筑场景、以及户型平面图 → 可多视角查看的三维室内空间。

**关键洞察（来自工业实践）**：扩散模型生成的三角网格在工程软件里「只能当摆设」——现有 CAD/CAM 生态完全建立在 B-Rep + NURBS 之上。**LLM 被训练成「写代码」比被训练成「生成几何」容易得多**，且代码出错可以逐步 debug，网格出错只能整体重来。这解释了为什么工程界的选择几乎无条件地是「生成代码」。参考：[Text-to-CAD 实测链路（CSDN, 2026-10）](https://blog.csdn.net/weixin_33158887/article/details/165037866)。

## 3. code → 矢量图（SVG）

这是 2026 年 12 月最热的战场，也是「code as unified IR」最强的证据：

- **StarVector**（2024，`starvector/starvector-8b-im2svg`，HuggingFace）：图像 → SVG 的开源视觉语言模型。
- **Gemini 系列 / 通用 LLM 直写 SVG**：2025 年的「鹈鹕骑自行车」现象说明 LLM 已经具备对矢量结构的空间理解，产出是分层、可编辑的路径而非位图。
- **ERNIE Unlimited SVG**（百度文心，2026-12-01，MIT）：基于 DeepSeek-OCR 的专用矢量模型，约 3B 参数 / MoE 每 token 激活约 0.5B；把 2048×2048 画布压成 1024 个视觉 token，可吐出 1 万+ token 的复杂 SVG。报道：[IT之家](https://stock.10jqka.com.cn/hks//20261201/c682405745.shtml)、[站长之家](https://m.chinaz.com/ainews/32638.shtml)。
- **Qwen-SVG**（2026-12-11，[github.com/QwenLM/Qwen-SVG](https://github.com/QwenLM/Qwen-SVG)）：**以代码作为统一多模态表示**——输入参考图 + 文本指令，输出同时包含图像（矢量路径、贝塞尔曲线、渐变）、动画（CSS 关键帧）和音频（量化余弦系数 + JS 重建波形）的 SVG 代码。报道：[新浪科技转载](http://cj.sina.cn/articles/2194035935/m82c654df03301ivgz)。
- **OmniSyntax**（[arXiv 2612.15424](https://arxiv.org/abs/2612.15424)，2026-12-09；[项目页](https://banyuanhao.github.io/OmniSyntax-Page/)）：免训练框架，把图像、视频、音频、3D 扫描与机器人场景统一表示成**可执行程序**。reconstructor 编码智能体编写并修订程序来重建输入，验证方式是**不给原素材、只运行程序**；solver 推理智能体可同时阅读多模态程序来回答问题或控制机器人。配套 OmniRead 覆盖 5 类多模态任务：不能接收音频输入的 GPT-6-Astra 在视频-音频问答子任务上达 62%，接近原生多模态模型 Gemini 4 Argon 的 64%；在 image-table、image-3D、image-robot-state 融合上分别比原始上下文高 3.0 / 4.0 / 16.7 分。
- **Image to Code to Image（CEVR）**（[arXiv 2612.27210](https://arxiv.org/abs/2612.27210)，2026-12-16；[代码](https://github.com/Jiacheng8/CEVR)）：提出「代码即可执行视觉表示」（code as an executable visual representation）——编码智能体根据真实照片的文字描述，用结构化场景构建 + 物理渲染 + 迭代修订（每轮看渲染、最多 6 轮）生成图像，不使用任何生成式图像模型或外部图片素材。论文认为代码生成图像与照片写实之间的差距很大程度是 **harness 差距**，提出含「物理世界 / 摄影相机 / 批判之眼」三要素的摄影 agentic harness（场景套件 + 相机曝光式后期 + 独立 VLM judge 只给代码级修改建议）；在 4 个前沿编码智能体 × 10 个 ImageNet-1K 场景类（12,790 张真实照片）上，相比 Canvas2D harness，KD-DINOv2 降低 41–61%、CMMD 降低 4–17%，但写实差距仍然存在。
- **VS-Code Bench**（[arXiv 2612.34255](https://arxiv.org/abs/2612.34255)，2026-12-21；[代码](https://github.com/Zed-deZ/VS-Code-Bench)、[数据集](https://huggingface.co/datasets/galaxyKr/VS-Code-Bench)）：把编码智能体当作通用视觉解题者评测。1,373 个实例——523 个图像生成 / 编辑、500 个视频生成 / 编辑、350 个覆盖七项像素级视觉任务的样例；用源自任务的评测标准把多模态编码智能体与开源视觉生成模型、专用视觉模型放进同一框架比较。结论两面：编码智能体在结构化任务上表现出色、还能跨主体迁移风格，GPT-6.3 Astra + Codex 在七项像素级任务中五项胜过专用模型（去噪领先依赖一次精确重建）；视觉生成模型仍在部分外观与运动指标上领先，精度与写实之间仍有差距。
- **LedgerSVG**（[arXiv 2612.18432](https://arxiv.org/abs/2612.18432)，2026-12-11）：面向「广覆盖 SVG 生成与有状态编辑」的需求账本评测——168 个源设计、6 个家族、600 个测试任务、2,840 条原子目标，覆盖含自输出连续编辑在内的五个任务格。评分要求提交满足全部当前目标且此前已满足的每条要求仍成立；教师裁判蒸馏成 4B 学生用于低成本评测。20 个方法中，最强前沿模型也大量失败，≤31B 开源模型明显落后，连续编辑轨迹极少每步通过，自我修订常破坏已验收草稿；该学生模型作 RL 奖励在 Qwen3.8-27B 上获小幅提升。代码 / 数据 / 学生裁判待录用后发布。
- **结构视觉程序综合综述**（[arXiv 2612.27804](https://arxiv.org/abs/2612.27804)，2026-12-17，TVCG 录用）：把 SVG 等矢量格式的生成视为结构化视觉程序综合，沿任务、生成机制、反馈回路、应用领域四轴综述生成、重建、编辑与动画的方法族、数据集与基准；讨论现有指标能检测与不能检测的内容，并把反复失败模式整理成最低报告标准；开放问题：长上下文 SVG 建模、科学图表生成、可编辑性评测与动画。

**对论点的意义**：Qwen-SVG 是迄今最直接的证据——**一个文件、一种语言（SVG/HTML 生态）即可承载图、动、声三种模态**。当「视频」可以被降维成「可动画的矢量 + 脚本化音频」，code 的表示统一性就不再是哲学比喻，而是工程事实。

## 4. code → 音乐 / 音频

- **Strudel**（[strudel.cc](https://strudel.cc)）：浏览器内 live coding，TidalCycles 的 JS 移植。pattern 即音乐：`s("bd*4, ~ sd, hh*8")`。
- **TidalCycles**（Haskell）、**Sonic Pi**（Ruby DSL）：live coding 社区的两个经典方言。
- **ABC notation / MIDI 生成**：LLM 直写乐谱文本的轻量路线。
- **ACE Music v1 Flash**（[GitHub](https://github.com/ACE-Music/ACE-Music-V1-Flash)，2026-12 开源；[项目页](https://acemusic.ai/zh/acemusic-v1-flash/)）：可本地推理的开源音乐生成模型（基于 Qwen3.5 2B 改造的 looped transformer，单张消费级显卡实时流式生成整首歌，最长 10 分钟、48 kHz 立体声、30 种语言）。关键设计之一是 **Symbolic Chain-of-Thought**：先写出「规划 + ABC 记谱法乐谱」（旋律、和声、曲式），再照着谱子生成音频；乐谱是纯文本，用户或任何 LLM 都可以改谱（换调、移八度、保留旋律换风格），再交给模型生成。代码 Apache-2.0，权重另走社区许可。
- **AudioGram**（[arXiv 2612.22854](https://arxiv.org/abs/2612.22854)，2026-12-14）：检验纯文本 LLM 能否「读写声音」的基准——618 个用例、12 项任务，覆盖语音、通用音频与音乐；在统一文本界面下，模型读频谱图并**写可执行程序合成声音**，推理时不额外训练、也不调用专用音频模型。对 23 个前沿模型的评测显示 GPT-6.3 Astra 在生成与理解两项均领先；存在领域不对称：多数模型语音合成好于语音转写，音乐则相反；专用渲染器提升音质但可能损害内容保真；高分辨率频谱图反而不如数值频谱图。评测由人工核验标注、专用音频评估器与评分量表组成，分别衡量感知质量与指令遵循。
- **ARRANGE**（[arXiv 2611.29283](https://arxiv.org/abs/2611.29283)，v1 2026-11-22 / v3 2026-12-12；[代码](https://github.com/henryinharvard/arrange)、[项目页](https://henryinharvard.github.io/arrange/)）：把「给已有钢琴录音加一条人声」组织成一系列 agent skills + 可读中间产物 + 作曲者确认点：Score Canvas 让音符、音节、发音决策成为可检查可编辑的对象；LLM 把自然语言、键盘弹奏与人声参考翻译成**局部编辑（typed edits）**，由确定性脚本校验并应用后再交给开源音频模型渲染。在 16 个修订请求 × 3 次采样 × 5 个 LLM 的基准中，局部编辑的精确变更正确率为 0.83–0.98，而未按 ARRANGE 指令的整体重写仅 0.33–0.69。作者定位为「用可检查的中间表示保留音乐决策」的交互架构，而非新的歌声模型。
- 本仓库的 **code2music**：16 步 pattern DSL → Web Audio `OfflineAudioContext` 确定性合成 → WAV，并可导出同一 pattern 的 **ABC 乐谱**，DSL 级 `transpose` 参数（-12..12 半音）同步作用于音频基频与 ABC 调号/音名拼写；工程可导出/导入为 JSON（`bpm` / `bars` / `transpose` / `voices`）并校验往返。选择离线渲染而非实时调度的原因是 **确定性**——同样的 pattern 永远得到同样的采样点，可直接哈希比对；「音频（验证产物）」与「可编辑乐谱文本（可改源）」并存。

## 5. code → UI

- **Generative UI / Artifacts**（v0.dev、Claude Artifacts 等）：模型输出的是可运行的 React/HTML 组件代码，而非设计稿截图。
- **Rethinking the UI of GenUI: A Tale of Two Designs**（arXiv [2606.13843](https://arxiv.org/abs/2606.13843)，v3 2026-11-04）：对 24 位产品与 UX 从业者的对照研究发现——结构化输入暴露了关键维度但抬高门槛；广度优先流程能呈现更多可能，但多屏 UX 预览仍然困难；低保真虽有价值，参与者仍认为高保真更适合其设计阶段与沟通。核心是把「GenUI 如何被指定、如何遍历备选、如何理解保真度」讲成与模型无关的设计层问题。
- 设计系统正在向「design tokens as code」演进：颜色、间距、字号都是可被程序读取和生成的变量。
- **OpenUI**（[github.com/thesysdev/openui](https://github.com/thesysdev/openui)，MIT；2026-12 初登上 GitHub 趋势榜，[12-08 日榜报道](https://segmentfault.com/a/1190000048450084)）：Thesys 开源的「生成式 UI 开放标准」，核心是 **OpenUI Lang**——一门面向流式输出的紧凑组件语言：开发者用组件库（Zod 定义类型契约）自动生成系统提示词 → 模型流式输出 OpenUI Lang → 渲染器逐 token 解析并渲染成受组件库约束的实时界面。官方基准（`tiktoken` + GPT-5 编码器，七个 UI 场景自报数据）显示总 token 4800，对比 Vercel JSON-Render 的 10180（-52.8%）与 Thesys C1 JSON 的 9948（-51.7%），单场景最高为 contact-form 的 -67.1%。第一方运行时覆盖 React / Vue / Svelte / Angular / SwiftUI / Jetpack Compose，`@openuidev/channels` 可把同一输出编译为 Slack / Teams / Discord / Telegram / WhatsApp 的原生交互消息。
  - 意义：把「生成 UI」从零散 JSON 约定推进到**有类型契约的紧凑语言 + 流式编译器**；「限定可用组件」本身就是安全与验证边界（模型写不出组件库之外的界面），与 code2ui 编译期拒绝未知组件的思路同源。注意 token 节省数字为项目自报基准。
- **OpenAI Intelligent UI**（[How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/)，2026-12-18，Andrew Chen / Ethan Kay）：ChatGPT 新的回答系统让模型为每个回答生成专属界面。响应格式类似 MDX：Markdown 打底、JSX 语法拼装低层原语组件（如 `box` / `text`，替代 `div` / `span`）、JavaScript 写交互（沿用 React 风格的 state / binding / callback）；响应栈新增三层——服务端编译器随 token 到达把回复编译成 JS 程序（并预闭合未写完的标签）、客户端运行时执行程序与管理状态、平台原生渲染器绘制界面，模型代码在隔离沙箱中执行；需要 3D 库或 Web Audio 时，模型可内联写 HTML 作为「逃生舱」。官方称先试过内联 HTML（慢、耗 token、移动端 WebView 体验差）与预置答案卡片（问法稍变即失效），均被放弃。
  - 意义：**代码即界面**在数十亿消息量级产品上的工程化落地，且直接印证两个判断：① 选用模型预训练里见过的语法（Markdown/JSX/JS）比自造 DSL 更省「教语法」成本——OpenUI Lang 走的是相反路线（自造紧凑 DSL 省 token）；② 表达能力与可控性的平衡点放在「原语粒度 + 组件默认值 + 沙箱执行」，而不是模板池。
- 本仓库的 **code2ui** demo：声明式 UI DSL（`theme` 令牌 + `card` / `row` 容器 + 统计 / 进度 / 表单等叶子组件）经纯函数 `compile(spec)` 生成无脚本的语义化 HTML，预览与导出共享同一份编译结果；编译期对未知组件、参数个数、数值范围直接报错；同一份 spec 可导出为 JSON AST 并校验后还原为 DSL（往返保持编译结果逐字节一致）；顶层 `token <name> <hex>` 可覆盖主题令牌（`bg` / `panel` / `line` / `ink` / `dim` / `accent` / `accent2`），只改指定变量而其余沿用主题，覆盖项随 JSON AST 一起往返；`buildPrompt()` 从组件表 / 主题 / 令牌 / 预设生成可复制的「组件库提示词」（LLM 可直接照着写 DSL）。
- 本仓库的 demo 本身（单文件 HTML）就是这个理念的自我实践：**界面是代码，代码是界面**。

## 6. 跨领域的四个共同信号

1. **渲染反馈闭环成为标配**：Code2Video 的 Critic、CAD 代码模型的执行验证器、BenchCAD 的「执行验证数据集」——生成只是开始，**看结果、改代码**才是能力所在。
2. **多智能体分工**：Planner / Coder / Critic（Code2Video），或 SFT + RL 两阶段（Video-Coder）。单次生成的「一次性代码」正在被流水线取代。
3. **表示统一化**：Qwen-SVG 证明图 + 动 + 声可以收进同一份代码。未来「多模态模型」的输出可能就是一个 artifact 文件。
4. **评测对象从「像不像」转向「对不对」**：TeachQuiz 测知识传递，BenchCAD 测几何合法性，MMMC 测教学完整性，OmniSyntax 用「只运行程序、不给原素材」来验证重建是否成立。这是只有程序产物才能提供的评测维度。

## 7. 待观察清单

- 3D proxy 路线（Coda-DaVinci）是否能泛化到教育之外的视频类型（产品演示、科学可视化）？
- SVG 代码生成的质量上限：路径数量爆炸时的 token 效率、结构语义（分组/图层）的可控性。
- 代码生成的「可编辑性」如何量化？目前还没有公认指标（候选：编辑距离—渲染差分的对应关系）。
- 浏览器端推理：Unlimited SVG 这类 0.5B 激活的模型是否能在 WebGPU 上本地跑通，使「code2anything 在浏览器内闭环」？

---

*最后更新：2026-12-23 · 由每日自动化任务维护，历史版本见 [journal/](journal/)*
