import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StreamingProcessor } from '../streaming/index.js';
import { tokensToWechat } from '../platforms/wechat/tokensToWechat.js';
import type { MiniNode } from '../types.js';

interface Collector {
  patches: MiniNode[][];
  updates: string[];
  completed: boolean;
}

interface MakeOpts {
  semanticEnabled?: boolean;
  delimiters?: RegExp;
  maxChunkSize?: number;
  chunkDelay?: number | number[];
  charDelay?: number | number[];
  /** Transformer context (folded into a tokensToWechat closure for tests). */
  gfm?: boolean;
  breaks?: boolean;
  escapeText?: boolean;
  animation?: boolean;
}

function make(opts: MakeOpts = {}): { proc: StreamingProcessor; collector: Collector } {
  const collector: Collector = { patches: [], updates: [], completed: false };
  const transform = (md: string): MiniNode[] =>
    tokensToWechat(md, {
      options: { gfm: opts.gfm, breaks: opts.breaks },
      escapeText: opts.escapeText,
      animation: opts.animation,
    });
  const proc = new StreamingProcessor({
    transform,
    onUpdate: (md) => collector.updates.push(md),
    onPatch: (nodes) => collector.patches.push(nodes),
    onComplete: () => {
      collector.completed = true;
    },
    semanticEnabled: opts.semanticEnabled,
    delimiters: opts.delimiters,
    maxChunkSize: opts.maxChunkSize,
    chunkDelay: opts.chunkDelay,
    charDelay: opts.charDelay,
  });
  return { proc, collector };
}

describe('StreamingProcessor — getters', () => {
  it('getRenderedText reflects the text already emitted', () => {
    const { proc, collector } = make({ chunkDelay: 0, charDelay: 0 });
    proc.handleContentUpdate('hello world');
    proc.runRenderLoop(false);
    expect(proc.getRenderedText()).toBe('hello world');
    expect(collector.completed).toBe(true);
  });

  it('hasPendingChunks reports remaining work', () => {
    const { proc } = make({ chunkDelay: 5, charDelay: 0 });
    proc.handleContentUpdate('abc. def. ghi.');
    proc.runRenderLoop(true);
    // Typewriter mode → pending chunks should exist before timers fire
    expect(proc.hasPendingChunks()).toBe(true);
    proc.reset();
    expect(proc.hasPendingChunks()).toBe(false);
  });
});

describe('StreamingProcessor — reset / non-prefix updates', () => {
  it('reset clears state and timers', () => {
    const { proc } = make({ chunkDelay: 10, charDelay: 0 });
    proc.handleContentUpdate('abc. def.');
    proc.runRenderLoop(true);
    proc.reset();
    expect(proc.getRenderedText()).toBe('');
    expect(proc.hasPendingChunks()).toBe(false);
  });

  it('non-prefix content resets and uses new content as buffer', () => {
    const { proc, collector } = make({ chunkDelay: 0, charDelay: 0 });
    proc.handleContentUpdate('# Initial');
    proc.runRenderLoop(true);
    proc.handleContentUpdate('## Different start');
    proc.runRenderLoop(false);
    const last = collector.patches[collector.patches.length - 1];
    expect(last[0].name).toBe('h2');
  });
});

describe('StreamingProcessor — typewriter mode (fake timers)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('chunkDelay > 0 advances by semantic chunks and completes after flush', () => {
    const { proc, collector } = make({ chunkDelay: 10, charDelay: 0 });
    proc.handleContentUpdate('一句一。二句二。');
    proc.runRenderLoop(false);
    // First chunk fires immediately (initial timeout = 0)
    vi.runAllTimers();
    expect(collector.completed).toBe(true);
    // Multiple patches emitted, one per chunk
    expect(collector.patches.length).toBeGreaterThanOrEqual(2);
    expect(proc.getRenderedText()).toBe('一句一。二句二。');
  });

  it('charDelay > 0 yields per-character flushes', () => {
    const { proc, collector } = make({ chunkDelay: 5, charDelay: 5 });
    proc.handleContentUpdate('abcde');
    proc.runRenderLoop(false);
    vi.runAllTimers();
    // 5 chars + final scheduling
    expect(collector.completed).toBe(true);
    // At least one patch per character
    expect(collector.patches.length).toBeGreaterThanOrEqual(5);
    expect(proc.getRenderedText()).toBe('abcde');
  });

  it('typewriter loop does not complete while hasNextChunk=true; completes after a final hasNext=false push', () => {
    const { proc, collector } = make({ chunkDelay: 10, charDelay: 0 });
    proc.handleContentUpdate('hello. world.');
    proc.runRenderLoop(true);
    // Advance bounded — typewriter polls while hasNextChunk=true
    vi.advanceTimersByTime(1000);
    expect(collector.completed).toBe(false);
    proc.reset(); // stop the polling timer chain

    // Provide content, then finish
    const next = make({ chunkDelay: 10, charDelay: 0 });
    next.proc.handleContentUpdate('hello. world. final.');
    next.proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(next.collector.completed).toBe(true);
  });

  it('waits for upstream input without polling when a semantic tail has no delimiter', () => {
    const { proc, collector } = make({ chunkDelay: 20, charDelay: 10 });
    proc.handleContentUpdate('unfinished tail');
    proc.runRenderLoop(true);

    vi.runOnlyPendingTimers();

    expect(proc.getRenderedText()).toBe('');
    expect(collector.patches).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('splitIntoChunks (semanticEnabled=false) splits by maxChunkSize while hasNextChunk=true', () => {
    const { proc, collector } = make({
      chunkDelay: 5,
      charDelay: 0,
      semanticEnabled: false,
      maxChunkSize: 4,
    });
    proc.handleContentUpdate('abcdefghij');
    proc.runRenderLoop(true);
    vi.advanceTimersByTime(1000);
    // hasNextChunk=true → tail under maxChunkSize remains buffered, rendered is multiple of 4
    expect(proc.getRenderedText().length % 4).toBe(0);
    expect(proc.getRenderedText().length).toBeGreaterThan(0);
    expect(collector.patches.length).toBeGreaterThan(0);
    proc.reset();

    // Fresh processor, finish path
    const last = make({ chunkDelay: 5, charDelay: 0, semanticEnabled: false, maxChunkSize: 4 });
    last.proc.handleContentUpdate('abcdefghij');
    last.proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(last.proc.getRenderedText()).toBe('abcdefghij');
    expect(last.collector.completed).toBe(true);
  });

  it('splitIntoChunks (semanticEnabled=true): no delimiter + over maxChunkSize + hasNext=true → slice by maxChunkSize', () => {
    const long = 'a'.repeat(100); // no delimiters
    const { proc, collector } = make({
      chunkDelay: 5,
      charDelay: 0,
      semanticEnabled: true,
      maxChunkSize: 10,
    });
    proc.handleContentUpdate(long);
    proc.runRenderLoop(true);
    vi.advanceTimersByTime(1000);
    // hasNextChunk=true with no delimiters → forced chunks of 10
    expect(proc.getRenderedText().length % 10).toBe(0);
    expect(proc.getRenderedText().length).toBeGreaterThan(0);
    expect(collector.completed).toBe(false);
    proc.reset();
  });

  it('typewriter loop processes buffer left after splitIntoChunks (re-split branch)', () => {
    // Set up a state where, mid-typewriter, a new push appends more content.
    const { proc, collector } = make({ chunkDelay: 10, charDelay: 0 });
    proc.handleContentUpdate('one. two. three. four. five.');
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(proc.getRenderedText()).toBe('one. two. three. four. five.');
    expect(collector.completed).toBe(true);
  });

  it('typewriter loop preserves pending chunks when new content arrives mid-render', () => {
    const { proc } = make({ chunkDelay: 10, charDelay: 0, delimiters: /\./ });

    proc.handleContentUpdate('one. two.');
    proc.runRenderLoop(true);
    vi.advanceTimersByTime(0);
    expect(proc.getRenderedText()).toBe('one.');

    proc.handleContentUpdate('one. two. three.');
    proc.runRenderLoop(false);
    vi.runAllTimers();

    expect(proc.getRenderedText()).toBe('one. two. three.');
  });

  it('typewriter mode also triggers advanceCommit (double-blank between blocks)', () => {
    const md = '# A\n\n\nParagraph here. Another sentence.';
    const { proc, collector } = make({ chunkDelay: 5, charDelay: 0 });
    proc.handleContentUpdate(md);
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.completed).toBe(true);
    const last = collector.patches[collector.patches.length - 1];
    // h1 from committed segment and paragraph from tail
    expect(last[0].name).toBe('h1');
  });

  it('does not drop the first character after committing a chunk that ends with blank lines', () => {
    const { proc, collector } = make({ chunkDelay: 5, charDelay: 0 });
    proc.handleContentUpdate('Alpha.\n\n## Heading\n\n```ts\nconst x = 1;\n```\n');
    proc.runRenderLoop(false);
    vi.runAllTimers();

    const last = collector.patches[collector.patches.length - 1];
    expect(textContent(last)).toContain('Heading');
    expect(textContent(last)).toContain('const x = 1;');
    expect(last.some((n) => n.name === 'h2')).toBe(true);
    expect(last.some((n) => n.name === 'pre')).toBe(true);
  });
});

