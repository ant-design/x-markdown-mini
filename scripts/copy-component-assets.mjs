// 把 mini-program 静态资源（.axml/.acss/.json/.sjs/.wxml/.wxss/.wxs）
//   从 src/components/{alipay,wechat}/<Comp>/ 复制到 dist 对应位置：
//     alipay → dist/es/<Comp>/ and dist/components/<Comp>/
//     wechat → dist/miniprogram_dist/es/<Comp>/ and dist/miniprogram_dist/components/<Comp>/
//   （JS 文件由 tsup 输出到同一位置）
//
// 注意：examples/{alipay,wechat} 现在通过 `npm i @ant-design/x-markdown-mini` 真实消费
// 已发布包（alipay 走 node_modules + dist/ 前缀，wechat 走 miniprogram_npm），不再向
// examples 目录回灌 dist/，所以本脚本不再同步 examples。
import { readdirSync, statSync, mkdirSync, copyFileSync, existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const srcRoot = join(root, 'src', 'components');
const distRoot = join(root, 'dist');
const distMpRoot = join(distRoot, 'miniprogram_dist');

const ALIPAY_EXT = /\.(axml|acss|json|sjs)$/;
const WECHAT_EXT = /\.(wxml|wxss|json|wxs)$/;

function walkAndCopy(srcDir, destDir, filter) {
  if (!existsSync(srcDir)) return;
  for (const name of readdirSync(srcDir)) {
    const sp = join(srcDir, name);
    const s = statSync(sp);
    if (s.isDirectory()) {
      walkAndCopy(sp, join(destDir, name), filter);
    } else if (filter.test(name)) {
      mkdirSync(destDir, { recursive: true });
      copyFileSync(sp, join(destDir, name));
    }
  }
}

function copyComponentAssets(platformSrc, baseDest, filter) {
  if (!existsSync(platformSrc)) return;
  for (const comp of readdirSync(platformSrc)) {
    const sd = join(platformSrc, comp);
    if (!statSync(sd).isDirectory()) continue;
    walkAndCopy(sd, join(baseDest, 'es', comp), filter);
    walkAndCopy(sd, join(baseDest, 'components', comp), filter);
  }
}

function copyKatexTtfFonts(baseDest) {
  const srcDir = join(root, 'node_modules', 'katex', 'dist', 'fonts');
  if (!existsSync(srcDir)) return;
  const destDir = join(baseDest, 'katex-fonts');
  rmSync(destDir, { force: true, recursive: true });
  mkdirSync(destDir, { recursive: true });
  for (const f of readdirSync(srcDir)) {
    if (f.endsWith('.ttf')) copyFileSync(join(srcDir, f), join(destDir, f));
  }
}

// 1. 静态资源 — keep legacy es/* and the unified components/* entry in sync.
const alipaySrc = join(srcRoot, 'alipay');
const wechatSrc = join(srcRoot, 'wechat');
copyComponentAssets(alipaySrc, distRoot, ALIPAY_EXT);
copyComponentAssets(wechatSrc, distMpRoot, WECHAT_EXT);
console.log('[x-markdown-mini] component static assets copied to es/* and components/* entries');

// 1a. 共享元素样式 — 单一来源 src/components/shared/elements.css「内联拼接」到各端
// MiniNodeRenderer 的 index.{wxss,acss} 输出开头。不产出独立分片、不用 @import：在含
// index.json 的组件目录里放裸 .wxss 分片会让微信「构建 npm」的编译器崩溃
// (getDevCodeByFileList)。内联后产物与历史上「元素样式直接写在 index 里」的结构一致。
const sharedElements = join(srcRoot, 'shared', 'elements.css');
if (existsSync(sharedElements)) {
  const shared = readFileSync(sharedElements, 'utf8').replace(/\s*$/, '\n');
  const splitLeadingImports = (css) => {
    const match = css.match(/^((?:@import\s+[^;]+;\s*)+)/);
    if (!match) return { imports: '', body: css };
    return {
      imports: match[1].replace(/\s*$/, '\n'),
      body: css.slice(match[1].length).replace(/^\s*/, ''),
    };
  };
  const inlineTargets = [
    {
      src: join(srcRoot, 'alipay', 'MiniNodeRenderer', 'index.acss'),
      outs: [
        join(distRoot, 'es', 'MiniNodeRenderer', 'index.acss'),
        join(distRoot, 'components', 'MiniNodeRenderer', 'index.acss'),
      ],
    },
    {
      src: join(srcRoot, 'wechat', 'MiniNodeRenderer', 'index.wxss'),
      outs: [
        join(distMpRoot, 'es', 'MiniNodeRenderer', 'index.wxss'),
        join(distMpRoot, 'components', 'MiniNodeRenderer', 'index.wxss'),
      ],
    },
  ];
  for (const { src, outs } of inlineTargets) {
    if (!existsSync(src)) continue;
    const own = readFileSync(src, 'utf8');
    const { imports, body } = splitLeadingImports(own);
    const merged = `${imports}${shared}\n${body}`;
    for (const out of outs) {
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, merged);
    }
  }
  console.log('[x-markdown-mini] shared element styles inlined into MiniNodeRenderer index.{wxss,acss}');
}

