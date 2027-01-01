import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Latex from '../plugins/Latex/index.js';
import CodeHighlight from '../plugins/CodeHighlight/index.js';
import type { MiniNode } from '../index.js';

// --- Lightweight stateful React + Taro test runtime (zero @types/react dep) ---

interface VNode {
  type: any;
  props: Record<string, any>;
  children: any[];
}

const taroHostCalls = {
  setClipboardData: vi.fn(),
  showToast: vi.fn(),
  createSelectorQuery: vi.fn(),
};

class ReactHookHarness {
  states: any[] = [];
  memos: Array<{ deps: readonly unknown[] | undefined; value: any }> = [];
  refs: Array<{ current: any }> = [];
  effects: Array<{
    deps: readonly unknown[] | undefined;
    cleanup?: (() => void) | void;
    effect: () => void | (() => void);
    dirty: boolean;
  }> = [];
  cursor = { state: 0, memo: 0, ref: 0, effect: 0 };
  dirty = false;

  resetCursors(): void {
    this.cursor.state = 0;
    this.cursor.memo = 0;
    this.cursor.ref = 0;
    this.cursor.effect = 0;
  }

  flushEffects(): void {
    for (let i = 0; i < this.effects.length; i++) {
      const slot = this.effects[i];
      if (slot.dirty) {
        slot.dirty = false;
        if (typeof slot.cleanup === 'function') slot.cleanup();
        slot.cleanup = slot.effect();
      }
    }
  }

  unmount(): void {
    for (let i = 0; i < this.effects.length; i++) {
      const slot = this.effects[i];
      if (typeof slot.cleanup === 'function') slot.cleanup();
    }
  }
}

let activeHarness: ReactHookHarness | null = null;

function depsChanged(prev: readonly unknown[] | undefined, next: readonly unknown[] | undefined): boolean {
  if (!prev || !next) return true;
  if (prev.length !== next.length) return true;
  for (let i = 0; i < prev.length; i++) {
    if (!Object.is(prev[i], next[i])) return true;
  }
  return false;
}

vi.mock('react', () => {
  const Fragment = Symbol.for('react.fragment');
  return {
    Fragment,
    createElement(type: any, props?: any, ...children: any[]): VNode {
      const flatChildren: any[] = [];
      const pushChild = (c: any): void => {
        if (Array.isArray(c)) {
          for (let i = 0; i < c.length; i++) pushChild(c[i]);
        } else if (c !== null && c !== undefined && c !== false) {
          flatChildren.push(c);
        }
      };
      for (let i = 0; i < children.length; i++) pushChild(children[i]);
      return { type, props: props || {}, children: flatChildren };
    },
    useState<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
      const h = activeHarness!;
      const idx = h.cursor.state++;
      if (idx >= h.states.length) {
        h.states.push(typeof initial === 'function' ? (initial as () => T)() : initial);
      }
      const setter = (next: T | ((prev: T) => T)): void => {
        const cur = h.states[idx];
        const resolved = typeof next === 'function' ? (next as (prev: T) => T)(cur) : next;
        if (!Object.is(cur, resolved)) {
          h.states[idx] = resolved;
          h.dirty = true;
        }
      };
      return [h.states[idx], setter];
    },
    useRef<T>(initial: T): { current: T } {
      const h = activeHarness!;
      const idx = h.cursor.ref++;
      if (idx >= h.refs.length) h.refs.push({ current: initial });
      return h.refs[idx];
    },
    useMemo<T>(fn: () => T, deps?: readonly unknown[]): T {
      const h = activeHarness!;
      const idx = h.cursor.memo++;
      if (idx >= h.memos.length || depsChanged(h.memos[idx].deps, deps)) {
        const value = fn();
        h.memos[idx] = { deps, value };
      }
      return h.memos[idx].value;
    },
    useCallback<T extends (...args: any[]) => any>(fn: T, deps?: readonly unknown[]): T {
      const h = activeHarness!;
      const idx = h.cursor.memo++;
      if (idx >= h.memos.length || depsChanged(h.memos[idx].deps, deps)) {
        h.memos[idx] = { deps, value: fn };
      }
      return h.memos[idx].value;
    },
    useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void {
      const h = activeHarness!;
      const idx = h.cursor.effect++;
      if (idx >= h.effects.length) {
        h.effects.push({ deps, effect, dirty: true });
      } else if (depsChanged(h.effects[idx].deps, deps)) {
        h.effects[idx].deps = deps;
        h.effects[idx].effect = effect;
        h.effects[idx].dirty = true;
      }
    },
  };
});

