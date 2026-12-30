import { afterEach, describe, expect, it, vi } from 'vitest';
import { XMarkdownMini, renderNodes } from '../index.js';
import { flattenInlineNodes } from '../components/shared/flattenInline.js';
import {
  copyTextWithFeedback,
  isAlipayFamilyHost,
  measureTablesFromHost,
  prepareUniViewNodes,
  resolveCrossPlatform,
  resolveNativeHost,
  splitUniTopEntries,
  toRichTextCodeNodes,
  toRichTextNodes,
} from '../components/shared/crossPlatform.js';

type Globalish = Record<string, any>;

const HOST_KEYS = ['dd', 'my', 'tt', 'ks', 'swan', 'qq', 'xhs', 'wx'] as const;

function clearHosts(): void {
  const g = globalThis as unknown as Globalish;
  for (const k of HOST_KEYS) delete g[k];
}

afterEach(() => {
  clearHosts();
  vi.restoreAllMocks();
});

describe('resolveCrossPlatform & resolveNativeHost', () => {
  it('defaults to wechat CSS-table layout on H5 / Web when no mini-program global exists', () => {
    clearHosts();
    expect(resolveNativeHost()).toBeNull();
    expect(resolveCrossPlatform('auto')).toBe('wechat');
    expect(resolveCrossPlatform()).toBe('wechat');
    expect(resolveCrossPlatform('douyin')).toBe('douyin');
  });

  it('prefers dd over my and tt/ks/swan/qq/xhs over wx', () => {
    const g = globalThis as unknown as Globalish;
    g.my = {};
    g.dd = {};
    expect(resolveNativeHost()?.platform).toBe('dingtalk');
    expect(isAlipayFamilyHost()).toBe(true);
    expect(resolveCrossPlatform('auto')).toBe('dingtalk');

    clearHosts();
    g.wx = {};
    g.tt = {};
    expect(resolveNativeHost()?.platform).toBe('douyin');
    expect(isAlipayFamilyHost()).toBe(false);
    expect(resolveCrossPlatform('auto')).toBe('douyin');
  });
});

