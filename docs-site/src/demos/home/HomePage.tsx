import React from 'react';
import HomeStudio from './studio/HomeStudio';
import { ZH } from './studio/copy';

// 中文首页：hero + 「Markdown → MiniNode[] → 小程序」实时演示 + 特性条。
export default function HomePage() {
  return <HomeStudio t={ZH} />;
}
