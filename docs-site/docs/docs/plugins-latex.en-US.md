---
title: Formula
order: 2
nav:
  title: Docs
  order: 4
group:
  title: B Plugins
  order: 3
---

# Formula

The `Latex` plugin uses KaTeX to convert inline and block formulas into `MiniNode[]`. Styles are bundled automatically when using `<Markdown>`; import the stylesheet manually only when rendering directly with `MiniNodeRenderer`.

## Introduce

```ts
import { XMarkdownMini } from '@ant-design/x-markdown-mini';
import Latex from '@ant-design/x-markdown-mini/plugins/Latex';
```

## Style import

Not needed with `<Markdown>`. When using `MiniNodeRenderer` directly, import per platform (WeChat WXSS `@import` only resolves relative paths into `miniprogram_npm` after building npm; adjust `../` depth for your page location):

```css
/* Alipay .acss */
@import "@ant-design/x-markdown-mini/components/Markdown/index.acss";

/* WeChat .wxss (e.g. from pages/foo/foo.wxss) */
@import "../../miniprogram_npm/@ant-design/x-markdown-mini/components/Markdown/index.wxss";
```

## Code sample

Supports the `$...$`, `$$...$$`, `\(...\)` and `\[...\]` delimiters.

<code src="../../src/demos/plugins/LatexDemo.tsx"></code>

## Error handling

The plugin always intercepts KaTeX parse errors internally (passing `katexOptions: { throwOnError: false }` does not keep raw source text, avoiding broken-formula flicker while streaming). Without `onError`, invalid formulas emit no nodes (`[]`); pass `onError` whenever you want a fallback (such as raw source or custom error nodes — its return value is rendered directly):

```ts
Latex({
  onError: (tex, err) => [
    {
      name: 'text',
      attrs: { value: `[formula error: ${err.message}]` },
    },
  ],
});
```

## Radical and arrow color

Symbols KaTeX draws as SVG (radicals √, stretchy arrows, `\vec` / `\widehat`) render as background images and cannot inherit the text color. Set `svgColor` for non-black text such as dark mode (a `\color{}` inside the formula still wins):

```ts
Latex({ svgColor: '#e6e6e6' });
```
