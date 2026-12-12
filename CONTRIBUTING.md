# 参与方式

这是一个「每天自动迭代」的实验性仓库，但也欢迎人工贡献。约定如下：

## 硬性约束

1. **demo 必须是单文件**：`demos/<slug>/index.html`，内联 CSS/JS，最多通过 CDN 引用库。不允许构建步骤、npm 依赖。
2. **渲染必须确定性**：动画/生成的产物是输入（代码、参数、种子、时间）的纯函数。
3. **不引入 API Key 依赖**：demo 打开即用；LLM 相关实验放 v0.2 的可选 playground，并做好降级。
4. **中文文档、英文标识符**：注释与 docs 用中文；变量、函数、文件名用英文。
5. **引用必须可核查**：docs 中提到的外部工作必须附链接，不转述二手标题。

## 提交规范

- 提交信息用英文 conventional commits：`feat(demo): ...`、`docs: ...`、`fix(demo): ...`
- 每次 PR 只做一件事：一个新 demo、或一次 demo 增强、或一篇文档。
- 新增 demo 需同步更新 `index.html`（首页卡片）与 `README.md`（demo 表）。

## 代码审查清单

- [ ] 页面在 `python -m http.server` 下可以打开，控制台无错误
- [ ] 导出功能真实可用（WebM / STL / WAV / SVG 至少验证一个）
- [ ] 不包含 `console.log` 调试残留
- [ ] 站内链接指向真实存在的文件
