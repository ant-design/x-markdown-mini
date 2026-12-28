import { describe, expect, it } from 'vitest';
import { Lexer } from 'marked';
import { flattenInlineNodes } from '../components/shared/flattenInline.js';
import { tokensToAlipay } from '../platforms/alipay/tokensToAlipay.js';
import { tokensToWechat } from '../platforms/wechat/tokensToWechat.js';
import {
  renderTokensToMiniNodes,
  copyButton,
  type MiniNodePlatformAdapter,
} from '../platforms/shared/miniNodeRenderer.js';
import type { MiniNode } from '../types.js';

function flatten(nodes: MiniNode[]): MiniNode[] {
  const out: MiniNode[] = [];
  const queue = [...nodes];
  while (queue.length) {
    const node = queue.shift()!;
    out.push(node);
    if (node.children) queue.push(...node.children);
  }
  return out;
}

function find(nodes: MiniNode[], name: string): MiniNode | undefined {
  return flatten(nodes).find((node) => node.name === name);
}

describe('renderTokensToMiniNodes', () => {
  it.each([
    { name: 'Alipay', render: tokensToAlipay },
    { name: 'WeChat', render: tokensToWechat },
  ])('replaces unordered bullets with styled task checkboxes in $name (tight and loose)', ({ render }) => {
    for (const gap of ['\n', '\n\n']) {
      const nodes = render(['- [x] **done**', '- [ ] todo', '- plain'].join(gap));
      const items = nodes[0].children!;

      // Unordered task items replace "•" with the visual checkbox marker instead of
      // rendering both "•" and raw "[x]" text.
      expect(items[0].children![0]).toEqual({
        name: 'text',
        attrs: {
          class: 'md-list-marker md-task-marker md-task-checkbox md-task-checkbox--checked',
          value: '✓',
        },
      });
      expect(items[1].children![0]).toEqual({
        name: 'text',
        attrs: {
          class: 'md-list-marker md-task-marker md-task-checkbox',
          value: '\u00a0',
        },
      });
      expect(items[2].children![0]).toEqual({
        name: 'text',
        attrs: {
          class: 'md-list-marker',
          value: '•',
        },
      });

      const contentValues = items.map((item) =>
        flatten([item.children![1]])
          .filter((node) => node.name === 'text')
          .map((node) => node.attrs?.value),
      );
      expect(contentValues).toEqual([['done'], ['todo'], ['plain']]);
      expect(find(nodes, 'strong')).toBeDefined();

      // Verify unchecked (\u00a0) and checked (✓) task markers both survive flattenInlineNodes
      const flat = flattenInlineNodes(nodes);
      const flatItems = flat[0].children!;
      expect(flatItems[0].children![0].attrs?.class).toContain('md-task-checkbox--checked');
      expect(flatItems[1].children![0].attrs?.class).toContain('md-task-checkbox');
      expect(flatItems[1].children![0].attrs?.class).not.toContain('md-task-checkbox--checked');
    }
  });

  it.each([
    { name: 'Alipay', render: tokensToAlipay },
    { name: 'WeChat', render: tokensToWechat },
  ])('preserves ordered numbers and renders inline styled task checkboxes in $name', ({ render }) => {
    for (const gap of ['\n', '\n\n']) {
      const nodes = render(['3. [x] **done**', '4. [ ] todo', '5. plain'].join(gap));
      const items = nodes[0].children!;
      expect(items.map((item) => item.children![0].attrs)).toEqual([
        { class: 'md-list-marker', value: '3.' },
        { class: 'md-list-marker', value: '4.' },
        { class: 'md-list-marker', value: '5.' },
      ]);
      const contentFirstLeaf = items.map((item) => item.children![1].children![0].attrs);
      expect(contentFirstLeaf).toEqual([
        { class: 'md-task-checkbox md-task-checkbox--checked', value: '✓' },
        { class: 'md-task-checkbox', value: '\u00a0' },
        { value: 'plain' },
      ]);
      expect(find(nodes, 'strong')).toBeDefined();
    }
  });

  it('handles nested and multi-paragraph task lists and respects custom checkbox extensions', () => {
    const nested = tokensToWechat('- [x] parent\n  - [ ] child\n  1. [x] ordered child');
    const parentItem = nested[0].children![0];
    expect(parentItem.children![0].attrs?.class).toContain('md-task-checkbox--checked');
    const childUl = parentItem.children![1].children!.find((n) => n.name === 'ul')!;
    expect(childUl.children![0].children![0].attrs?.class).toBe(
      'md-list-marker md-task-marker md-task-checkbox',
    );
    const childOl = parentItem.children![1].children!.find((n) => n.name === 'ol')!;
    expect(childOl.children![0].children![0].attrs).toEqual({
      class: 'md-list-marker',
      value: '1.',
    });
    expect(childOl.children![0].children![1].children![0].attrs?.class).toBe(
      'md-task-checkbox md-task-checkbox--checked',
    );

    const multiPara = tokensToAlipay('- [x] first\n\n  second');
    const mpItem = multiPara[0].children![0];
    expect(mpItem.children![0].attrs?.class).toContain('md-task-checkbox--checked');
    expect(
      flatten([mpItem.children![1]])
        .filter((n) => n.name === 'text')
        .map((n) => n.attrs?.value),
    ).toEqual(['first', 'second']);

    let customCalls = 0;
    const custom = tokensToWechat('- [x] custom', {
      extensions: [
        {
          extensions: [
            {
              name: 'checkbox',
              miniRenderer: (tok) => {
                customCalls += 1;
                return {
                  name: 'text',
                  attrs: { class: 'custom-box', value: (tok as any).checked ? 'YES' : 'NO' },
                };
              },
            },
          ],
        },
      ],
    });
    expect(customCalls).toBe(1);
    expect(flatten(custom).find((n) => n.attrs?.class === 'custom-box')?.attrs?.value).toBe('YES');
  });

  it('keeps markdown semantics in the shared layer and delegates platform differences to the adapter', () => {
    const adapter: MiniNodePlatformAdapter = {
      linkAttrs: (href) => ({ 'data-url': href, role: 'link' }),
      imageSrc: (src) => src.replace(/^http:\/\//, 'https://'),
      olAttrs: (start) => {
        const attrs: Record<string, string | number | boolean> = {};
        if (start !== 1) attrs['data-start'] = start;
        return attrs;
      },
    };

    const tokens = Lexer.lex('3. [L](http://e.com)\n\n![alt](http://e.com/i.png)');
    const nodes = renderTokensToMiniNodes(tokens, adapter, { escapeText: false });

    expect(nodes.map((node) => node.name)).toEqual(['ol', 'p']);
    expect(nodes[0].attrs?.['data-start']).toBe(3);
    expect(find(nodes, 'a')?.attrs).toEqual({ 'data-url': 'http://e.com', role: 'link' });
    expect(find(nodes, 'img')?.attrs?.src).toBe('https://e.com/i.png');
  });

  it('classes block nodes but omits empty attrs on attr-less inline nodes (smaller setData payload)', () => {
    const adapter: MiniNodePlatformAdapter = {
      linkAttrs: (href) => ({ href }),
      imageSrc: (src) => src,
      olAttrs: () => ({}),
    };

    const nodes = renderTokensToMiniNodes(Lexer.lex('# T\n\n**b**'), adapter);

    expect(nodes[0].attrs?.class).toBe('md-heading md-h1');
    expect(find(nodes, 'strong')).not.toHaveProperty('attrs');
  });

  it('uses adapter capabilities for unsupported block fallback', () => {
    const adapter: MiniNodePlatformAdapter = {
      capabilities: {
        supportsBlockquote: false,
        supportsPre: false,
        supportsTable: false,
      },
      linkAttrs: (href) => ({ href }),
      imageSrc: (src) => src,
      olAttrs: () => ({}),
    };

    const nodes = renderTokensToMiniNodes(
      Lexer.lex('> quote\n\n```ts\nconst a = 1;\n```\n\n| h |\n|---|\n| v |'),
      adapter,
      { escapeText: false },
    );

    expect(nodes.map((node) => node.name)).toEqual(['p', 'p', 'p']);
    expect(find(nodes, 'blockquote')).toBeUndefined();
    expect(find(nodes, 'pre')).toBeUndefined();
    expect(find(nodes, 'table')).toBeUndefined();
  });

  it('adds table classes consumed by mini-program component styles', () => {
    const adapter: MiniNodePlatformAdapter = {
      linkAttrs: (href) => ({ href }),
      imageSrc: (src) => src,
      olAttrs: () => ({}),
    };

    const nodes = renderTokensToMiniNodes(
      Lexer.lex('| h |\n|---|\n| v |'),
      adapter,
      { escapeText: false },
    );

    expect(find(nodes, 'table')?.attrs?.class).toBe('md-table');
    expect(find(nodes, 'th')?.attrs?.class).toBe('md-th');
    expect(find(nodes, 'td')?.attrs?.class).toBe('md-td');
  });

  const headerAdapter: MiniNodePlatformAdapter = {
    linkAttrs: (href) => ({ 'data-url': href }),
    imageSrc: (src) => src,
    olAttrs: () => ({}),
    capabilities: { supportsPre: true, supportsTable: true },
  };

  it('adds a default code-block header (language label + copy button with raw text)', () => {
    const tokens = Lexer.lex('```ts\nconst a = 1\n```');
    const nodes = renderTokensToMiniNodes(tokens, headerAdapter, { escapeText: false });
    const pre = find(nodes, 'pre')!;
    expect(pre.header).toBeDefined();
    expect(pre.header![0]).toEqual({ name: 'text', attrs: { class: 'md-codeblock-lang', value: 'ts' } });
    expect(pre.header![1]).toEqual({ name: 'copy-button', attrs: { 'data-copy': 'const a = 1', class: 'md-copy-icon' } });
  });

  it('defaults the code-block header label to "code" when no language', () => {
    const nodes = renderTokensToMiniNodes(Lexer.lex('```\nplain\n```'), headerAdapter, { escapeText: false });
    expect(find(nodes, 'pre')!.header![0].attrs?.value).toBe('code');
  });

  it('adds a default table header ("表格" + copy button with markdown source)', () => {
    const src = '| a | b |\n| - | - |\n| 1 | 2 |';
    const nodes = renderTokensToMiniNodes(Lexer.lex(src), headerAdapter, { escapeText: false });
    const table = find(nodes, 'table')!;
    expect(table.header![0]).toEqual({ name: 'text', attrs: { class: 'md-tableblock-title', value: '表格' } });
    expect(table.header![1].name).toBe('copy-button');
    expect(String(table.header![1].attrs?.['data-copy'])).toContain('| a | b |');
  });

  it('copyButton() builds a copy-button node carrying the payload', () => {
    expect(copyButton('hello')).toEqual({ name: 'copy-button', attrs: { 'data-copy': 'hello', class: 'md-copy-icon' } });
  });

  it('omits the code/table header when configured false', () => {
    const codeNodes = renderTokensToMiniNodes(Lexer.lex('```ts\nx\n```'), headerAdapter, { codeHeader: false });
    expect(find(codeNodes, 'pre')!.header).toBeUndefined();
    const tableNodes = renderTokensToMiniNodes(Lexer.lex('| a |\n| - |\n| 1 |'), headerAdapter, { tableHeader: false });
    expect(find(tableNodes, 'table')!.header).toBeUndefined();
  });

  it('uses a custom code header function and passes lang/text', () => {
    let seen: { lang: string; text: string } | undefined;
    const nodes = renderTokensToMiniNodes(Lexer.lex('```py\nprint(1)\n```'), headerAdapter, {
      escapeText: false,
      codeHeader: ({ lang, text }) => {
        seen = { lang, text };
        return { name: 'text', attrs: { class: 'custom-head', value: lang.toUpperCase() } };
      },
    });
    expect(seen).toEqual({ lang: 'py', text: 'print(1)' });
    expect(find(nodes, 'pre')!.header).toEqual([{ name: 'text', attrs: { class: 'custom-head', value: 'PY' } }]);
  });

  it('uses a custom table header function and passes markdown source', () => {
    const src = '| a |\n| - |\n| 1 |';
    const nodes = renderTokensToMiniNodes(Lexer.lex(src), headerAdapter, {
      tableHeader: ({ markdown }) => [
        { name: 'text', attrs: { value: 'My Table' } },
        copyButton(markdown),
      ],
    });
    const header = find(nodes, 'table')!.header!;
    expect(header[0]).toEqual({ name: 'text', attrs: { value: 'My Table' } });
    expect(String(header[1].attrs?.['data-copy'])).toContain('| a |');
  });

  it('lets adapters rewrite final nodes without changing markdown semantics', () => {
    const adapter: MiniNodePlatformAdapter = {
      linkAttrs: (href) => ({ href }),
      imageSrc: (src) => src,
      olAttrs: () => ({}),
      node: (node) => (node.name === 'blockquote' ? { ...node, name: 'view' } : node),
    };

    const nodes = renderTokensToMiniNodes(Lexer.lex('> quote'), adapter);

    expect(nodes[0].name).toBe('view');
  });
});
