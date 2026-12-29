---
title: 更新日志
---

# 更新日志

面向使用者的 API、构建产物与行为变化都记录在这里。迁移说明写在对应版本下，方便升级时按版本逐条核对。

> 官网 `/changelog` 时间轴由本文件生成（`docs-site/scripts/build-changelog.mjs` 解析 `## 版本`／`` `日期` ``／`- **类型**：…` 结构）。发版时在顶部新增一段即可，`npm run changelog` 可辅助从已合并 PR 拼条目。类型取 **破坏性** / **新增** / **修复** / **优化**。

## 1.2.4

`2026-12-29`

- **修复**：任务列表（`- [x]` / `- [ ]` 及有序任务列表）在微信和支付宝小程序渲染时丢失勾选状态（#46）。现已改为标准视觉复选框：无序任务列表隐藏圆点并在原列宽对齐渲染复选框，有序任务列表保留序号并在内容前渲染行内复选框；自定义 `checkbox` 扩展结果单次复用不重复调用，流式逐字动画下复选框作为原子节点整体淡入不拆分。
- **修复**：流式增量更新跨分片时可能丢失代码块行的前导缩进空格（#45），现已在每次流式更新间完整保留代码缩进。

## 1.2.3

`2026-12-25`

- **修复**：流式打字机模式在网络分片或 `maxChunkSize` 边界可能劈开代理对、Emoji（肤色修饰符、ZWJ 组合、国旗区域指示符）、组合音标及 `\r\n`，导致短暂出现乱码或裂字（#42）。现按完整字素簇（grapheme cluster）切分与暂存未确认尾部，中文句末标点与换行立即输出；同时保留播放中队列而不随每次上游追加取消重切，并补齐宿主回调抛错恢复与重入 `reset()` 隔离。

## 1.2.2

`2026-12-24`

- **修复**：`cjkFriendly` 此前按非 ASCII 字符（`U+0080–U+FFFF`）粗判相邻位置，导致拉丁重音字母、西里尔字母、Emoji 等非中日韩文本旁的分隔符（如 `café**(x)**`、`😀**(code)**`、`~*~é`）偏离 CommonMark / GFM 默认解析（#33）。现对齐 `marked-cjk-friendly@0.1.3` 的精确中日韩码点范围（含变体选择符），仅在同种分隔符紧邻中日韩字符时启用放宽规则，无中日韩字符的输入与 `marked` 完全一致；同时补齐跨同级拆分的相邻分隔符串与混合嵌套场景（如 `**Note:***注意*`、`**“请*注意!*然后继续”**`、`~~old **中文 version**~~new`）。

## 1.2.1

`2026-12-14`

- **修复**：Latex 插件在支付宝上，嵌套在分式或上标里的上标（如 `\frac{a^2+b^2}{2}`、`e^{-x^2}`）浮到基线上方（#35）。`style.acss` 用后代选择器模拟 KaTeX 的子选择器，命中了嵌套 vlist，破坏了它们的表格布局；现改为只作用于插件标记的直接子节点。数组列里的分式也不再被列的对齐方式带偏，两端都已修正。
- **修复**：Latex 插件在支付宝和微信上不显示根号 √、可伸缩箭头、`\vec`、`\widehat` 等 KaTeX 用 SVG 绘制的符号（#35）。小程序没有 svg 元素，这些符号被降级成空节点；现改为以背景图渲染。背景图无法继承文字颜色，新增 `svgColor` 选项设置其颜色（默认 `#000`，公式里的 `\color{}` 优先），深色模式请传入浅色。

## 1.2.0

`2026-12-10`

- **新增**：中日韩文字旁的强调默认正常渲染（#30）。CommonMark 要求 `**` / `*` / `~~` 外侧是空格或标点才能闭合，中文词间没有空格，`**“引号”**后文`、`前文**（括号）**后文` 等会原样显示 `**`，流式时还会先加粗再闪回。现内置 [marked-cjk-friendly](https://github.com/tats-u/markdown-cjk-friendly)，把中日韩字符当作标点参与判定，纯英文内容解析不变；新增 `cjkFriendly` 选项，传 `false` 关闭该扩展、恢复 marked 默认的强调规则。插件出错时退回 marked 自带规则，不影响渲染。主包约增加 11 KB（gzip 约 2.5 KB）。
- **修复**：通过 `renderTokens` / `render` 传入的单次扩展在调用结束（流式为流结束）后仍有残留，后续解析中嵌套的强调（如 `**outer *inner***`）会丢失内层斜体（#30）。单次扩展现在应用在独立的 marked 实例上，调用结束（流式为流结束）后完整恢复原配置。