describe('StreamingProcessor — advanceCommit + fence handling (sync mode)', () => {
  it('does not commit while inside an open fenced code block', () => {
    const md = '```js\nconst x = 1;\n\n\n```\nafter\n';
    const { proc, collector } = make({ chunkDelay: 0, charDelay: 0 });
    proc.handleContentUpdate(md);
    proc.runRenderLoop(false);
    // Final pass renders full document including the closed code block
    const last = collector.patches[collector.patches.length - 1];
    expect(last.some((n) => n.name === 'pre')).toBe(true);
    expect(collector.completed).toBe(true);
  });

  it('commits stable prefix before tail when double blank line outside fence is seen', () => {
    const { proc, collector } = make({ chunkDelay: 0, charDelay: 0 });
    proc.handleContentUpdate('# Stable\n\n\nTail');
    proc.runRenderLoop(true);
    const snapshot = JSON.stringify(collector.patches[collector.patches.length - 1][0]);
    proc.handleContentUpdate('# Stable\n\n\nTail more text');
    proc.runRenderLoop(true);
    const after = JSON.stringify(collector.patches[collector.patches.length - 1][0]);
    expect(after).toBe(snapshot);
  });

  it('tilde fence (~~~) is matched on close', () => {
    const md = '~~~py\nval = 1\n~~~\n';
    const { proc, collector } = make({ chunkDelay: 0, charDelay: 0 });
    proc.handleContentUpdate(md);
    proc.runRenderLoop(false);
    expect(collector.completed).toBe(true);
    expect(collector.patches[collector.patches.length - 1].some((n) => n.name === 'pre')).toBe(true);
  });

  it('does not close a 4-backtick fence on an inner 3-backtick fence or commit inside it', () => {
    const md = '````markdown\n```js\nconst a = 1;\n\n\nconst b = 2;\n```\n````\n';
    const { proc, collector } = make({ chunkDelay: 0, charDelay: 0 });
    proc.handleContentUpdate(md);
    proc.runRenderLoop(false);
    const last = collector.patches[collector.patches.length - 1];
    expect(last).toHaveLength(1);
    expect(last[0].name).toBe('pre');
    expect(last[0].attrs?.lang).toBe('markdown');
    expect(textContent(last)).toContain('const a = 1;');
    expect(textContent(last)).toContain('const b = 2;');
  });

  it('does not treat a fence line with trailing info text as a closing fence', () => {
    const md = '```text\n```js\nline 1\n\n\nline 2\n```\n';
    const { proc, collector } = make({ chunkDelay: 0, charDelay: 0 });
    proc.handleContentUpdate(md);
    proc.runRenderLoop(false);
    const last = collector.patches[collector.patches.length - 1];
    expect(last).toHaveLength(1);
    expect(last[0].name).toBe('pre');
    expect(textContent(last)).toContain('line 1');
    expect(textContent(last)).toContain('line 2');
  });

  it('keeps a fenced code block with CRLF line endings as one block', () => {
    const md = '```js\r\nconst a = 1;\r\n\r\n\r\nconst b = 2;\r\n```\r\n';
    const { proc, collector } = make({ chunkDelay: 0, charDelay: 0 });
    proc.handleContentUpdate(md);
    proc.runRenderLoop(false);
    const last = collector.patches[collector.patches.length - 1];
    expect(last).toHaveLength(1);
    expect(last[0].name).toBe('pre');
    expect(textContent(last)).toContain('const a = 1;');
    expect(textContent(last)).toContain('const b = 2;');
  });

  it('keeps a longer CRLF fence open on an inner shorter fence and closes it on a matching one', () => {
    const md = '````text\r\n```js\r\nA\r\n\r\n\r\nB\r\n```\r\n````\r\n';
    const { proc, collector } = make({ chunkDelay: 0, charDelay: 0 });
    proc.handleContentUpdate(md);
    proc.runRenderLoop(false);
    const last = collector.patches[collector.patches.length - 1];
    expect(last).toHaveLength(1);
    expect(last[0].name).toBe('pre');
    expect(textContent(last)).toContain('A');
    expect(textContent(last)).toContain('B');
  });

  it('does not treat a triple-backtick inline code span as an opening code fence', () => {
    const md = '```inline```\n\n\nTail';
    const { proc, collector } = make({ chunkDelay: 0, charDelay: 0 });
    proc.handleContentUpdate(md);
    proc.runRenderLoop(true);
    const firstNode = collector.patches[collector.patches.length - 1][0];
    proc.handleContentUpdate(`${md} updated`);
    proc.runRenderLoop(true);
    const last = collector.patches[collector.patches.length - 1];
    expect(last[0]).toBe(firstNode);
    expect(last[0].name).toBe('p');
  });
});

