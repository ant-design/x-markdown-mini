import katex from 'katex';
import type { MiniNode, Tokens, XMarkdownExtension } from '../../index.js';
import { htmlToMiniNodes } from '../shared/htmlToMiniNodes.js';

export interface LatexOptions {
  /** Options forwarded to katex.renderToString(). */
  katexOptions?: katex.KatexOptions;
  /** Callback invoked when KaTeX rendering fails for a formula. */
  onError?: (tex: string, err: Error) => MiniNode[];
  /**
   * Fill color for KaTeX's SVG glyphs (radical signs √, stretchy arrows, accents
   * like \vec / \widehat). They are drawn as background images, which cannot
   * inherit `currentColor`, so set this to match your text color (e.g. in dark
   * mode). A `\color{…}` inside the formula still wins. Default `#000`.
   */
  svgColor?: string;
}

// KaTeX doesn't support {align*}; replace with {aligned} (same visual result).
function replaceAlign(text: string): string {
  return text.replace(/\{align\*\}/g, '{aligned}');
}

// --- 字体「下沉到叶子」---------------------------------------------------------
// 背景：KaTeX 把字体类（mathnormal/mathbf/…）挂在 wrapper <span>（渲染为 <view>），真正字形
// 是无类名的后代 <text>。支付宝真机 (a) 不把 font-family 从 <view> 继承进叶子 <text>，(b) 跨
// 嵌套 <mini-node-renderer> 组件边界的「后代选择器」（.katex .mathnormal text）也不命中。所以
// 唯一可靠的办法是把字体意图「下沉」成一个类、直接盖到每个字形 <text> 上，再用「单类选择器」
// （.kxf-*，命中 text 自身、不跨边界）赋字体——与 element 样式必须放在 MiniNodeRenderer 的既有
// 结论一致。kxf-* → 唯一 family 的映射见 plugins/Latex/style.acss 与 shared/loadKatexFonts.ts。
function fontClassFor(cls: string): string | null {
  const c = ' ' + cls + ' ';
  if (c.indexOf(' mathnormal ') > -1) return 'kxf-mathitalic';
  if (c.indexOf(' boldsymbol ') > -1) return 'kxf-mathbolditalic';
  if (c.indexOf(' mathbf ') > -1 || c.indexOf(' textbf ') > -1) return 'kxf-mainbold';
  if (c.indexOf(' mathit ') > -1 || c.indexOf(' textit ') > -1) return 'kxf-mainitalic';
  if (c.indexOf(' mathboldfrak ') > -1 || c.indexOf(' textboldfrak ') > -1) return 'kxf-frakbold';
  if (c.indexOf(' mathfrak ') > -1 || c.indexOf(' textfrak ') > -1) return 'kxf-frak';
  if (c.indexOf(' amsrm ') > -1 || c.indexOf(' mathbb ') > -1 || c.indexOf(' textbb ') > -1) return 'kxf-ams';
  if (c.indexOf(' mathcal ') > -1) return 'kxf-cal';
  if (c.indexOf(' mathscr ') > -1 || c.indexOf(' textscr ') > -1) return 'kxf-script';
  if (c.indexOf(' mathboldsf ') > -1 || c.indexOf(' textboldsf ') > -1) return 'kxf-sfbold';
  if (c.indexOf(' mathsfit ') > -1 || c.indexOf(' mathitsf ') > -1 || c.indexOf(' textitsf ') > -1) return 'kxf-sfitalic';
  if (c.indexOf(' mathsf ') > -1 || c.indexOf(' textsf ') > -1) return 'kxf-sf';
  if (c.indexOf(' mathtt ') > -1 || c.indexOf(' texttt ') > -1) return 'kxf-tt';
  if (c.indexOf(' mathrm ') > -1 || c.indexOf(' textrm ') > -1 || c.indexOf(' mainrm ') > -1) return 'kxf-main';
  if (c.indexOf(' delimsizing ') > -1 || c.indexOf(' delim-size1 ') > -1 || c.indexOf(' delim-size4 ') > -1) {
    if (c.indexOf(' size4 ') > -1 || c.indexOf(' delim-size4 ') > -1) return 'kxf-size4';
    if (c.indexOf(' size3 ') > -1) return 'kxf-size3';
    if (c.indexOf(' size2 ') > -1) return 'kxf-size2';
    if (c.indexOf(' size1 ') > -1 || c.indexOf(' delim-size1 ') > -1) return 'kxf-size1';
  }
  if (c.indexOf(' small-op ') > -1) return 'kxf-size1';
  if (c.indexOf(' large-op ') > -1) return 'kxf-size2';
  return null;
}

