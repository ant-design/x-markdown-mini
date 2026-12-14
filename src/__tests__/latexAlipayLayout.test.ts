import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { XMarkdownMini } from '../index.js';
import Latex from '../plugins/Latex/index.js';
import { flattenInlineNodes } from '../components/shared/flattenInline.js';
import type { MiniNode } from '../types.js';

// 真机支付宝 (1.2.0) 上：
//   $$\frac{a^2 + b^2}{2} \geq ab$$ 分子里的 ^2 脱离基线飘到上方；
//   $$\int … e^{-x^2}\,dx = \sqrt{\pi}$$ 的 ^2 飘起、根号 √ 整个消失。
// 这里在节点树 + 支付宝 KaTeX 样式表的层面复现并锁住这两类问题。

const root = resolve(__dirname, '../..');
const acss = readFileSync(resolve(root, 'src/plugins/Latex/style.acss'), 'utf8');

const FRAC = '$$\\frac{a^2 + b^2}{2} \\geq ab$$';
const GAUSS = '$$\\int_{-\\infty}^{+\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}$$';

function render(content: string, opts: Parameters<typeof Latex>[0] = {}): MiniNode[] {
  const md = new XMarkdownMini({ escapeText: false, extensions: [Latex(opts)] });
  return flattenInlineNodes(md.renderNodes({ content, platform: 'alipay' }));
}

const classesOf = (n: MiniNode) => String(n.attrs?.class ?? '').split(/\s+/).filter(Boolean);

// ---- 极简层叠：按 MiniNodeRenderer 的落地方式（非 text 节点 → <view>，text → <text>）
// 计算 style.acss 中「display」的胜出值。只支持本样式表用到的选择器形态：
// 以空格分隔的复合选择器（可选标签 + 若干 .class），后代语义，(id, class, tag) 特异性。
interface Rule { parts: { tag?: string; classes: string[] }[]; spec: number; order: number; display: string }

function parseDisplayRules(css: string): Rule[] {
  const rules: Rule[] = [];
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]+)\{([^}]*)\}/g;
  let m: RegExpExecArray | null;
  let order = 0;
  while ((m = re.exec(body))) {
    const decl = /(?:^|;)\s*display\s*:\s*([^;]+)/.exec(m[2]);
    if (!decl) continue;
    for (const sel of m[1].split(',')) {
      const s = sel.trim();
      if (!s || /[>:+~@[]/.test(s)) continue;
      const parts = s.split(/\s+/).map((c) => {
        const [tag, ...classes] = c.split('.');
        return { tag: tag || undefined, classes };
      });
      const spec = parts.reduce((a, p) => a + p.classes.length * 100 + (p.tag ? 1 : 0), 0);
      rules.push({ parts, spec, order: order++, display: decl[1].trim() });
    }
  }
  return rules;
}

const displayRules = parseDisplayRules(acss);

function matches(rule: Rule, chain: MiniNode[]): boolean {
  const hit = (p: Rule['parts'][number], n: MiniNode) =>
    (!p.tag || p.tag === (n.name === 'text' ? 'text' : 'view')) &&
    p.classes.every((c) => classesOf(n).includes(c));
  const last = rule.parts.length - 1;
  if (!hit(rule.parts[last], chain[chain.length - 1])) return false;
  let j = last - 1;
  for (let i = chain.length - 2; i >= 0 && j >= 0; i--) if (hit(rule.parts[j], chain[i])) j--;
  return j < 0;
}

function displayOf(chain: MiniNode[]): string | undefined {
  const inline = /(?:^|;)\s*display\s*:\s*([^;]+)/.exec(String(chain[chain.length - 1].attrs?.style ?? ''));
  if (inline) return inline[1].trim();
  let best: Rule | undefined;
  for (const r of displayRules) {
    if (!matches(r, chain)) continue;
    if (!best || r.spec > best.spec || (r.spec === best.spec && r.order > best.order)) best = r;
  }
  return best?.display;
}

function walk(list: MiniNode[], chain: MiniNode[], visit: (chain: MiniNode[]) => void): void {
  for (const n of list) {
    const next = [...chain, n];
    visit(next);
    if (n.children) walk(n.children, next, visit);
  }
}