describe('StreamingProcessor — config propagation', () => {
  it('passes options to internal parse calls (breaks=true → <br>)', () => {
    const { proc, collector } = make({
      chunkDelay: 0,
      charDelay: 0,
      breaks: true,
    });
    proc.handleContentUpdate('line one\nline two');
    proc.runRenderLoop(false);
    const last = collector.patches[collector.patches.length - 1];
    const flat: MiniNode[] = [];
    const q = [...last];
    while (q.length) {
      const n = q.shift()!;
      flat.push(n);
      if (n.children) q.push(...n.children);
    }
    expect(flat.some((n) => n.name === 'br')).toBe(true);
  });

  it('escapeText=false propagates through to inline text (component mode)', () => {
    const { proc, collector } = make({
      chunkDelay: 0,
      charDelay: 0,
      escapeText: false,
    });
    proc.handleContentUpdate('a < b & "c"');
    proc.runRenderLoop(false);
    const last = collector.patches[collector.patches.length - 1];
    const flat: MiniNode[] = [];
    const q = [...last];
    while (q.length) {
      const n = q.shift()!;
      flat.push(n);
      if (n.children) q.push(...n.children);
    }
    const text = flat.find((n) => n.name === 'text');
    const val = String(text?.attrs?.value ?? '');
    expect(val).toContain('<');
    expect(val).toContain('&');
    expect(val).not.toContain('&lt;');
  });

  it('animation=true on streaming output passes through to nodes', () => {
    const { proc, collector } = make({
      chunkDelay: 0,
      charDelay: 0,
      animation: true,
    });
    proc.handleContentUpdate('# Hi');
    proc.runRenderLoop(false);
    const last = collector.patches[collector.patches.length - 1];
    expect(last[0].animate).toBe(true);
  });
});

