import type { MiniNode, Platform, PlatformInput } from '../../index.js';
import { getTableShadowState, type TableShadowState } from './tableScroll.js';

export { getTableShadowState, type TableShadowState };

export type CrossPlatformRenderMode = 'native' | 'richtext';

export interface RichTextElementNode {
  type?: 'node';
  name: string;
  attrs?: Record<string, string>;
  children?: RichTextNode[];
}

export interface RichTextTextNode {
  type: 'text';
  text: string;
}

export type RichTextNode = RichTextElementNode | RichTextTextNode;

export const COPY_ICON_SRC =
  'https://mdn.alipayobjects.com/huamei_y8xg5f/afts/img/JXzqSoHDzm4AAAAAHpAAAAgADuJhAQFr/original';

declare const dd: any;
declare const my: any;
declare const tt: any;
declare const ks: any;
declare const swan: any;
declare const qq: any;
declare const xhs: any;
declare const wx: any;
declare const navigator: any;

interface ResolvedNativeHost {
  kind: 'alipay' | 'wxml';
  platform: Platform;
  api: any;
}

function isObj(x: unknown): boolean {
  return x !== null && (typeof x === 'object' || typeof x === 'function');
}

/**
 * Safeguard #1: Direct native mini-program global probe before framework wrappers (`Taro` / `uni`).
 * Order strictly prioritizes specific containers over compatibility aliases (`dd` > `my`, `tt/...` > `wx`).
 */
export function resolveNativeHost(): ResolvedNativeHost | null {
  if (typeof dd !== 'undefined' && isObj(dd)) return { kind: 'alipay', platform: 'dingtalk', api: dd };
  if (typeof my !== 'undefined' && isObj(my)) return { kind: 'alipay', platform: 'alipay', api: my };
  if (typeof tt !== 'undefined' && isObj(tt)) return { kind: 'wxml', platform: 'douyin', api: tt };
  if (typeof ks !== 'undefined' && isObj(ks)) return { kind: 'wxml', platform: 'kuaishou', api: ks };
  if (typeof swan !== 'undefined' && isObj(swan)) return { kind: 'wxml', platform: 'baidu', api: swan };
  if (typeof qq !== 'undefined' && isObj(qq)) return { kind: 'wxml', platform: 'qq', api: qq };
  if (typeof xhs !== 'undefined' && isObj(xhs)) return { kind: 'wxml', platform: 'xhs', api: xhs };
  if (typeof wx !== 'undefined' && isObj(wx)) return { kind: 'wxml', platform: 'wechat', api: wx };
  return null;
}

/**
 * Returns true when running inside an Alipay / DingTalk AXML-family container where nested
 * `<text><text>` is illegal and must use an outer inline `<view class="md-anim-text">` instead.
 */
export function isAlipayFamilyHost(): boolean {
  const host = resolveNativeHost();
  return !!host && host.kind === 'alipay';
}

/**
 * Resolve target platform for cross-platform components (Taro / uni-app).
 * On H5 / HarmonyOS Web where no mini-program global exists, defaults to `'wechat'`
 * (standard responsive CSS table classes without inline `rpx` row widths).
 */
export function resolveCrossPlatform(platform?: PlatformInput): Platform {
  if (platform && platform !== 'auto') return platform;
  const host = resolveNativeHost();
  return host ? host.platform : 'wechat';
}

// --- Node predicates & attribute helpers (1:1 parity with native index.wxs) ---

const INLINE_MAP: Record<string, 1> = {
  strong: 1,
  em: 1,
  del: 1,
  code: 1,
  a: 1,
  span: 1,
};

export function isInlineNode(name: string): boolean {
  return INLINE_MAP[name] === 1;
}

export function isTextNode(name: string): boolean {
  return name === 'text';
}

export function isBrNode(name: string): boolean {
  return name === 'br';
}

export function isImgNode(name: string): boolean {
  return name === 'img';
}

export function isHrNode(name: string): boolean {
  return name === 'hr';
}

export function isPreNode(name: string): boolean {
  return name === 'pre';
}

export function isTableNode(name: string): boolean {
  return name === 'table';
}

export function isCopyNode(name: string): boolean {
  return name === 'copy-button';
}

export function isDetailsNode(name: string): boolean {
  return name === 'details';
}

export function summaryOfNode(node: MiniNode): string {
  return String((node.attrs && node.attrs.summary) || 'Details');
}

export function resolveDetailsOpen(
  openMap: Record<string, boolean> | null | undefined,
  key: string | number,
  node: MiniNode,
): boolean {
  const k = String(key);
  if (openMap && openMap[k] !== undefined) return !!openMap[k];
  return !!(node.attrs && node.attrs.open);
}

export function isKatexNode(node: MiniNode): boolean {
  const cls = String((node.attrs && node.attrs.class) || '');
  return cls.indexOf('katex') > -1;
}

export function hasKatexNodes(nodes: MiniNode[] | undefined): boolean {
  if (!nodes) return false;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n) continue;
    if (isKatexNode(n) || hasKatexNodes(n.children)) return true;
  }
  return false;
}

export function hasDirectTableNodes(nodes: MiniNode[] | undefined): boolean {
  if (!nodes) return false;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n && isTableNode(n.name)) return true;
  }
  return false;
}

