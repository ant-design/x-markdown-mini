---
title: Capability Matrix
order: 1
nav:
  title: Docs
  order: 4
group:
  title: Platforms
  order: 3
---

# Capability Matrix

The matrix documents which node capabilities each renderer preserves and which platform differences it normalizes. Native WeChat and Alipay consume the unified component path directly, while Douyin, DingTalk, Kuaishou, Baidu, QQ, Xiaohongshu, HarmonyOS Atomic Service, and H5 are supported through the built-in `/taro` (React) and `/uni` (Vue 3) subpaths.

## Native Mini-Program Entry (WeChat / Alipay)

```json
{
  "usingComponents": {
    "x-markdown": "@ant-design/x-markdown-mini/components/Markdown/index"
  }
}
```

```xml
<x-markdown content="{{content}}" />
```

Alipay resolves `components/*` from the package root; WeChat resolves `miniprogram_dist/components/*` via `package.json#miniprogram`.

## Cross-Platform Framework Entries (Taro / uni-app)

### Taro (React)

```tsx
import { Markdown } from '@ant-design/x-markdown-mini/taro';
import '@ant-design/x-markdown-mini/taro/style.css';

export default function Page() {
  return <Markdown content="# Hello Multi-Platform" />;
}
```

### uni-app (Vue 3)

```vue
<script setup>
import Markdown from '@ant-design/x-markdown-mini/uni/Markdown.vue';
import '@ant-design/x-markdown-mini/uni/style.css';
</script>

<template>
  <Markdown :content="'# Hello Multi-Platform'" />
</template>
```

> Cross-platform components accept `renderMode="native" | "richtext"` (default `"native"`). Switching to `"richtext"` acts as both an escape hatch against niche compiler quirks and a node-count accelerator for finished historical chat messages: code copy toolbars and horizontal table scroll wrappers stay interactive while prose blocks convert into inline-styled `<rich-text>` node arrays.

## Node-Layer Capability Matrix

`platform: 'auto'` probes specific host globals before compatibility aliases (`dd` → `my` → `tt` → `ks` → `swan` → `qq` → `xhs` → `wx`):

| Platform (`Platform`)   | Global | `<pre>` | `<table>` | `<blockquote>` | `<ol start>` | https-only image | Recommended View Entry |
| ----------------------- | :----: | :-----: | :-------: | :------------: | :----------: | :--------------: | ---------------------- |
| WeChat (`wechat`)       |  `wx`  |   ✅    |    ✅     |       ✅       |      ✅      |        —         | Native / Taro / uni-app |
| Alipay (`alipay`)       |  `my`  |   ✅    |    ✅     |       ✅       |      —       |        ✅        | Native / Taro / uni-app |
| DingTalk (`dingtalk`)   |  `dd`  |   ✅    |    ✅     |       ✅       |      —       |        ✅        | Taro / uni-app         |
| Douyin (`douyin`)       |  `tt`  |   ✅    |    ✅     |       ✅       |      ✅      |        —         | Taro / uni-app         |
| Kuaishou (`kuaishou`)   |  `ks`  |   ✅    |    ✅     |       ✅       |      ✅      |        —         | Taro / uni-app         |
| Baidu (`baidu`)         | `swan` |   ✅    |    ✅     |       ✅       |      ✅      |        —         | Taro / uni-app         |
| QQ (`qq`)               |  `qq`  |   ✅    |    ✅     |       ✅       |      ✅      |        —         | Taro / uni-app         |
| Xiaohongshu (`xhs`)     | `xhs`  |   ✅    |    ✅     |       ✅       |      ✅      |        —         | Taro / uni-app         |
