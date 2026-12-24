import type { Token } from 'marked';
import { describe, expect, it, vi } from 'vitest';
import { XMarkdownMini } from '../XMarkdownMini.js';
import type { MiniNode, Platform } from '../types.js';

const EMPHASIS = new Set(['strong', 'em', 'del']);

function tokenTypes(tokens: Token[], out: string[] = []): string[] {
  for (const t of tokens) {
    if (EMPHASIS.has(t.type)) out.push(`${t.type}:${(t as { text?: string }).text}`);
    const children = (t as { tokens?: Token[] }).tokens;
    if (children) tokenTypes(children, out);
    const items = (t as { items?: { tokens: Token[] }[] }).items;
    if (items) for (const item of items) tokenTypes(item.tokens, out);
    const rows = (t as { header?: { tokens: Token[] }[]; rows?: { tokens: Token[] }[][] });
    if (rows.header) for (const cell of rows.header) tokenTypes(cell.tokens, out);
    if (rows.rows) for (const row of rows.rows) for (const cell of row) tokenTypes(cell.tokens, out);
  }
  return out;
}

const emphasisOf = (md: string, opts?: ConstructorParameters<typeof XMarkdownMini>[0]) =>
  tokenTypes(new XMarkdownMini(opts).parse(md));

function countNodes(nodes: MiniNode[]): number {
  let n = 0;
  for (const node of nodes) {
    if (EMPHASIS.has(node.name)) n += 1;
    if (node.children) n += countNodes(node.children);
  }
  return n;
}