export function hasAnyTableNodes(nodes: MiniNode[] | undefined): boolean {
  if (!nodes) return false;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n) continue;
    if (isTableNode(n.name) || hasAnyTableNodes(n.children)) return true;
  }
  return false;
}

export function isListItemNode(node: MiniNode): boolean {
  const cls = String((node.attrs && node.attrs.class) || '');
  return cls.indexOf('md-list-item') > -1;
}

export function isMarkerNode(node: MiniNode): boolean {
  const cls = String((node.attrs && node.attrs.class) || '');
  return cls.indexOf('md-list-marker') > -1 || cls.indexOf('md-task-checkbox') > -1;
}

export function isRichInlineNode(node: MiniNode): boolean {
  const ch = node.children;
  if (!ch) return false;
  for (let i = 0; i < ch.length; i++) {
    const nm = ch[i].name;
    if (nm !== 'text' && nm !== 'br') return true;
  }
  return false;
}

export function isCustomSlotNode(name: string, slotComponents?: string[] | null): boolean {
  return !!slotComponents && slotComponents.indexOf(name) > -1;
}

export function unwrapStandaloneSlotParagraph(
  node: MiniNode,
  slotTags?: string[] | null,
): MiniNode | null {
  if (!slotTags || slotTags.length === 0) return null;
  if (node.name !== 'p' || !node.children || node.children.length === 0) return null;
  let found: MiniNode | null = null;
  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    if (isCustomSlotNode(child.name, slotTags)) {
      if (found) return null;
      found = child;
      continue;
    }
    if (child.name === 'text' && !valueOfNode(child).trim()) continue;
    return null;
  }
  return found;
}

export function classOfNode(node: MiniNode): string {
  const cls = String((node.attrs && node.attrs.class) || '');
  if (node.animate) {
    return cls ? cls + ' md-animate-block' : 'md-animate-block';
  }
  return cls;
}

export function segClassOfNode(node: MiniNode): string {
  const cls = classOfNode(node);
  if (cls.indexOf('md-inline-code') > -1) {
    return cls.replace('md-inline-code', 'md-inline-code-txt');
  }
  return cls;
}

export function styleOfNode(node: MiniNode): string {
  return String((node.attrs && node.attrs.style) || '');
}

export function srcOfNode(node: MiniNode): string {
  return String((node.attrs && node.attrs.src) || '');
}

export function valueOfNode(node: MiniNode): string {
  return String((node.attrs && node.attrs.value) || '');
}

export function copyPayloadOfNode(node: MiniNode): string {
  return String((node.attrs && node.attrs['data-copy']) || '');
}

export function leftShadowClass(
  shadows: Record<string, TableShadowState> | null | undefined,
  key: string | number,
): string {
  const state = shadows && shadows[String(key)];
  return state && state.left ? 'markdownx-edge-shadow--visible' : '';
}

export function rightShadowClass(
  shadows: Record<string, TableShadowState> | null | undefined,
  key: string | number,
): string {
  const state = shadows && shadows[String(key)];
  return state && state.right ? 'markdownx-edge-shadow--visible' : '';
}

// --- Safeguard #2: Universal `<rich-text>` Node Array converter (`toRichTextNodes`) ---

