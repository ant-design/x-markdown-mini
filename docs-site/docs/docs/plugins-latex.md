---
title: 公式
order: 2
nav:
  title: Docs
  order: 4
group:
  title: B 插件
  order: 3
---

# 公式

`Latex` 插件基于 KaTeX，把行内公式和块级公式转换成 `MiniNode[]`。使用内置 `<Markdown>` 组件时样式已自动包含；若直接使用底层 `MiniNodeRenderer`，需在页面或组件样式中手动引入样式。

## 引入

```ts
import { XMarkdownMini } from '@ant-design/x-markdown-mini';
import Latex from '@ant-design/x-markdown-mini/plugins/Latex';
```

## 样式引入

使用 `<Markdown>` 时无需手动引入。直接使用 `MiniNodeRenderer` 时按平台引入（微信 WXSS `@import` 仅支持指向「构建 npm」产物 `miniprogram_npm` 的相对路径，层级按当前页面位置调整）：

```css
/* 支付宝 .acss */
@import "@ant-design/x-markdown-mini/components/Markdown/index.acss";

/* 微信 .wxss（以 pages/foo/foo.wxss 为例） */
@import "../../miniprogram_npm/@ant-design/x-markdown-mini/components/Markdown/index.wxss";
```

## 代码示例

支持 `$...$`、`$$...$$`、`\(...\)`、`\[...\]` 四种定界符。

<code src="../../src/demos/plugins/LatexDemo.tsx"></code>

## 错误处理

插件内部固定启用 KaTeX 异常捕获（传入 `katexOptions: { throwOnError: false }` 也不会按原文输出，避免流式半截公式闪烁报错）。未配置 `onError` 时解析失败的公式默认不输出节点；若需要回退为原文或自定义提示，请配置 `onError`（其返回的节点数组会直接渲染）：

```ts
Latex({
  onError: (tex, err) => [
    {
      name: 'text',
      attrs: { value: `[公式错误: ${err.message}]` },
    },
  ],
});
```

## 根号与箭头颜色

根号 √、可伸缩箭头、`\vec` / `\widehat` 等 KaTeX 用 SVG 绘制的符号以背景图渲染，无法继承文字颜色。深色模式等非黑色文字场景用 `svgColor` 指定（公式内的 `\color{}` 优先）：

```ts
Latex({ svgColor: '#e6e6e6' });
```
