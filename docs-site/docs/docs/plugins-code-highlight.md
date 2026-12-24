---
title: 代码高亮
order: 1
nav:
  title: Docs
  order: 4
group:
  title: B 插件
  order: 3
---

# 代码高亮

`CodeHighlight` 基于 `highlight.js` 接管围栏代码块；没有语言或语言未知时回退到内置普通代码块。插件按需注册，不会影响未启用高亮的页面路径。

## 引入

```ts
import { XMarkdownMini } from '@ant-design/x-markdown-mini';
import CodeHighlight from '@ant-design/x-markdown-mini/plugins/CodeHighlight';
```

## 样式引入

使用 `<Markdown>` 时样式自动包含。直接使用底层 `MiniNodeRenderer` 时按平台手动引入（微信 WXSS `@import` 仅支持指向「构建 npm」产物 `miniprogram_npm` 的相对路径，层级按页面位置调整）：

```css
/* 支付宝 .acss */
@import "@ant-design/x-markdown-mini/plugins/CodeHighlight/style.acss";

/* 微信 .wxss（以 pages/foo/foo.wxss 为例） */
@import "../../miniprogram_npm/@ant-design/x-markdown-mini/components/Markdown/index.wxss";
```

## 代码示例

<code src="../../src/demos/plugins/CodeHighlightDemo.tsx"></code>

默认注册常用语言：JavaScript、TypeScript、Python、Java、CSS、XML、JSON、SQL、Bash、Shell、C、C++、Go、Rust、YAML、Markdown、Diff、Plaintext。

## 自定义语言

```ts
import python from 'highlight.js/lib/languages/python';
import CodeHighlight from '@ant-design/x-markdown-mini/plugins/CodeHighlight';

CodeHighlight({
  languages: { python },
  hljsOptions: { ignoreIllegals: true },
});
```