const RICHTEXT_CLASS_STYLES: Array<[string, string]> = [
  ['md-heading', 'display:block;font-weight:bold;line-height:1.3;margin:12px 0 6px;'],
  ['md-h1', 'font-size:22px;'],
  ['md-h2', 'font-size:19px;'],
  ['md-h3', 'font-size:17px;'],
  ['md-h4', 'font-size:15px;'],
  ['md-h5', 'font-size:14px;'],
  ['md-h6', 'font-size:13px;color:#666666;'],
  ['md-paragraph', 'display:block;margin:0 0 8px;'],
  ['md-blockquote', 'display:block;margin:6px 0;padding:4px 8px;border-left:3px solid #d9d9d9;color:#555555;background:#fafafa;'],
  ['md-list', 'display:block;margin:4px 0 8px;padding-left:16px;list-style:none;'],
  ['md-list-item', 'display:flex;align-items:flex-start;margin:2px 0;list-style:none;'],
  ['md-list-marker', 'flex:0 0 14px;width:14px;margin-right:4px;line-height:1.65;text-align:center;'],
  ['md-list-content', 'display:block;flex:1;min-width:0;'],
  ['md-task-checkbox', 'display:inline-block;box-sizing:border-box;width:14px;height:14px;margin-right:5px;border:1px solid #8c8c8c;border-radius:3px;background:#ffffff;color:transparent;font-size:10px;font-weight:700;line-height:12px;text-align:center;'],
  ['md-task-checkbox--checked', 'border-color:#1677ff;background:#1677ff;color:#ffffff;'],
  ['md-hr', 'display:block;height:1px;background:#e5e5e5;margin:8px 0;'],
  ['md-strong', 'font-weight:bold;'],
  ['md-em', 'font-style:italic;'],
  ['md-del', 'text-decoration:line-through;'],
  ['md-s', 'text-decoration:line-through;'],
  ['md-link', 'display:inline;color:#1677ff;text-decoration:underline;'],
  ['md-inline-code', 'font-family:Menlo,Monaco,Consolas,monospace;font-size:13px;background:#f3f3f3;padding:1px 4px;margin:0 2px;border-radius:2px;'],
  ['md-code', 'display:block;font-family:Menlo,Monaco,Consolas,monospace;font-size:13px;line-height:1.6;white-space:pre;word-break:normal;'],
  ['md-img', 'display:block;max-width:100%;height:auto;margin:8px 0;border-radius:6px;'],
  ['md-table', 'display:table;width:100%;border-collapse:separate;border-spacing:0;font-size:13px;'],
  ['md-tr', 'display:table-row;'],
  ['md-th', 'display:table-cell;padding:6px 10px;border-right:1px solid #e5e5e5;border-bottom:1px solid #e5e5e5;background:#fafafa;font-weight:600;text-align:left;vertical-align:top;'],
  ['md-td', 'display:table-cell;padding:6px 10px;border-right:1px solid #e5e5e5;border-bottom:1px solid #e5e5e5;text-align:left;vertical-align:top;'],
  ['md-mark', 'border-radius:2px;background:#fffb8f;color:#1f1f1f;'],
  ['md-sup', 'font-size:75%;position:relative;top:-0.5em;'],
  ['md-sub', 'font-size:75%;position:relative;bottom:-0.25em;'],
  // Syntax highlight inline colors (GitHub Light palette matching plugins/CodeHighlight/style.wxss)
  ['hljs-comment', 'color:#6e7781;font-style:italic;'],
  ['hljs-quote', 'color:#6e7781;font-style:italic;'],
  ['hljs-keyword', 'color:#cf222e;'],
  ['hljs-selector-tag', 'color:#cf222e;'],
  ['hljs-type', 'color:#cf222e;'],
  ['hljs-Deletion', 'color:#82071e;background:#ffebe9;'],
  ['hljs-deletion', 'color:#82071e;background:#ffebe9;'],
  ['hljs-addition', 'color:#116329;background:#dafbe1;'],
  ['hljs-string', 'color:#0a3069;'],
  ['hljs-regexp', 'color:#0a3069;'],
  ['hljs-symbol', 'color:#0550ae;'],
  ['hljs-bullet', 'color:#0550ae;'],
  ['hljs-number', 'color:#0550ae;'],
  ['hljs-literal', 'color:#0550ae;'],
  ['hljs-variable', 'color:#953800;'],
  ['hljs-attr', 'color:#0550ae;'],
  ['hljs-attribute', 'color:#0550ae;'],
  ['hljs-built_in', 'color:#953800;'],
  ['hljs-title', 'color:#8250df;'],
  ['hljs-section', 'color:#0550ae;font-weight:bold;'],
  ['hljs-meta', 'color:#6e7781;'],
  ['hljs-tag', 'color:#116329;'],
  ['hljs-name', 'color:#116329;'],
  ['hljs-selector-class', 'color:#6639ba;'],
  ['hljs-emphasis', 'font-style:italic;'],
  ['hljs-strong', 'font-weight:bold;'],
];

const RICHTEXT_TAG_ALIAS: Record<string, string> = {
  table: 'div',
  thead: 'div',
  tbody: 'div',
  tr: 'div',
  th: 'div',
  td: 'div',
  ul: 'div',
  ol: 'div',
  li: 'div',
  details: 'div',
  section: 'div',
};

const INTERNAL_NON_HTML_ATTRS: Record<string, 1> = {
  value: 1,
  summary: 1,
  open: 1,
  lang: 1,
};

function normalizeRichInlineUnits(style: string): string {
  if (!style || style.indexOf('rpx') === -1) return style;
  return style.replace(/(-?\d+(?:\.\d+)?)rpx\b/g, (_m, num) => {
    const px = Number(num) / 2;
    return (Number.isInteger(px) ? px : Number(px.toFixed(2))) + 'px';
  });
}

function computeFallbackInlineStyle(cls: string, existingStyle: string, tagName?: string): string {
  const cleanExisting = normalizeRichInlineUnits(existingStyle);
  let built = '';
  if (tagName === 'img') {
    built += 'display:block;max-width:100%;height:auto;margin:8px 0;border-radius:6px;';
  }
  if (cls) {
    const padded = ' ' + cls + ' ';
    for (let i = 0; i < RICHTEXT_CLASS_STYLES.length; i++) {
      const pair = RICHTEXT_CLASS_STYLES[i];
      if (padded.indexOf(' ' + pair[0] + ' ') > -1) {
        built += pair[1];
      }
    }
  }
  if (!built) return cleanExisting;
  return cleanExisting ? built + cleanExisting : built;
}

function sanitizeRichAttrs(
  attrs: Record<string, string | number | boolean> | undefined,
  styled: boolean,
  tagName?: string,
): Record<string, string> | undefined {
  if (!attrs && !styled) return undefined;
  const out: Record<string, string> = {};
  let hasKeys = false;
  if (attrs) {
    const keys = Object.keys(attrs);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (INTERNAL_NON_HTML_ATTRS[k] === 1) continue;
      const v = attrs[k];
      if (v === undefined || v === false) continue;
      out[k] = v === true ? k : String(v);
      hasKeys = true;
    }
  }
  if (styled) {
    const mergedStyle = computeFallbackInlineStyle(out['class'] || '', out.style || '', tagName);
    if (mergedStyle) {
      out.style = mergedStyle;
      hasKeys = true;
    }
  } else if (out.style) {
    out.style = normalizeRichInlineUnits(out.style);
  }
  return hasKeys ? out : undefined;
}