function collectVlistLayout(nodes: MiniNode[]) {
  const out: { cls: string; depth: number; display?: string; style: string }[] = [];
  walk(nodes, [], (chain) => {
    const node = chain[chain.length - 1];
    const cls = classesOf(node);
    const depth = chain.filter((n) => classesOf(n).includes('vlist')).length - (cls.includes('vlist') ? 1 : 0);
    const parent = chain[chain.length - 2];
    const kind = cls.includes('vlist-t') ? 'vlist-t'
      : cls.includes('vlist-r') ? 'vlist-r'
        : cls.includes('vlist') ? 'vlist'
          : parent && classesOf(parent).includes('vlist') ? 'vlist-child'
            : '';
    if (kind) out.push({ cls: kind, depth, display: displayOf(chain), style: String(node.attrs?.style ?? '') });
  });
  return out;
}

describe('Alipay KaTeX layout: nested vlists (superscripts inside \\frac / superscripts)', () => {
  it.each([
    ['fraction numerator a^2 + b^2', FRAC],
    ['nested superscript e^{-x^2}', GAUSS],
  ])('keeps table layout for nested vlists in %s', (_label, content) => {
    const layout = collectVlistLayout(render(content));
    const nested = layout.filter((l) => l.depth >= 1);
    // 嵌套 vlist 确实存在（分子 / 上标里的 msupsub）
    expect(nested.some((l) => l.cls === 'vlist-t')).toBe(true);

    for (const l of layout) {
      const expected = { 'vlist-t': 'inline-table', 'vlist-r': 'table-row', vlist: 'table-cell', 'vlist-child': 'block' }[l.cls];
      expect({ ...l, display: l.display }).toEqual({ ...l, display: expected });
    }
  });

  it('keeps KaTeX positioning styles on every vlist child (top / margin) and strut', () => {
    const children = collectVlistLayout(render(FRAC)).filter((l) => l.cls === 'vlist-child' && l.style);
    // 分子 a^2 内层上标的 top 与 margin-right 原样保留
    expect(children.map((c) => c.style)).toContain('top:-3.063em;margin-right:0.05em;');
    expect(children.map((c) => c.style)).toContain('top:-3.677em;');
  });

  it('no longer uses a descendant `.vlist view` rule that leaks into nested vlists', () => {
    const css = acss.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/\.vlist view/);
    expect(css).toMatch(/\.katex \.vlist \.katex-vlist-child\s*\{[^}]*display:\s*block;[^}]*height:\s*0;[^}]*position:\s*relative;/s);
    expect(css).not.toMatch(/\.mfrac view view/);
  });
});

function findByClass(list: MiniNode[], cls: string): { node: MiniNode; parent?: MiniNode }[] {
  const out: { node: MiniNode; parent?: MiniNode }[] = [];
  walk(list, [], (chain) => {
    if (classesOf(chain[chain.length - 1]).includes(cls)) out.push({ node: chain[chain.length - 1], parent: chain[chain.length - 2] });
  });
  return out;
}

function decodeSvgs(style: string): string[] {
  const out: string[] = [];
  const re = /url\(data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(style))) out.push(Buffer.from(m[1], 'base64').toString('ascii'));
  return out;
}