describe('cjkFriendly', () => {
  // Under plain CommonMark the closing delimiter is preceded by punctuation and
  // followed by a CJK character, so it cannot close.
  it.each([
    ['这是**加粗：**后文', ['strong:加粗：']],
    ['**“引号”**后文', ['strong:“引号”']],
    ['前文**（括号）**后文', ['strong:（括号）']],
    ['**`code`**后文', ['strong:`code`']],
    ['参见**[文档](https://a.com/x_y)**获取', ['strong:[文档](https://a.com/x_y)']],
    ['日本語の**「強調」**です', ['strong:「強調」']],
    ['한국어**“강조”**입니다', ['strong:“강조”']],
    ['中文*斜体，*后文', ['em:斜体，']],
    ['~~删除。~~后文', ['del:删除。']],
    ['**重点：**请注意**另一处。**结束', ['strong:重点：', 'strong:另一处。']],
    ['**“请*注意!*然后继续”**', ['strong:“请*注意!*然后继续”', 'em:注意!']],
    ['**Note:***注意*', ['strong:Note:', 'em:注意']],
  ])('closes emphasis next to CJK text: %s', (md, expected) => {
    expect(emphasisOf(md)).toEqual(expected);
    expect(emphasisOf(md, { cjkFriendly: false })).not.toEqual(expected);
  });

  it('lexes content that does not hinge on CJK flanking exactly as before', () => {
    const cases = [
      '**foo.**bar',
      'foo**(bar)**baz',
      'a**b**c',
      '*a*b',
      'snake**_case_**x',
      '计算 3*4*5等于60',
      '文件__init__.py里',
      '变量 snake_case_name 中',
      '中文_斜体_中文',
      '**加粗**和**加粗**',
      '**注意**：内容',
      '价格是 2**3** 次方',
      '看 https://a.com/x**重点**后文',
      '~~del~~ and ~one~',
      // The extension's own del tokenizer disagrees with GFM here; ASCII must not reach it.
      '~.~*',
      '~~.~~*',
      ' ~_*~a(,, ',
      ',],`~_~b',
      // Non-ASCII but not CJK.
      '~*~é',
      'é~*~',
      '**x:**é',
      'café**(x)**',
      '😀**(code)**',
      '~*~\u2FE0',
      '~*~\u2E9A',
      '~*~\uFE20',
      '~*~\uFE2E',
      '\uFE2E~*~',
      '~*~𝍸',
      '𝍸~*~a',
      'Привет**(code)**',
      '~`中文*~`~*',
      '~~old 中文_v1.*~~new',
      '~~old **中文 version**~~new',
    ];
    for (const md of cases) {
      expect(new XMarkdownMini().parse(md)).toEqual(new XMarkdownMini({ cjkFriendly: false }).parse(md));
    }
  });

  it('leaves random input without CJK untouched', () => {
    const alphabet = ['*', '~', '_', 'a', 'b', '.', ',', ' ', '(', ')', '!', '`', '[', ']', 'é', '😀'];
    let seed = 30;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const on = new XMarkdownMini();
    const off = new XMarkdownMini({ cjkFriendly: false });
    for (let i = 0; i < 3000; i += 1) {
      let md = '';
      const length = 2 + Math.floor(random() * 9);
      for (let j = 0; j < length; j += 1) md += alphabet[Math.floor(random() * alphabet.length)];
      expect(on.parse(md)).toEqual(off.parse(md));
    }
  });

  it('handles astral Han and variation selectors next to delimiters', () => {
    expect(emphasisOf('**`code`**\u{30000}')).toEqual(['strong:`code`']);
    expect(emphasisOf('\u{20000}**(code)**')).toEqual(['strong:(code)']);
    expect(emphasisOf('漢\uFE00**(code)**')).toEqual(['strong:(code)']);
    expect(emphasisOf('漢\u{E0100}**(code)**')).toEqual(['strong:(code)']);
    expect(emphasisOf('**x:**\u{30000}')).toEqual(['strong:x:']);
  });

  it('never parses a subtree twice on deeply nested emphasis', () => {
    for (const [left, right] of [
      ['a ', ' a'],
      ['中', '中'],
    ]) {
      let md = 'z';
      for (let i = 0; i < 20; i += 1) {
        const delimiter = i % 2 ? '*' : '**';
        md = `${delimiter}${left}${md}${right}${delimiter}`;
      }
      const start = Date.now();
      new XMarkdownMini().parse(md);
      expect(Date.now() - start).toBeLessThan(1000);
    }
  });

  it('lets user extension tokenizers take precedence', () => {
    const md = '这是**加粗：**后文';
    const userOverride = {
      tokenizer: {
        // `false` would defer to the previous tokenizer; `undefined` means "no token".
        emStrong: () => undefined,
      },
    };
    expect(emphasisOf(md, { extensions: [userOverride] })).toEqual([]);
  });

  it('falls back to the marked tokenizer when the extension throws', async () => {
    vi.resetModules();
    vi.doMock('marked-cjk-friendly', () => ({
      default: () => ({
        tokenizer: {
          emStrong() {
            throw new Error('incompatible marked');
          },
        },
      }),
    }));
    const { XMarkdownMini: Isolated } = await import('../XMarkdownMini.js');
    expect(tokenTypes(new Isolated().parse('**bold** text'))).toEqual(['strong:bold']);
    vi.doUnmock('marked-cjk-friendly');
    vi.resetModules();
  });

  it('skips the extension when its factory throws', async () => {
    vi.resetModules();
    vi.doMock('marked-cjk-friendly', () => ({
      default: () => {
        throw new Error('unsupported regex');
      },
    }));
    const { XMarkdownMini: Isolated } = await import('../XMarkdownMini.js');
    expect(tokenTypes(new Isolated().parse('**bold** text'))).toEqual(['strong:bold']);
    expect(tokenTypes(new Isolated().parse('**`code`**后文'))).toEqual([]);
    vi.doUnmock('marked-cjk-friendly');
    vi.resetModules();
  });

  describe.each(['wechat', 'alipay'] as Platform[])('streaming (%s)', (platform) => {
    const doc =
      '**重点：**请注意这里，**另一处。**结束。\n\n' +
      '1. **步骤一：**执行命令\n2. **步骤二（可选）**跳过\n\n' +
      '| 名称 | 说明 |\n|---|---|\n| **粗：**体 | ~~删除。~~后文 |\n';

    it('never drops finished emphasis while streaming and ends like a one-shot render', () => {
      const md = new XMarkdownMini();
      let latest: MiniNode[] = [];
      let prev = 0;
      for (let i = 1; i <= doc.length; i += 1) {
        md.renderNodes({
          content: doc.slice(0, i),
          platform,
          streaming: { hasNextChunk: true, enableAnimation: false },
          onPatch: (nodes) => {
            latest = nodes;
          },
        });
        const n = countNodes(latest);
        expect(n).toBeGreaterThanOrEqual(prev);
        prev = n;
      }
      md.renderNodes({
        content: doc,
        platform,
        streaming: { hasNextChunk: false, enableAnimation: false },
        onPatch: (nodes) => {
          latest = nodes;
        },
      });
      const oneShot = new XMarkdownMini().renderNodes({ content: doc, platform });
      expect(countNodes(latest)).toBe(6);
      expect(countNodes(oneShot)).toBe(6);
      expect(latest).toEqual(oneShot);
    });
  });
});