function convertOneRichNode(node: MiniNode, styled: boolean): RichTextNode {
  if (node.name === 'text') {
    const text = valueOfNode(node);
    const cls = String((node.attrs && node.attrs.class) || '');
    const rawStyle = String((node.attrs && node.attrs.style) || '');
    // Preserve explicit leaf styles (e.g. KaTeX `.kxf-*` font-family on Alipay/DingTalk) even
    // when `styled` is false; when `styled` is true, also synthesize class styles.
    if (rawStyle || (styled && cls)) {
      const style = styled
        ? computeFallbackInlineStyle(cls, rawStyle)
        : normalizeRichInlineUnits(rawStyle);
      if (style || cls) {
        const spanAttrs: Record<string, string> = {};
        if (cls) spanAttrs['class'] = cls;
        if (style) spanAttrs.style = style;
        return {
          type: 'node',
          name: 'span',
          attrs: spanAttrs,
          children: [{ type: 'text', text }],
        };
      }
    }
    return { type: 'text', text };
  }
  if (node.name === 'br') {
    return { type: 'node', name: 'br' };
  }
  if (node.name === 'a') {
    const text = valueOfNode(node);
    const attrs = sanitizeRichAttrs(node.attrs, styled, 'a');
    return {
      type: 'node',
      name: 'span',
      attrs,
      children: text
        ? [{ type: 'text', text }]
        : node.children
          ? toRichTextNodes(node.children, { styled })
          : [],
    };
  }
  if (styled && isDetailsNode(node.name)) {
    const summaryText = '▶ ' + summaryOfNode(node);
    const children: RichTextNode[] = [
      {
        type: 'node',
        name: 'div',
        attrs: {
          class: 'md-details-summary',
          style: 'display:block;padding:8px 10px;background:#fafafa;font-weight:600;',
        },
        children: [{ type: 'text', text: summaryText }],
      },
    ];
    if (node.children && node.children.length > 0) {
      children.push({
        type: 'node',
        name: 'div',
        attrs: {
          class: 'md-details-body',
          style: 'display:block;padding:8px 10px 4px;border-top:1px solid #e5e5e5;',
        },
        children: toRichTextNodes(node.children, { styled: true }),
      });
    }
    return {
      type: 'node',
      name: 'div',
      attrs: {
        class: 'md-details',
        style: 'display:block;margin:8px 0;border:1px solid #e5e5e5;border-radius:6px;overflow:hidden;',
      },
      children,
    };
  }
  const rawName = node.name || 'div';
  const mappedName = styled && RICHTEXT_TAG_ALIAS[rawName] ? RICHTEXT_TAG_ALIAS[rawName] : rawName;
  const elem: RichTextElementNode = { type: 'node', name: mappedName };
  const attrs = sanitizeRichAttrs(node.attrs, styled, rawName);
  if (attrs) elem.attrs = attrs;
  if (node.children && node.children.length > 0) {
    elem.children = toRichTextNodes(node.children, { styled });
  }
  return elem;
}

export function toRichTextNodes(
  nodes: MiniNode[] | undefined,
  options?: { styled?: boolean },
): RichTextNode[] {
  if (!nodes || nodes.length === 0) return [];
  const styled = !!(options && options.styled);
  const out: RichTextNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    out.push(convertOneRichNode(nodes[i], styled));
  }
  return out;
}

/**
 * Wraps code-block children inside a `white-space: pre` monospace container for `renderMode="richtext"`
 * so line breaks and indentation survive `<rich-text>` HTML whitespace normalization.
 */
export function toRichTextCodeNodes(children: MiniNode[] | undefined): RichTextNode[] {
  return [
    {
      type: 'node',
      name: 'div',
      attrs: {
        class: 'md-code',
        style:
          'display:block;font-family:Menlo,Monaco,Consolas,monospace;font-size:13px;line-height:1.6;white-space:pre;word-break:normal;',
      },
      children: toRichTextNodes(children, { styled: true }),
    },
  ];
}

// --- Host interactions: Clipboard + Toast + Table Measurement ---

export interface CopyTextOptions {
  /** Toast text on success (`已复制` or `链接已复制`). */
  successTitle?: string;
  /** Optional framework API fallback (`Taro` or `uni`) when native globals are absent. */
  fallbackApi?: any;
  /** Custom user intercept hook; return `false` to skip built-in clipboard & toast. */
  onCopy?: (text: string) => boolean | void;
}

function showHostToast(title: string, fallbackApi?: any): void {
  const native = resolveNativeHost();
  if (native && native.api && typeof native.api.showToast === 'function') {
    try {
      if (native.kind === 'alipay') {
        native.api.showToast({ content: title, duration: 1200 });
      } else {
        native.api.showToast({ title, icon: 'none', duration: 1200 });
      }
      return;
    } catch {
      /* ignore and fall through */
    }
  }
  if (fallbackApi && typeof fallbackApi.showToast === 'function') {
    try {
      fallbackApi.showToast({ title, icon: 'none', duration: 1200 });
    } catch {
      /* silent on H5 without toast impl */
    }
  }
}