function fontStyleFor(kxf: string): string {
  switch (kxf) {
    case 'kxf-main': return 'font-family:"KaTeX_Main","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-mainbold': return 'font-family:"KaTeX_MainBold","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-mainitalic': return 'font-family:"KaTeX_MainItalic","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-mathitalic': return 'font-family:"KaTeX_MathItalic","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-mathbolditalic': return 'font-family:"KaTeX_MathBoldItalic","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-ams': return 'font-family:"KaTeX_AMS","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-cal': return 'font-family:"KaTeX_Caligraphic","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-frak': return 'font-family:"KaTeX_Fraktur","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-frakbold': return 'font-family:"KaTeX_FrakturBold","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-script': return 'font-family:"KaTeX_Script","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-sf': return 'font-family:"KaTeX_SansSerif","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-sfbold': return 'font-family:"KaTeX_SansSerifBold","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-sfitalic': return 'font-family:"KaTeX_SansSerifItalic","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-tt': return 'font-family:"KaTeX_Typewriter","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-size1': return 'font-family:"KaTeX_Size1","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-size2': return 'font-family:"KaTeX_Size2","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-size3': return 'font-family:"KaTeX_Size3","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    case 'kxf-size4': return 'font-family:"KaTeX_Size4","PingFang SC","Helvetica Neue",Helvetica,Arial,sans-serif;font-style:normal;font-weight:normal;';
    default: return '';
  }
}

// 把字体意图下沉到每个字形 <text>：沿途记住最近祖先的字体类，盖到叶子 text 的 class 上。
function stampFontClasses(list: MiniNode[], inherited: string): void {
  for (const node of list) {
    if (node.name === 'text') {
      const prev = node.attrs && node.attrs.class ? String(node.attrs.class) + ' ' : '';
      const prevStyle = node.attrs && node.attrs.style ? String(node.attrs.style) : '';
      node.attrs = {
        ...node.attrs,
        class: prev + inherited,
        style: fontStyleFor(inherited) + prevStyle,
      };
      continue;
    }
    if (node.name === 'br') continue;
    const cls = node.attrs && node.attrs.class ? String(node.attrs.class) : '';
    const next = fontClassFor(cls) || inherited;
    if (node.children) stampFontClasses(node.children, next);
  }
}

// --- Tokenizers ---

const inlineRule = /^(?:(\${1,2})(?!\$)([^$\n]+?)\1(?!\$)|\\\((.+?)\\\))/;
const blockRule =
  /^(?:(\${1,2})\n([\s\S]+?)\n\1|\$\$((?:[^$]|\$(?!\$))+?)\$\$)(?:\n|$)|^\\\[((?:\\.|[^\\])+?)\\\]/;

function inlineKatexTokenizer(this: any, src: string): Tokens.Generic | undefined {
  const match = src.match(inlineRule);
  if (!match) return undefined;
  const text = replaceAlign((match[2] || match[3]).trim());
  return {
    type: 'inlineKatex',
    raw: match[0],
    text,
    displayMode: false,
  } as unknown as Tokens.Generic;
}

function blockKatexTokenizer(this: any, src: string): Tokens.Generic | undefined {
  const match = src.match(blockRule);
  if (!match) return undefined;
  const text = replaceAlign((match[2] || match[3] || match[4]).trim());
  return {
    type: 'blockKatex',
    raw: match[0],
    text,
    displayMode: true,
  } as unknown as Tokens.Generic;
}

