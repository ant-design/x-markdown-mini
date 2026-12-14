import React, { useEffect, useRef } from 'react';
import { XMarkdownMini, renderNodes, type MiniNode } from '@ant-design/x-markdown-mini';
import type { HomeStudioCopy } from './copy';
import './home.less';

const FACT_COLORS = ["#f59e0b", "#8b5cf6", "#10b981", "#3b82f6", "#ec4899", "#06b6d4", "#ef4444", "#6366f1"];

const FACT_ICONS = [
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" /><path d="M12 22V12" /><path d="m3.3 7 7.7 4.73a2 2 0 0 0 2 0L20.7 7" /><path d="m7.5 4.27 9 5.15" /></svg>,
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect width="7" height="7" x="14" y="3" rx="1" /><path d="M10 21V8a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5a1 1 0 0 0-1-1H3" /></svg>,
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2.5" y="3.5" width="7.5" height="17" rx="2" /><rect x="14" y="3.5" width="7.5" height="17" rx="2" /><path d="M5.25 6.5h2M16.75 6.5h2" /><path d="M11.25 10.5h1.5M11.25 13.5h1.5" /></svg>,
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16" /><path d="M4 12h16" /><path d="M4 18h9" /><path d="M17 15v6" /></svg>,
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15.54 11.29a1 1 0 0 0 0 1.42l2.37 2.37a1 1 0 0 0 1.42 0l2.37-2.37a1 1 0 0 0 0-1.42l-2.37-2.37a1 1 0 0 0-1.42 0z" /><path d="M2.3 11.29a1 1 0 0 0 0 1.42l2.37 2.37a1 1 0 0 0 1.42 0l2.37-2.37a1 1 0 0 0 0-1.42L6.09 8.92a1 1 0 0 0-1.42 0z" /><path d="M8.92 17.91a1 1 0 0 0 0 1.42l2.37 2.37a1 1 0 0 0 1.42 0l2.37-2.37a1 1 0 0 0 0-1.42l-2.37-2.37a1 1 0 0 0-1.42 0z" /><path d="M8.92 4.67a1 1 0 0 0 0 1.42l2.37 2.37a1 1 0 0 0 1.42 0l2.37-2.37a1 1 0 0 0 0-1.42L12.71 2.3a1 1 0 0 0-1.42 0z" /></svg>,
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15.39 4.39a1 1 0 0 0 1.68-.47 2.5 2.5 0 1 1 3.01 3.01 1 1 0 0 0-.47 1.68l1.68 1.68a2.41 2.41 0 0 1 0 3.42l-1.68 1.68a1 1 0 0 1-1.68-.47 2.5 2.5 0 1 0-3.01 3.01 1 1 0 0 1 .47 1.68l-1.68 1.68a2.41 2.41 0 0 1-3.42 0l-1.68-1.68a1 1 0 0 0-1.68.47 2.5 2.5 0 1 1-3.01-3.01 1 1 0 0 0 .47-1.68l-1.68-1.68a2.41 2.41 0 0 1 0-3.42l1.68-1.68a1 1 0 0 1 1.68.47 2.5 2.5 0 1 0 3.01-3.01 1 1 0 0 1-.47-1.68l1.68-1.68a2.41 2.41 0 0 1 3.42 0z" /></svg>,
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 14 4-4" /><path d="M3.34 19a10 10 0 1 1 17.32 0" /></svg>,
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l4 2" /></svg>,
];

const COPY_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
const CHECK_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

type Platform = 'wechat' | 'alipay';

