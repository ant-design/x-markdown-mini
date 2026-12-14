export interface HomeStudioCopy {
  titleA: string;
  titleB: string;
  subtitle: string;
  wechatMp: string;
  alipayMp: string;
  copyInstall: string;
  copy: string;
  copied: string;
  cta: string;
  demoLabel: string;
  toolbarLabel: string;
  switchLabel: string;
  wechat: string;
  alipay: string;
  replay: string;
  scanBtn: string;
  scanLabel: string;
  alipayQrLabel: string;
  alipayScan: string;
  wechatQrLabel: string;
  wechatScan: string;
  sourceLabel: string;
  treeLabel: string;
  mpTitle: string;
  question: string;
  composer: string;
  copyCode: string;
  factsLabel: string;
  facts: { title: string; desc: string }[];
  sample: string;
}

export const ZH: HomeStudioCopy = {
  titleA: '为小程序 AI 对话打造的',
  titleB: 'Markdown 渲染引擎',
  subtitle: '原生多端、高性能流式、按需扩展。',
  wechatMp: '微信小程序',
  alipayMp: '支付宝小程序',
  copyInstall: '复制安装命令',
  copy: '复制',
  copied: '已复制',
  cta: '在线体验',
  demoLabel: '实时流式渲染演示',
  toolbarLabel: '平台与回放控制',
  switchLabel: '切换小程序平台',
  wechat: '微信',
  alipay: '支付宝',
  replay: '重新流式输出',
  scanBtn: '真机预览',
  scanLabel: '扫码在真机预览',
  alipayQrLabel: '支付宝示例小程序二维码',
  alipayScan: '支付宝扫一扫',
  wechatQrLabel: '微信示例小程序码',
  wechatScan: '微信扫一扫',
  sourceLabel: 'Markdown 源文本',
  treeLabel: 'MiniNode 节点树',
  mpTitle: 'AI 助手',
  question: '小程序上线前要检查什么？',
  composer: '发消息…',
  copyCode: '复制内容',
  factsLabel: '特性',
  facts: [
    { title: '轻量', desc: '主包 gzip 约 33 KB，内置 marked 解析器，不依赖其他运行时。' },
    { title: '高拓展', desc: '自定义语法与渲染，直接输出小程序节点，也能接入自己的组件。' },
    { title: '多端一致', desc: '微信、支付宝同一条导入路径，运行时自动识别，平台差异在渲染层抹平。' },
    { title: '流式友好', desc: '为大模型边出边渲设计，已完成的段落直接复用，只重算末尾。' },
    { title: '原生直出', desc: '渲染为 text、view、image、scroll-view，不走 rich-text，可逐节点动画。' },
    { title: '插件按需', desc: 'LaTeX（KaTeX）与代码高亮（highlight.js）按需引入，不进入主包。' },
    { title: '为速度而生', desc: 'Markdown 直接解析为 token 再转成节点，没有 HTML 往返。' },
    { title: '兼容', desc: '语法降到 ES2018，内置 .at 等方法补丁，旧版基础库也能运行；遵循 CommonMark 与 GFM。' },
  ],
  sample: [
    '## 小程序上线前检查',
    '',
    '先在**体验版**跑通主流程，再提交审核。发布时间 ~~本周五~~ 改到*下周一*，代码冻结前合入 `release/1.4.0`。',
    '',
    '### 1. 发布清单',
    '',
    '1. 基础库版本 ≥ **2.9**',
    '2. 主包体积控制在 `2 MB` 内',
    '   - 图片走 CDN',
    '   - 非首屏页面放进分包',
    '3. 更新 [隐私协议](https://x-markdown-mini.ant.design) 并重新报备',
    '',
    '### 2. 版本状态',
    '',
    '| 环境 | 版本 | 状态 |',
    '|---|---|---|',
    '| 开发版 | 1.4.0 | 已自测 |',
    '| 体验版 | 1.4.0 | 走查中 |',
    '| 正式版 | 1.3.2 | 线上 |',
    '',
    '### 3. 回滚预案',
    '',
    '```js',
    '// 灰度异常时切回上一版本',
    'const res = await rollback({',
    "  version: '1.3.2',",
    "  reason: 'pay-flow-error',",
    '});',
    'console.log(res.ok);',
    '```',
    '',
    '> **提示**：审核通常 1～3 个工作日，',
    '> 节假日前请预留更多时间。',
    '',
    '---',
    '',
    '还有其他问题，随时问我。',
  ].join('\n'),
};