vi.mock('@tarojs/components', () => ({
  View: 'taro-view',
  Text: 'taro-text',
  Image: 'taro-image',
  ScrollView: 'taro-scroll-view',
  RichText: 'taro-rich-text',
}));

vi.mock('@tarojs/taro', () => ({
  default: taroHostCalls,
  ...taroHostCalls,
}));

function mountTaroComponent(RootComp: any, initialProps: Record<string, any>) {
  const rootHarness = new ReactHookHarness();
  const childHarnesses = new Map<any, ReactHookHarness>();
  let currentProps = initialProps;
  let tree: any = null;

  function expand(node: any): any {
    if (!node || typeof node !== 'object') return node;
    if (typeof node.type === 'function') {
      let ch = childHarnesses.get(node.type);
      if (!ch) {
        ch = new ReactHookHarness();
        childHarnesses.set(node.type, ch);
      }
      const prev = activeHarness;
      activeHarness = ch;
      ch.resetCursors();
      const sub = node.type(Object.assign({}, node.props, { children: node.children }));
      activeHarness = prev;
      return expand(sub);
    }
    return {
      type: node.type,
      props: node.props,
      children: (node.children || []).map(expand),
    };
  }

  function flushAll(): void {
    let guard = 0;
    do {
      rootHarness.dirty = false;
      for (const ch of childHarnesses.values()) ch.dirty = false;

      activeHarness = rootHarness;
      rootHarness.resetCursors();
      const raw = RootComp(currentProps);
      activeHarness = null;
      tree = expand(raw);

      rootHarness.flushEffects();
      for (const ch of childHarnesses.values()) ch.flushEffects();
      guard++;
    } while (
      (rootHarness.dirty || Array.from(childHarnesses.values()).some((c) => c.dirty)) &&
      guard < 8
    );
  }

  flushAll();

  return {
    getTree: () => tree,
    rerender(nextProps: Record<string, any>) {
      currentProps = nextProps;
      flushAll();
    },
    rerenderOnStateChange() {
      flushAll();
    },
    unmount() {
      for (const ch of childHarnesses.values()) ch.unmount();
      rootHarness.unmount();
    },
  };
}

function findVNodes(node: any, pred: (n: VNode) => boolean, acc: VNode[] = []): VNode[] {
  if (!node || typeof node !== 'object') return acc;
  if ('type' in node && pred(node as VNode)) acc.push(node as VNode);
  const children = node.children || [];
  for (let i = 0; i < children.length; i++) findVNodes(children[i], pred, acc);
  return acc;
}

function collectVNodeText(node: any): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (!node || typeof node !== 'object') return '';
  return (node.children || []).map(collectVNodeText).join('');
}

afterEach(() => {
  delete (globalThis as any).tt;
  delete (globalThis as any).wx;
  delete (globalThis as any).dd;
  vi.clearAllMocks();
});