// Block-level `start`: point marked at the next block-math opener so it breaks a
// paragraph there. Without this, a `\[…\]` (or `$$\n…`) line that immediately
// follows text is absorbed into the paragraph and its `\[`/`\]` degrade to
// escape tokens instead of display math.
//
// Like `inlineStart`, this VERIFIES `blockRule` actually matches at the
// candidate before returning its index — otherwise a stray `$` at a line end
// (e.g. a price, or an inline `$x$` closing a line) could ask marked to cut a
// paragraph where no block formula follows. Candidate openers are `$` (the
// `${1,2}\n` block form) and `\[`; scan forward until one that matches.
function blockStart(src: string): number | undefined {
  let from = 0;
  while (from <= src.length) {
    const dollar = src.indexOf('$', from);
    const bracket = src.indexOf('\\[', from);
    if (dollar === -1 && bracket === -1) return undefined;
    const index = Math.min(dollar === -1 ? Infinity : dollar, bracket === -1 ? Infinity : bracket);
    // Marked passes src.slice(1) here; index 0 is not a verified line start.
    // Blocks at the actual input start are handled directly by the tokenizer.
    const startsLine = index > 0 && src.charCodeAt(index - 1) === 10;
    if (startsLine && blockRule.test(src.slice(index))) return index;
    from = index + 1;
  }
  return undefined;
}

function inlineStart(src: string): number | undefined {
  let from = 0;
  while (from < src.length) {
    const dollarIndex = src.indexOf('$', from);
    const parenIndex = src.indexOf('\\(', from);
    if (dollarIndex === -1 && parenIndex === -1) return undefined;
    const index = Math.min(
      dollarIndex === -1 ? Infinity : dollarIndex,
      parenIndex === -1 ? Infinity : parenIndex,
    );
    // Verify the match is actually valid at this position
    if (inlineRule.test(src.slice(index))) return index;
    // If not valid at this position, skip past it and try from next occurrence
    from = index + 1;
  }
  return undefined;
}

// --- SVG → 背景图 -------------------------------------------------------------
// KaTeX 用内联 <svg><path d=…> 画根号 √、可伸缩箭头、\vec/\widehat 等。小程序没有 <svg>
// 元素，htmlToMiniNodes 会把它降级成无属性的 span（path 的 d 丢失），根号整个消失。
// 这里在解析前把每个 <svg> 换成一个占位 span，再把它改写成「base64 SVG 背景图」：
// 两端的 view 与微信 rich-text 的 span 都支持 base64 背景图，无需新组件、模板分支或点击语义。
//
// 根号/箭头的 svg 是 400em 宽、`preserveAspectRatio="… slice"` 的长条，靠父级 .hide-tail
// 的 overflow:hidden 裁出可见部分。直接把 400em 宽的 SVG 当背景会光栅化成上万像素宽的位图，
// 所以拆成两层：定宽的「头」（父级 min-width 那段：√ 的钩 / 箭头的尖）+ 1 个单位宽、横向
// 拉伸的「尾」（只剩那条横线，横向均匀，拉伸无失真），两层都是小位图。

const SVG_RE = /<svg\b([^>]*)>([\s\S]*?)<\/svg>/g;
const SVG_PLACEHOLDER = '<span class="katex-svg-bg"></span>';
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// 小程序运行时不保证有 btoa / Buffer；KaTeX 的 svg 全是 ASCII，手写编码即可。
function toBase64(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i += 3) {
    const n = (s.charCodeAt(i) << 16) | ((s.charCodeAt(i + 1) || 0) << 8) | (s.charCodeAt(i + 2) || 0);
    out += B64.charAt((n >> 18) & 63) + B64.charAt((n >> 12) & 63) +
      (i + 1 < s.length ? B64.charAt((n >> 6) & 63) : '=') +
      (i + 2 < s.length ? B64.charAt(n & 63) : '=');
  }
  return out;
}

function svgAttr(attrs: string, name: string): string {
  const m = new RegExp('\\s' + name + '="([^"]*)"').exec(attrs);
  return m ? m[1] : '';
}

