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

The `Latex` plugin uses KaTeX to convert inline and block formulas into `MiniNode[]`. The plugin only generates nodes; import the stylesheet separately (see the style file in the demo).

## Introduce

```ts
import { XMarkdownMini } from '@ant-design/x-markdown-mini';
import Latex from '@ant-design/x-markdown-mini/plugins/Latex';
```

## Code sample

Supports the `$...$`, `$$...$$`, `\(...\)` and `\[...\]` delimiters.

<code src="../../src/demos/plugins/LatexDemo.tsx"></code>

## Error handling

With `throwOnError: false`, a broken formula renders as its source text; use `onError` to emit custom error nodes instead:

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