describe('Taro cross-platform <Markdown /> component', () => {
  it('renders headings, code copy cards, GFM tables, task lists, and collapsible <details>', async () => {
    const { Markdown } = await import('../components/taro/index.js');
    const onCopy = vi.fn(() => false as const);

    const app = mountTaroComponent(Markdown, {
      content: [
        '# Hello Taro',
        '',
        '- [x] Task ready',
        '',
        '```ts',
        'const x = 42;',
        '```',
        '',
        '| Name | Score |',
        '| --- | --- |',
        '| Alice | 99 |',
        '',
        '<details><summary>More</summary>Hidden body</details>',
      ].join('\n'),
      onCopy,
    });

    const tree = app.getTree();
    expect(collectVNodeText(tree)).toContain('Hello Taro');
    expect(collectVNodeText(tree)).toContain('Task ready');
    expect(collectVNodeText(tree)).toContain('Alice');
    expect(collectVNodeText(tree)).not.toContain('Hidden body');

    // Verify <Text> never carries userSelect (prevents WeChat inline-block wrapping regression)
    const allTexts = findVNodes(tree, (n) => n.type === 'taro-text');
    expect(allTexts.length).toBeGreaterThan(0);
    expect(allTexts.some((t) => t.props.userSelect !== undefined)).toBe(false);

    // Click copy icon on code block
    const copyImgs = findVNodes(
      tree,
      (n) => n.type === 'taro-image' && String(n.props.className || '').includes('md-copy-icon'),
    );
    expect(copyImgs.length).toBe(2);
    copyImgs[0].props.onClick({ stopPropagation: vi.fn() });
    expect(onCopy).toHaveBeenCalledWith('const x = 42;');

    // Click <details> summary to expand
    const summary = findVNodes(
      tree,
      (n) => n.type === 'taro-view' && n.props.className === 'md-details-summary',
    )[0];
    expect(summary).toBeDefined();
    summary.props.onClick({ stopPropagation: vi.fn() });
    app.rerenderOnStateChange();
    expect(collectVNodeText(app.getTree())).toContain('Hidden body');

    app.unmount();
  });

  it('supports streaming typewriter segments, link tap interception, custom React components, and on-demand Latex/CodeHighlight', async () => {
    const { Markdown } = await import('../components/taro/index.js');
    const loadFontFace = vi.fn(({ success }: any) => success && success());
    (globalThis as any).tt = { loadFontFace };

    const onLinkTap = vi.fn(() => false as const);
    const onComplete = vi.fn();
    const ProductCard = ({ node }: { node: MiniNode }) => ({
      type: 'custom-product-card',
      props: { sku: node.attrs?.sku },
      children: [String(node.attrs?.sku || '')],
    });

    const mdText = 'Visit [AntD](https://ant.design) and $E=mc^2$ item <product-card sku="SKU-9" />';
    const app = mountTaroComponent(Markdown, {
      content: mdText,
      streaming: { hasNextChunk: true, semantic: false, enableAnimation: true },
      extensions: [Latex(), CodeHighlight()],
      components: { 'product-card': ProductCard },
      onLinkTap,
      onRenderComplete: onComplete,
    });

    const tree = app.getTree();
    // Animated segments created during streaming
    const animChars = findVNodes(
      tree,
      (n) => n.type === 'taro-text' && String(n.props.className || '').includes('md-anim-char'),
    );
    expect(animChars.length).toBeGreaterThan(0);

    // KaTeX rendered inside <RichText> and triggered direct native tt.loadFontFace
    const richTexts = findVNodes(tree, (n) => n.type === 'taro-rich-text');
    expect(richTexts.length).toBeGreaterThan(0);

    // Custom React component rendered directly
    const customCards = findVNodes(tree, (n) => n.type === 'custom-product-card');
    expect(customCards.length).toBe(1);
    expect(customCards[0].props.sku).toBe('SKU-9');

    // Intercept link tap without triggering clipboard copy
    const linkNode = findVNodes(
      tree,
      (n) => n.type === 'taro-text' && String(n.props.className || '').includes('md-link'),
    )[0];
    linkNode.props.onClick({ stopPropagation: vi.fn() });
    expect(onLinkTap).toHaveBeenCalledWith(
      'https://ant.design',
      expect.objectContaining({ name: 'a' }),
      expect.anything(),
    );
    expect(taroHostCalls.setClipboardData).not.toHaveBeenCalled();

    // Finish stream
    app.rerender({
      content: mdText,
      streaming: { hasNextChunk: false, semantic: false, enableAnimation: true },
      extensions: [Latex(), CodeHighlight()],
      components: { 'product-card': ProductCard },
      onLinkTap,
      onRenderComplete: onComplete,
    });
    expect(onComplete).toHaveBeenCalledOnce();
    app.unmount();
  });

  it('supports renderMode="richtext" escape hatch while preserving code copy bar and standalone custom components', async () => {
    const { Markdown } = await import('../components/taro/index.js');
    const Badge = ({ node }: { node: MiniNode }) => ({
      type: 'custom-badge',
      props: node.attrs || {},
      children: [],
    });

    const app = mountTaroComponent(Markdown, {
      content:
        '# Title\n\nParagraph text\n\n<badge id="b1">Pro</badge>\n\n```js\nalert(1)\n```\n\n| H |\n| - |\n| C |',
      renderMode: 'richtext',
      components: { badge: Badge },
    });

    const tree = app.getTree();
    const richTexts = findVNodes(tree, (n) => n.type === 'taro-rich-text');
    // 1 batched RichText for (# Title + Paragraph), 1 for code body, 1 for table body
    expect(richTexts.length).toBe(3);
    // Standalone <badge> paragraph is unwrapped and rendered via custom React component
    const badges = findVNodes(tree, (n) => n.type === 'custom-badge');
    expect(badges.length).toBe(1);
    expect(badges[0].props.id).toBe('b1');
    // Code block & table copy icons remain native interactive <Image> elements
    const copyIcons = findVNodes(
      tree,
      (n) => n.type === 'taro-image' && String(n.props.className || '').includes('md-copy-icon'),
    );
    expect(copyIcons.length).toBe(2);
    app.unmount();
  });

  it('avoids nested <Text><Text> on Alipay/DingTalk hosts, avoids double-running inline extensions, and stops tap bubbling', async () => {
    const { Markdown } = await import('../components/taro/index.js');
    (globalThis as any).dd = {};

    let walkCount = 0;
    const makeExt = () => ({
      walkTokens() {
        walkCount++;
      },
    });
    const onTap = vi.fn();
    const onCopy = vi.fn();

    const app = mountTaroComponent(Markdown, {
      content: 'Hello [Link](https://ant.design)',
      streaming: { hasNextChunk: true, semantic: false, enableAnimation: true },
      extensions: [makeExt()],
      onTap,
      onCopy,
    });

    const countAfterMount = walkCount;
    expect(countAfterMount).toBeGreaterThan(0);

    // On DingTalk (dd), animated segments must wrap in <View className="md-anim-text ...">, never <Text><Text>
    const tree = app.getTree();
    const nestedTextInsideText = findVNodes(
      tree,
      (n) => n.type === 'taro-text' && (n.children || []).some((c: any) => c?.type === 'taro-text'),
    );
    expect(nestedTextInsideText.length).toBe(0);
    const animViews = findVNodes(
      tree,
      (n) => n.type === 'taro-view' && String(n.props.className || '').includes('md-anim-text'),
    );
    expect(animViews.length).toBeGreaterThan(0);

    // Tapping link stops propagation and does NOT invoke code/table onCopy callback
    const stopPropagation = vi.fn();
    const linkContainer = findVNodes(
      tree,
      (n) => String(n.props.className || '').includes('md-link'),
    )[0];
    linkContainer.props.onClick({ stopPropagation });
    expect(stopPropagation).toHaveBeenCalledOnce();
    expect(onTap).toHaveBeenCalledOnce();
    expect(onCopy).not.toHaveBeenCalled();

    // Re-rendering mid-stream with a fresh inline `extensions={[makeExt()]}` array must NOT
    // double-register walkTokens: 'Hello [Link](https://ant.design)!' has 5 tokens
    // (paragraph, 'Hello ', link, 'Link', '!'), so 1x = 5 walks (not 10).
    walkCount = 0;
    app.rerender({
      content: 'Hello [Link](https://ant.design)!',
      streaming: { hasNextChunk: false, semantic: false, enableAnimation: true },
      extensions: [makeExt()],
      onTap,
      onCopy,
    });
    expect(countAfterMount).toBe(4);
    expect(walkCount).toBe(5);

    // Once stream finishes, a fresh render switches extensions cleanly and clearing extensions={null} runs 0
    walkCount = 0;
    let secondExtWalks = 0;
    app.rerender({
      content: 'After stream',
      streaming: false,
      extensions: [
        {
          walkTokens() {
            secondExtWalks++;
          },
        },
      ],
    });
    expect(walkCount).toBe(0);
    expect(secondExtWalks).toBeGreaterThan(0);

    secondExtWalks = 0;
    app.rerender({
      content: 'Plain',
      streaming: false,
      extensions: null,
    });
    expect(secondExtWalks).toBe(0);
    app.unmount();
  });
});