## 1.1.3

`2026-12-03`

- **修复**：流式渲染代码块时围栏识别不符合 CommonMark，导致代码块被从中间拆成多个节点（#26）。较长围栏被内层较短围栏提前关闭（如 ```` 块里嵌 ``` 块）；带后缀信息的围栏行（如 ```js）在块内被误判为关闭围栏；行内代码（如 ```inline```）被误判为开围栏。现按 CommonMark §4.5 记录开围栏长度并校验关闭规则——关闭围栏须同字符、长度不短于开围栏、标记后仅空格或制表符，反引号围栏的信息串含反引号则不作为开围栏；并修复 CRLF 换行下的围栏行识别。
- **修复**：Latex 插件中，文本里出现未配对的 `$`（如价格 `$5`）会吞掉其后所有行内公式（#27）。`inlineStart` 只检查第一个 `$` / `\(`，不合法就放弃；现改为继续向后扫描到下一个候选分隔符，直到找到合法的行内公式开头，LF 与 CRLF 均正确。

## 1.1.2

`2026-12-02`

- **修复**：`htmlToMiniNodes` 会把文本中的 HTML 实体解码两次（#24）。已经转义过的文本，例如 `&amp;lt;div&amp;gt;`（即字面文本 `&lt;div&gt;`），会变成真正的 `<div>`，导致代码块中的 `&lt;div&gt;` 显示为 `<div>`；超出 Unicode 范围的数字实体（如 `&#99999999;`）会让渲染抛出 `RangeError`。现在实体只解码一次，超出范围的数字实体按原文保留；正确转义的实体解码结果与之前完全一致。

## 1.1.1

`2026-10-25`

- **修复**：`Latex` 插件无法识别紧凑写法的块级公式（#19）。单独一行的 `$$x^2+y^2=z^2$$` 被渲染成行内公式；`$$` 紧贴 `\begin{…}` / `\end{…}` 时（如 `$$\begin{cases} … \end{cases}$$`）整段保留为原始文本，并导致其后的行内公式解析出错。现在两种写法都渲染为块级公式，流式输入中分隔符被拆到不同分片时同样生效。句中的 `$$…$$`（`Energy is $$E=mc^2$$ in text.`、`a$$x$$`）仍保持行内；同一行的两个公式（`$$a$$ and $$b$$`）或分属不同段落的公式不会再被合并成一个块级公式（#20）。

## 1.1.0

`2026-08-31`

- **新增**：内置 `<details>` 折叠块支持。此前 `<details><summary>…</summary>…</details>` 会渲染成原始文本——marked 的 html 分词器在空行处把这段切成互不相关的多个 token，开闭标签因而泄漏到已渲染内容的前后。现由内置块级分词器整块捕获：`<summary>` 取纯文本作标题（标签被剥离），正文按普通块级 markdown 解析（含空行分隔的段落与列表），`<details open>` 默认展开。内置 `MiniNodeRenderer`（微信 / 支付宝）渲染为可折叠区块，点击标题行展开收起，默认折叠。**行为变化：** `parse()` / `render()` 现在会产出新的 `details` token 类型，这段 markdown 不再走原 `html` 原始文本路径；注册 `name: 'details'` 的扩展仍可完全覆盖内置行为。
- **修复**：`render(props)` / `renderNodes(props)` 的单次调用扩展会泄漏到后续调用。`applyPerCallExtensions` 用浅展开快照 `marked.defaults`，而 marked 的 `use()` 是**原地**改写既有的 `defaults.extensions` 容器及 `renderer` / `tokenizer` 实例，快照与被改写对象共享同一引用，还原等于没还原。此前只在实例已配置 `extensions` 时触发（容器已存在），现按原型克隆这三者。
- **优化**：主库体积因内置 `<details>` 分词器增加约 1.3 KB（gzip 约 0.4 KB），`check-bundle` 体积预算已同步上调。

## 1.0.2

`2026-07-07`

