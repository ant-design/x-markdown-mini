import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { XMarkdownMini } from '../index.js';
import type { XMarkdownExtension } from '../index.js';
import { htmlToMiniNodes } from '../plugins/shared/htmlToMiniNodes.js';
import { flattenInlineNodes } from '../components/shared/flattenInline.js';

// ---------------------------------------------------------------------------
// htmlToMiniNodes
// ---------------------------------------------------------------------------

describe('htmlToMiniNodes', () => {
  it('parses a single span with class', () => {
    const nodes = htmlToMiniNodes('<span class="hljs-keyword">const</span>', false);
    expect(nodes).toHaveLength(1);
    expect(nodes[0].name).toBe('span');
    expect(nodes[0].attrs?.class).toBe('hljs-keyword');
    expect(nodes[0].children).toHaveLength(1);
    expect(nodes[0].children![0].name).toBe('text');
    expect(nodes[0].children![0].attrs?.value).toBe('const');
  });

  it('parses nested spans', () => {
    const nodes = htmlToMiniNodes(
      '<span class="hljs-title"><span class="hljs-keyword">function</span> foo</span>',
      false,
    );
    expect(nodes).toHaveLength(1);
    expect(nodes[0].name).toBe('span');
    expect(nodes[0].attrs?.class).toBe('hljs-title');
    expect(nodes[0].children).toHaveLength(2);
    expect(nodes[0].children![0].name).toBe('span');
    expect(nodes[0].children![0].attrs?.class).toBe('hljs-keyword');
  });

  it('parses div wrapper with spans', () => {
    const nodes = htmlToMiniNodes(
      '<div class="katex-display"><span class="katex"><span class="base">x</span></span></div>',
      false,
    );
    expect(nodes).toHaveLength(1);
    expect(nodes[0].name).toBe('div');
    expect(nodes[0].attrs?.class).toBe('katex-display');
    expect(nodes[0].children![0].name).toBe('span');
  });

  it('handles <br> as newline text node', () => {
    const nodes = htmlToMiniNodes('line1<br>line2', false);
    // <br> creates a newline text node; text before/after are separate nodes
    const flat = JSON.stringify(nodes);
    expect(flat).toContain('\\n');
  });

  it('skips katex-mathml spans', () => {
    const html = '<span class="katex-mathml"><math><mrow>x</mrow></math></span><span class="katex-html"><span class="base">x</span></span>';
    const nodes = htmlToMiniNodes(html, false);
    const json = JSON.stringify(nodes);
    expect(json).not.toContain('katex-mathml');
    expect(json).toContain('katex-html');
    expect(json).toContain('base');
  });

  it('decodes HTML entities when escapeText is true', () => {
    const nodes = htmlToMiniNodes('<span>&amp; &lt;</span>', true);
    expect(nodes[0].children![0].attrs?.value).toBe('& <');
  });

  it('does not double-decode escaped HTML entities', () => {
    const nodes = htmlToMiniNodes(
      '<span>&amp;lt;div&amp;gt; &amp;amp; &amp;quot; &amp;apos; &amp;#39; &amp;#x27;</span>',
      true,
    );
    expect(nodes[0].children![0].attrs?.value).toBe('&lt;div&gt; &amp; &quot; &apos; &#39; &#x27;');
  });

  it('leaves HTML entities when escapeText is false', () => {
    const nodes = htmlToMiniNodes('<span>&amp; &lt;</span>', false);
    expect(nodes[0].children![0].attrs?.value).toBe('&amp; &lt;');
  });

  it('returns empty array for empty input', () => {
    expect(htmlToMiniNodes('', false)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// CodeHighlight — extension miniRenderer override path
// ---------------------------------------------------------------------------

describe('CodeHighlight — extension miniRenderer override', () => {
  it('extension miniRenderer for "code" takes priority over built-in', () => {
    const codeExtension: XMarkdownExtension = {
      extensions: [
        {
          name: 'code',
          level: 'block',
          miniRenderer(token) {
            return [{ name: 'pre', attrs: { class: 'custom-code' }, children: [{ name: 'text', attrs: { value: (token as any).text ?? '' } }] }];
          },
        },
      ],
    };

    const md = new XMarkdownMini({ extensions: [codeExtension] });
    const nodes = md.renderNodes({ content: '```js\nconsole.log("hi")\n```', platform: 'alipay' });
    const json = JSON.stringify(nodes);
    expect(json).toContain('custom-code');
  });
});

describe('table — extension miniRenderer override', () => {
  it('extension miniRenderer for "table" replaces built-in table rendering', () => {
    const tableExtension: XMarkdownExtension = {
      extensions: [
        {
          name: 'table',
          level: 'block',
          miniRenderer(token) {
            const t = token as any;
            return [
              { name: 'view', attrs: { class: 'my-custom-table', cols: (t.header ?? []).length } },
            ];
          },
        },
      ],
    };

    const md = new XMarkdownMini({ extensions: [tableExtension] });
    const nodes = md.renderNodes({
      content: '| a | b |\n| --- | --- |\n| 1 | 2 |',
      platform: 'wechat',
    });
    const json = JSON.stringify(nodes);
    expect(json).toContain('my-custom-table');
    // built-in table markup must not also be emitted
    expect(json).not.toContain('md-table');
    expect(json).not.toContain('md-th');
  });
});

// ---------------------------------------------------------------------------
// Latex — tokenizer
// ---------------------------------------------------------------------------

describe('Latex — tokenizer', () => {
  it('keeps KaTeX layout styles separate from default font payload', () => {
    const wxss = readFileSync(
      new URL('../plugins/Latex/style.wxss', import.meta.url),
      'utf8',
    );
    const acss = readFileSync(
      new URL('../plugins/Latex/style.acss', import.meta.url),
      'utf8',
    );

    // Default component styles must not import the generated base64 font sheets:
    // users who never render formulas should not pay that CSS payload.
    expect(wxss).not.toContain('@import "./fonts.wxss";');
    expect(acss).not.toContain('@import "./fonts.acss";');
    expect(wxss).toContain('font-family: "KaTeX_Main"');
    expect(acss).toContain('font-family: "KaTeX_Main"');
    expect(wxss).not.toMatch(/font-family:\s*KaTeX_/);
    expect(acss).not.toMatch(/font-family:\s*KaTeX_/);

    // The layout sheets must not ship dead CDN url() refs anymore.
    expect(wxss).not.toContain('http');
    expect(acss).not.toContain('http');
  });

  it('imports only KaTeX layout styles from default component styles', () => {
    const alipayMarkdown = readFileSync(
      new URL('../components/alipay/Markdown/index.acss', import.meta.url),
      'utf8',
    );
    const wechatMarkdown = readFileSync(
      new URL('../components/wechat/Markdown/index.wxss', import.meta.url),
      'utf8',
    );
    const alipayRenderer = readFileSync(
      new URL('../components/alipay/MiniNodeRenderer/index.acss', import.meta.url),
      'utf8',
    );
    const wechatRenderer = readFileSync(
      new URL('../components/wechat/MiniNodeRenderer/index.wxss', import.meta.url),
      'utf8',
    );

    expect(alipayMarkdown).toContain('@import "../../plugins/Latex/style.acss";');
    expect(wechatMarkdown).toContain('@import "../../plugins/Latex/style.wxss";');
    expect(alipayRenderer).toMatch(/^@import "\.\.\/\.\.\/plugins\/Latex\/style\.acss";/);
    expect(wechatRenderer).toMatch(/^@import "\.\.\/\.\.\/plugins\/Latex\/style\.wxss";/);
    for (const css of [alipayMarkdown, wechatMarkdown, alipayRenderer, wechatRenderer]) {
      expect(css).not.toContain('/Latex/fonts.');
    }
  });

  it('registers KaTeX fonts globally only when latex is enabled', () => {
    // 真机修复：组件作用域 @font-face 在支付宝真机不生效，改用 loadFontFace 全局注册（支付宝走
    // 白名单 CDN ttf，微信本地 miniprogram_npm ttf 优先 + CDN 兜底）；且仅在开启 latex 时调用。
    const loader = readFileSync(
      new URL('../components/shared/loadKatexFonts.ts', import.meta.url),
      'utf8',
    );
    expect(loader).toContain('loadFontFace');
    expect(loader).toContain('global: true');
    expect(loader).toContain('mdn.alipayobjects.com');
    expect(loader).toContain('/miniprogram_npm/');
    expect(loader).toContain('/katex-fonts');
    // 支付宝分支不再引用包内本地路径（模拟器专属，真机不生效）。
    expect(loader).not.toContain('/node_modules/');

    for (const platform of ['alipay', 'wechat']) {
      const src = readFileSync(
        new URL(`../components/${platform}/Markdown/index.ts`, import.meta.url),
        'utf8',
      );
      // 调用必须门控在 latex 判断之后
      expect(src).toContain('ensureKatexFonts');
      expect(src).toMatch(/latex[\s\S]{0,200}ensureKatexFonts\(\)/);
    }
  });

  it('registers KaTeX fonts from Alipay MiniNodeRenderer for direct JS rendering', () => {
    const renderer = readFileSync(
      new URL('../components/alipay/MiniNodeRenderer/index.ts', import.meta.url),
      'utf8',
    );
    expect(renderer).toContain('ensureKatexFonts');
    expect(renderer).toContain("indexOf('katex')");
    expect(renderer).toMatch(/if\s*\([^)]*\(this\.props\.nodes\)[^)]*\)\s*ensureKatexFonts\(/);
    // Must reuse the shared all-faces loader, not a crippled local stub that only
    // registers one face (the JS-接入 page relies on this for every KaTeX font on
    // device — registering only KaTeX_Math left every other glyph in the system font).
    expect(renderer).toMatch(
      /from\s*'\.\.\/\.\.\/shared\/loadKatexFonts\.js'/,
    );
    expect(renderer).not.toMatch(/function\s+ensureKatexFonts\s*\(/);

    // The shared loader must register the full KaTeX face set, not just one family.
    const loader = readFileSync(
      new URL('../components/shared/loadKatexFonts.ts', import.meta.url),
      'utf8',
    );
    for (const family of ['KaTeX_Main', 'KaTeX_Math', 'KaTeX_AMS', 'KaTeX_Size4', 'KaTeX_Caligraphic']) {
      expect(loader).toContain(family);
    }
  });

  it('guards Alipay KaTeX reflow: once-only, idle-gated, unmount-safe', () => {
    const files = [
      '../components/alipay/Markdown/index.ts',
      '../components/alipay/MiniNodeRenderer/index.ts',
    ];

    for (const file of files) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(src, file).toContain('mounted: false');
      expect(src, file).toContain('this.mounted = true;');
      expect(src, file).toContain('this.mounted = false;');
      // 每实例至多重排一次 + 空闲态门控（消除流式全页闪）。
      expect(src, file).toContain('_maybeKatexReflow');
      expect(src, file).toContain('areKatexFontsReady()');
      expect(src, file).toMatch(/if \(this\._isStreaming\) return;/);
      // 就绪回调里 unmount / 已重排 / 仍在流式 均跳过，再执行卸载-重挂重绘。
      expect(src, file).toMatch(
        /if \(!this\.mounted \|\| this\._katexReflowed \|\| this\._isStreaming\) return;\s*this\._katexReflowed = true;\s*this\._katexFontReflow\(\);/s,
      );
      expect(src, file).toMatch(
        /this\.setData\(\{ katexReflow: false \}, \(\) => \{\s*if \(this\.mounted\) this\.setData\(\{ katexReflow: true \}\);/s,
      );
    }
  });

  it('avoids tag selectors forbidden in component wxss', () => {
    const wxss = readFileSync(
      new URL('../plugins/Latex/style.wxss', import.meta.url),
      'utf8',
    );
    expect(wxss).not.toMatch(/\.katex(?:[^\n{]*\s)(?:view|path|img)(?=[\s,{.:])/);
  });

  it('tokenizes inline math $...$', async () => {
    // Dynamic import to avoid test bundling issues
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const tokens = md.parse('The formula $x^2$ is simple');
    const para = tokens.find((t) => t.type === 'paragraph') as any;
    const types = para.tokens.map((t: any) => t.type);
    expect(types).toContain('inlineKatex');
  });

  it('skips an earlier unmatched $ and tokenizes later inline math (LF and CRLF)', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });

    for (const eol of ['\n', '\r\n']) {
      const tokens = md.parse(`Price is $5${eol}Formula: $x^2$`);
      expect(tokens.map((t) => t.type)).toEqual(['paragraph']);
      expect((tokens[0] as any).tokens).toEqual([
        expect.objectContaining({ type: 'text', text: 'Price is $5\nFormula: ' }),
        expect.objectContaining({ type: 'inlineKatex', raw: '$x^2$', text: 'x^2', displayMode: false }),
      ]);
    }
  });

  it('keeps double-dollar math in a sentence inline', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const content = 'Energy is $$E=mc^2$$ in text.';
    const tokens = md.parse(content);

    expect(tokens.map((token) => token.type)).toEqual(['paragraph']);
    expect((tokens[0] as any).tokens).toEqual([
      expect.objectContaining({ type: 'text', text: 'Energy is ' }),
      expect.objectContaining({ type: 'inlineKatex', raw: '$$E=mc^2$$', text: 'E=mc^2', displayMode: false }),
      expect.objectContaining({ type: 'text', text: ' in text.' }),
    ]);
    for (const platform of ['wechat', 'alipay'] as const) {
      const rendered = JSON.stringify(md.renderNodes({ content, platform }));
      expect(rendered).toContain('katex-inline');
      expect(rendered).not.toContain('katex-display');
      expect(rendered).not.toContain('$$');
    }
  });

  it('keeps two double-dollar formulas on one line inline', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const tokens = md.parse('$$a$$ and $$b$$');

    expect(tokens.map((token) => token.type)).toEqual(['paragraph']);
    expect((tokens[0] as any).tokens).toEqual([
      expect.objectContaining({ type: 'inlineKatex', text: 'a' }),
      expect.objectContaining({ type: 'text', text: ' and ' }),
      expect.objectContaining({ type: 'inlineKatex', text: 'b' }),
    ]);
  });

  it('does not merge double-dollar formulas across paragraphs into one block', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const tokens = md.parse('$$a$$ text\n\nmore paragraph $$b$$');

    expect(tokens.some((token) => token.type === 'blockKatex')).toBe(false);
    const paragraphs = tokens.filter((token) => token.type === 'paragraph') as any[];
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0].tokens[0]).toEqual(expect.objectContaining({ type: 'inlineKatex', text: 'a' }));
    expect(paragraphs[1].tokens[1]).toEqual(expect.objectContaining({ type: 'inlineKatex', text: 'b' }));
  });

  it('keeps double-dollar math immediately after one character inline', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const content = 'a$$x$$';
    const tokens = md.parse(content);

    expect(tokens.map((token) => token.type)).toEqual(['paragraph']);
    expect((tokens[0] as any).tokens).toEqual([
      expect.objectContaining({ type: 'text', text: 'a' }),
      expect.objectContaining({ type: 'inlineKatex', raw: '$$x$$', text: 'x', displayMode: false }),
    ]);
    for (const platform of ['wechat', 'alipay'] as const) {
      const rendered = JSON.stringify(md.renderNodes({ content, platform }));
      expect(rendered).toContain('katex-inline');
      expect(rendered).not.toContain('katex-display');
    }
  });

  it('tokenizes block math $$...$$', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    // Canonical delimiters on their own lines remain supported.
    const tokens = md.parse('$$\nx^2 + y^2 = z^2\n$$');
    const types = tokens.map((t: any) => t.type);
    expect(types).toContain('blockKatex');
  });

  it('keeps tokenizing newline-delimited $...$ as block math', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const tokens = md.parse('$\nx^2\n$');

    expect(tokens.map((t: any) => t.type)).toEqual(['blockKatex']);
    expect((tokens[0] as any).text).toBe('x^2');
  });

  it('tokenizes same-line $$...$$ as block math', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const tokens = md.parse('$$x^2 + y^2 = z^2$$');

    expect(tokens.map((t: any) => t.type)).toEqual(['blockKatex']);
    expect((tokens[0] as any).text).toBe('x^2 + y^2 = z^2');
    expect((tokens[0] as any).displayMode).toBe(true);
  });

  it('tokenizes attached multiline $$ delimiters without consuming the following inline formula', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const tokens = md.parse(
      '$$\\begin{cases}\na = 1 \\\\\nb = 2\n\\end{cases}$$\n\n$\\therefore a + b = 3$',
    );

    expect(tokens[0].type).toBe('blockKatex');
    expect((tokens[0] as any).text).toContain('\\begin{cases}');
    const paragraph = tokens.find((token: any) => token.type === 'paragraph') as any;
    expect(paragraph.tokens.map((token: any) => token.type)).toContain('inlineKatex');
  });

  it('a `$` closing a line does not swallow inline math or split the paragraph', async () => {
    // The block `start` must verify blockRule before asking marked to cut a
    // paragraph — else a `$` ending a line (here an inline `$x=1$`) falsely
    // triggers a cut and the inline math is lost. Regression guard.
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const tokens = md.parse('公式 $x=1$\n下一行');
    const paras = tokens.filter((t: any) => t.type === 'paragraph');
    expect(paras).toHaveLength(1);
    expect((paras[0] as any).tokens.map((t: any) => t.type)).toContain('inlineKatex');
  });

  it('tokenizes \\[...\\] block math right after a text line (no blank separator)', async () => {
    // Regression: blockKatex had no `start`, so a \[...\] line following text was
    // swallowed by the paragraph and its \[ \] degraded to escape tokens instead
    // of display math. The block extension must interrupt the paragraph.
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const tokens = md.parse('前面文字\n\\[ x = y + z \\]');
    const types = tokens.map((t: any) => t.type);
    expect(types).toContain('blockKatex');
    const para = tokens.find((t: any) => t.type === 'paragraph') as any;
    const paraTypes = para?.tokens?.map((t: any) => t.type) ?? [];
    expect(paraTypes).not.toContain('escape');
  });

  it('inline math renders to MiniNode with katex class on WeChat', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const nodes = md.renderNodes({ content: '$x^2$', platform: 'wechat' });
    const json = JSON.stringify(nodes);
    expect(json).toContain('katex');
    expect(json).toContain('katex-node');
  });

  it('inline math renders to MiniNode with katex class on Alipay', async () => {
    // 支付宝与微信一样渲染真实 KaTeX 子树（字体经 loadFontFace 全局注册）；
    // 这是对此前「降级成 unicode 近似文本」做法的回归守卫。
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const nodes = md.renderNodes({ content: '$x^2$', platform: 'alipay' });
    const json = JSON.stringify(nodes);
    expect(json).toContain('katex');
    expect(json).toContain('katex-node');
    expect(json).not.toContain('md-latex-fallback');
  });

  it('stamps kxf-* font classes and inline font style onto KaTeX glyph text leaves (真机 font assignment)', async () => {
    // 真机字体赋值不能靠后代选择器 / view→text 继承（跨嵌套组件边界失效），改由插件把字体意图
    // 下沉成 kxf-* 类盖到每个字形 <text>，再用单类选择器赋字体。这里守卫「下沉」确实发生。
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const nodes = md.renderNodes({ content: '$x + 1$', platform: 'alipay' });

    // 收集 katex 子树里的所有 text 叶子，断言每个都带某个 kxf-* 字体类和 inline font-family。
    const texts: any[] = [];
    const walk = (list: any[]): void => {
      for (const n of list) {
        if (n.name === 'text') texts.push(n);
        if (n.children) walk(n.children);
      }
    };
    walk(nodes);
    expect(texts.length).toBeGreaterThan(0);
    for (const t of texts) {
      expect(String(t.attrs?.class ?? ''), `text "${t.attrs?.value}" needs a kxf-* class`)
        .toMatch(/\bkxf-[a-z0-9]+\b/);
      expect(String(t.attrs?.style ?? ''), `text "${t.attrs?.value}" needs inline KaTeX font style`)
        .toContain('font-family:"KaTeX_');
      expect(String(t.attrs?.style ?? ''), `text "${t.attrs?.value}" should neutralize synthesized style`)
        .toContain('font-style:normal;font-weight:normal;');
    }
    const json = JSON.stringify(nodes);
    // 变量 x → mathnormal → kxf-mathitalic；数字/算符 → 默认 kxf-main。
    expect(json).toContain('kxf-mathitalic');
    expect(json).toContain('kxf-main');
    expect(json).toContain('font-family:\\"KaTeX_MathItalic');
  });

  it('block math renders to MiniNode with katex-display class', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const nodes = md.renderNodes({ content: '$$\nx^2\n$$', platform: 'wechat' });
    const json = JSON.stringify(nodes);
    expect(json).toContain('katex-display');
  });

  it('marks only direct vlist children for zero-height positioning', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    const nodes = md.renderNodes({
      content: '$$\n\\frac{n(n+1)}{2}\n$$',
      platform: 'wechat',
    });
    const queue = [...nodes];
    let vlist: any;
    while (queue.length) {
      const node = queue.shift()!;
      if (String(node.attrs?.class ?? '').split(/\s+/).includes('vlist')) {
        vlist = node;
        break;
      }
      if (node.children) queue.push(...node.children);
    }

    expect(vlist).toBeTruthy();
    const direct = vlist.children.filter((node: any) => node.name !== 'text');
    expect(direct.every((node: any) =>
      String(node.attrs?.class ?? '').includes('katex-vlist-child'))).toBe(true);
    const grandchildren = direct.flatMap((node: any) => node.children ?? []);
    expect(grandchildren.some((node: any) =>
      String(node.attrs?.class ?? '').includes('katex-vlist-child'))).toBe(false);
  });

  it('renders nothing when a formula fails to parse', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({ extensions: [Latex()] });
    // \frac needs two arguments → KaTeX cannot parse it.
    const nodes = md.renderNodes({ content: 'before $\\frac{1}$ after', platform: 'alipay' });
    const json = JSON.stringify(nodes);
    // No broken/red error markup and no katex node at all for the bad formula.
    expect(json).not.toContain('katex');
    // surrounding text is untouched
    expect(json).toContain('before');
    expect(json).toContain('after');
  });

  it('uses the onError fallback when a formula fails to parse', async () => {
    const { default: Latex } = await import('../plugins/Latex/index.js');
    const md = new XMarkdownMini({
      extensions: [Latex({ onError: () => [{ name: 'text', attrs: { value: '⚠formula' } }] })],
    });
    const nodes = md.renderNodes({ content: '$\\frac{1}$', platform: 'alipay' });
    expect(JSON.stringify(nodes)).toContain('⚠formula');
  });
});