// Convert 750-design-width `rpx` values to standard logical `px` (2rpx = 1px) for
// cross-platform `.css` files so both mini-programs and H5 browsers (where `node_modules`
// is typically excluded from PostCSS pxtransform) render valid CSS dimensions.
function rpxToLogicalPx(css) {
  return css.replace(/(-?\d+(?:\.\d+)?)rpx\b/g, (_m, num) => {
    const px = Number(num) / 2;
    return `${Number.isInteger(px) ? px : Number(px.toFixed(2))}px`;
  });
}
// 1b. Plugin styles — copy .acss to dist/plugins/<Name>/ and .wxss to dist/miniprogram_dist/plugins/<Name>/
const pluginsSrc = join(root, 'src', 'plugins');
if (existsSync(pluginsSrc)) {
  for (const plugin of readdirSync(pluginsSrc)) {
    const pluginDir = join(pluginsSrc, plugin);
    if (!statSync(pluginDir).isDirectory()) continue;
    rmSync(join(distRoot, 'plugins', plugin, 'fonts.acss'), { force: true });
    rmSync(join(distMpRoot, 'plugins', plugin, 'fonts.wxss'), { force: true });
    // Alipay: .acss
    for (const f of readdirSync(pluginDir)) {
      if (f.endsWith('.acss') && f !== 'fonts.acss') {
        const destDir = join(distRoot, 'plugins', plugin);
        mkdirSync(destDir, { recursive: true });
        copyFileSync(join(pluginDir, f), join(destDir, f));
      }
    }
    // WeChat: .wxss
    for (const f of readdirSync(pluginDir)) {
      if (f.endsWith('.wxss') && f !== 'fonts.wxss') {
        const destDir = join(distMpRoot, 'plugins', plugin);
        mkdirSync(destDir, { recursive: true });
        copyFileSync(join(pluginDir, f), join(destDir, f));
        // Cross-platform CSS entry (Taro / uni-app): emit standard .css in dist/plugins/<Name>/
        // (kept outside miniprogram_dist so WeChat 构建npm stays untouched).
        if (f === 'style.wxss') {
          const cssDestDir = join(distRoot, 'plugins', plugin);
          mkdirSync(cssDestDir, { recursive: true });
          const rawPluginCss = readFileSync(join(pluginDir, f), 'utf8');
          writeFileSync(join(cssDestDir, 'style.css'), rpxToLogicalPx(rawPluginCss));
        }
      }
    }
  }
  console.log('[x-markdown-mini] plugin styles copied to dist/plugins and dist/miniprogram_dist/plugins');
}

// 1c. KaTeX runtime fonts — WeChat only.
// Alipay 真机 loadFontFace 只认白名单 https CDN ttf（见 shared/loadKatexFonts.ts 的 KATEX_FONT_CDN），
// 包内本地 ttf 与 base64 data URI 均不生效，故不再向 Alipay 包根（distRoot）发 ttf、也不再生成
// base64 数据模块（katex-font-data.js）——净减包体。WeChat 的 /miniprogram_npm/.../katex-fonts 是
// 构建npm 真实产出的可解析路径，作为「本地优先 + CDN 兜底」的本地那一档，仍然发布。
copyKatexTtfFonts(distMpRoot);
console.log('[x-markdown-mini] KaTeX ttf fonts copied to miniprogram_dist (WeChat local fallback)');

// 1d. Cross-platform (Taro / uni-app) single-source base stylesheet + uni-app SFC assets.
// Kept strictly outside dist/miniprogram_dist so native WeChat 构建npm receives zero extra files.
function stripCssImports(css) {
  return css.replace(/^\s*@import\s+[^;]+;\s*$/gm, '').trim();
}

const wechatMarkdownWxss = join(srcRoot, 'wechat', 'Markdown', 'index.wxss');
const wechatRendererWxss = join(srcRoot, 'wechat', 'MiniNodeRenderer', 'index.wxss');
if (existsSync(sharedElements) && existsSync(wechatMarkdownWxss) && existsSync(wechatRendererWxss)) {
  const parts = [
    '/* Auto-generated cross-platform base stylesheet for Taro & uni-app (single source). */',
    readFileSync(sharedElements, 'utf8').trim(),
    stripCssImports(readFileSync(wechatMarkdownWxss, 'utf8')),
    stripCssImports(readFileSync(wechatRendererWxss, 'utf8')),
    '.md-anim-text {\n  display: inline;\n}\n.md-tc-f,\n.md-tc-r {\n  box-sizing: border-box;\n}\n.md-custom-tag {\n  display: inline;\n  color: #1677ff;\n}',
  ];
  const mergedCss = rpxToLogicalPx(parts.join('\n\n')) + '\n';
  for (const target of [join(distRoot, 'taro', 'style.css'), join(distRoot, 'uni', 'style.css')]) {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, mergedCss);
  }
  console.log('[x-markdown-mini] synthesized cross-platform base style.css for taro and uni');
}

const uniSrc = join(srcRoot, 'uni');
if (existsSync(uniSrc)) {
  walkAndCopy(uniSrc, join(distRoot, 'uni'), /\.(vue|mjs|js|ts)$/);
  console.log('[x-markdown-mini] copied uni-app SFC components and types to dist/uni');
}