- **修复**：支付宝真机上 KaTeX 公式回退成系统字体。真机 `my.loadFontFace` 只认「已加入下载合法域名白名单的 https 网络字体」，包内本地 ttf 路径与 base64 data URI 仅在模拟器生效（此前它们能在本仓库自带 examples 里工作，是因为 examples 把字体同步到了工程根目录）。现改为从白名单 CDN 加载 KaTeX 字体（`mdn.alipayobjects.com`，20 个 ttf）。**使用方需将该字体 CDN 域名加入小程序「下载合法域名」白名单。** 微信仍保留可解析的本地 `miniprogram_npm` ttf（优先）+ 共享 CDN（兜底）。
- **修复**：流式渲染公式时整页反复闪动。此前 `MiniNodeRenderer` 每收到一个 chunk 都会重新注册字体就绪回调，字体缓存后回调又同步触发，导致整棵渲染树反复「卸载-重挂」。现每个组件实例至多重排一次，且仅在「有公式 + 字体尚未就绪 + 非流式进行中」时触发。
- **修复**：流式时有序列表序号（如 `1.`）换行。逐字入场动画把 marker 拆成多个 `<text>`，在仅 28rpx 宽的 marker 列里 `1` 和 `.` 分行。marker 现整体渲染为单个 `<text>`，与微信一致。
- **修复**：尊重 `package.json#exports` 的构建工具（如 Minifish 2.0）无法解析、加载不出 `<markdown>` 组件。新增 `./es/Markdown/index` 与 `./es/MiniNodeRenderer/index` 无扩展名子路径导出映射（Node 的 `*` 通配不会自动补扩展名）。
- **优化**：移除内联 base64 字体数据模块（`katex-font-data.js`）与支付宝包根 ttf；字体 loader 抽为每个包根仅发一份的 `shared/loadKatexFonts.js`（不再内联进每个组件 wrapper）。包体减小。

## 1.0.1

`2026-07-05`

- **新增**：扩展可覆盖内置元素的渲染。扩展的 `name` 命中内置 token 类型（如 `table`、`code`）时，其 `miniRenderer` 会完全接管该 token 的渲染。此前仅 `code` 支持，现 `table` 同样可覆盖；只提供 `miniRenderer`、不提供 `tokenizer` 时解析仍走内置分词器，返回 `null` 回退到内置渲染。
- **修复**：`\[ … \]` 块级公式紧跟文本行（无空行分隔）时不被识别。`blockKatex` 缺少 `start`，该行被并入段落、`\[` `\]` 退化成转义字符；补上块级 `start` 后可正确中断段落，识别为块级公式。
- **修复**：iOS < 15.4 / 旧基础库上整包白屏。内联的 `marked` 词法器调用了 `Array.prototype.at`（`.at(-1)`），这些引擎不支持，运行时抛 `x.at is not a function`——`tsup` 只降语法不 polyfill 内建方法，`es-check` 只查语法也照不到。新增守卫式、不可枚举的 `Array/String#at` polyfill（在任何词法器代码前加载），并加 `check-bundle` 卡口防止其它未 polyfill 的运行时方法回归。
- **修复**：流式渲染时行内代码 `code` 中间出现多余空格。逐字 / 逐段入场动画会把行内代码文本拆成多个叶子 `<text>`，而每个叶子都带 `md-inline-code` 药丸的内外边距与底色，拼接后就出现了缝隙（支付宝逐字拆分最明显）。
  - 药丸盒模型（背景 / 内外边距 / 圆角）改为只画在外层整段容器上；拆出来的字符叶子改用纯等宽字体类 `md-inline-code-txt`（支付宝 `<text>` 不继承 font-family，字体必须留在叶子）。微信、支付宝两端一并修复。

## 1.0.0

`2026-07-03`

- **破坏性**：`XMarkdownMiniOptions` 重整。`lexerOptions` / 顶层 `extensions` / `plugins` 三个字段合并为单一的 `options: { gfm?, breaks?, extensions? }`，同步移除 `Plugin` 类型导出。
  - 迁移：`{ extensions: [...] }` → `{ options: { extensions: [...] } }`；`{ plugins: [Latex(), CodeHighlight()] }` → `{ options: { extensions: [Latex(), CodeHighlight()] } }`；`{ lexerOptions: { gfm } }` → `{ options: { gfm } }`。
- **破坏性**：内置组件 `<markdown />` 的 `plugins` prop 改名 `extensions`。
- **新增**：`MarkedConfig` 类型导出，统一描述构造器的 marked 配置块。
- **新增**：内置 `marked` lexer 并在构建时打进产物；整库 ESM 约 103KB / gzip 约 25KB。
- **新增**：流式增量解析——已稳定块缓存为 `stableNodes`，仅 tail 重新 lex。
- **新增**：微信 / 支付宝 `PlatformRenderer`，暴露平台能力与 token 到节点的转换入口。
- **新增**：`XMarkdownExtension` 接口，把 tokenizer 与 `miniRenderer` 写在同一个对象上；保留 `tokenRenderers` 作为 fallback。
- **修复**：动画类合并 bug——开启 `animation` 时块级节点不再丢失语义 class。
- **优化**：`chunkDelay = charDelay = 0` 时跳过 setTimeout 链，同步推回。
- **优化**：`<b>` / `<i>` 改为语义化 `<strong>` / `<em>`。