export const EN: HomeStudioCopy = {
  titleA: 'The Markdown engine for',
  titleB: 'AI chat in mini programs',
  subtitle: 'Native on every platform, fast streaming, extend only what you need.',
  wechatMp: 'WeChat Mini Program',
  alipayMp: 'Alipay Mini Program',
  copyInstall: 'Copy install command',
  copy: 'Copy',
  copied: 'Copied',
  cta: 'Try it online',
  demoLabel: 'Live streaming render demo',
  toolbarLabel: 'Platform and replay controls',
  switchLabel: 'Switch mini-program platform',
  wechat: 'WeChat',
  alipay: 'Alipay',
  replay: 'Replay stream',
  scanBtn: 'On device',
  scanLabel: 'Scan to preview on a real device',
  alipayQrLabel: 'Alipay demo mini-program QR code',
  alipayScan: 'Scan with Alipay',
  wechatQrLabel: 'WeChat demo mini-program code',
  wechatScan: 'Scan with WeChat',
  sourceLabel: 'Markdown source',
  treeLabel: 'MiniNode tree',
  mpTitle: 'AI Assistant',
  question: 'What should I check before releasing a mini program?',
  composer: 'Message…',
  copyCode: 'Copy',
  factsLabel: 'Features',
  facts: [
    { title: 'Lightweight', desc: 'About 33 KB gzip for the main bundle, marked built in, no other runtime.' },
    { title: 'Extensible', desc: 'Custom syntax and renderers output mini-program nodes directly, or plug in your own components.' },
    { title: 'Consistent', desc: 'One import path for WeChat and Alipay, detected at runtime; platform differences handled in the renderers.' },
    { title: 'Streaming-friendly', desc: 'Built for LLM output: finished blocks are reused, only the tail is re-rendered.' },
    { title: 'Native output', desc: 'Renders to text, view, image and scroll-view — no rich-text — so every node can animate.' },
    { title: 'Opt-in plugins', desc: 'LaTeX (KaTeX) and code highlighting (highlight.js) load on demand, outside the main bundle.' },
    { title: 'Built for speed', desc: 'Markdown goes straight to tokens, then to nodes. No HTML round trip.' },
    { title: 'Compatible', desc: 'Compiled to ES2018 with polyfills such as .at for older base libraries; follows CommonMark and GFM.' },
  ],
  sample: [
    '## Pre-release checklist',
    '',
    'Run the main flows on the **trial build** first, then submit for review. Release moved from ~~Friday~~ to *Monday*; merge into `release/1.4.0` before the code freeze.',
    '',
    '### 1. Release list',
    '',
    '1. Base library ≥ **2.9**',
    '2. Keep the main package under `2 MB`',
    '   - Serve images from a CDN',
    '   - Move non-first-screen pages into subpackages',
    '3. Update the [privacy policy](https://x-markdown-mini.ant.design) and file it again',
    '',
    '### 2. Build status',
    '',
    '| Env | Version | Status |',
    '|---|---|---|',
    '| Dev | 1.4.0 | Self-tested |',
    '| Trial | 1.4.0 | In review |',
    '| Release | 1.3.2 | Live |',
    '',
    '### 3. Rollback plan',
    '',
    '```js',
    '// Switch back to the previous version if gray release fails',
    'const res = await rollback({',
    "  version: '1.3.2',",
    "  reason: 'pay-flow-error',",
    '});',
    'console.log(res.ok);',
    '```',
    '',
    '> **Tip**: review usually takes 1–3 working days;',
    '> allow more time before holidays.',
    '',
    '---',
    '',
    'Anything else? Just ask.',
  ].join('\n'),
};
