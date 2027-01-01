<div align="center"><a name="readme-top"></a>

<img height="120" src="https://mdn.alipayobjects.com/huamei_yz9z7c/afts/img/jQfZRq8yiZcAAAAAgDAAAAgADlJoAQFr/original">

<h1>Ant Design X Markdown Mini</h1>

Streaming-friendly, lightweight, cross-platform Markdown renderer for mini-programs

[![NPM version][npm-image]][npm-url] [![NPM downloads][download-image]][download-url] [![][bundlephobia-image]][bundlephobia-url] [![antd][antd-image]][antd-url]

[Changelog](./changelog/CHANGELOG.en-US.md) · [Report a Bug][github-issues-bug-report] · [Request a Feature][github-issues-feature-request] · English · [中文](./README.md)

[npm-image]: https://img.shields.io/npm/v/@ant-design/x-markdown-mini.svg?style=flat-square
[npm-url]: https://www.npmjs.com/package/@ant-design/x-markdown-mini
[download-image]: https://img.shields.io/npm/dm/@ant-design/x-markdown-mini.svg?style=flat-square
[download-url]: https://npmjs.org/package/@ant-design/x-markdown-mini
[bundlephobia-image]: https://badgen.net/bundlephobia/minzip/@ant-design/x-markdown-mini?style=flat-square
[bundlephobia-url]: https://bundlephobia.com/package/@ant-design/x-markdown-mini
[github-issues-bug-report]: https://github.com/ant-design/x/issues/new
[github-issues-feature-request]: https://github.com/ant-design/x/issues/new
[antd-image]: https://img.shields.io/badge/-Ant%20Design-blue?labelColor=black&logo=antdesign&style=flat-square
[antd-url]: https://ant.design

</div>

## ✨ Features