const esc = (s: unknown) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function trunc(val: unknown, max = 22) {
  const s = String(val);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function findLinkNode(node: MiniNode | undefined): MiniNode | null {
  if (!node) return null;
  if (node.name === 'a') return node;
  for (const c of node.children || []) {
    const hit = findLinkNode(c);
    if (hit) return hit;
  }
  return null;
}

function kv(k: string, v: unknown, highlight = false) {
  const kCls = highlight ? 't-attr' : 't-key';
  const vCls = highlight ? 't-attr' : 't-str';
  return `<span class="${kCls}">${esc(k)}</span><span class="t-punct">: </span><span class="${vCls}">'${esc(v)}'</span>`;
}

function formatCollapsed(node: MiniNode) {
  const attrs = (node.attrs || {}) as Record<string, unknown>;
  const extra: string[] = [];
  if (attrs.value !== undefined) extra.push(kv('value', trunc(attrs.value, 14)));
  else if (attrs.lang) extra.push(kv('lang', attrs.lang));
  else if (attrs['data-href']) extra.push(kv('data-href', trunc(attrs['data-href'], 20), true));
  else if (attrs.href) extra.push(kv('href', trunc(attrs.href, 20), true));
  else if (node.children && node.children.length) {
    extra.push(
      `<span class="t-key">children</span><span class="t-punct">: [</span>${node.children.length}<span class="t-punct">]</span>`,
    );
  }
  const suffix = extra.length
    ? `<span class="t-punct">, </span>${extra.join('<span class="t-punct">, </span>')}`
    : '';
  return `<span class="t-punct">{ </span><span class="t-key">name</span><span class="t-punct">: </span><span class="t-name">'${esc(node.name)}'</span>${suffix}<span class="t-punct"> }</span>`;
}

function formatExpanded(node: MiniNode) {
  const attrs = (node.attrs || {}) as Record<string, unknown>;
  const children = node.children || [];
  const header = ((node as MiniNode & { header?: MiniNode[] }).header || []) as MiniNode[];
  const hasChildren = children.length > 0;
  const lines = [
    `  <span class="t-punct">{ </span><span class="t-key">name</span><span class="t-punct">: </span><span class="t-name">'${esc(node.name)}'</span><span class="t-punct">,</span>`,
  ];
  if (attrs.style) lines.push(`    ${kv('style', trunc(attrs.style, 30), true)}<span class="t-punct">,</span>`);
  else if (attrs.lang) lines.push(`    ${kv('lang', attrs.lang)}<span class="t-punct">,</span>`);
  else if (attrs.class && /md-table|md-code-block/.test(String(attrs.class))) {
    lines.push(`    ${kv('class', attrs.class)}<span class="t-punct">,</span>`);
  }
  if (header.length) {
    const hSummary = header
      .map((h) => `<span class="t-name">'${esc(h.name)}'</span>`)
      .join('<span class="t-punct">, </span>');
    lines.push(
      `    <span class="t-key">header</span><span class="t-punct">: [</span>${hSummary}<span class="t-punct">]${hasChildren ? ',' : ''}</span>`,
    );
  }
  if (hasChildren) {
    if (node.name === 'ul') {
      const link = findLinkNode(node);
      if (link) {
        lines.push(`    <span class="t-key">children</span><span class="t-punct">: [</span>`);
        lines.push(`     ${formatCollapsed(link)}`);
        lines.push(`    <span class="t-punct">]</span>`);
      } else {
        lines.push(
          `    <span class="t-key">children</span><span class="t-punct">: [</span>${children.length}<span class="t-punct">]</span>`,
        );
      }
    } else if (node.name === 'table') {
      const firstRow = children[0];
      const firstCell = firstRow && firstRow.children && firstRow.children[0];
      const cellClass = firstCell && firstCell.attrs && String((firstCell.attrs as Record<string, unknown>).class || '');
      lines.push(`    <span class="t-key">children</span><span class="t-punct">: [</span>`);
      if (cellClass && /md-tc-/.test(cellClass)) {
        lines.push(
          `      <span class="t-punct">{ </span><span class="t-key">name</span><span class="t-punct">: </span><span class="t-name">'tr'</span><span class="t-punct">, </span>${kv('cell', cellClass, true)}<span class="t-punct"> },</span>`,
        );
      } else {
        lines.push(
          `      <span class="t-punct">{ </span><span class="t-key">name</span><span class="t-punct">: </span><span class="t-name">'tr'</span><span class="t-punct">, </span><span class="t-key">children</span><span class="t-punct">: [</span>${firstRow && firstRow.children ? firstRow.children.length : 0}<span class="t-punct">] },</span>`,
        );
      }
      if (children.length > 1) lines.push(`      <span class="t-punct">… +${children.length - 1} rows</span>`);
      lines.push(`    <span class="t-punct">]</span>`);
    } else {
      lines.push(`    <span class="t-key">children</span><span class="t-punct">: [</span>`);
      children.slice(0, 2).forEach((child, idx) => {
        const comma = idx < children.length - 1 ? '<span class="t-punct">,</span>' : '';
        lines.push(`      ${formatCollapsed(child)}${comma}`);
      });
      if (children.length > 2) lines.push(`      <span class="t-punct">… +${children.length - 2}</span>`);
      lines.push(`    <span class="t-punct">]</span>`);
    }
  }
  lines.push(`  <span class="t-punct">}</span>`);
  return lines.join('\n');
}

/**
 * 首页演示区的命令式实现：源文高亮层、MiniNode[] 树、手机内的小程序渲染都由真实的
 * x-markdown-mini 驱动（流式时同一个实例 + onPatch，平台切换就地交叉淡入）。
 * 直接操作 DOM 是为了逐块原地打补丁，避免整段重建造成的滚动跳动。
 */
function mountStudio(root: HTMLElement, t: HomeStudioCopy): () => void {
  const q = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const studio = q<HTMLDivElement>('studio');
  const src = q<HTMLTextAreaElement>('src');
  const srcHl = q<HTMLPreElement>('src-hl');
  const astBody = q<HTMLDivElement>('ast-body');
  const astPlatform = q<HTMLSpanElement>('ast-platform');
  const phone = q<HTMLDivElement>('phone');
  const mpChat = q<HTMLDivElement>('mp-chat');
  const mpMd = q<HTMLDivElement>('mp-md');
  const seg = q<HTMLDivElement>('platform-seg');
  const SAMPLE = t.sample;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mini = new XMarkdownMini();
  const cleanups: (() => void)[] = [];
  const on = <K extends keyof HTMLElementEventMap>(
    el: EventTarget,
    type: K | string,
    fn: (e: any) => void,
  ) => {
    el.addEventListener(type, fn);
    cleanups.push(() => el.removeEventListener(type, fn));
  };

  let platform: Platform = 'wechat';
  let isStreaming = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let prevKeys: string[] = [];
  let currentNodes: MiniNode[] = [];
  let expandedIdx = new Set<number>();
  const copyTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

  function copyText(text: string, btn: HTMLElement) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    const prevTip = btn.getAttribute('data-tip');
    btn.setAttribute('data-copied', 'true');
    if (prevTip) btn.setAttribute('data-tip', t.copied);
    btn.innerHTML = CHECK_SVG;
    clearTimeout(copyTimers.get(btn));
    copyTimers.set(
      btn,
      setTimeout(() => {
        btn.removeAttribute('data-copied');
        if (prevTip) btn.setAttribute('data-tip', prevTip);
        btn.innerHTML = COPY_SVG;
      }, 1300),
    );
  }

  function renderSourceHighlight(text: string, showCaret: boolean) {
    let inFence = false;
    const lines = text.split('\n').map((raw) => {
      let line = esc(raw);
      if (/^```/.test(raw)) {
        inFence = !inFence;
        return `<span class="mk">${line}</span>`;
      }
      if (inFence) return `<span class="mk-code">${line}</span>`;
      line = line
        .replace(/^(#{1,6} )/, '<span class="mk">$1</span>')
        .replace(/^(&gt; )/, '<span class="mk">$1</span>')
        .replace(/^(\s*[-*+] |\s*\d+\. )/, '<span class="mk">$1</span>')
        .replace(/\*\*/g, '<span class="mk">**</span>')
        .replace(
          /\[([^\]]*)\]\(([^)]*)\)?/g,
          (m, label, url) =>
            `<span class="mk">[</span>${label}<span class="mk">](</span><span class="mk-url">${url}</span>${m.endsWith(')') ? '<span class="mk">)</span>' : ''}`,
        )
        .replace(/`([^`]+)`/g, '<span class="mk">`</span>$1<span class="mk">`</span>');
      if (/^\|/.test(raw)) {
        line = line.replace(/\|/g, '<span class="mk">|</span>').replace(/-{3,}/g, '<span class="mk">$&</span>');
      }
      return line;
    });
    srcHl.innerHTML = `${lines.join('\n')}${showCaret ? '<span class="stream-caret"></span>' : ''}\n`;
    srcHl.scrollTop = src.scrollTop;
  }

  function nodeToDom(node: MiniNode): Node {
    const attrs = (node.attrs || {}) as Record<string, unknown>;
    if (node.name === 'text') {
      const cls = attrs.class as string | undefined;
      const val = String(attrs.value ?? '');
      if (!cls) return document.createTextNode(val);
      const span = document.createElement('span');
      span.className = cls;
      span.textContent = val;
      return span;
    }
    if (node.name === 'copy-button') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mp-copy-btn';
      btn.setAttribute('aria-label', t.copyCode);
      btn.setAttribute('data-tip', t.copy);
      btn.innerHTML = COPY_SVG;
      const copyVal = String(attrs['data-copy'] || '');
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        copyText(copyVal, btn);
      });
      return btn;
    }
    const htmlTag = /^(h[1-6]|p|strong|em|del|a|ul|ol|li|blockquote|pre|code|hr)$/.test(node.name)
      ? node.name
      : 'div';
    const el = document.createElement(htmlTag);
    if (attrs.class) el.className = String(attrs.class);
    if (node.name === 'a') {
      (el as HTMLAnchorElement).href = String(attrs.href || attrs['data-href'] || '#');
      el.addEventListener('click', (e) => e.preventDefault());
    }
    const header = ((node as MiniNode & { header?: MiniNode[] }).header || []) as MiniNode[];
    let headerEl: HTMLDivElement | null = null;
    if (header.length) {
      headerEl = document.createElement('div');
      headerEl.className = 'md-header';
      header.forEach((h) => headerEl!.appendChild(nodeToDom(h)));
    }
    if (headerEl && node.name !== 'table') el.appendChild(headerEl);
    (node.children || []).forEach((c) => el.appendChild(nodeToDom(c)));
    if (node.name === 'table') {
      const box = document.createElement('div');
      box.className = 'md-table-box';
      if (headerEl) box.appendChild(headerEl);
      const scroll = document.createElement('div');
      scroll.className = 'md-table-scroll';
      scroll.appendChild(el);
      box.appendChild(scroll);
      return box;
    }
    return el;
  }

  function renderAstTree(nodes: MiniNode[], activeIndices: Set<number>, mode: string) {
    astBody.innerHTML = [
      '<span class="ast-bracket">[</span>',
      ...nodes.map((node, i) => {
        const isActive = activeIndices.has(i);
        const isExpanded = isActive || expandedIdx.has(i);
        const cls = isActive
          ? `ast-blk active${mode === 'crossfade' ? ' crossfade' : ''}`
          : isExpanded
            ? 'ast-blk settled'
            : 'ast-blk cached';
        const comma = i < nodes.length - 1 ? '<span class="t-punct">,</span>' : '';
        const body = isExpanded ? `${formatExpanded(node)}${comma}` : `  ${formatCollapsed(node)}${comma}`;
        return `<span class="${cls}" data-idx="${i}">${body}</span>`;
      }),
      '<span class="ast-bracket">]</span>',
    ].join('');
    if (mode === 'stream') {
      const activeEl = astBody.querySelector<HTMLElement>('.ast-blk.active');
      if (activeEl) {
        const bottom = activeEl.offsetTop + activeEl.offsetHeight;
        if (bottom > astBody.scrollTop + astBody.clientHeight - 24) {
          astBody.scrollTop = Math.max(0, bottom - astBody.clientHeight + 32);
        }
      }
    }
  }

  function draw(
    nodes: MiniNode[],
    opts: { streamingTail?: boolean; mode?: string; platformSwitch?: boolean } = {},
  ) {
    const { streamingTail = false, mode = 'settled', platformSwitch = false } = opts;
    currentNodes = nodes;
    const keys = nodes.map((n) => JSON.stringify(n));
    const activeIndices = new Set<number>();
    if (streamingTail && nodes.length > 0) activeIndices.add(nodes.length - 1);
    else if (platformSwitch) {
      nodes.forEach((_, i) => {
        if (prevKeys[i] && keys[i] !== prevKeys[i]) activeIndices.add(i);
      });
    } else if (mode === 'edit') {
      nodes.forEach((_, i) => {
        if (keys[i] !== prevKeys[i]) activeIndices.add(i);
      });
    }
    renderAstTree(
      nodes,
      activeIndices,
      streamingTail ? 'stream' : platformSwitch || mode === 'edit' ? 'crossfade' : 'settled',
    );

    const savedChatScroll = mpChat.scrollTop;
    const oldChildren = [...mpMd.children];
    nodes.forEach((node, i) => {
      if (keys[i] === prevKeys[i] && oldChildren[i]) return;
      const el = nodeToDom(node) as HTMLElement;
      if (el.classList) {
        if (streamingTail && i >= prevKeys.length) el.classList.add('node-enter');
        else if (platformSwitch) el.classList.add('node-crossfade');
      }
      if (oldChildren[i]) mpMd.replaceChild(el, oldChildren[i]);
      else mpMd.appendChild(el);
    });
    for (let i = nodes.length; i < oldChildren.length; i++) oldChildren[i].remove();

    mpMd.querySelectorAll('.stream-caret').forEach((c) => c.remove());
    if (streamingTail && mpMd.lastElementChild) {
      let target = mpMd.lastElementChild as HTMLElement;
      while (
        target.lastElementChild &&
        !/^(PRE|CODE)$/.test(target.tagName) &&
        !target.classList.contains('md-table-box')
      ) {
        target = target.lastElementChild as HTMLElement;
      }
      if (target.tagName === 'PRE') target = (target.querySelector('code') as HTMLElement) || target;
      if (target.classList.contains('md-table-box')) {
        const cells = target.querySelectorAll<HTMLElement>('.md-td, .md-th');
        if (cells.length) target = cells[cells.length - 1];
      }
      const caret = document.createElement('span');
      caret.className = 'stream-caret';
      target.appendChild(caret);
    }
    prevKeys = keys;
    if (streamingTail) mpChat.scrollTop = mpChat.scrollHeight;
    else if (platformSwitch) mpChat.scrollTop = savedChatScroll;
  }

  const handleStreamPatch = (nodes: MiniNode[]) => draw(nodes, { streamingTail: true, mode: 'stream' });

  function defaultExpandedFor(nodes: MiniNode[]) {
    const set = new Set<number>();
    nodes.forEach((n, idx) => {
      if (n.name === 'ul' || n.name === 'table') set.add(idx);
    });
    return set;
  }

  const renderStatic = () => renderNodes({ content: src.value, platform });

  function finishStream() {
    clearTimeout(timer);
    isStreaming = false;
    src.readOnly = false;
    studio.classList.remove('is-streaming');
    renderSourceHighlight(src.value, false);
    mini.reset();
    const nodes = renderStatic();
    expandedIdx = defaultExpandedFor(nodes);
    draw(nodes, { streamingTail: false, mode: 'settled' });
  }

  const feedStream = () =>
    mini.renderNodes({
      content: src.value,
      platform,
      streaming: { hasNextChunk: true, chunkDelay: 0, charDelay: 0 },
      onPatch: handleStreamPatch,
    } as Parameters<XMarkdownMini['renderNodes']>[0]);

  function startStream() {
    clearTimeout(timer);
    prevKeys = [];
    expandedIdx = new Set();
    mpMd.innerHTML = '';
    mpChat.scrollTop = 0;
    mini.reset();
    if (reducedMotion) {
      src.value = SAMPLE;
      finishStream();
      return;
    }
    isStreaming = true;
    src.readOnly = true;
    studio.classList.add('is-streaming');
    let cursor = 0;
    const step = () => {
      cursor = Math.min(SAMPLE.length, cursor + 2 + Math.floor(Math.random() * 3));
      src.value = SAMPLE.slice(0, cursor);
      renderSourceHighlight(src.value, true);
      if (cursor >= SAMPLE.length) {
        finishStream();
        return;
      }
      feedStream();
      timer = setTimeout(step, 34 + Math.random() * 32);
    };
    step();
  }

  on(astBody, 'click', (e: MouseEvent) => {
    if (isStreaming) return;
    const blk = (e.target as HTMLElement).closest<HTMLElement>('.ast-blk');
    if (!blk) return;
    const idx = Number(blk.dataset.idx);
    if (expandedIdx.has(idx)) expandedIdx.delete(idx);
    else expandedIdx.add(idx);
    renderAstTree(currentNodes, new Set(), 'settled');
  });

  seg.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
    on(btn, 'click', (e: MouseEvent) => {
      e.preventDefault();
      const next = btn.dataset.platform as Platform;
      if (next === platform) return;
      const { scrollX, scrollY } = window;
      platform = next;
      seg.dataset.active = platform;
      seg
        .querySelectorAll('button')
        .forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      phone.classList.toggle('is-alipay', platform === 'alipay');
      astPlatform.textContent = platform;
      mini.reset();
      if (isStreaming) feedStream();
      else {
        const nextNodes = renderStatic();
        expandedIdx = defaultExpandedFor(nextNodes);
        draw(nextNodes, { streamingTail: false, mode: 'crossfade', platformSwitch: true });
      }
      if (window.scrollY !== scrollY || window.scrollX !== scrollX) window.scrollTo(scrollX, scrollY);
    });
  });

  on(q('replay-btn'), 'click', (e: MouseEvent) => {
    e.preventDefault();
    startStream();
  });

  on(src, 'input', () => {
    if (isStreaming) return;
    renderSourceHighlight(src.value, false);
    mini.reset();
    draw(renderStatic(), { streamingTail: false, mode: 'edit' });
  });
  on(src, 'scroll', () => {
    srcHl.scrollTop = src.scrollTop;
  });

  on(q('copy-cmd'), 'click', (e: MouseEvent) => {
    copyText(q('install-text').textContent || '', e.currentTarget as HTMLElement);
  });

  on(q('hero-cta'), 'click', (e: MouseEvent) => {
    e.preventDefault();
    q('demo').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  });

  const io = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting) {
        io.disconnect();
        startStream();
      }
    },
    { threshold: 0.2 },
  );
  io.observe(q('demo'));

  // 真机预览弹层：点击切换，点外部或 Esc 关闭，关闭后焦点回到按钮。
  const scanBtn = q<HTMLButtonElement>('scan-btn');
  const pop = q<HTMLDivElement>('scan-pop');
  const setPop = (open: boolean) => {
    pop.classList.toggle('is-open', open);
    scanBtn.setAttribute('aria-expanded', String(open));
  };
  on(scanBtn, 'click', (e: MouseEvent) => {
    e.stopPropagation();
    setPop(!pop.classList.contains('is-open'));
  });
  on(document, 'click', (e: MouseEvent) => {
    if (!pop.contains(e.target as Node)) setPop(false);
  });
  on(document, 'keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape' && pop.classList.contains('is-open')) {
      setPop(false);
      scanBtn.focus();
    }
  });

  return () => {
    clearTimeout(timer);
    io.disconnect();
    cleanups.forEach((fn) => fn());
    mini.reset();
  };
}