describe('Alipay KaTeX layout: SVG radicals', () => {
  it('emits a renderable radical for \\sqrt{\\pi}', () => {
    const nodes = render(GAUSS);
    const json = JSON.stringify(nodes);
    expect(json).not.toContain('<svg');

    const svgs = findByClass(nodes, 'katex-svg-bg');
    expect(svgs).toHaveLength(1);
    const { node, parent } = svgs[0];
    expect(classesOf(parent!)).toContain('hide-tail');
    expect(parent!.attrs?.style).toBe('min-width:0.853em;height:1.08em;');

    const style = String(node.attrs?.style);
    expect(style).toMatch(/^display:block;position:absolute;width:100%;height:1\.08em;/);
    // 头（√ 的钩，定宽 0.853em）+ 尾（横线，从 0.853em 处起横向拉伸）
    expect(style).toContain('background-size:0.853em 100%,100% 100%;');
    expect(style).toContain('background-position:left top,0.853em top;');

    const [head, tail] = decodeSvgs(style);
    expect(head).toContain('viewBox="0 0 853 1080"');
    expect(head).toContain('width="853" height="1080"');
    expect(head).toMatch(/<path stroke="none" d="M95,/);
    expect(head).toContain('fill="#000"');
    expect(tail).toContain('viewBox="853 0 1 1080"');
    expect(tail).toContain('preserveAspectRatio="none"');
  });

  it('renders finite-size SVG accents (\\vec) at their own size', () => {
    const [{ node }] = findByClass(render('$\\vec{v}$'), 'katex-svg-bg');
    const style = String(node.attrs?.style);
    expect(style).toContain('height:0.714em;');
    expect(style).toContain('width:0.471em;');
    expect(style).toContain('background-size:100% 100%;');
    expect(decodeSvgs(style)[0]).toContain('viewBox="0 0 471 714"');
  });

  it('anchors right-aligned stretchy arrows on the right', () => {
    const [{ node }] = findByClass(render('$\\overrightarrow{AB}$'), 'katex-svg-bg');
    const style = String(node.attrs?.style);
    expect(style).toContain('background-position:right top,right 0.888em top;');
    expect(decodeSvgs(style)[0]).toContain('viewBox="399112 0 888 522"');
  });

  it('colors SVG glyphs from \\color{} or the svgColor option', () => {
    const colored = findByClass(render('$\\color{red}{\\sqrt{x}}$'), 'katex-svg-bg')[0].node;
    expect(decodeSvgs(String(colored.attrs?.style))[0]).toContain('fill="red"');

    const themed = findByClass(render('$\\sqrt{x}$', { svgColor: '#eee' }), 'katex-svg-bg')[0].node;
    expect(decodeSvgs(String(themed.attrs?.style))[0]).toContain('fill="#eee"');
  });
});

// ---- text-align：按继承计算某节点的生效值（自身或最近祖先上胜出的声明）。
function parseRules(css: string, prop: string): Rule[] {
  const rules: Rule[] = [];
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]+)\{([^}]*)\}/g;
  const declRe = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`);
  let m: RegExpExecArray | null;
  let order = 0;
  while ((m = re.exec(body))) {
    const decl = declRe.exec(m[2]);
    if (!decl) continue;
    for (const sel of m[1].split(',')) {
      const s = sel.trim();
      if (!s || /[>:+~@[]/.test(s)) continue;
      const parts = s.split(/\s+/).map((c) => {
        const [tag, ...classes] = c.split('.');
        return { tag: tag || undefined, classes };
      });
      const spec = parts.reduce((a, p) => a + p.classes.length * 100 + (p.tag ? 1 : 0), 0);
      rules.push({ parts, spec, order: order++, display: decl[1].trim() });
    }
  }
  return rules;
}

function inheritedValue(rules: Rule[], chain: MiniNode[]): string | undefined {
  for (let end = chain.length; end > 0; end--) {
    const sub = chain.slice(0, end);
    let best: Rule | undefined;
    for (const r of rules) {
      if (!matches(r, sub)) continue;
      if (!best || r.spec > best.spec || (r.spec === best.spec && r.order > best.order)) best = r;
    }
    if (best) return best.display;
  }
  return undefined;
}

describe.each([
  ['alipay', acss],
  ['wechat', readFileSync(resolve(root, 'src/plugins/Latex/style.wxss'), 'utf8')],
])('KaTeX layout (%s): fractions inside right-aligned array columns', (_platform, css) => {
  it('keeps the fraction rows centered while the column cell stays right-aligned', () => {
    const rules = parseRules(css, 'text-align');
    const nodes = render('$$\\begin{array}{r}\\frac{a}{abcdef}\\end{array}$$');
    const seen: { inFrac: boolean; cls: string; align?: string }[] = [];
    walk(nodes, [], (chain) => {
      const node = chain[chain.length - 1];
      const cls = classesOf(node);
      if (!cls.includes('vlist-r')) return;
      const inFrac = chain.some((n) => classesOf(n).includes('mfrac'));
      seen.push({ inFrac, cls: inFrac ? 'frac row' : 'column row', align: inheritedValue(rules, chain) });
    });
    expect(seen.some((s) => !s.inFrac)).toBe(true);
    for (const s of seen) expect(s).toEqual({ ...s, align: s.inFrac ? 'center' : 'right' });
  });
});
