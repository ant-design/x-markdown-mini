---
title: 能力矩阵
order: 1
nav:
  title: Docs
  order: 4
group:
  title: 平台
  order: 3
---

# 能力矩阵

能力矩阵说明 renderer 会保留哪些节点能力、会降级哪些平台差异。原生微信与支付宝可直接使用统一组件路径，抖音、钉钉、快手、百度、QQ、小红书、鸿蒙元服务与 H5 可通过内置的 `/taro`（React）或 `/uni`（Vue 3）子路径接入。

## 原生小程序引入（微信 / 支付宝）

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

支付宝使用包根 `components/*`，微信通过 `package.json#miniprogram` 使用 `miniprogram_dist/components/*`，业务侧无需判断平台。

## 跨端框架引入（Taro / uni-app）

### Taro（React）

```tsx
import { Markdown } from '@ant-design/x-markdown-mini/taro';
import '@ant-design/x-markdown-mini/taro/style.css';

export default function Page() {
  return <Markdown content="# Hello Multi-Platform" />;
}
```

### uni-app（Vue 3）

```vue
<script setup>
import Markdown from '@ant-design/x-markdown-mini/uni/Markdown.vue';
import '@ant-design/x-markdown-mini/uni/style.css';
</script>

<template>
  <Markdown :content="'# Hello Multi-Platform'" />
</template>
```

> 跨端组件支持 `renderMode="native" | "richtext"`（默认 `"native"`）。当在特定小众端遇到框架模板编译问题、或需要优化已完结长历史消息列表的节点数时，可切换 `renderMode="richtext"`，代码块复制栏与表格横向滚动容器依然保留交互，正文自动转为带内联排版样式的跨平台 `<rich-text>` 节点数组。

## 节点层能力矩阵

`platform: 'auto'` 按具体宿主优先于兼容别名的顺序探测全局对象（`dd` → `my` → `tt` → `ks` → `swan` → `qq` → `xhs` → `wx`）：

| 平台 (`Platform`) | 全局标识 | `<pre>` | `<table>` | `<blockquote>` | `<ol start>` | https-only 图片 | 推荐视图入口 |
| ----------------- | :------: | :-----: | :-------: | :------------: | :----------: | :-------------: | ------------ |
| 微信 (`wechat`)   |   `wx`   |   ✅    |    ✅     |       ✅       |      ✅      |        —        | 原生 / Taro / uni-app |
| 支付宝 (`alipay`) |   `my`   |   ✅    |    ✅     |       ✅       |      —       |       ✅        | 原生 / Taro / uni-app |
| 钉钉 (`dingtalk`) |   `dd`   |   ✅    |    ✅     |       ✅       |      —       |       ✅        | Taro / uni-app |
| 抖音 (`douyin`)   |   `tt`   |   ✅    |    ✅     |       ✅       |      ✅      |        —        | Taro / uni-app |
| 快手 (`kuaishou`) |   `ks`   |   ✅    |    ✅     |       ✅       |      ✅      |        —        | Taro / uni-app |
| 百度 (`baidu`)    |  `swan`  |   ✅    |    ✅     |       ✅       |      ✅      |        —        | Taro / uni-app |
| QQ (`qq`)         |   `qq`   |   ✅    |    ✅     |       ✅       |      ✅      |        —        | Taro / uni-app |
| 小红书 (`xhs`)    |  `xhs`   |   ✅    |    ✅     |       ✅       |      ✅      |        —        | Taro / uni-app |