function styleProp(style: string, name: string): string {
  const m = new RegExp('(?:^|;)\\s*' + name + '\\s*:\\s*([^;]+)').exec(style);
  return m ? m[1].trim() : '';
}

function svgUrl(viewBox: string, par: string, body: string, color: string): string {
  const vb = viewBox.split(/[\s,]+/);
  // 显式 width/height（= viewBox 尺寸，无单位）给背景图一个确定的固有尺寸与宽高比。
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + vb[2] + '" height="' + vb[3] +
    '" viewBox="' + viewBox + '" preserveAspectRatio="' + par + '"><g fill="' + color +
    '" stroke="' + color + '">' + body + '</g></svg>';
  return 'url(data:image/svg+xml;base64,' + toBase64(svg) + ')';
}

interface RawSvg { attrs: string; body: string }

function svgStyle(raw: RawSvg, parentStyle: string, color: string): string {
  const viewBox = svgAttr(raw.attrs, 'viewBox');
  const vb = viewBox.split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || vb.some(isNaN)) return 'display:none;';
  const par = svgAttr(raw.attrs, 'preserveAspectRatio') || 'xMidYMid meet';
  const height = svgAttr(raw.attrs, 'height');
  // KaTeX 的 path 只靠 fill 着色；\cancel 等 <line> 需要 stroke，path 上要关掉 stroke。
  const body = raw.body.replace(/<path\b/g, '<path stroke="none"');
  // 对齐 KaTeX CSS 的 `.katex svg { display:block; position:absolute; width:100%; height:inherit }`。
  // height 用 svg 自身的 height（KaTeX 父级高度与之相同）而非 inherit：支付宝递归渲染时
  // 父 view 与本节点之间隔着 <mini-node-renderer> 宿主，inherit 取到的是宿主的 auto。
  let style = 'display:block;position:absolute;width:100%;height:' + (height && height.indexOf('%') < 0 ? height : '100%') + ';';
  const own = svgAttr(raw.attrs, 'style');
  if (own) style += own.replace(/;?$/, ';');
  style += 'background-repeat:no-repeat;';

  const headEm = parseFloat(styleProp(parentStyle, 'min-width'));
  const heightEm = parseFloat(height);
  const align = par.slice(0, 4);
  if (par.indexOf('slice') > -1 && vb[2] >= 100000 && headEm > 0 && heightEm > 0 &&
      (align === 'xMin' || align === 'xMax')) {
    const unitsPerEm = vb[3] / heightEm;
    const headU = Math.min(vb[2], Math.ceil(headEm * unitsPerEm));
    const left = align === 'xMin';
    const head = svgUrl((left ? vb[0] : vb[0] + vb[2] - headU) + ' ' + vb[1] + ' ' + headU + ' ' + vb[3], 'none', body, color);
    const tail = svgUrl((left ? vb[0] + headU : vb[0] + vb[2] - headU - 1) + ' ' + vb[1] + ' 1 ' + vb[3], 'none', body, color);
    return style +
      'background-image:' + head + ',' + tail + ';' +
      'background-size:' + headEm + 'em 100%,100% 100%;' +
      'background-position:' + (left ? 'left top,' + headEm + 'em top;' : 'right top,right ' + headEm + 'em top;');
  }
  if (par.indexOf('slice') > -1) {
    // 其余 slice（如 brace-center 的 xMid）：按高度等比铺，交给 overflow 裁剪。
    const pos = align === 'xMax' ? 'right' : align === 'xMin' ? 'left' : 'center';
    return style + 'background-image:' + svgUrl(viewBox, par, body, color) + ';background-size:auto 100%;background-position:' + pos + ' top;';
  }
  // 有限尺寸（\vec、\widehat 等）：盒子就是 svg 的尺寸，preserveAspectRatio 在 svg 内部生效。
  return style + 'background-image:' + svgUrl(viewBox, par, body, color) + ';background-size:100% 100%;';
}