Uses [`marked`](https://github.com/markedjs/marked) as the base lexer, bundled and patched for mini-program runtimes — direct-to-native rendering by default, no `<rich-text>` (except LaTeX formulas on WeChat) and no HTML round-trip.

- ⚖️ Lightweight — ~33 KB gzip core (~137 KB ESM), built-in `marked` lexer, no other runtime dependency.
- 🧩 Extensible — custom syntax (marked extensions) and rendering (`miniRenderer`) that emit mini-program nodes directly; bring your own components.
- 📱 Consistent across platforms — native components for WeChat & Alipay share one import path, plus `/taro` (React) and `/uni` (Vue 3) cross-platform entries covering Douyin, DingTalk, Kuaishou, Baidu, QQ, Xiaohongshu, HarmonyOS Atomic Service, and H5.
- 🤖 Streaming-friendly — built for rendering LLM Markdown as it arrives: committed blocks closed by blank lines are reused, only the active tail is re-rendered.
- 🎨 Native by default — renders to `<text>` / `<view>` / `<image>` / `<scroll-view>`, no `<rich-text>` (except LaTeX formulas on WeChat), per-node animation friendly.
- 🔌 On-demand plugins — LaTeX (KaTeX) and code highlighting (highlight.js) load on demand, never in the core bundle.
- 🚀 Born for speed — Markdown is lexed straight to tokens and then to nodes, no HTML round-trip.
- ✅ Compatible — bundle syntax capped at ES2018 with a built-in `Array/String.prototype.at` shim for engines missing `.at()`; CommonMark & GFM.

## Compatibility

Ships native components for WeChat and Alipay through a single import path, alongside built-in **Taro (React)** and **uni-app (Vue 3)** cross-platform entries covering **Douyin, DingTalk, Kuaishou, Baidu, QQ, Xiaohongshu, HarmonyOS Atomic Service, and H5**. Automatic runtime detection (`platform: 'auto'`) probes `dd`, `my`, `tt`, `ks`, `swan`, `qq`, `xhs`, and `wx`, smoothing over platform differences (e.g. Alipay/DingTalk auto-upgrade images to https, ordered-list markers render as text) at render time.

Runtime: bundle syntax is capped at ES2018, and `Array.prototype.at` / `String.prototype.at` (used by `marked`) are shimmed inside the package when missing; the host JS engine still needs built-in features relied on by bundled dependencies (such as ES2018 regex lookbehind and ES2019 `String.prototype.trimEnd`, e.g. Android V8 or iOS 16.4+). CI checks that bundle syntax stays within ES2018 and scans for un-shimmed newer methods such as `replaceAll`, `matchAll`, `flatMap`, `findLast`, `structuredClone` and `Object.hasOwn`; methods outside that scan list (such as `trimEnd`) are not checked.

See the [capability matrix](https://x-markdown-mini.ant.design/docs/platforms-en) for the full matrix and fallback rules.

## Supported Markdown Specs

Consistent with [`marked`](https://github.com/markedjs/marked):

- [Markdown 1.0.0](https://daringfireball.net/projects/markdown/)
- [CommonMark](https://github.com/commonmark/commonmark-spec/wiki/Markdown-Flavors)
- [GitHub Flavored Markdown (GFM)](https://github.github.com/gfm/)

## 📦 Installation

**We recommend using [npm](https://www.npmjs.com/), [yarn](https://github.com/yarnpkg/yarn/), or [pnpm](https://pnpm.io/) for development.** This allows for easy debugging in development and safe production deployment, enjoying the benefits of the entire ecosystem and toolchain.

```bash
npm install @ant-design/x-markdown-mini
```

```bash
yarn add @ant-design/x-markdown-mini
```

```bash
pnpm add @ant-design/x-markdown-mini
```

## Example

The package ships ready-to-use **Markdown** / **MiniNodeRenderer** mini-program components. **Alipay and WeChat use the same import path** — WeChat resolves it through `package.json#miniprogram`, Alipay reads the package root.

```jsonc
// page.json — identical on Alipay & WeChat
{
  "usingComponents": {
    "markdown": "@ant-design/x-markdown-mini/es/Markdown/index"
  }
}
```

```xml
<!-- Alipay page.axml -->
<markdown
  content="{{content}}"
  latex="{{true}}"
  highlight="{{true}}"
  selectable="{{true}}"
  streaming="{{ { hasNextChunk: hasNextChunk, semantic: true } }}"
  onRenderComplete="onComplete"
/>

<!-- WeChat page.wxml -->
<markdown
  content="{{content}}"
  latex
  highlight
  selectable="{{true}}"
  streaming="{{ { hasNextChunk: hasNextChunk, semantic: true } }}"
  bindrendercomplete="onComplete"
/>
```

`latex` / `highlight` are **boolean switches**: the component lazily `require`s and bakes in the matching plugin only when enabled, so pages that don't use them never pay for KaTeX (~487 KB). Element, KaTeX, and highlight styles are bundled with the component — no manual `@import` needed.

### Cross-Platform Frameworks (Taro / uni-app: Douyin, DingTalk, Kuaishou, Baidu, Xiaohongshu, HarmonyOS, etc.)

Because Taro and uni-app use static Webpack / Vite bundling, pass plugins explicitly via `extensions` so unused plugins cost **0 Bytes**, with an optional `renderMode="richtext"` escape hatch / historical-list accelerator:

```tsx
// 1. Taro (React)
import { Markdown } from '@ant-design/x-markdown-mini/taro';
import '@ant-design/x-markdown-mini/taro/style.css';
import Latex from '@ant-design/x-markdown-mini/plugins/Latex';
import '@ant-design/x-markdown-mini/plugins/Latex/style.css';
import CodeHighlight from '@ant-design/x-markdown-mini/plugins/CodeHighlight';
import '@ant-design/x-markdown-mini/plugins/CodeHighlight/style.css';

const extensions = [Latex(), CodeHighlight()];

export default function ChatReply({ content, streaming }: { content: string; streaming: boolean }) {
  return (
    <Markdown
      content={content}
      streaming={{ hasNextChunk: streaming, semantic: true }}
      extensions={extensions}
    />
  );
}
```

```vue
<!-- 2. uni-app (Vue 3) -->
<script setup>
import Markdown from '@ant-design/x-markdown-mini/uni/Markdown.vue';
import '@ant-design/x-markdown-mini/uni/style.css';
import CodeHighlight from '@ant-design/x-markdown-mini/plugins/CodeHighlight';
import '@ant-design/x-markdown-mini/plugins/CodeHighlight/style.css';

const extensions = [CodeHighlight()];
</script>

<template>
  <Markdown
    :content="content"
    :streaming="{ hasNextChunk: isStreaming, semantic: true }"
    :extensions="extensions"
  />
</template>
```

## Programmatic API

Three entry points, all backed by a shared singleton:

```ts
import { renderNodes, render, parse } from '@ant-design/x-markdown-mini';

// 1. Nodes for the bundled <mini-node-renderer> — render them yourself.
const nodes = renderNodes({ content: '# Hello\n\nWorld.', platform: 'auto', selectable: true });

// 2. marked Token[] — bring your own renderer. `render(str)` === `parse(str)`.
const tokens = parse('# Hello');
```

```xml
<mini-node-renderer nodes="{{nodes}}" />
```

> We render the `MiniNode` tree ourselves rather than feeding native `<rich-text>`, which would re-impose a tag/attr whitelist, strip events, and block per-node animation. The tree is already our own structured data.

## Streaming (render LLM output as it arrives)

```ts
// Each tick: pass the accumulated markdown so far.
renderNodes({
  content: accumulatedMarkdown,
  platform: 'wechat',
  streaming: { hasNextChunk: true, semantic: true, enableAnimation: true },
  onPatch: (nodes) => this.setData({ nodes }),
});

// Final tick: hasNextChunk=false flushes the tail and fires onRenderComplete.
renderNodes({
  content: finalMarkdown,
  platform: 'wechat',
  streaming: { hasNextChunk: false },
  onPatch: (nodes) => this.setData({ nodes }),
  onRenderComplete: () => console.log('done'),
});
```

Blocks closed by a blank line are cached and never re-parsed; only the unstable tail re-lexes. When `chunkDelay` and `charDelay` are both `0`, `setTimeout` is skipped and `onPatch` fires synchronously. See [docs](https://x-markdown-mini.ant.design/docs/streaming-en).

## Plugins: LaTeX & code highlighting

Loaded on demand — they don't affect the core bundle size (LaTeX ~486 KB, CodeHighlight ~184 KB).

```ts
import { XMarkdownMini } from '@ant-design/x-markdown-mini';
import Latex from '@ant-design/x-markdown-mini/plugins/Latex';
import CodeHighlight from '@ant-design/x-markdown-mini/plugins/CodeHighlight';

const md = new XMarkdownMini({ extensions: [Latex(), CodeHighlight()] });
```

- **Latex** — [KaTeX](https://katex.org/)-based, inline `$x^2$` and block `$$…$$`.
- **CodeHighlight** — [highlight.js](https://highlightjs.org/)-based, 18 common languages by default.

When using `<Markdown>` styles are bundled automatically. For manual `@import` with the low-level `MiniNodeRenderer`, note that WeChat WXSS `@import` only resolves relative paths into `miniprogram_npm` after building npm (e.g. `@import "../../miniprogram_npm/@ant-design/x-markdown-mini/components/Markdown/index.wxss";`, see [`examples/wechat/pages/js/js.wxss`](https://github.com/ant-design/x-markdown-mini/blob/main/examples/wechat/pages/js/js.wxss)); see the [Latex](https://x-markdown-mini.ant.design/docs/plugins-latex-en) and [CodeHighlight](https://x-markdown-mini.ant.design/docs/plugins-code-highlight-en) docs for plugin options.

## Documentation

- [Architecture](https://x-markdown-mini.ant.design/docs/introduce-en) — the four-step pipeline, directory layout, why marked is bundled.
- [Streaming](https://x-markdown-mini.ant.design/docs/streaming-en) — incremental parsing, typewriter mode, animation hooks.
- [Platforms](https://x-markdown-mini.ant.design/docs/platforms-en) — capability matrix, fallback rules, custom platforms.
- [Extensions](https://x-markdown-mini.ant.design/docs/plugins-custom-en) — marked extensions, `miniRenderer`.
- [Latex](https://x-markdown-mini.ant.design/docs/plugins-latex-en) / [CodeHighlight](https://x-markdown-mini.ant.design/docs/plugins-code-highlight-en) — plugin options and style imports.

## Web / H5

This library targets mini-programs. If you need Markdown rendering on the **web / H5**, use the equally streaming-friendly [`@ant-design/x-markdown`](https://www.npmjs.com/package/@ant-design/x-markdown).

## How to Contribute

Before participating in any form, please read the [Contributor Guide](https://github.com/ant-design/ant-design/blob/master/.github/CONTRIBUTING.md). If you wish to contribute, feel free to submit a [Pull Request](https://github.com/ant-design/x/pulls) or [report a Bug](https://github.com/ant-design/x/issues).

> We highly recommend reading [How To Ask Questions The Smart Way](https://github.com/ryanhanwu/How-To-Ask-Questions-The-Smart-Way) and [How to Report Bugs Effectively](http://www.chiark.greenend.org.uk/%7Esgtatham/bugs.html). Better questions are more likely to get help.

## Community Support

If you encounter problems during use, you can seek help through the following channels. We also encourage experienced users to help newcomers through these channels.

1. [GitHub Discussions](https://github.com/ant-design/x/discussions)
2. [GitHub Issues](https://github.com/ant-design/x/issues)

## License

[MIT](./LICENSE)