describe('toRichTextNodes (Safeguard #2: cross-mini-program Node Array)', () => {
  it('converts flattened MiniNodes into rich-text node arrays, preserving br tags and KaTeX leaf styles', () => {
    const nodes = flattenInlineNodes(
      renderNodes({ content: 'Hello **world**\nline2', platform: 'wechat', breaks: true }),
    );
    const rt = toRichTextNodes(nodes);
    expect(Array.isArray(rt)).toBe(true);
    const p = rt[0] as any;
    expect(p.type).toBe('node');
    expect(p.name).toBe('p');
    expect(p.children.some((c: any) => c.type === 'text' && c.text === 'world')).toBe(true);
    // <br> must be a real { type: 'node', name: 'br' } element so HTML whitespace doesn't collapse it
    expect(p.children.some((c: any) => c.type === 'node' && c.name === 'br')).toBe(true);

    // KaTeX leaf font-family style on text nodes must survive styled=false conversion
    const katexLeaf: any = [
      {
        name: 'text',
        attrs: {
          value: 'x',
          class: 'kxf-mathitalic',
          style: 'font-family:"KaTeX_MathItalic",sans-serif;',
        },
      },
    ];
    const katexRt = toRichTextNodes(katexLeaf);
    expect(katexRt[0]).toEqual({
      type: 'node',
      name: 'span',
      attrs: {
        class: 'kxf-mathitalic',
        style: 'font-family:"KaTeX_MathItalic",sans-serif;',
      },
      children: [{ type: 'text', text: 'x' }],
    });
  });

  it('injects px inline styles, constrains img, preserves details summary & hljs colors, and maps tables/lists to div in styled=true mode', () => {
    const nodes = flattenInlineNodes(
      renderNodes({
        content: [
          '# Title',
          '',
          '> Quote with `code` and [link](https://ant.design)',
          '',
          '![diagram](https://ant.design/logo.png)',
          '',
          '- [x] Done task',
          '',
          '<details><summary>Expand me</summary>Secret content</details>',
          '',
          '| Col1 | Col2 |',
          '| --- | --- |',
          '| A | B |',
        ].join('\n'),
        platform: 'alipay',
      }),
    );
    const rt = toRichTextNodes(nodes, { styled: true });
    const serialized = JSON.stringify(rt);

    // Must never contain raw rpx in dynamic rich-text attrs.style (even when alipayAdapter emitted width:420rpx)
    expect(serialized).not.toContain('rpx');
    expect(serialized).toContain('font-size:22px;');
    expect(serialized).toContain('border-left:3px solid #d9d9d9;');
    expect(serialized).toContain('background:#f3f3f3;');
    expect(serialized).toContain('color:#1677ff;');
    // Unclassed <img> still receives max-width:100%;height:auto
    expect(serialized).toContain('max-width:100%;height:auto;');
    // <details> summary heading is preserved
    expect(serialized).toContain('▶ Expand me');
    expect(serialized).toContain('Secret content');

    // Table, tr, th, td must all be mapped to div with display:table* for Skyline / strict rich-text compatibility
    const tableDiv = rt[rt.length - 1] as any;
    expect(tableDiv.name).toBe('div');
    expect(tableDiv.attrs.style).toContain('display:table;');
    expect(tableDiv.children[0].name).toBe('div');
    expect(tableDiv.children[0].attrs.style).toContain('display:table-row;');
    expect(tableDiv.children[0].children[0].name).toBe('div');
    expect(tableDiv.children[0].children[0].attrs.style).toContain('display:table-cell;');

    // Code block helper wraps in white-space:pre and preserves hljs token colors
    const codeRt = toRichTextCodeNodes([
      { name: 'text', attrs: { value: 'const', class: 'hljs hljs-keyword' } },
      { name: 'br', attrs: {} },
      { name: 'text', attrs: { value: '  x = 1;', class: 'hljs' } },
    ]);
    const codeJson = JSON.stringify(codeRt);
    expect(codeJson).toContain('white-space:pre;');
    expect(codeJson).toContain('color:#cf222e;');
  });
});

describe('copyTextWithFeedback & measureTablesFromHost (Safeguard #1: Direct Native Bypass)', () => {
  it('calls native dd.setClipboard directly before framework fallbackApi and shows concise toast', () => {
    const g = globalThis as unknown as Globalish;
    const ddToast = vi.fn();
    const ddCopy = vi.fn(({ success }: any) => success());
    const frameworkCopy = vi.fn();
    g.dd = { setClipboard: ddCopy, showToast: ddToast };

    copyTextWithFeedback('hello-dd', {
      successTitle: '已复制',
      fallbackApi: { setClipboardData: frameworkCopy },
    });

    expect(ddCopy).toHaveBeenCalledWith(expect.objectContaining({ text: 'hello-dd' }));
    expect(ddToast).toHaveBeenCalledWith({ content: '已复制', duration: 1200 });
    expect(frameworkCopy).not.toHaveBeenCalled();
  });

  it('calls native tt.setClipboardData on Douyin and handles failure without leaking error objects', () => {
    const g = globalThis as unknown as Globalish;
    const ttToast = vi.fn();
    const ttCopy = vi.fn(({ fail }: any) => fail(new Error('ERR_INTERNAL_CLIPBOARD_500')));
    g.tt = { setClipboardData: ttCopy, showToast: ttToast };

    copyTextWithFeedback('code-snippet');

    expect(ttCopy).toHaveBeenCalledWith(expect.objectContaining({ data: 'code-snippet' }));
    expect(ttToast).toHaveBeenCalledWith({ title: '复制失败', icon: 'none', duration: 1200 });
  });

  it('respects onCopy returning false to intercept built-in clipboard behavior', () => {
    const g = globalThis as unknown as Globalish;
    const wxCopy = vi.fn();
    g.wx = { setClipboardData: wxCopy };
    const onCopy = vi.fn(() => false as const);

    copyTextWithFeedback('custom-handled', { onCopy });
    expect(onCopy).toHaveBeenCalledWith('custom-handled');
    expect(wxCopy).not.toHaveBeenCalled();
  });

  it('falls back to frameworkApi and then navigator.clipboard when no mini-program global exists', async () => {
    clearHosts();
    const fwToast = vi.fn();
    const fwCopy = vi.fn(({ success }: any) => success());

    copyTextWithFeedback('from-fw', {
      successTitle: '链接已复制',
      fallbackApi: { setClipboardData: fwCopy, showToast: fwToast },
    });
    expect(fwCopy).toHaveBeenCalledOnce();
    expect(fwToast).toHaveBeenCalledWith({ title: '链接已复制', icon: 'none', duration: 1200 });

    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    copyTextWithFeedback('from-h5');
    expect(writeText).toHaveBeenCalledWith('from-h5');
  });

  it('measures table geometry and tolerates .in(proxy) throwing in Vue 3 runtimes', () => {
    const g = globalThis as unknown as Globalish;
    const query = {
      in: () => {
        throw new Error('Proxy instance rejected');
      },
      selectAll: vi.fn(() => query),
      boundingClientRect: vi.fn(() => query),
      exec: (cb: any) =>
        cb([
          [{ width: 200, dataset: { tableKey: '0' } }],
          [{ width: 420, dataset: { tableKey: '0' } }],
        ]),
    };
    g.tt = { createSelectorQuery: () => query };

    let captured: any = null;
    measureTablesFromHost((geo) => {
      captured = geo;
    }, { scope: {} });

    expect(captured).not.toBeNull();
    expect(captured.viewportWidths['0']).toBe(200);
    expect(captured.contentWidths['0']).toBe(420);
    expect(captured.shadows['0']).toEqual({ left: false, right: true });
  });
});