describe('StreamingProcessor — variable-speed (array) timing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('accepts array charDelay/chunkDelay and renders the full text', () => {
    const { proc, collector } = make({
      chunkDelay: [30, 20, 0],
      charDelay: [20, 10, 5],
    });
    proc.handleContentUpdate('一句一。二句二。三句三。');
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.completed).toBe(true);
    expect(proc.getRenderedText()).toBe('一句一。二句二。三句三。');
    // Per-character flushes → many patches
    expect(collector.patches.length).toBeGreaterThanOrEqual(5);
  });

  it('array delay of all-zeros behaves like immediate (synchronous) flush', () => {
    const { proc, collector } = make({ chunkDelay: [0, 0], charDelay: [0, 0] });
    proc.handleContentUpdate('hello world');
    proc.runRenderLoop(false);
    // No timers needed — immediate path
    expect(proc.getRenderedText()).toBe('hello world');
    expect(collector.completed).toBe(true);
  });

  it('never splits an emoji surrogate pair across char-step updates', () => {
    const text = 'ab😀cd🎉ef';
    const { proc, collector } = make({ chunkDelay: [5], charDelay: [5] });
    proc.handleContentUpdate(text);
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(proc.getRenderedText()).toBe(text);
    // Every intermediate update must be free of a lone (unpaired) surrogate
    for (const u of collector.updates) {
      expect(hasLoneSurrogate(u)).toBe(false);
    }
  });

  it.each([true, false])('keeps emoji intact at forced chunk boundaries (semantic=%s)', (semanticEnabled) => {
    const { proc, collector } = make({ chunkDelay: 5, charDelay: 2, semanticEnabled, maxChunkSize: 2 });
    proc.handleContentUpdate('a😀bc');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    proc.handleContentUpdate('a😀bc🎉d');
    proc.runRenderLoop(false);
    vi.runAllTimers();

    expect(proc.getRenderedText()).toBe('a😀bc🎉d');
    expect(collector.updates.some(hasLoneSurrogate)).toBe(false);
    expect(collector.completed).toBe(true);
  });

  it('does not cut through a multi-code-point grapheme when emitting whole chunks', () => {
    const { proc, collector } = make({ chunkDelay: 5, semanticEnabled: false, maxChunkSize: 1 });
    proc.handleContentUpdate('e\u0301👩‍💻z');
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['e\u0301', 'e\u0301👩‍💻', 'e\u0301👩‍💻z']);
  });

  it('keeps a full emoji delimiter on the preceding chunk', () => {
    const { proc, collector } = make({ chunkDelay: 5, delimiters: /😀/gu });
    proc.handleContentUpdate('a😀b😀c');
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['a😀', 'a😀b😀', 'a😀b😀c']);
  });

  it.each([
    [/(?=\.)/, 'abc.xyz', 'abc.'],
    [/./, '😀z', '😀'],
    [/ab/, 'ab\u0301c', 'ab\u0301'],
    [/😀/u, 'a😀\u0301b', 'a😀\u0301'],
  ] as const)('finishes the grapheme at a %s delimiter', (delimiters, text, first) => {
    const { proc, collector } = make({ chunkDelay: 5, delimiters });
    proc.handleContentUpdate(text);
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates[0]).toBe(first);
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(proc.getRenderedText()).toBe(text);
  });

  it('rechecks anchored custom delimiters at the start of a new suffix', () => {
    const { proc, collector } = make({ chunkDelay: 5, maxChunkSize: 2, delimiters: /^bbb/ });
    proc.handleContentUpdate('aabbbq');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['aa', 'aabbb']);
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(proc.getRenderedText()).toBe('aabbbq');
  });

  it.each(['第一句。', '一行\n', 'tail\r\n'])('flushes a complete separator before the next push: %j', (text) => {
    const { proc, collector } = make({ chunkDelay: 5 });
    proc.handleContentUpdate(text);
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual([text]);
    expect(collector.completed).toBe(false);
    expect(proc.hasPendingChunks()).toBe(false);
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.completed).toBe(true);
  });

  it.each([
    ['👍', '🏽'],
    ['👩', '\u200d💻'],
    ['❤', '\ufe0f'],
    ['👍\ud83c', '\udffd'],
  ])('holds a possible continuation of %s across pushes', (base, suffix) => {
    const { proc, collector } = make({ charDelay: 1, maxChunkSize: 1 });
    proc.handleContentUpdate('a' + base);
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['a']);
    proc.handleContentUpdate('a' + base + suffix + '。');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['a', 'a' + base + suffix, 'a' + base + suffix + '。']);
  });

  it.each([0, 1])('caps a held custom end match with charDelay=%i', (charDelay) => {
    for (const [delimiters, last] of [[/[.!?]|$/, 'z'], [/!/, '!']] as const) {
      const { proc, collector } = make({ chunkDelay: 1, charDelay, maxChunkSize: 4, delimiters });
      const prefix = 'abc👩‍💻efgh';
      proc.handleContentUpdate(prefix + last);
      proc.runRenderLoop(true);
      vi.runAllTimers();
      expect(proc.getRenderedText()).toBe(prefix);
      if (!charDelay) expect(collector.updates).toEqual(['abc👩‍💻', prefix]);
      proc.handleContentUpdate(prefix + last + '\u0301');
      proc.runRenderLoop(false);
      vi.runAllTimers();
      expect(proc.getRenderedText()).toBe(prefix + last + '\u0301');
      expect(collector.completed).toBe(true);
    }
  });

  it.each(['onUpdate', 'fixup', 'transform', 'onPatch'] as const)(
    'does not signal completion if the last %s throws',
    (hook) => {
      const onComplete = vi.fn();
      const fail = vi.fn().mockImplementationOnce(() => { throw new Error('last flush'); });
      const proc = new StreamingProcessor<string>({
        chunkDelay: 1, transform: (s) => [s], onUpdate: vi.fn(), onPatch: vi.fn(), onComplete,
        [hook]: fail,
      });
      proc.handleContentUpdate('last');
      proc.runRenderLoop(false);
      expect(() => vi.runAllTimers()).toThrow('last flush');
      vi.runAllTimers();
      expect(onComplete).not.toHaveBeenCalled();
    },
  );

  it('keeps combining marks attached at the size limit in whole chunks', () => {
    const { proc, collector } = make({ chunkDelay: 1, maxChunkSize: 2, semanticEnabled: false });
    proc.handleContentUpdate('中a\u0301字汉\ufe0f文');
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['中a\u0301', '中a\u0301字汉\ufe0f', '中a\u0301字汉\ufe0f文']);
  });

  it('does not segment a long final whole chunk without a cut', () => {
    const { Segmenter } = Intl as typeof Intl & { Segmenter: { prototype: { segment(text: string): unknown } } };
    const segment = vi.spyOn(Segmenter.prototype, 'segment');
    try {
      const { proc } = make({ chunkDelay: 1, charDelay: 0 });
      const text = 'a'.repeat(10000);
      proc.handleContentUpdate(text);
      proc.runRenderLoop(false);
      expect(segment).not.toHaveBeenCalled();
      proc.reset();
    } finally {
      segment.mockRestore();
    }
  });

  it('does not segment a queued backlog again on every push or character tick', () => {
    const { Segmenter } = Intl as typeof Intl & { Segmenter: { prototype: { segment(text: string): unknown } } };
    const segment = vi.spyOn(Segmenter.prototype, 'segment');
    try {
      const { proc } = make({ charDelay: 1, maxChunkSize: 16 });
      let text = 'a'.repeat(512);
      for (let i = 0; i < 32; i++) {
        text += 'b';
        proc.handleContentUpdate(text);
        proc.runRenderLoop(true);
        vi.advanceTimersByTime(1);
      }
      proc.runRenderLoop(false);
      vi.runAllTimers();
      expect(proc.getRenderedText()).toBe(text);
      expect(segment.mock.calls.reduce((n, [s]) => n + s.length, 0)).toBeLessThan(text.length * 2);
    } finally {
      segment.mockRestore();
    }
  });

  it.each(['onUpdate', 'onPatch'] as const)('does not resume old playback after %s replaces the stream', (hook) => {
    const updates: string[] = [];
    const patches: string[] = [];
    let replace = true;
    function interrupt() {
      if (!replace) return;
      replace = false;
      proc.reset();
      proc.handleContentUpdate('new。end');
      proc.runRenderLoop(false);
    }
    const proc = new StreamingProcessor<string>({
      chunkDelay: 5,
      transform: (s) => [s],
      onComplete: vi.fn(),
      onUpdate: (s) => {
        updates.push(s);
        if (hook === 'onUpdate') interrupt();
      },
      onPatch: (nodes) => {
        patches.push(nodes.join(''));
        if (hook === 'onPatch') interrupt();
      },
    });
    proc.handleContentUpdate('old。tail');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(updates).toEqual(['old。', 'new。', 'new。end']);
    expect(patches).toEqual(hook === 'onPatch' ? updates : updates.slice(1));
    expect(proc.getRenderedText()).toBe('new。end');
  });

  it('leaves no timers when onPatch resets a character stream', () => {
    const proc = new StreamingProcessor<string>({
      charDelay: 1, transform: (s) => [s], onComplete: vi.fn(), onUpdate: vi.fn(),
      onPatch: () => proc.reset(),
    });
    proc.handleContentUpdate('one。two');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(proc.getRenderedText()).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps an appended final update when the host callback throws', () => {
    const updates: string[] = [];
    const onComplete = vi.fn();
    const proc = new StreamingProcessor<string>({
      chunkDelay: 5,
      transform: (s) => [s],
      onComplete,
      onUpdate: (s) => updates.push(s),
      onPatch: vi.fn().mockImplementationOnce(() => {
        proc.handleContentUpdate('first。last');
        proc.runRenderLoop(false);
        throw new Error('host failure');
      }),
    });
    proc.handleContentUpdate('first。');
    proc.runRenderLoop(true);
    expect(() => vi.runAllTimers()).toThrow('host failure');
    vi.runAllTimers();
    expect(updates).toEqual(['first。', 'first。last']);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('can render a later update after a callback throws', () => {
    const onComplete = vi.fn();
    const proc = new StreamingProcessor<string>({
      chunkDelay: 5, transform: (s) => [s], onComplete, onUpdate: vi.fn(),
      onPatch: vi.fn().mockImplementationOnce(() => { throw new Error('host failure'); }),
    });
    proc.handleContentUpdate('a。b');
    proc.runRenderLoop(true);
    expect(() => vi.runAllTimers()).toThrow('host failure');
    proc.handleContentUpdate('a。bc');
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(proc.getRenderedText()).toBe('a。bc');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('holds custom punctuation delimiters that can still take a combining mark', () => {
    const { proc, collector } = make({ chunkDelay: 5, delimiters: /a。/ });
    proc.handleContentUpdate('a。');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual([]);
    proc.handleContentUpdate('a。\u0301x');
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['a。\u0301', 'a。\u0301x']);
  });

  it('holds an ending delimiter until the next update confirms the grapheme', () => {
    const { proc, collector } = make({ chunkDelay: 5, delimiters: /a👩/ });
    proc.handleContentUpdate('a👩');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual([]);
    proc.handleContentUpdate('a👩‍💻z');
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['a👩‍💻', 'a👩‍💻z']);
  });

  it('preserves multi-character custom delimiters across held-tail maxChunkSize cuts', () => {
    const { proc, collector } = make({ chunkDelay: 5, delimiters: /\.\.\./, maxChunkSize: 4 });
    proc.handleContentUpdate('ab...');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['ab']);

    proc.handleContentUpdate('ab...x');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['ab', 'ab...']);

    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['ab', 'ab...', 'ab...x']);
  });

  it('avoids quadratic regex rescanning when holding a trailing custom delimiter on long inputs', () => {
    const execSpy = vi.spyOn(RegExp.prototype, 'exec');
    try {
      const { proc } = make({ chunkDelay: 5, delimiters: /[.!?]|$/, maxChunkSize: 4 });
      proc.handleContentUpdate('x'.repeat(20000));
      const t0 = performance.now();
      proc.runRenderLoop(true);
      const elapsed = performance.now() - t0;
      expect(elapsed).toBeLessThan(50);
      expect(execSpy.mock.calls.length).toBeLessThan(10);
      proc.reset();
    } finally {
      execSpy.mockRestore();
    }
  });

  it('retries an undelivered patch when the host explicitly submits a final update with unchanged text', () => {
    const patches: string[] = [];
    const onComplete = vi.fn();
    let attempts = 0;
    const proc = new StreamingProcessor<string>({
      chunkDelay: 5,
      transform: (s) => [s],
      onUpdate: vi.fn(),
      onPatch: (nodes) => {
        if (++attempts === 1) throw new Error('transient patch failure');
        patches.push(nodes.join(''));
      },
      onComplete,
    });

    proc.handleContentUpdate('结束。');
    proc.runRenderLoop(true);
    expect(() => vi.runAllTimers()).toThrow('transient patch failure');
    expect(patches).toEqual([]);
    expect(onComplete).not.toHaveBeenCalled();

    proc.handleContentUpdate('结束。');
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(patches).toEqual(['结束。']);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('consumes a pending retry cleanly without polling when an unfinished tail arrives before the retry fires', () => {
    const patches: string[] = [];
    const onComplete = vi.fn();
    let attempts = 0;
    const proc = new StreamingProcessor<string>({
      chunkDelay: 5,
      transform: (s) => [s],
      onUpdate: vi.fn(),
      onPatch: (nodes) => {
        if (++attempts === 1) throw new Error('first patch failed');
        patches.push(nodes.join(''));
      },
      onComplete,
    });

    proc.handleContentUpdate('a。');
    proc.runRenderLoop(true);
    expect(() => vi.runAllTimers()).toThrow('first patch failed');

    proc.handleContentUpdate('a。');
    proc.runRenderLoop(true);
    proc.handleContentUpdate('a。b');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(vi.getTimerCount()).toBe(0);
    expect(patches).toEqual(['a。']);

    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(patches).toEqual(['a。', 'a。b']);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('rescans sticky custom delimiters after forced chunk boundaries', () => {
    const { proc, collector } = make({ chunkDelay: 5, maxChunkSize: 2, delimiters: /!/y });
    proc.handleContentUpdate('aa!bc');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['aa', 'aa!']);
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['aa', 'aa!', 'aa!bc']);
  });

  it('keeps linear performance on large CJK punctuation backlogs and negated character-class delimiters', () => {
    const { proc: cjkProc } = make({ chunkDelay: 1 });
    cjkProc.handleContentUpdate('中。'.repeat(20000));
    const t0 = performance.now();
    cjkProc.runRenderLoop(true);
    expect(performance.now() - t0).toBeLessThan(80);
    cjkProc.reset();

    const execSpy = vi.spyOn(RegExp.prototype, 'exec');
    try {
      const { proc: negProc } = make({ chunkDelay: 1, delimiters: /[^\w\s]|$/, maxChunkSize: 4 });
      negProc.handleContentUpdate('x'.repeat(20000));
      const t1 = performance.now();
      negProc.runRenderLoop(true);
      expect(performance.now() - t1).toBeLessThan(80);
      expect(execSpy.mock.calls.length).toBeLessThan(10);
      negProc.reset();
    } finally {
      execSpy.mockRestore();
    }
  });

  it('preserves word-boundary and lookbehind custom delimiters across held-tail prefix cuts', () => {
    const { proc, collector } = make({ chunkDelay: 5, delimiters: /\b[.!?]/, maxChunkSize: 2 });
    proc.handleContentUpdate('ab.');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['ab']);

    proc.handleContentUpdate('ab.x');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['ab', 'ab.']);

    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['ab', 'ab.', 'ab.x']);
  });

  it('honors a reentrant final runRenderLoop(false) with unchanged text when the current onPatch throws', () => {
    const patches: string[] = [];
    const onComplete = vi.fn();
    let attempts = 0;
    const proc = new StreamingProcessor<string>({
      chunkDelay: 5,
      transform: (s) => [s],
      onUpdate: vi.fn(),
      onPatch: (nodes) => {
        if (++attempts === 1) {
          proc.runRenderLoop(false);
          throw new Error('reentrant patch failure');
        }
        patches.push(nodes.join(''));
      },
      onComplete,
    });

    proc.handleContentUpdate('结束。');
    proc.runRenderLoop(true);
    expect(() => vi.runAllTimers()).toThrow('reentrant patch failure');
    vi.runAllTimers();
    expect(patches).toEqual(['结束。']);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('keeps linear performance on consecutive regional-indicator flag emoji and preserves long ZWJ clusters', () => {
    const { proc: flagProc } = make({ chunkDelay: 1 });
    flagProc.handleContentUpdate('🇨🇳'.repeat(4000));
    const t0 = performance.now();
    flagProc.runRenderLoop(true);
    expect(performance.now() - t0).toBeLessThan(80);
    flagProc.reset();

    const longZwj = `${'👩\u200d'.repeat(22)}💻`;
    const { proc: zwjProc, collector: zwjCol } = make({ chunkDelay: 5, maxChunkSize: 1 });
    zwjProc.handleContentUpdate(longZwj);
    zwjProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(zwjCol.updates).toEqual([]);
    zwjProc.handleContentUpdate(`${longZwj}z`);
    zwjProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(zwjCol.updates).toEqual([longZwj]);
    zwjProc.runRenderLoop(false);
    vi.runAllTimers();
    expect(zwjCol.updates).toEqual([longZwj, `${longZwj}z`]);
  });

  it('preserves held multi-character delimiters even when the delimiter itself exceeds maxChunkSize, and retains mixed ^ and \\b context', () => {
    const { proc, collector } = make({ chunkDelay: 5, delimiters: /\.\.\./, maxChunkSize: 2 });
    proc.handleContentUpdate('ab...');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['ab', 'ab..']);
    proc.handleContentUpdate('ab...x');
    proc.runRenderLoop(true);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['ab', 'ab..', 'ab...']);
    proc.runRenderLoop(false);
    vi.runAllTimers();
    expect(collector.updates).toEqual(['ab', 'ab..', 'ab...', 'ab...x']);

    const { proc: mixedProc, collector: mixedCol } = make({
      chunkDelay: 5,
      delimiters: /^>>>|\b[.!?]/,
      maxChunkSize: 2,
    });
    mixedProc.handleContentUpdate('ab.');
    mixedProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(mixedCol.updates).toEqual(['ab']);
    mixedProc.handleContentUpdate('ab.x');
    mixedProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(mixedCol.updates).toEqual(['ab', 'ab.']);
    mixedProc.runRenderLoop(false);
    vi.runAllTimers();
    expect(mixedCol.updates).toEqual(['ab', 'ab.', 'ab.x']);
  });

  it('keeps initial runRenderLoop fast on large Hiragana backlogs and mixed ^ / $ patterns, revalidates held matches, and isolates reset stream delivery state', () => {
    const { proc: kanaProc } = make({ chunkDelay: 1 });
    kanaProc.handleContentUpdate('こんにちは。'.repeat(10000));
    const t0 = performance.now();
    kanaProc.runRenderLoop(true);
    expect(performance.now() - t0).toBeLessThan(30);
    kanaProc.reset();

    const { proc: mixAnchorProc } = make({
      chunkDelay: 1,
      delimiters: /^>>>|[.!?]|$/,
      maxChunkSize: 4,
    });
    mixAnchorProc.handleContentUpdate('x'.repeat(40000));
    const t1 = performance.now();
    mixAnchorProc.runRenderLoop(true);
    expect(performance.now() - t1).toBeLessThan(30);
    mixAnchorProc.reset();

    // Revalidate end-anchored and greedy held matches after new input arrives
    const { proc: endProc, collector: endCol } = make({ chunkDelay: 5, delimiters: /END$/ });
    endProc.handleContentUpdate('hiEND');
    endProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(endCol.updates).toEqual([]);
    endProc.handleContentUpdate('hiENDmore');
    endProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(endCol.updates).toEqual([]);
    endProc.runRenderLoop(false);
    vi.runAllTimers();
    expect(endCol.updates).toEqual(['hiENDmore']);

    const { proc: greedyProc, collector: greedyCol } = make({ chunkDelay: 5, delimiters: /[!?]+/ });
    greedyProc.handleContentUpdate('hi!');
    greedyProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(greedyCol.updates).toEqual([]);
    greedyProc.handleContentUpdate('hi!!x');
    greedyProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(greedyCol.updates).toEqual(['hi!!']);
    greedyProc.runRenderLoop(false);
    vi.runAllTimers();
    expect(greedyCol.updates).toEqual(['hi!!', 'hi!!x']);

    // Old stream throwing after reset + empty replacement stream must not block replacement onComplete
    const onComplete = vi.fn();
    let replaced = false;
    const resetProc = new StreamingProcessor<string>({
      chunkDelay: 1,
      transform: (s) => [s],
      onUpdate: vi.fn(),
      onPatch: () => {
        if (!replaced) {
          replaced = true;
          resetProc.reset();
          resetProc.handleContentUpdate('');
          resetProc.runRenderLoop(false);
          throw new Error('old stream failure');
        }
      },
      onComplete,
    });
    resetProc.handleContentUpdate('a。');
    resetProc.runRenderLoop(true);
    expect(() => vi.runAllTimers()).toThrow('old stream failure');
    vi.runAllTimers();
    expect(onComplete).toHaveBeenCalledTimes(1);

    // Retry undelivered patch when the next update only appends an incomplete semantic tail
    const retryPatches: string[][] = [];
    let failFirst = true;
    const tailRetryProc = new StreamingProcessor<string>({
      chunkDelay: 5,
      delimiters: /END/,
      transform: (s) => [s],
      onUpdate: vi.fn(),
      onPatch: (nodes) => {
        if (failFirst) {
          failFirst = false;
          tailRetryProc.handleContentUpdate('helloEND partial');
          tailRetryProc.runRenderLoop(true);
          throw new Error('transient patch failure');
        }
        retryPatches.push(nodes);
      },
      onComplete: vi.fn(),
    });
    tailRetryProc.handleContentUpdate('helloEND ');
    tailRetryProc.runRenderLoop(true);
    expect(() => vi.runAllTimers()).toThrow('transient patch failure');
    vi.runAllTimers();
    expect(retryPatches).toEqual([['helloEND']]);

    // Re-entrant non-typewriter update inside onUpdate must not emit duplicate stale patch/complete
    const syncPatches: string[][] = [];
    const syncComplete = vi.fn();
    let reentered = false;
    const syncProc = new StreamingProcessor<string>({
      chunkDelay: 0,
      charDelay: 0,
      transform: (s) => [s],
      onUpdate: () => {
        if (!reentered) {
          reentered = true;
          syncProc.handleContentUpdate('AB');
          syncProc.runRenderLoop(false);
        }
      },
      onPatch: (nodes) => syncPatches.push(nodes),
      onComplete: syncComplete,
    });
    syncProc.handleContentUpdate('A');
    syncProc.runRenderLoop(true);
    expect(syncPatches).toEqual([['AB']]);
    expect(syncComplete).toHaveBeenCalledTimes(1);

    // Bounded lookback on 100k contiguous non-simple characters before delimiter
    const { proc: longHiraganaProc } = make({ chunkDelay: 1 });
    longHiraganaProc.handleContentUpdate(`${'あ'.repeat(100000)}。あ`);
    const t2 = performance.now();
    longHiraganaProc.runRenderLoop(true);
    expect(performance.now() - t2).toBeLessThan(15);
    longHiraganaProc.reset();

    // Held match whose regex start lands mid-flag must not split regional-indicator pairs on refill
    const { proc: riHeldProc, collector: riHeldCol } = make({
      chunkDelay: 1,
      delimiters: /🇳🇺/u,
      maxChunkSize: 1,
    });
    riHeldProc.handleContentUpdate('🇨🇳🇺🇸');
    riHeldProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(riHeldCol.updates).toEqual(['🇨🇳']);
    riHeldProc.runRenderLoop(false);
    vi.runAllTimers();
    expect(riHeldCol.updates).toEqual(['🇨🇳', '🇨🇳🇺🇸']);

    // Anchored alternation order takes priority over longer later branches (with and without \b)
    const { proc: altProc1, collector: altCol1 } = make({ chunkDelay: 1, delimiters: /^>|>>/ });
    altProc1.handleContentUpdate('>>>text');
    altProc1.runRenderLoop(false);
    vi.runAllTimers();
    expect(altCol1.updates).toEqual(['>', '>>', '>>>', '>>>text']);

    const { proc: altProc2, collector: altCol2 } = make({ chunkDelay: 1, delimiters: /^!|!+/ });
    altProc2.handleContentUpdate('!!!text');
    altProc2.runRenderLoop(false);
    vi.runAllTimers();
    expect(altCol2.updates).toEqual(['!', '!!', '!!!', '!!!text']);

    const { proc: altProc3, collector: altCol3 } = make({ chunkDelay: 1, delimiters: /\b!!|^!/ });
    altProc3.handleContentUpdate('a!!b');
    altProc3.runRenderLoop(false);
    vi.runAllTimers();
    expect(altCol3.updates).toEqual(['a!!', 'a!!b']);

    const { proc: altProc4, collector: altCol4 } = make({ chunkDelay: 1, delimiters: /^!|\b!!/ });
    altProc4.handleContentUpdate('a!!b');
    altProc4.runRenderLoop(false);
    vi.runAllTimers();
    expect(altCol4.updates).toEqual(['a!!', 'a!!b']);
    const { proc: altProc5, collector: altCol5 } = make({
      chunkDelay: 1,
      delimiters: /^!|\b!!/,
      maxChunkSize: 1,
    });
    altProc5.handleContentUpdate('a!');
    altProc5.runRenderLoop(true);
    vi.runAllTimers();
    expect(altCol5.updates).toEqual(['a']);
    altProc5.handleContentUpdate('a!!b');
    altProc5.runRenderLoop(true);
    vi.runAllTimers();
    expect(altCol5.updates).toEqual(['a', 'a!', 'a!!']);

    // Sliding window keeps initial runRenderLoop fast even with large maxChunkSize (e.g. 2000)
    const { proc: largeChunkProc } = make({ chunkDelay: 1, maxChunkSize: 2000 });
    largeChunkProc.handleContentUpdate('あ'.repeat(70000));
    const t3 = performance.now();
    largeChunkProc.runRenderLoop(true);
    expect(performance.now() - t3).toBeLessThan(15);
    largeChunkProc.reset();

    // Negative start-anchor assertions (?!^) / (?<!^a) reject matches invalidated by suffix start
    const { proc: negCaretProc, collector: negCaretCol } = make({
      chunkDelay: 1,
      delimiters: /(?!^),/,
    });
    negCaretProc.handleContentUpdate('a,,b');
    negCaretProc.runRenderLoop(false);
    vi.runAllTimers();
    expect(negCaretCol.updates).toEqual(['a,', 'a,,b']);

    const { proc: lbCaretProc, collector: lbCaretCol } = make({
      chunkDelay: 1,
      delimiters: /(?<!^a)b|^x/,
    });
    lbCaretProc.handleContentUpdate('xab');
    lbCaretProc.runRenderLoop(false);
    vi.runAllTimers();
    expect(lbCaretCol.updates).toEqual(['x', 'xab']);

    // Zero-width \b before ^ preserves suffix start anchor semantics
    const { proc: wbCaretProc, collector: wbCaretCol } = make({
      chunkDelay: 1,
      delimiters: /;|\b^X/,
    });
    wbCaretProc.handleContentUpdate(';Xz');
    wbCaretProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(wbCaretCol.updates).toEqual([';', ';X']);

    // Custom CJK sentence delimiters (e.g. docs typewriter demo /[。！？\n]/) flush complete sentences immediately
    const { proc: demoProc, collector: demoCol } = make({
      chunkDelay: 1,
      delimiters: /[。！？\n]/,
    });
    demoProc.handleContentUpdate('# 打字机模式\n\n按标点和换行切块，每块再按字符推进。');
    demoProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(demoProc.getRenderedText()).toBe('# 打字机模式\n\n按标点和换行切块，每块再按字符推进。');
    expect(demoCol.updates[demoCol.updates.length - 1]).toBe(
      '# 打字机模式\n\n按标点和换行切块，每块再按字符推进。',
    );

    // Mixed lookbehind-caret + \b and quantified-caret + \b preserve left context across maxChunkSize cuts
    for (const delimiters of [/\b!|(?<=^x)Y/, /(?:^>|;)+|\b!/]) {
      const { proc: mixProc, collector: mixCol } = make({
        chunkDelay: 1,
        delimiters,
        maxChunkSize: 2,
      });
      mixProc.handleContentUpdate('ab!');
      mixProc.runRenderLoop(true);
      vi.runAllTimers();
      expect(mixCol.updates).toEqual(['ab']);
      mixProc.handleContentUpdate('ab!x');
      mixProc.runRenderLoop(true);
      vi.runAllTimers();
      expect(mixCol.updates).toEqual(['ab', 'ab!']);
    }

    // Anchored + sticky delimiters stop when suffix start fails instead of scanning past sliceBase
    const { proc: stickyAnchorProc, collector: stickyAnchorCol } = make({
      chunkDelay: 1,
      delimiters: /^A|B/y,
      maxChunkSize: 4,
    });
    stickyAnchorProc.handleContentUpdate('aaaaxBy');
    stickyAnchorProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(stickyAnchorCol.updates).toEqual(['aaaa']);

    // Mixed-width group before ^ does not match ^ after consuming branch
    const { proc: mixedGroupProc, collector: mixedGroupCol } = make({
      chunkDelay: 1,
      delimiters: /;|(?:x|\b)^!/,
    });
    mixedGroupProc.handleContentUpdate(';x!b');
    mixedGroupProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(mixedGroupCol.updates).toEqual([';']);

    // CRLF and multi-char ellipsis alternations hold across pushes instead of prematurely flushing
    const { proc: crlfProc, collector: crlfCol } = make({ chunkDelay: 1, delimiters: /[\r\n]/ });
    crlfProc.handleContentUpdate('abc\r');
    crlfProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(crlfCol.updates).toEqual([]);
    crlfProc.handleContentUpdate('abc\r\ndef');
    crlfProc.runRenderLoop(false);
    vi.runAllTimers();
    expect(crlfCol.updates).toEqual(['abc\r\n', 'abc\r\ndef']);

    const { proc: ellipProc, collector: ellipCol } = make({ chunkDelay: 1, delimiters: /……|…/ });
    ellipProc.handleContentUpdate('你好…');
    ellipProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(ellipCol.updates).toEqual([]);
    ellipProc.handleContentUpdate('你好……世界');
    ellipProc.runRenderLoop(false);
    vi.runAllTimers();
    expect(ellipCol.updates).toEqual(['你好……', '你好……世界']);

    // Lookbehind ^ does not match stale index-0 prefix, and preserves \b across negative lookbehind ^
    const { proc: lbStale1, collector: lbStaleCol1 } = make({
      chunkDelay: 1,
      delimiters: /^a|(?<=^a)b/,
    });
    lbStale1.handleContentUpdate('abz');
    lbStale1.runRenderLoop(false);
    vi.runAllTimers();
    expect(lbStaleCol1.updates).toEqual(['a', 'abz']);

    const { proc: lbStale2, collector: lbStaleCol2 } = make({
      chunkDelay: 1,
      delimiters: /;|.(?<=^..)/,
    });
    lbStale2.handleContentUpdate(';ab;cd');
    lbStale2.runRenderLoop(false);
    vi.runAllTimers();
    expect(lbStaleCol2.updates).toEqual([';', ';ab', ';ab;', ';ab;cd']);

    const { proc: lbNegWb, collector: lbNegWbCol } = make({
      chunkDelay: 1,
      maxChunkSize: 3,
      delimiters: /\b!!|(?<!^x)y/,
    });
    lbNegWb.handleContentUpdate('abc!');
    lbNegWb.runRenderLoop(true);
    vi.runAllTimers();
    expect(lbNegWbCol.updates).toEqual(['abc']);
    lbNegWb.handleContentUpdate('abc!!z');
    lbNegWb.runRenderLoop(true);
    vi.runAllTimers();
    expect(lbNegWbCol.updates).toEqual(['abc', 'abc!!']);

    // Complex atoms before ^ ([a[]*, [[a][b]]* /v, \x21*, (a?)\1, a?^\b!, quantified ^ + (?!^) + \b)
    const complexPatterns: RegExp[] = [/;|[a[]*^!\b/, /;|\x21*^!\b/, /;|(a?)\1^!\b/];
    try {
      complexPatterns.push(new RegExp(';|[[a][b]]*^!\\b', 'v'));
    } catch {
      // Node 18 lacks /v unicodeSets support
    }
    for (const delimiters of complexPatterns) {
      const { proc: escProc, collector: escCol } = make({ chunkDelay: 1, delimiters });
      escProc.handleContentUpdate(';!x');
      escProc.runRenderLoop(false);
      vi.runAllTimers();
      expect(escCol.updates).toEqual([';', ';!', ';!x']);
    }

    const { proc: optCaretWb, collector: optCaretWbCol } = make({
      chunkDelay: 1,
      delimiters: /w|a?^\b!/,
    });
    optCaretWb.handleContentUpdate('w!z');
    optCaretWb.runRenderLoop(false);
    vi.runAllTimers();
    expect(optCaretWbCol.updates).toEqual(['w', 'w!', 'w!z']);

    const { proc: quantNegWb, collector: quantNegWbCol } = make({
      chunkDelay: 1,
      maxChunkSize: 3,
      delimiters: /(?:^>|;)+|(?!^)x|\b!!/,
    });
    quantNegWb.handleContentUpdate('abc!');
    quantNegWb.runRenderLoop(true);
    vi.runAllTimers();
    expect(quantNegWbCol.updates).toEqual(['abc']);
    quantNegWb.handleContentUpdate('abc!!z');
    quantNegWb.runRenderLoop(true);
    vi.runAllTimers();
    expect(quantNegWbCol.updates).toEqual(['abc', 'abc!!']);

    // Re-entrant reset inside transform (advanceCommit) or fixup does not corrupt stableNodes or emit stale patch
    const resetCommitPatches: string[] = [];
    let resetInCommit = true;
    const resetCommitProc = new StreamingProcessor<string>({
      chunkDelay: 5,
      delimiters: /。/,
      transform: (s) => {
        if (resetInCommit) {
          resetInCommit = false;
          resetCommitProc.reset();
          resetCommitProc.handleContentUpdate('1234567890。end');
          resetCommitProc.runRenderLoop(false);
        }
        return [s];
      },
      onUpdate: vi.fn(),
      onPatch: (nodes) => resetCommitPatches.push(nodes.join('')),
      onComplete: vi.fn(),
    });
    resetCommitProc.handleContentUpdate('# Old\n\n\nold。tail');
    resetCommitProc.runRenderLoop(true);
    vi.runAllTimers();
    expect(resetCommitPatches).toEqual(['1234567890。', '1234567890。end']);

    const resetFixupPatches: string[] = [];
    let resetInFixup = true;
    const resetFixupProc = new StreamingProcessor<string>({
      chunkDelay: 0,
      fixup: (s) => {
        if (resetInFixup) {
          resetInFixup = false;
          resetFixupProc.reset();
          resetFixupProc.handleContentUpdate('new。end');
          resetFixupProc.runRenderLoop(false);
        }
        return s;
      },
      transform: (s) => [s],
      onUpdate: vi.fn(),
      onPatch: (nodes) => resetFixupPatches.push(nodes.join('')),
      onComplete: vi.fn(),
    });
    resetFixupProc.handleContentUpdate('# Old\n\n\nold。tail');
    resetFixupProc.runRenderLoop(true);
    expect(resetFixupPatches).toEqual(['new。end']);

    // Multi-character / astral lookbehinds combined with ^ anchors preserve full left context
    const { proc: wideLb1, collector: wideLbCol1 } = make({
      chunkDelay: 1,
      delimiters: /;|(?<=ab;)!!|^!/,
    });
    wideLb1.handleContentUpdate('ab;!!z');
    wideLb1.runRenderLoop(false);
    vi.runAllTimers();
    expect(wideLbCol1.updates).toEqual(['ab;', 'ab;!!', 'ab;!!z']);

    const { proc: wideLb2, collector: wideLbCol2 } = make({
      chunkDelay: 1,
      delimiters: /;|(?!^)x|(?<=ab;)!/,
    });
    wideLb2.handleContentUpdate('ab;!z');
    wideLb2.runRenderLoop(false);
    vi.runAllTimers();
    expect(wideLbCol2.updates).toEqual(['ab;', 'ab;!', 'ab;!z']);

    const { proc: wideLb3, collector: wideLbCol3 } = make({
      chunkDelay: 1,
      maxChunkSize: 3,
      delimiters: /^>|(?<!😀)!!/,
    });
    wideLb3.handleContentUpdate('ab😀!');
    wideLb3.runRenderLoop(true);
    vi.runAllTimers();
    expect(wideLbCol3.updates).toEqual(['ab😀']);
    wideLb3.handleContentUpdate('ab😀!!z');
    wideLb3.runRenderLoop(true);
    vi.runAllTimers();
    expect(wideLbCol3.updates).toEqual(['ab😀']);

    const { proc: wideLb4, collector: wideLbCol4 } = make({
      chunkDelay: 1,
      maxChunkSize: 3,
      delimiters: /(?<=ab)!!|(?<=^x)y/,
    });
    wideLb4.handleContentUpdate('cab!');
    wideLb4.runRenderLoop(true);
    vi.runAllTimers();
    expect(wideLbCol4.updates).toEqual(['cab']);
    wideLb4.handleContentUpdate('cab!!z');
    wideLb4.runRenderLoop(true);
    vi.runAllTimers();
    expect(wideLbCol4.updates).toEqual(['cab', 'cab!!']);

    const { proc: unboundedLb, collector: unboundedLbCol } = make({
      chunkDelay: 1,
      delimiters: /;|(?<=a+;)!!|^!/,
    });
    unboundedLb.handleContentUpdate('aaaa;!!z');
    unboundedLb.runRenderLoop(false);
    vi.runAllTimers();
    expect(unboundedLbCol.updates).toEqual(['aaaa;', 'aaaa;!!', 'aaaa;!!z']);

    // Multiline (/m) lookbehinds with ^ ignore line terminators inside already-emitted prefix
    const { proc: mlLb1, collector: mlLbCol1 } = make({
      chunkDelay: 1,
      delimiters: /a|(?<=^a)b/m,
    });
    mlLb1.handleContentUpdate('\nabz');
    mlLb1.runRenderLoop(false);
    vi.runAllTimers();
    expect(mlLbCol1.updates).toEqual(['\na', '\nabz']);

    const { proc: mlLb2, collector: mlLbCol2 } = make({
      chunkDelay: 1,
      delimiters: /a|(?<!^a)b/m,
    });
    mlLb2.handleContentUpdate('\nabz');
    mlLb2.runRenderLoop(false);
    vi.runAllTimers();
    expect(mlLbCol2.updates).toEqual(['\na', '\nab', '\nabz']);

    const { proc: mlLb3, collector: mlLbCol3 } = make({
      chunkDelay: 1,
      delimiters: /# |(?<=^# )Title/m,
    });
    mlLb3.handleContentUpdate('intro\n# Title rest');
    mlLb3.runRenderLoop(false);
    vi.runAllTimers();
    expect(mlLbCol3.updates).toEqual(['intro\n# ', 'intro\n# Title rest']);
  });
});

function hasLoneSurrogate(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      // high surrogate must be followed by a low surrogate
      const next = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      // lone low surrogate
      return true;
    }
  }
  return false;
}

function textContent(nodes: MiniNode[]): string {
  const out: string[] = [];
  const q = [...nodes];
  while (q.length) {
    const n = q.shift()!;
    if (n.name === 'text') out.push(String(n.attrs?.value ?? ''));
    if (n.children) q.push(...n.children);
  }
  return out.join('');
}