export function copyTextWithFeedback(text: string, opts?: CopyTextOptions): void {
  if (!text) return;
  if (opts && typeof opts.onCopy === 'function') {
    if (opts.onCopy(text) === false) return;
  }
  const okMsg = (opts && opts.successTitle) || '已复制';
  const fallbackApi = opts && opts.fallbackApi;
  const native = resolveNativeHost();

  // 1. Direct native mini-program global (bypasses Taro/uni wrapper quirks)
  if (native && native.api) {
    if (native.kind === 'alipay' && typeof native.api.setClipboard === 'function') {
      native.api.setClipboard({
        text,
        success: () => showHostToast(okMsg, fallbackApi),
        fail: () => showHostToast('复制失败', fallbackApi),
      });
      return;
    }
    if (typeof native.api.setClipboardData === 'function') {
      native.api.setClipboardData({
        data: text,
        success: () => showHostToast(okMsg, fallbackApi),
        fail: () => showHostToast('复制失败', fallbackApi),
      });
      return;
    }
  }

  // 2. Framework API (`Taro.setClipboardData` / `uni.setClipboardData`)
  if (fallbackApi && typeof fallbackApi.setClipboardData === 'function') {
    try {
      fallbackApi.setClipboardData({
        data: text,
        success: () => showHostToast(okMsg, fallbackApi),
        fail: () => showHostToast('复制失败', fallbackApi),
      });
      return;
    } catch {
      /* fall through to Web clipboard */
    }
  }

  // 3. H5 Web Clipboard API fallback
  if (
    typeof navigator !== 'undefined' &&
    navigator &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    navigator.clipboard.writeText(text).then(
      () => showHostToast(okMsg, fallbackApi),
      () => showHostToast('复制失败', fallbackApi),
    );
  }
}

export interface MeasuredTableGeometry {
  viewportWidths: Record<string, number>;
  contentWidths: Record<string, number>;
  shadows: Record<string, TableShadowState>;
}

export function measureTablesFromHost(
  onMeasured: (geometry: MeasuredTableGeometry) => void,
  opts?: { scope?: any; fallbackApi?: any; keyPrefix?: string },
): void {
  const native = resolveNativeHost();
  const api =
    (native && native.api && typeof native.api.createSelectorQuery === 'function'
      ? native.api
      : null) ||
    (opts && opts.fallbackApi && typeof opts.fallbackApi.createSelectorQuery === 'function'
      ? opts.fallbackApi
      : null);
  if (!api) return;
  const keyPrefix = (opts && opts.keyPrefix) || '';

  try {
    let query = api.createSelectorQuery();
    if (opts && opts.scope && query && typeof query.in === 'function') {
      try {
        const scoped = query.in(opts.scope);
        if (scoped) query = scoped;
      } catch {
        /* Vue 3 Proxy or H5 host where .in() throws: keep unscoped query */
      }
    }
    if (!query || typeof query.selectAll !== 'function') return;
    query.selectAll('.md-table-scroll').boundingClientRect();
    query.selectAll('.md-table').boundingClientRect();
    query.exec((result: any[]) => {
      if (!result || !Array.isArray(result)) return;
      const viewports = result[0] || [];
      const tables = result[1] || [];
      if (!Array.isArray(viewports) || viewports.length === 0) return;

      const tableByKey: Record<string, any> = {};
      const viewportWidths: Record<string, number> = {};
      const contentWidths: Record<string, number> = {};
      const shadows: Record<string, TableShadowState> = {};

      for (let i = 0; i < tables.length; i++) {
        const item = tables[i];
        const ds = item && item.dataset;
        const key = String((ds && (ds.tableKey !== undefined ? ds.tableKey : ds.scrollKey)) ?? i);
        if (keyPrefix && key.indexOf(keyPrefix) !== 0) continue;
        tableByKey[key] = item;
      }
      for (let i = 0; i < viewports.length; i++) {
        const vp = viewports[i];
        const ds = vp && vp.dataset;
        const key = String((ds && (ds.tableKey !== undefined ? ds.tableKey : ds.scrollKey)) ?? i);
        if (keyPrefix && key.indexOf(keyPrefix) !== 0) continue;
        const vw = Number(vp && vp.width) || 0;
        const tw = Number(tableByKey[key] && tableByKey[key].width) || vw;
        viewportWidths[key] = vw;
        contentWidths[key] = tw;
        shadows[key] = getTableShadowState(0, tw, vw);
      }

      onMeasured({ viewportWidths, contentWidths, shadows });
    });
  } catch {
    /* Niche mini-program without selectorQuery support: silently degrade shadows */
  }
}

// --- Safeguard #3 & #4: Precomputed zero-expression view model for uni-app SFC templates ---

export interface UniAnimationSegmentView {
  key: number;
  cls: string;
  sty: string;
  val: string;
}

export interface UniHeaderItemView {
  key: string | number;
  kind: 'text' | 'copy' | 'box';
  cls: string;
  sty: string;
  val: string;
  copy: string;
  src: string;
  children: MiniNode[];
}

export interface UniTableCellView {
  key: string | number;
  cls: string;
  sty: string;
  children: MiniNode[];
}

export interface UniTableRowView {
  key: string | number;
  cls: string;
  sty: string;
  cells: UniTableCellView[];
}