export default function HomeStudio({ t }: { t: HomeStudioCopy }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!rootRef.current) return undefined;
    return mountStudio(rootRef.current, t);
  }, [t]);

  return (
    <div className="xmd-landing xmd-showcase" ref={rootRef}>
      <div className="wrap">
        <header className="hero xmd-hero">
          <h1>{t.titleA}<br />{t.titleB}</h1>
          <p className="hero-sub">{t.subtitle}</p>
          <div className="hero-platforms">
            <span className="hero-plat"><img src="/brand/wechat-icon.png" alt="" width="18" height="18" />{t.wechatMp}</span>
            <span className="hero-sep" aria-hidden="true"></span>
            <span className="hero-plat"><img src="/brand/alipay-icon.png" alt="" width="18" height="18" />{t.alipayMp}</span>
          </div>
          <div className="hero-actions">
            <div className="install-cmd">
              <span className="prompt" aria-hidden="true">$</span>
              <code id="install-text">npm i @ant-design/x-markdown-mini</code>
              <button type="button" className="icon-btn" id="copy-cmd" aria-label={t.copyInstall} data-tip={t.copy}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="9" width="12" height="12" rx="2" />
                  <path d="M5 15V5a2 2 0 0 1 2-2h10" />
                </svg>
              </button>
            </div>
            <a className="btn-primary" href="#demo" id="hero-cta">{t.cta}</a>
          </div>
        </header>

        <div className="home-main">
          <section className="demo-section" id="demo" aria-label={t.demoLabel}>
            <div className="glass-backdrop" aria-hidden="true"></div>

            <div className="studio" id="studio">
              <div className="studio-bar" role="toolbar" aria-label={t.toolbarLabel}>
                <div className="seg" role="group" aria-label={t.switchLabel} id="platform-seg" data-active="wechat">
                  <span className="seg-thumb" id="seg-thumb" aria-hidden="true"></span>
                  <button type="button" aria-pressed="true" data-platform="wechat">
                    <img src="/brand/wechat-icon.png" alt="" width="16" height="16" />{t.wechat}
                  </button>
                  <button type="button" aria-pressed="false" data-platform="alipay">
                    <img src="/brand/alipay-icon.png" alt="" width="16" height="16" />{t.alipay}
                  </button>
                </div>
                <button type="button" className="replay-btn" id="replay-btn" aria-label={t.replay} data-tip={t.replay}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 12a9 9 0 1 0 3-6.7" />
                    <path d="M3 4v5h5" />
                  </svg>
                </button>
                <button type="button" className="scan-btn" id="scan-btn" aria-expanded="false" aria-controls="scan-pop">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></svg>
                  <span>{t.scanBtn}</span>
                </button>
                <div className="scan-pop" id="scan-pop" role="dialog" aria-label={t.scanLabel}>
                  <div className="scan-tile">
                    <div className="scan-qr">
                      <svg className="qr-svg" viewBox="0 0 41 41" role="img" aria-label={t.alipayQrLabel}><path fill="#ffffff" d="M0,0 h41v41H0z" shapeRendering="crispEdges" /><path fill="#171717" d="M0 0h7v1H0zM11 0h1v1H11zM13 0h3v1H13zM17 0h1v1H17zM19 0h1v1H19zM22 0h4v1H22zM28 0h1v1H28zM30 0h2v1H30zM34 0h7v1H34zM0 1h1v1H0zM6 1h1v1H6zM8 1h4v1H8zM13 1h1v1H13zM15 1h3v1H15zM21 1h2v1H21zM29 1h2v1H29zM34 1h1v1H34zM40 1h1v1H40zM0 2h1v1H0zM2 2h3v1H2zM6 2h1v1H6zM8 2h1v1H8zM12 2h1v1H12zM15 2h2v1H15zM18 2h2v1H18zM23 2h3v1H23zM27 2h1v1H27zM30 2h3v1H30zM34 2h1v1H34zM36 2h3v1H36zM40 2h1v1H40zM0 3h1v1H0zM2 3h3v1H2zM6 3h1v1H6zM8 3h1v1H8zM11 3h1v1H11zM13 3h2v1H13zM17 3h8v1H17zM28 3h1v1H28zM30 3h1v1H30zM32 3h1v1H32zM34 3h1v1H34zM36 3h3v1H36zM40 3h1v1H40zM0 4h1v1H0zM2 4h3v1H2zM6 4h1v1H6zM8 4h1v1H8zM11 4h2v1H11zM17 4h1v1H17zM19 4h1v1H19zM21 4h5v1H21zM30 4h1v1H30zM34 4h1v1H34zM36 4h3v1H36zM40 4h1v1H40zM0 5h1v1H0zM6 5h1v1H6zM8 5h1v1H8zM10 5h5v1H10zM17 5h1v1H17zM19 5h5v1H19zM26 5h1v1H26zM28 5h3v1H28zM32 5h1v1H32zM34 5h1v1H34zM40 5h1v1H40zM0 6h7v1H0zM8 6h1v1H8zM10 6h1v1H10zM12 6h1v1H12zM14 6h1v1H14zM16 6h1v1H16zM18 6h1v1H18zM20 6h1v1H20zM22 6h1v1H22zM24 6h1v1H24zM26 6h1v1H26zM28 6h1v1H28zM30 6h1v1H30zM32 6h1v1H32zM34 6h7v1H34zM9 7h2v1H9zM13 7h4v1H13zM18 7h1v1H18zM20 7h2v1H20zM23 7h2v1H23zM30 7h2v1H30zM2 8h1v1H2zM5 8h6v1H5zM13 8h1v1H13zM17 8h1v1H17zM21 8h1v1H21zM25 8h3v1H25zM30 8h4v1H30zM35 8h5v1H35zM1 9h2v1H1zM4 9h2v1H4zM7 9h3v1H7zM11 9h1v1H11zM13 9h2v1H13zM16 9h2v1H16zM19 9h1v1H19zM22 9h3v1H22zM27 9h2v1H27zM31 9h1v1H31zM35 9h1v1H35zM39 9h1v1H39zM0 10h1v1H0zM3 10h2v1H3zM6 10h2v1H6zM13 10h1v1H13zM15 10h1v1H15zM18 10h2v1H18zM21 10h3v1H21zM25 10h1v1H25zM27 10h1v1H27zM29 10h1v1H29zM31 10h2v1H31zM35 10h2v1H35zM38 10h2v1H38zM0 11h6v1H0zM11 11h1v1H11zM13 11h1v1H13zM15 11h1v1H15zM17 11h1v1H17zM20 11h1v1H20zM22 11h1v1H22zM31 11h1v1H31zM34 11h1v1H34zM37 11h1v1H37zM39 11h1v1H39zM0 12h2v1H0zM4 12h3v1H4zM8 12h2v1H8zM11 12h2v1H11zM14 12h1v1H14zM16 12h1v1H16zM19 12h2v1H19zM22 12h1v1H22zM27 12h2v1H27zM37 12h1v1H37zM39 12h2v1H39zM0 13h1v1H0zM2 13h1v1H2zM5 13h1v1H5zM7 13h1v1H7zM9 13h2v1H9zM12 13h2v1H12zM15 13h1v1H15zM17 13h1v1H17zM20 13h1v1H20zM22 13h3v1H22zM26 13h1v1H26zM28 13h1v1H28zM35 13h1v1H35zM37 13h4v1H37zM0 14h1v1H0zM5 14h2v1H5zM8 14h2v1H8zM11 14h1v1H11zM15 14h3v1H15zM20 14h3v1H20zM26 14h1v1H26zM28 14h4v1H28zM33 14h2v1H33zM36 14h1v1H36zM39 14h2v1H39zM0 15h2v1H0zM4 15h2v1H4zM9 15h1v1H9zM11 15h2v1H11zM15 15h1v1H15zM18 15h2v1H18zM21 15h2v1H21zM26 15h4v1H26zM33 15h1v1H33zM37 15h1v1H37zM3 16h4v1H3zM8 16h2v1H8zM11 16h1v1H11zM14 16h1v1H14zM17 16h1v1H17zM19 16h1v1H19zM22 16h1v1H22zM24 16h1v1H24zM26 16h1v1H26zM29 16h1v1H29zM31 16h1v1H31zM34 16h2v1H34zM39 16h2v1H39zM0 17h1v1H0zM2 17h4v1H2zM8 17h2v1H8zM11 17h5v1H11zM17 17h1v1H17zM21 17h2v1H21zM24 17h2v1H24zM33 17h3v1H33zM37 17h2v1H37zM40 17h1v1H40zM0 18h2v1H0zM3 18h1v1H3zM6 18h1v1H6zM9 18h2v1H9zM14 18h1v1H14zM16 18h1v1H16zM20 18h3v1H20zM24 18h1v1H24zM26 18h1v1H26zM28 18h4v1H28zM33 18h4v1H33zM40 18h1v1H40zM2 19h3v1H2zM7 19h2v1H7zM10 19h1v1H10zM13 19h1v1H13zM15 19h2v1H15zM19 19h2v1H19zM22 19h5v1H22zM28 19h1v1H28zM30 19h1v1H30zM32 19h1v1H32zM37 19h1v1H37zM40 19h1v1H40zM2 20h5v1H2zM8 20h2v1H8zM11 20h5v1H11zM17 20h1v1H17zM25 20h2v1H25zM28 20h3v1H28zM34 20h1v1H34zM36 20h2v1H36zM40 20h1v1H40zM0 21h6v1H0zM7 21h4v1H7zM12 21h2v1H12zM15 21h1v1H15zM17 21h1v1H17zM21 21h1v1H21zM23 21h1v1H23zM25 21h1v1H25zM27 21h6v1H27zM34 21h1v1H34zM40 21h1v1H40zM0 22h1v1H0zM2 22h6v1H2zM11 22h1v1H11zM13 22h1v1H13zM18 22h2v1H18zM21 22h4v1H21zM26 22h3v1H26zM31 22h1v1H31zM33 22h1v1H33zM36 22h3v1H36zM40 22h1v1H40zM0 23h2v1H0zM5 23h1v1H5zM9 23h1v1H9zM12 23h6v1H12zM19 23h1v1H19zM22 23h2v1H22zM26 23h1v1H26zM28 23h1v1H28zM30 23h4v1H30zM39 23h1v1H39zM0 24h3v1H0zM5 24h2v1H5zM8 24h1v1H8zM11 24h1v1H11zM16 24h3v1H16zM20 24h1v1H20zM22 24h1v1H22zM24 24h5v1H24zM34 24h1v1H34zM37 24h2v1H37zM40 24h1v1H40zM0 25h4v1H0zM5 25h1v1H5zM7 25h2v1H7zM11 25h2v1H11zM14 25h1v1H14zM16 25h2v1H16zM19 25h1v1H19zM21 25h4v1H21zM26 25h3v1H26zM30 25h2v1H30zM34 25h2v1H34zM37 25h3v1H37zM0 26h1v1H0zM4 26h7v1H4zM12 26h2v1H12zM15 26h3v1H15zM19 26h1v1H19zM23 26h1v1H23zM27 26h5v1H27zM33 26h8v1H33zM3 27h2v1H3zM7 27h1v1H7zM10 27h4v1H10zM16 27h1v1H16zM21 27h2v1H21zM24 27h3v1H24zM28 27h1v1H28zM30 27h2v1H30zM33 27h1v1H33zM37 27h1v1H37zM0 28h3v1H0zM4 28h1v1H4zM6 28h2v1H6zM9 28h1v1H9zM11 28h1v1H11zM13 28h2v1H13zM17 28h3v1H17zM23 28h2v1H23zM31 28h5v1H31zM37 28h1v1H37zM39 28h2v1H39zM2 29h2v1H2zM8 29h1v1H8zM11 29h1v1H11zM13 29h2v1H13zM16 29h1v1H16zM20 29h1v1H20zM24 29h3v1H24zM29 29h2v1H29zM32 29h2v1H32zM35 29h1v1H35zM39 29h2v1H39zM0 30h2v1H0zM4 30h1v1H4zM6 30h2v1H6zM9 30h2v1H9zM13 30h2v1H13zM16 30h2v1H16zM19 30h2v1H19zM22 30h1v1H22zM26 30h2v1H26zM30 30h1v1H30zM32 30h2v1H32zM36 30h2v1H36zM40 30h1v1H40zM3 31h3v1H3zM10 31h1v1H10zM16 31h3v1H16zM20 31h3v1H20zM24 31h3v1H24zM31 31h3v1H31zM35 31h3v1H35zM0 32h2v1H0zM3 32h5v1H3zM10 32h1v1H10zM12 32h4v1H12zM21 32h1v1H21zM23 32h2v1H23zM26 32h5v1H26zM32 32h6v1H32zM39 32h2v1H39zM8 33h2v1H8zM13 33h1v1H13zM15 33h6v1H15zM25 33h1v1H25zM27 33h1v1H27zM29 33h4v1H29zM36 33h1v1H36zM40 33h1v1H40zM0 34h7v1H0zM8 34h1v1H8zM11 34h2v1H11zM14 34h1v1H14zM17 34h3v1H17zM24 34h1v1H24zM26 34h2v1H26zM32 34h1v1H32zM34 34h1v1H34zM36 34h1v1H36zM38 34h1v1H38zM40 34h1v1H40zM0 35h1v1H0zM6 35h1v1H6zM8 35h5v1H8zM14 35h3v1H14zM18 35h1v1H18zM20 35h2v1H20zM24 35h3v1H24zM29 35h1v1H29zM32 35h1v1H32zM36 35h2v1H36zM0 36h1v1H0zM2 36h3v1H2zM6 36h1v1H6zM10 36h1v1H10zM13 36h1v1H13zM15 36h1v1H15zM17 36h3v1H17zM21 36h1v1H21zM25 36h1v1H25zM29 36h1v1H29zM31 36h6v1H31zM40 36h1v1H40zM0 37h1v1H0zM2 37h3v1H2zM6 37h1v1H6zM9 37h5v1H9zM15 37h2v1H15zM19 37h1v1H19zM21 37h3v1H21zM26 37h3v1H26zM33 37h1v1H33zM35 37h4v1H35zM40 37h1v1H40zM0 38h1v1H0zM2 38h3v1H2zM6 38h1v1H6zM8 38h3v1H8zM13 38h11v1H13zM25 38h6v1H25zM32 38h1v1H32zM36 38h2v1H36zM39 38h2v1H39zM0 39h1v1H0zM6 39h1v1H6zM10 39h1v1H10zM12 39h2v1H12zM15 39h1v1H15zM18 39h1v1H18zM21 39h3v1H21zM25 39h1v1H25zM27 39h1v1H27zM32 39h1v1H32zM34 39h2v1H34zM37 39h2v1H37zM0 40h7v1H0zM9 40h2v1H9zM12 40h2v1H12zM18 40h2v1H18zM21 40h1v1H21zM24 40h1v1H24zM26 40h3v1H26zM31 40h2v1H31zM34 40h2v1H34zM37 40h2v1H37zM40 40h1v1H40z" shapeRendering="crispEdges" /></svg>
                      <img className="qr-logo" src="/brand/alipay-icon.png" alt="" />
                    </div>
                    <div className="scan-cap"><img src="/brand/alipay-icon.png" alt="" />{t.alipayScan}</div>
                  </div>
                  <div className="scan-tile">
                    <div className="scan-qr">
                      <img className="wx-code" src="/scan/wechat-miniprogram.jpg" alt={t.wechatQrLabel} />
                    </div>
                    <div className="scan-cap"><img src="/brand/wechat-icon.png" alt="" />{t.wechatScan}</div>
                  </div>
                </div>
              </div>

              <div className="studio-body">
                {/* Column 1: Markdown Source */}
                <div className="col col-source">
                  <div className="col-head">
                    <span className="col-label">Markdown</span>
                  </div>
                  <div className="editor">
                    <pre id="src-hl" aria-hidden="true"></pre>
                    <textarea id="src" spellCheck={false} aria-label={t.sourceLabel}></textarea>
                  </div>
                </div>

                {/* Column 2: Real MiniNode[] Output */}
                <div className="col col-ast">
                  <div className="col-head">
                    <span className="col-label mono">
                      MiniNode[]
                      <span className="platform-chip" id="ast-platform">wechat</span>
                    </span>
                  </div>
                  <div className="ast-body" id="ast-body" aria-label={t.treeLabel}></div>
                </div>

                {/* Column 3: iPhone 15 Running Mini Program */}
                <div className="col col-phone">
                  <div className="phone" id="phone">
                    <div className="phone-screen" id="phone-screen">
                      <span className="island" aria-hidden="true"></span>

                      <div className="ios-status" aria-hidden="true">
                        <span>9:41</span>
                        <span className="ios-status-right">
                          <svg viewBox="0 0 18 12" fill="currentColor">
                            <rect x="0" y="7.8" width="3" height="4.2" rx="0.9" />
                            <rect x="4.8" y="5.4" width="3" height="6.6" rx="0.9" />
                            <rect x="9.6" y="2.8" width="3" height="9.2" rx="0.9" />
                            <rect x="14.4" y="0" width="3" height="12" rx="0.9" />
                          </svg>
                          <svg viewBox="0 0 16 12" fill="currentColor">
                            <path d="M8 2.6c2.2 0 4.2.85 5.7 2.25l1.15-1.15A9.6 9.6 0 0 0 8 1a9.6 9.6 0 0 0-6.85 2.7l1.15 1.15A8.1 8.1 0 0 1 8 2.6zm0 3.3c1.3 0 2.5.5 3.4 1.35l1.15-1.15A6.4 6.4 0 0 0 8 4.3a6.4 6.4 0 0 0-4.55 1.8l1.15 1.15C5.5 6.4 6.7 5.9 8 5.9zm0 3.35c.55 0 1 .22 1.3.55L8 11.1 6.7 9.8c.3-.33.75-.55 1.3-.55z" />
                          </svg>
                          <svg viewBox="0 0 27 12" fill="none">
                            <rect x="0.6" y="0.6" width="22.2" height="10.8" rx="3" stroke="currentColor" strokeOpacity="0.38" strokeWidth="1.1" />
                            <rect x="2.2" y="2.2" width="19" height="7.6" rx="1.6" fill="currentColor" />
                            <path d="M24.4 4.1v3.8c.85-.32 1.4-1.04 1.4-1.9s-.55-1.58-1.4-1.9z" fill="currentColor" fillOpacity="0.45" />
                          </svg>
                        </span>
                      </div>

                      <div className="mp-nav" aria-hidden="true">
                        <svg className="mp-back" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M15 18l-6-6 6-6" />
                        </svg>

                        <span className="mp-title-wx">{t.mpTitle}</span>
                        <span className="mp-title-ali">
                          <img src="/brand/alipay-icon.png" alt="" width="17" height="17" />
                          <span>{t.mpTitle}</span>
                        </span>

                        <span className="mp-capsule">
                          <span className="mp-capsule-btn">
                            <svg className="cap-wx-dots" viewBox="0 0 24 24" fill="currentColor">
                              <circle cx="5.2" cy="12" r="1.6" />
                              <circle cx="12" cy="12" r="2.2" />
                              <circle cx="18.8" cy="12" r="1.6" />
                            </svg>
                            <svg className="cap-alipay-dots" viewBox="0 0 24 24" fill="currentColor">
                              <circle cx="5.5" cy="12" r="1.65" />
                              <circle cx="12" cy="12" r="1.65" />
                              <circle cx="18.5" cy="12" r="1.65" />
                            </svg>
                          </span>
                          <span className="mp-capsule-div"></span>
                          <span className="mp-capsule-btn">
                            <svg className="cap-wx-target" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                              <circle cx="12" cy="12" r="7.2" />
                              <circle cx="12" cy="12" r="2.7" fill="currentColor" stroke="none" />
                            </svg>
                            <svg className="cap-alipay-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                              <path d="M7.5 7.5l9 9M16.5 7.5l-9 9" />
                            </svg>
                          </span>
                        </span>
                      </div>

                      <div className="mp-chat" id="mp-chat">
                        <div className="mp-user-bubble">{t.question}</div>
                        <div className="mp-md" id="mp-md" aria-live="polite"></div>
                      </div>

                      <div className="mp-composer" aria-hidden="true">
                        <span className="mp-composer-input">{t.composer}</span>
                        <span className="mp-composer-send">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 19V5" />
                            <path d="m6 11 6-6 6 6" />
                          </svg>
                        </span>
                      </div>

                      <span className="ios-home" aria-hidden="true"></span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="facts" aria-label={t.factsLabel}>
            {t.facts.map((fact, i) => (
              <div className="fact" key={fact.title} style={{ '--c': FACT_COLORS[i] } as React.CSSProperties}>
                <span className="fact-ico">{FACT_ICONS[i]}</span>
                <strong className="fact-val">{fact.title}</strong>
                <span className="fact-label">{fact.desc}</span>
              </div>
            ))}
          </section>
        </div>

      </div>
    </div>
  );
}