// ---------------------------------------------------------------------------
// CodeHighlight
// ---------------------------------------------------------------------------

describe('CodeHighlight', () => {
  it('ships a light theme by default on both mini-program platforms', () => {
    for (const file of ['style.wxss', 'style.acss']) {
      const css = readFileSync(
        new URL(`../plugins/CodeHighlight/${file}`, import.meta.url),
        'utf8',
      );
      expect(css).toContain('Light syntax theme');
      expect(css).toContain('background: #f6f8fa');
      expect(css).toContain('color: #24292f');
      expect(css).not.toContain('background: #111827');
    }
  });

  it('highlights JavaScript code', async () => {
    const { default: CodeHighlight } = await import('../plugins/CodeHighlight/index.js');
    const md = new XMarkdownMini({ extensions: [CodeHighlight()] });
    const nodes = md.renderNodes({ content: '```js\nconst x = 1;\n```', platform: 'alipay' });
    const json = JSON.stringify(nodes);
    expect(json).toContain('hljs');
    expect(json).toContain('language-javascript');
  });

  it('turns highlighted source newlines into explicit break nodes', async () => {
    const { default: CodeHighlight } = await import('../plugins/CodeHighlight/index.js');
    const md = new XMarkdownMini({ extensions: [CodeHighlight()] });
    const nodes = md.renderNodes({
      content: '```js\nconst md = new XMarkdownMini();\nconst nodes = md.renderNodes({ content });\n```',
      platform: 'wechat',
    });
    const codeBlock = flattenInlineNodes(nodes).find((node) => node.name === 'pre');

    expect(codeBlock?.children?.some((node) => node.name === 'br')).toBe(true);
  });

  it('decodes numeric HTML entities emitted by highlight.js', async () => {
    const { default: CodeHighlight } = await import('../plugins/CodeHighlight/index.js');
    const md = new XMarkdownMini({ extensions: [CodeHighlight()], escapeText: false });
    const nodes = md.renderNodes({
      content: "```js\nconst value = 'quoted';\n```",
      platform: 'alipay',
    });
    const flat = flattenInlineNodes(nodes);
    const json = JSON.stringify(flat);

    expect(json).toContain("'quoted'");
    expect(json).not.toContain('&#x27;');
  });

  it('keeps numeric entities outside the Unicode range as literal text instead of throwing', () => {
    const nodes = htmlToMiniNodes('<span>a &#99999999; b &#x110000; c &#65;</span>', true);
    expect(nodes[0].children![0].attrs?.value).toBe('a &#99999999; b &#x110000; c A');
  });

  it('preserves literal HTML entities inside highlighted code', async () => {
    const { default: CodeHighlight } = await import('../plugins/CodeHighlight/index.js');
    const md = new XMarkdownMini({ extensions: [CodeHighlight()], escapeText: false });
    const nodes = md.renderNodes({
      content: '```js\nconst html = "&lt;div&gt; &amp; &#x27;";\n```',
      platform: 'alipay',
    });
    const codeNode = nodes[0].children?.[0];
    const json = JSON.stringify(codeNode);

    expect(json).toContain('&lt;div&gt; &amp; &#x27;');
    expect(json).not.toContain('<div>');
  });

  it('falls back to default when no language specified', async () => {
    const { default: CodeHighlight } = await import('../plugins/CodeHighlight/index.js');
    const md = new XMarkdownMini({ extensions: [CodeHighlight()] });
    const nodes = md.renderNodes({ content: '```\nplain text\n```', platform: 'alipay' });
    // No language → CodeHighlight returns null → built-in code handler runs
    const json = JSON.stringify(nodes);
    expect(json).toContain('pre');
    expect(json).not.toContain('hljs');
  });

  it('only highlights registered languages', async () => {
    const { default: CodeHighlight } = await import('../plugins/CodeHighlight/index.js');
    // Default common languages don't include ruby — verify fallback behavior
    const md = new XMarkdownMini({ extensions: [CodeHighlight()] });
    const nodes = md.renderNodes({ content: '```ruby\ndef hello\nend\n```', platform: 'alipay' });
    const json = JSON.stringify(nodes);
    // ruby not in common set → CodeHighlight returns null → built-in code handler
    expect(json).not.toContain('hljs');
    expect(json).toContain('pre');
  });
});