describe('prepareUniViewNodes & splitUniTopEntries (Safeguard #3 & #4)', () => {
  it('unwraps standalone custom component paragraphs for depth-1 rendering while keeping inline tags inline', () => {
    const inst = new XMarkdownMini({ escapeText: false, components: ['cite', 'product-card'] });
    const withSlots = flattenInlineNodes(
      inst.renderNodes({
        content: 'Intro <cite id="1">[1]</cite> end.\n\n<product-card id="42">Book</product-card>',
        platform: 'wechat',
      }),
    );

    const top = splitUniTopEntries(withSlots, ['cite', 'product-card']);
    expect(top.length).toBe(2);
    expect(top[0].type).toBe('nodes');
    expect(top[1].type).toBe('slot');
    if (top[1].type === 'slot') {
      expect(top[1].node.name).toBe('product-card');
      expect(top[1].node.attrs?.id).toBe('42');
    }

    // Inside the first paragraph, inline <cite> becomes 'slot-inline' without breaking the paragraph
    if (top[0].type === 'nodes') {
      const pView = prepareUniViewNodes(top[0].nodes, { slotComponents: ['cite', 'product-card'] });
      expect(pView[0].kind).toBe('block');
      const inner = prepareUniViewNodes(pView[0].children, {
        slotComponents: ['cite', 'product-card'],
      });
      const citeView = inner.find((x) => x.kind === 'slot-inline');
      expect(citeView).toBeDefined();
      expect(citeView?.val).toBe('[1]');
    }
  });

  it('batches regular blocks into richtext items while keeping code & table cards in renderMode="richtext"', () => {
    const flat = flattenInlineNodes(
      renderNodes({
        content: '# H1\n\nPara\n\n```js\nconst a = 1;\n```\n\n| A | B |\n| - | - |\n| 1 | 2 |',
        platform: 'douyin',
      }),
    );
    const view = prepareUniViewNodes(flat, { renderMode: 'richtext' });
    expect(view.map((v) => v.kind)).toEqual(['richtext', 'pre', 'table']);
    expect(view[1].useRichBody).toBe(true);
    expect(view[1].headerItems.some((h) => h.kind === 'copy')).toBe(true);
    expect(view[2].useRichBody).toBe(true);
  });
});