export interface UniInlineRunView {
  key: string | number;
  cls: string;
  val: string;
}

export interface UniListPartView {
  key: string | number;
  isText: boolean;
  cls: string;
  sty: string;
  val: string;
  children: MiniNode[];
}

export interface UniViewNode {
  key: string | number;
  kind:
    | 'a'
    | 'text'
    | 'br'
    | 'hr'
    | 'img'
    | 'katex'
    | 'pre'
    | 'table'
    | 'details'
    | 'inline'
    | 'slot-inline'
    | 'listitem'
    | 'block'
    | 'richtext';
  cls: string;
  sty: string;
  tableCls: string;
  val: string;
  src: string;
  tableKey: string;
  detailsKey: string;
  open: boolean;
  arrowCls: string;
  summary: string;
  leftShadowCls: string;
  rightShadowCls: string;
  useRichBody: boolean;
  avoidNestedText: boolean;
  segments: UniAnimationSegmentView[] | null;
  headerItems: UniHeaderItemView[];
  rows: UniTableRowView[];
  inlineRuns: UniInlineRunView[];
  listParts: UniListPartView[];
  richNodes: RichTextNode[];
  children: MiniNode[];
  raw: MiniNode;
}

export interface PrepareUniViewOptions {
  animation?: boolean;
  renderMode?: CrossPlatformRenderMode;
  slotComponents?: string[] | null;
  detailsOpen?: Record<string, boolean> | null;
  tableShadows?: Record<string, TableShadowState> | null;
  tableKeyPrefix?: string;
  avoidNestedText?: boolean;
}

export type UniTopEntry =
  | { type: 'nodes'; key: string; nodes: MiniNode[] }
  | { type: 'slot'; key: string; node: MiniNode };

function collectPlainText(node: MiniNode): string {
  if (node.name === 'text' || node.name === 'a') return valueOfNode(node);
  let out = '';
  const ch = node.children || [];
  for (let i = 0; i < ch.length; i++) {
    out += collectPlainText(ch[i]);
  }
  return out;
}

/**
 * Splits top-level flattened nodes so standalone custom component tags (`<my-card>...</my-card>`)
 * are rendered at depth 1 in `Markdown.vue` via `<slot name="custom" :node="..." />`,
 * avoiding recursive `v-for + scoped slot` forwarding inside `MiniNodeRenderer.vue`.
 */
export function splitUniTopEntries(
  nodes: MiniNode[] | undefined,
  slotComponents?: string[] | null,
): UniTopEntry[] {
  if (!nodes || nodes.length === 0) return [];
  if (!slotComponents || slotComponents.length === 0) {
    return [{ type: 'nodes', key: 'g-0', nodes }];
  }
  const entries: UniTopEntry[] = [];
  let currentBatch: MiniNode[] = [];
  let batchStart = 0;

  const flush = (): void => {
    if (currentBatch.length === 0) return;
    entries.push({ type: 'nodes', key: 'g-' + batchStart, nodes: currentBatch });
    currentBatch = [];
  };

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (isCustomSlotNode(n.name, slotComponents)) {
      flush();
      entries.push({ type: 'slot', key: 's-' + i, node: n });
      continue;
    }
    const unwrapped = unwrapStandaloneSlotParagraph(n, slotComponents);
    if (unwrapped) {
      flush();
      entries.push({ type: 'slot', key: 's-' + i, node: unwrapped });
      continue;
    }
    if (currentBatch.length === 0) batchStart = i;
    currentBatch.push(n);
  }
  flush();
  return entries;
}

function buildHeaderItems(header: MiniNode[] | undefined): UniHeaderItemView[] {
  if (!header || header.length === 0) return [];
  const out: UniHeaderItemView[] = [];
  for (let i = 0; i < header.length; i++) {
    const h = header[i];
    const key = h.k !== undefined ? h.k : i;
    if (isTextNode(h.name)) {
      out.push({
        key,
        kind: 'text',
        cls: classOfNode(h),
        sty: '',
        val: valueOfNode(h),
        copy: '',
        src: '',
        children: [],
      });
    } else if (isCopyNode(h.name)) {
      out.push({
        key,
        kind: 'copy',
        cls: classOfNode(h) || 'md-copy-icon',
        sty: '',
        val: '',
        copy: copyPayloadOfNode(h),
        src: COPY_ICON_SRC,
        children: [],
      });
    } else {
      out.push({
        key,
        kind: 'box',
        cls: classOfNode(h),
        sty: styleOfNode(h),
        val: '',
        copy: '',
        src: '',
        children: h.children || [],
      });
    }
  }
  return out;
}

function buildSegments(node: MiniNode): UniAnimationSegmentView[] | null {
  const segs = node.animationSegments;
  if (!segs || segs.length === 0) return null;
  const baseCls = segClassOfNode(node);
  const out: UniAnimationSegmentView[] = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    out.push({
      key: s.k,
      cls: baseCls + (s.animate ? ' md-anim-char' : ''),
      sty: s.style || '',
      val: s.value,
    });
  }
  return out;
}

