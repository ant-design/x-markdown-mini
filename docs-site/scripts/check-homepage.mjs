import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url);
const read = (path) => readFileSync(join(root.pathname, path), 'utf8');

const indexCn = read('docs/index.md');
const indexEn = read('docs/index.en-US.md');
const homeCn = read('src/demos/home/HomePage.tsx');
const homeEn = read('src/demos/home/HomePage.en-US.tsx');
// The homepage is one shared component (hero + live "Markdown → MiniNode[] →
// mini program" studio + features); the per-locale entries only pick the copy.
const studio = read('src/demos/home/studio/HomeStudio.tsx');
const studioCopy = read('src/demos/home/studio/copy.ts');
const css = read('public/site.css');
const homeLess = read('src/demos/home/studio/home.less');
const js = read('public/site.js');
const dumiConfig = read('.dumirc.ts');
const zhHomeSource = [indexCn, homeCn, studio, studioCopy].join('\n');
const enHomeSource = [indexEn, homeEn, studio, studioCopy].join('\n');
const styleSource = [css, homeLess].join('\n');

// Markup the homepage must keep. site.js keys homepage detection, the
// transparent header and SPA link enhancement off `.xmd-hero` / `.xmd-landing`;
// the studio is the page's proof (real streaming render, platform switch,
// replay, on-device QR for both mini programs).
const sharedHeroMarkup = [
  'xmd-landing',
  'xmd-hero',
  'xmd-showcase',
  'npm i @ant-design/x-markdown-mini',
  'platform-seg',
  'replay-btn',
  'ast-body',
  'mp-md',
  'scan-pop',
  'qr-svg',
  '/scan/wechat-miniprogram.jpg',
  'XMarkdownMini',
  'onPatch',
  'prefers-reduced-motion',
];

const requiredCnCopy = ['为小程序 AI 对话打造的', 'Markdown 渲染引擎', '真机预览', '小程序上线前要检查什么？'];

const requiredEnCopy = ['The Markdown engine for', 'AI chat in mini programs', 'Scan with WeChat'];

const requiredCss = [
  '.xmd-showcase',
  '.scan-pop',
  '.phone-screen',
  'body.xmd-homepage',
  'body.xmd-over-hero',
  '.xmd-mini',
  '.xmd-site-footer',
  '.xmd-nav-cluster',
  '.xmd-header-support',
  'var(--xmd-accent)',
  '.dumi-default-navbar > li > a',
  '.dumi-default-sidebar dd > a.active',
];

const requiredJs = [
  'xmd-hero',
  'xmd-landing',
  'xmd-homepage',
  'xmd-over-hero',
  'data-xmd-copy-status',
  'xmd-site-footer',
  'xmd-nav-cluster',
  'xmd-header-support',
  'xmd-platform-tabs',
  'requestAnimationFrame',
  'xmd-doc-platform',
  'xmd-mini',
];

const requiredDumirc = [
  "name: 'viewport'",
  'width=device-width',
  "id: 'zh-CN'",
  "id: 'en-US'",
  "suffix: '-en'",
  "prefersColor: { default: 'light', switch: true }",
];

const forbiddenDumirc = [
  "{ title: '首页', link: '/' }",
  "{ title: 'Home', link: '/' }",
  "name: 'Ant Design x-markdown-mini'",
  "prefersColor: { default: 'light', switch: false }",
];

// Regression guards. The rebuild removed the per-section eyebrow + numbered-card
// AI scaffolding, the empty GIF placeholder, and the dead home v1/v2/v3/x-style
// iterations. None of these may come back into the homepage markup.
const forbiddenInIndex = [
  'xmd-hero-kicker',
  'xmd-section-kicker',
  'xmd-eyebrow',
  'xmd-preview-asset',
  'xmd-preview-placeholder',
  '真机预览 GIF',
  'Device preview GIF',
  '预览素材待替换',
  'Replace with final capture',
  '<span>01</span>',
  '<span>02</span>',
  '<span>03</span>',
  '<span>04</span>',
  'xmd-hero-cta',
  'xmd-home-x',
  'xmd-rich-panel',
  'xmd-home-recording',
  'xmd-home-animated-title',
];

// The dead homepage iterations must stay deleted from the stylesheet too, so the
// graveyard does not creep back on the next edit.
const forbiddenInCss = [
  '.xmd-home-x',
  '.xmd-rich-panel',
  '.xmd-scenes-preview',
  '.xmd-home-v3',
  '.xmd-hero-cta-primary',
  '.xmd-demo-source',
];

const missing = [];

for (const item of sharedHeroMarkup) {
  if (!zhHomeSource.includes(item)) {
    missing.push(`home zh source: ${item}`);
  }
  if (!enHomeSource.includes(item)) {
    missing.push(`home en source: ${item}`);
  }
}
for (const item of requiredCnCopy) {
  if (!zhHomeSource.includes(item)) missing.push(`home zh source: ${item}`);
}
for (const item of requiredEnCopy) {
  if (!enHomeSource.includes(item)) missing.push(`home en source: ${item}`);
}
for (const item of requiredCss) {
  if (!styleSource.includes(item)) missing.push(`style source: ${item}`);
}
for (const item of requiredJs) {
  if (!js.includes(item)) missing.push(`public/site.js: ${item}`);
}
for (const item of requiredDumirc) {
  if (!dumiConfig.includes(item)) missing.push(`.dumirc.ts: ${item}`);
}
for (const item of forbiddenDumirc) {
  if (dumiConfig.includes(item)) missing.push(`.dumirc.ts: remove ${item}`);
}
for (const item of forbiddenInIndex) {
  if (indexCn.includes(item)) missing.push(`docs/index.md: remove "${item}"`);
  if (indexEn.includes(item)) missing.push(`docs/index.en-US.md: remove "${item}"`);
}
for (const item of forbiddenInCss) {
  if (css.includes(item)) missing.push(`public/site.css: remove dead style "${item}"`);
}

for (const platformContract of ['xmd-doc-platform']) {
  if (!js.includes(platformContract)) {
    missing.push(`public/site.js: ${platformContract}`);
  }
}

if (missing.length > 0) {
  console.error('Homepage contract is missing:');
  for (const item of missing) console.error(`- ${item}`);
  process.exit(1);
}

console.log('Homepage contract: OK');