// 按文档顺序（与占位 span 在树里的先序遍历顺序一致）把占位节点改写成背景图节点。
function applySvgs(list: MiniNode[], svgs: RawSvg[], cursor: { i: number }, color: string, parentStyle: string): void {
  for (const node of list) {
    if (node.name === 'text' || node.name === 'br') continue;
    const style = node.attrs && node.attrs.style ? String(node.attrs.style) : '';
    if (node.attrs && node.attrs.class === 'katex-svg-bg') {
      const raw = svgs[cursor.i++];
      if (raw) node.attrs = { ...node.attrs, style: svgStyle(raw, parentStyle, color) };
      continue;
    }
    const ownColor = styleProp(style, 'color');
    if (node.children) applySvgs(node.children, svgs, cursor, ownColor || color, style);
  }
}

// --- Renderers ---

function renderKatex(tex: string, displayMode: boolean, options: LatexOptions): MiniNode[] {
  let html: string;
  try {
    html = katex.renderToString(tex, {
      displayMode,
      output: 'html',
      ...options.katexOptions,
      // The plugin owns error handling: force KaTeX to throw on invalid input
      // so we never emit its red `.katex-error` markup. This is intentionally
      // set after the spread so a caller's `throwOnError: false` cannot re-enable
      // the broken-formula output (common during streaming of partial formulas).
      throwOnError: true,
    });
  } catch (err) {
    // On a parse error don't render anything by default; `onError` can supply a
    // custom fallback (e.g. show the raw source) if a caller wants one.
    return options.onError ? options.onError(tex, err as Error) : [];
  }
  const svgs: RawSvg[] = [];
  html = html.replace(SVG_RE, (_m, attrs: string, body: string) => {
    svgs.push({ attrs, body });
    return SVG_PLACEHOLDER;
  });
  const nodes = htmlToMiniNodes(html, false);
  if (svgs.length) applySvgs(nodes, svgs, { i: 0 }, options.svgColor || '#000', '');
  // 小程序样式只能用后代选择器，这里给 KaTeX 原版 `>` 子选择器命中的节点打标记：
  // katex-vlist-child ↔ `.vlist > span`，katex-col-child ↔ `.col-align-* > .vlist-t`。
  const markNodes = (list: MiniNode[], parentIsVlist = false, parentIsCol = false): void => {
    for (const node of list) {
      if (node.name !== 'text' && node.name !== 'br') {
        const current = String(node.attrs?.class ?? '');
        let marker = node.name === 'img' ? 'katex-node katex-img' : 'katex-node';
        if (parentIsVlist) marker += ' katex-vlist-child';
        if (parentIsCol) marker += ' katex-col-child';
        node.attrs = { ...node.attrs, class: current ? `${current} ${marker}` : marker };
        const classes = current.split(/\s+/);
        const isVlist = classes.includes('vlist');
        const isCol = classes.some((c) => c.startsWith('col-align-'));
        if (node.children) markNodes(node.children, isVlist, isCol);
        continue;
      }
      if (node.children) markNodes(node.children, false, false);
    }
  };
  markNodes(nodes);
  // 字体下沉：默认 kxf-main（正体数字/算符/标点），遇字体类则切换。真机靠这些单类选择器赋字体。
  stampFontClasses(nodes, 'kxf-main');
  const wrapper = displayMode ? 'div' : 'span';
  const className = displayMode ? 'katex-display' : 'katex-inline';
  return [{ name: wrapper, attrs: { class: className }, children: nodes }];
}

export default function Latex(options: LatexOptions = {}): XMarkdownExtension {
  return {
    extensions: [
      {
        name: 'inlineKatex',
        level: 'inline',
        start: inlineStart,
        tokenizer: inlineKatexTokenizer,
        miniRenderer: (token) =>
          renderKatex((token as unknown as { text: string }).text, false, options),
      },
      {
        name: 'blockKatex',
        level: 'block',
        start: blockStart,
        tokenizer: blockKatexTokenizer,
        miniRenderer: (token) =>
          renderKatex((token as unknown as { text: string }).text, true, options),
      },
    ],
  };
}