function makeEmptyUniViewNode(
  key: string | number,
  kind: UniViewNode['kind'],
  raw: MiniNode,
  avoidNestedText: boolean,
): UniViewNode {
  return {
    key,
    kind,
    cls: '',
    sty: '',
    tableCls: '',
    val: '',
    src: '',
    tableKey: '',
    detailsKey: '',
    open: false,
    arrowCls: 'md-details-arrow',
    summary: '',
    leftShadowCls: 'markdownx-edge-shadow markdownx-edge-shadow-left',
    rightShadowCls: 'markdownx-edge-shadow markdownx-edge-shadow-right',
    useRichBody: false,
    avoidNestedText,
    segments: null,
    headerItems: [],
    rows: [],
    inlineRuns: [],
    listParts: [],
    richNodes: [],
    children: [],
    raw,
  };
}

function buildTableShadowFullClass(
  side: 'left' | 'right',
  shadows: Record<string, TableShadowState> | null | undefined,
  key: string,
): string {
  const base =
    side === 'left'
      ? 'markdownx-edge-shadow markdownx-edge-shadow-left'
      : 'markdownx-edge-shadow markdownx-edge-shadow-right';
  const mod = side === 'left' ? leftShadowClass(shadows, key) : rightShadowClass(shadows, key);
  return mod ? base + ' ' + mod : base;
}

function makeSlotInlineViewNode(
  key: string | number,
  node: MiniNode,
  avoidNestedText: boolean,
): UniViewNode {
  const item = makeEmptyUniViewNode(key, 'slot-inline', node, avoidNestedText);
  const ownCls = classOfNode(node);
  item.cls = ownCls ? 'md-custom-tag ' + ownCls : 'md-custom-tag';
  item.sty = styleOfNode(node);
  item.val =
    collectPlainText(node) ||
    String((node.attrs && (node.attrs.label || node.attrs.text || node.attrs.title)) || '') ||
    '<' + node.name + '>';
  return item;
}