describe('uni-app SFC template & script compatibility invariants (Safeguard #3)', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const uniDir = join(here, '..', 'components', 'uni');

  for (const file of ['Markdown.vue', 'MiniNodeRenderer.vue']) {
    it(`${file} obeys lowest-common-denominator mini-program SFC constraints`, () => {
      const src = readFileSync(join(uniDir, file), 'utf8');
      const tplMatch = src.match(/<template>([\s\S]*?)<\/template>/);
      const scriptMatch = src.match(/<script([^>]*)>([\s\S]*?)<\/script>/);
      expect(tplMatch).not.toBeNull();
      expect(scriptMatch).not.toBeNull();

      const tpl = tplMatch![1];
      const scriptAttrs = scriptMatch![1];
      const scriptBody = scriptMatch![2];

      // 1. Plain JS <script> (no lang="ts" requiring host TS preprocessor on node_modules)
      expect(scriptAttrs).not.toContain('lang=');
      // 2. No object spread `{ ...x }` in raw SFC script
      expect(/\{\s*\.\.\./.test(scriptBody)).toBe(false);
      // 3. No prop/emit collision (`onCopy` / `onLinkTap` props collide with `@copy` / `@link-tap` in Vue 3)
      const propsBlockMatch = scriptBody.match(/props\s*:\s*\{[\s\S]*?\n\s*\},\s*\n\s*emits\s*:/);
      expect(propsBlockMatch).not.toBeNull();
      expect(propsBlockMatch![0]).not.toMatch(/\bonCopy\s*:/);
      expect(propsBlockMatch![0]).not.toMatch(/\bonLinkTap\s*:/);
      // 4. No `<slot>` inside recursive MiniNodeRenderer.vue (prevents uni-mp-weixin recursive v-for+slot crash);
      //    Markdown.vue only exposes depth-1 `<slot name="custom">` when `hasCustomComponents` is true.
      if (file === 'MiniNodeRenderer.vue') {
        expect(tpl).not.toContain('<slot');
        // <text> must never bind user-select (causes inline-block wrapping on WeChat); <rich-text> must bind it
        const textOpenTags = tpl.match(/<text\b[^>]*>/g) || [];
        for (const t of textOpenTags) {
          expect(t.includes('user-select')).toBe(false);
        }
        expect(tpl).toContain(':user-select="selectable"');
      } else {
        expect(tpl).toContain('<slot v-if="entry.type === \'slot\'" name="custom" :node="entry.node" />');
      }
      // 5. Never place v-for and v-if on the same tag
      const openTags = tpl.match(/<[a-zA-Z0-9-]+[^>]*>/g) || [];
      for (const tag of openTags) {
        expect(tag.includes('v-for=') && tag.includes('v-if=')).toBe(false);
      }
      // 6. Zero function calls in :class / :style / v-if / {{ }} interpolations
      const bindings = [
        ...(tpl.match(/(?:v-if|v-else-if|:class|:style|:nodes)="([^"]+)"/g) || []),
        ...(tpl.match(/\{\{([^}]+)\}\}/g) || []),
      ];
      for (const expr of bindings) {
        expect(/\w+\s*\(/.test(expr)).toBe(false);
      }
    });
  }
});