export function prepareUniViewNodes(
  nodes: MiniNode[] | undefined,
  opts?: PrepareUniViewOptions,
): UniViewNode[] {
  if (!nodes || nodes.length === 0) return [];
  const animation = !!(opts && opts.animation);
  const renderMode: CrossPlatformRenderMode =
    opts && opts.renderMode === 'richtext' ? 'richtext' : 'native';
  const slotTags = (opts && opts.slotComponents) || null;
  const detailsOpen = (opts && opts.detailsOpen) || null;
  const tableShadows = (opts && opts.tableShadows) || null;
  const tableKeyPrefix = (opts && opts.tableKeyPrefix) || '';
  const avoidNestedText =
    opts && opts.avoidNestedText !== undefined ? !!opts.avoidNestedText : isAlipayFamilyHost();

  if (renderMode === 'richtext') {
    const out: UniViewNode[] = [];
    let batch: MiniNode[] = [];
    let batchStart = 0;

    const flushBatch = (): void => {
      if (batch.length === 0) return;
      const item = makeEmptyUniViewNode('rt-' + batchStart, 'richtext', batch[0], avoidNestedText);
      item.richNodes = toRichTextNodes(batch, { styled: true });
      out.push(item);
      batch = [];
    };

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const key = node.k !== undefined ? node.k : i;
      const slotNode = isCustomSlotNode(node.name, slotTags)
        ? node
        : unwrapStandaloneSlotParagraph(node, slotTags);
      if (slotNode) {
        flushBatch();
        out.push(makeSlotInlineViewNode(key, slotNode, avoidNestedText));
      } else if (isPreNode(node.name)) {
        flushBatch();
        const item = makeEmptyUniViewNode(key, 'pre', node, avoidNestedText);
        item.cls = 'md-codeblock' + (node.animate ? ' md-animate-block' : '');
        item.headerItems = buildHeaderItems(node.header);
        item.useRichBody = true;
        item.richNodes = toRichTextCodeNodes(node.children);
        out.push(item);
      } else if (isTableNode(node.name)) {
        flushBatch();
        const tKey = tableKeyPrefix + i;
        const item = makeEmptyUniViewNode(key, 'table', node, avoidNestedText);
        item.cls = 'md-tableblock' + (node.animate ? ' md-animate-block' : '');
        item.tableKey = tKey;
        item.headerItems = buildHeaderItems(node.header);
        item.leftShadowCls = buildTableShadowFullClass('left', tableShadows, tKey);
        item.rightShadowCls = buildTableShadowFullClass('right', tableShadows, tKey);
        item.useRichBody = true;
        item.richNodes = toRichTextNodes([node], { styled: true });
        out.push(item);
      } else {
        if (batch.length === 0) batchStart = i;
        batch.push(node);
      }
    }
    flushBatch();
    return out;
  }

  const out: UniViewNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const key = node.k !== undefined ? node.k : i;

    if (node.name === 'a') {
      const item = makeEmptyUniViewNode(key, 'a', node, avoidNestedText);
      const cls = classOfNode(node);
      item.segments = animation ? buildSegments(node) : null;
      item.cls = item.segments && avoidNestedText ? 'md-anim-text ' + cls : cls;
      item.sty = styleOfNode(node);
      item.val = valueOfNode(node);
      out.push(item);
      continue;
    }

    if (isTextNode(node.name)) {
      const item = makeEmptyUniViewNode(key, 'text', node, avoidNestedText);
      const cls = classOfNode(node);
      item.segments = animation && !isMarkerNode(node) ? buildSegments(node) : null;
      item.cls = item.segments && avoidNestedText ? 'md-anim-text ' + cls : cls;
      item.sty = styleOfNode(node);
      item.val = valueOfNode(node);
      out.push(item);
      continue;
    }

    if (isBrNode(node.name)) {
      out.push(makeEmptyUniViewNode(key, 'br', node, avoidNestedText));
      continue;
    }

    if (isHrNode(node.name)) {
      const item = makeEmptyUniViewNode(key, 'hr', node, avoidNestedText);
      item.cls = classOfNode(node);
      out.push(item);
      continue;
    }

    if (isImgNode(node.name)) {
      const item = makeEmptyUniViewNode(key, 'img', node, avoidNestedText);
      item.cls = classOfNode(node);
      item.sty = styleOfNode(node);
      item.src = srcOfNode(node);
      out.push(item);
      continue;
    }

    if (isKatexNode(node)) {
      const item = makeEmptyUniViewNode(key, 'katex', node, avoidNestedText);
      item.cls = classOfNode(node);
      item.sty = styleOfNode(node);
      item.richNodes = toRichTextNodes(node.children);
      out.push(item);
      continue;
    }

    if (isPreNode(node.name)) {
      const item = makeEmptyUniViewNode(key, 'pre', node, avoidNestedText);
      item.cls = 'md-codeblock' + (node.animate ? ' md-animate-block' : '');
      item.headerItems = buildHeaderItems(node.header);
      item.children = node.children || [];
      out.push(item);
      continue;
    }

    if (isTableNode(node.name)) {
      const tKey = tableKeyPrefix + i;
      const item = makeEmptyUniViewNode(key, 'table', node, avoidNestedText);
      item.cls = 'md-tableblock' + (node.animate ? ' md-animate-block' : '');
      item.tableCls = classOfNode(node);
      item.sty = styleOfNode(node);
      item.tableKey = tKey;
      item.headerItems = buildHeaderItems(node.header);
      item.leftShadowCls = buildTableShadowFullClass('left', tableShadows, tKey);
      item.rightShadowCls = buildTableShadowFullClass('right', tableShadows, tKey);
      const rawRows = node.children || [];
      const rows: UniTableRowView[] = [];
      for (let ri = 0; ri < rawRows.length; ri++) {
        const r = rawRows[ri];
        const rawCells = r.children || [];
        const cells: UniTableCellView[] = [];
        for (let ci = 0; ci < rawCells.length; ci++) {
          const c = rawCells[ci];
          cells.push({
            key: c.k !== undefined ? c.k : ci,
            cls: classOfNode(c),
            sty: styleOfNode(c),
            children: c.children || [],
          });
        }
        rows.push({
          key: r.k !== undefined ? r.k : ri,
          cls: classOfNode(r),
          sty: styleOfNode(r),
          cells,
        });
      }
      item.rows = rows;
      out.push(item);
      continue;
    }

    if (isDetailsNode(node.name)) {
      const dKey = String(i);
      const open = resolveDetailsOpen(detailsOpen, dKey, node);
      const item = makeEmptyUniViewNode(key, 'details', node, avoidNestedText);
      item.cls = classOfNode(node);
      item.detailsKey = dKey;
      item.open = open;
      item.arrowCls = open ? 'md-details-arrow md-details-arrow--open' : 'md-details-arrow';
      item.summary = summaryOfNode(node);
      item.children = node.children || [];
      out.push(item);
      continue;
    }

    if (isInlineNode(node.name) && !isRichInlineNode(node)) {
      const item = makeEmptyUniViewNode(key, 'inline', node, avoidNestedText);
      const cls = classOfNode(node);
      item.cls = avoidNestedText ? 'md-anim-text ' + cls : cls;
      item.sty = styleOfNode(node);
      const ch = node.children || [];
      const runs: UniInlineRunView[] = [];
      for (let ci = 0; ci < ch.length; ci++) {
        const c = ch[ci];
        runs.push({
          key: c.k !== undefined ? c.k : ci,
          cls: classOfNode(c),
          val: valueOfNode(c),
        });
      }
      item.inlineRuns = runs;
      out.push(item);
      continue;
    }

    if (isCustomSlotNode(node.name, slotTags)) {
      out.push(makeSlotInlineViewNode(key, node, avoidNestedText));
      continue;
    }

    if (isListItemNode(node)) {
      const item = makeEmptyUniViewNode(key, 'listitem', node, avoidNestedText);
      item.cls = classOfNode(node);
      item.sty = styleOfNode(node);
      const ch = node.children || [];
      const parts: UniListPartView[] = [];
      for (let li = 0; li < ch.length; li++) {
        const part = ch[li];
        const isTxt = isTextNode(part.name);
        parts.push({
          key: part.k !== undefined ? part.k : li,
          isText: isTxt,
          cls: classOfNode(part),
          sty: styleOfNode(part),
          val: isTxt ? valueOfNode(part) : '',
          children: isTxt ? [] : part.children || [],
        });
      }
      item.listParts = parts;
      out.push(item);
      continue;
    }

    const item = makeEmptyUniViewNode(key, 'block', node, avoidNestedText);
    item.cls = classOfNode(node);
    item.sty = styleOfNode(node);
    item.children = node.children || [];
    out.push(item);
  }

  return out;
}
