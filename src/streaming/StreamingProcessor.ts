const DEFAULT_DELIMITERS = /[。？！……；：——，、\n]/;
const CJK_SENTENCE_DELIMITERS_RE =
  /^(?:\[(?:[。？！…；：—，、\n]|\\n)+\]|(?:[。？！…；：—，、\n]|\\n)(?:\|(?:[。？！…；：—，、\n]|\\n))*)$/;
const DEFAULT_MAX_CHUNK_SIZE = 80;
const MAX_QUEUED_CHUNKS = 32;
const MAX_BATCH_CHARS = 2048;
const SEGMENT_WINDOW = 512;
const INITIAL_LOOKBACK = 64;

/** 数组延迟视为「全 0 / 空」时等同恒定 0，可走同步立即渲染路径。 */
function isZeroDelay(spec: number | number[]): boolean {
  if (Array.isArray(spec)) return spec.length === 0 || spec.every((d) => d === 0);
  return spec === 0;
}

/** 取第 index 个已渲染块对应的延迟；数组越界取末项，空数组当 0。 */
function resolveDelay(spec: number | number[], index: number): number {
  if (Array.isArray(spec)) {
    if (spec.length === 0) return 0;
    return spec[Math.min(index, spec.length - 1)];
  }
  return spec;
}

interface GraphemeSegments extends Iterable<{ index: number; segment: string }> {
  containing(index: number): { index: number; segment: string } | undefined;
}
interface GraphemeSegmenter {
  segment(input: string): GraphemeSegments;
}
let cachedSegmenter: GraphemeSegmenter | null | undefined;

/**
 * 按 grapheme cluster 切分（emoji、组合字符不被劈开）。优先 Intl.Segmenter，
 * 不可用时回退 Array.from（已按 code point 迭代，至少不劈 surrogate pair）。
 */
function getSegmenter(): GraphemeSegmenter | null {
  if (cachedSegmenter === undefined) {
    try {
      const Seg = (Intl as { Segmenter?: new () => GraphemeSegmenter }).Segmenter;
      cachedSegmenter = Seg ? new Seg() : null;
    } catch {
      cachedSegmenter = null;
    }
  }
  return cachedSegmenter;
}

function splitGraphemes(text: string): string[] {
  const segmenter = getSegmenter();
  return segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);
}

function isRI(text: string, pos: number): boolean {
  if (pos < 0 || pos + 1 >= text.length || text.charCodeAt(pos) !== 0xd83c) return false;
  const lo = text.charCodeAt(pos + 1);
  return lo >= 0xdde6 && lo <= 0xddff;
}

/** 整块播放时按 UTF-16 偏移切字符串，简单字符 O(1) 判定，复杂字素在有界窗口上用惰性迭代器推进。 */
function createGraphemeBoundary(text: string, initialPos: number) {
  const simple = (c: number) =>
    c < 128 || (c >= 0x3000 && c <= 0x3029) || (c >= 0x4e00 && c <= 0x9fff) || (c >= 0xff01 && c <= 0xff5e);
  let iter: Iterator<{ index: number; segment: string }> | null = null;
  let winStart = initialPos;
  let winEnd = initialPos;
  let winVerified = true;
  let firstEnd = -1;
  let segStart = initialPos;
  let segEnd = initialPos;

  const alignLeft = (target: number, floor: number): number => {
    let from = target > floor ? target : floor;
    if (from > floor && (text.charCodeAt(from) & 0xfc00) === 0xdc00) from--;
    if (from > floor && isRI(text, from)) {
      let p = from;
      while (p - 2 >= floor && isRI(text, p - 2)) p -= 2;
      if (((from - p) & 3) !== 0) {
        from = from - 2 >= floor ? from - 2 : p;
      }
    }
    return from;
  };

  const openWindow = (from: number, endTarget: number, verified: boolean) => {
    winStart = from;
    winVerified = verified;
    let hi = Math.min(text.length, endTarget);
    if (hi < text.length && (text.charCodeAt(hi - 1) & 0xfc00) === 0xd800) {
      hi++;
    }
    winEnd = hi;
    iter = getSegmenter()!.segment(text.slice(winStart, winEnd))[Symbol.iterator]();
    firstEnd = -1;
    segStart = winStart;
    segEnd = winStart;
  };

  return (index: number, chunkStart: number): number => {
    if (index >= text.length - 1) return text.length;
    const a = text.charCodeAt(index);
    const b = text.charCodeAt(index + 1);
    if (simple(a) && simple(b) && !(a === 13 && b === 10)) return index + 1;
    const segmenter = getSegmenter();
    if (!segmenter) return index + ((a & 0xfc00) === 0xd800 && (b & 0xfc00) === 0xdc00 ? 2 : 1);

    let back = INITIAL_LOOKBACK;
    let fwd = SEGMENT_WINDOW;
    if (!iter || index < segStart || index >= winEnd) {
      if (index - chunkStart <= back) {
        openWindow(chunkStart, index + fwd, true);
      } else {
        openWindow(alignLeft(index - back, chunkStart), index + fwd, false);
      }
    }
    for (;;) {
      while (segEnd <= index) {
        const next = iter!.next();
        if (next.done) break;
        segStart = winStart + next.value.index;
        segEnd = segStart + next.value.segment.length;
        if (firstEnd < 0) firstEnd = segEnd;
      }
      if (!winVerified && winStart > chunkStart && segStart <= firstEnd) {
        back *= 2;
        if (index - chunkStart <= back) {
          openWindow(chunkStart, Math.max(winEnd, index + fwd), true);
        } else {
          openWindow(alignLeft(index - back, chunkStart), Math.max(winEnd, index + fwd), false);
        }
        continue;
      }
      if (segEnd < winEnd || winEnd === text.length) return segEnd;
      if (segStart > winStart && (winVerified || segStart > firstEnd)) {
        openWindow(segStart, Math.max(segStart + SEGMENT_WINDOW, index + SEGMENT_WINDOW), true);
      } else {
        fwd *= 2;
        openWindow(winStart, Math.max(winEnd + SEGMENT_WINDOW, index + fwd), winVerified);
      }
    }
  };
}

function rewriteStartAnchors(
  source: string,
  flags: string,
): {
  anchored: boolean;
  parts: string[];
  hasLookbehind: boolean;
  unboundedLookbehind: boolean;
  lookbehindCaret: boolean;
  negativeCaret: boolean;
} {
  const vMode = flags.includes('v');
  let depth = 0;
  let hasLookbehind = false;
  let unboundedLookbehind = false;
  let lookbehindCaret = false;
  let negativeCaret = false;
  const stack: { behind: boolean; neg: boolean }[] = [];
  let inBehind = 0;
  let inNeg = 0;
  const parts: string[] = [];
  let out = '';

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '\\') {
      const next = source[i + 1] || '';
      if (depth === 0 && inBehind > 0 && ((next >= '1' && next <= '9') || next === 'k')) {
        unboundedLookbehind = true;
      }
      out += source.slice(i, i + 2);
      i++;
    } else if (ch === '[') {
      depth = vMode ? depth + 1 : 1;
      out += ch;
    } else if (ch === ']' && depth > 0) {
      depth = vMode ? depth - 1 : 0;
      out += ch;
    } else if (depth > 0) {
      out += ch;
    } else if (ch === '(') {
      let behind = false;
      let neg = false;
      if (source[i + 1] === '?') {
        const c2 = source[i + 2];
        if (c2 === '!') {
          neg = true;
        } else if (c2 === '<' && (source[i + 3] === '=' || source[i + 3] === '!')) {
          behind = true;
          hasLookbehind = true;
          neg = source[i + 3] === '!';
        }
      }
      if (behind) inBehind++;
      if (neg) inNeg++;
      stack.push({ behind, neg });
      out += ch;
    } else if (ch === ')') {
      const top = stack.pop();
      if (top) {
        if (top.behind) inBehind--;
        if (top.neg) inNeg--;
      }
      out += ch;
    } else if (ch === '^') {
      if (inBehind > 0) lookbehindCaret = true;
      if (inNeg > 0) negativeCaret = true;
      parts.push(out);
      out = '';
    } else {
      if (inBehind > 0 && (ch === '*' || ch === '+' || ch === '{')) {
        unboundedLookbehind = true;
      }
      out += ch;
    }
  }
  parts.push(out);
  return {
    anchored: parts.length > 1,
    parts,
    hasLookbehind,
    unboundedLookbehind,
    lookbehindCaret,
    negativeCaret,
  };
}

export interface StreamingProcessorConfig<T> {
  /**
   * 把一段已经过流式预处理的 markdown 文本转成平台节点的函数。
   *
   * 重要边界：AI 流式处理发生在 lex 之前。StreamingProcessor 只处理字符串层：
   * 增量合并、语义切块、稳定段缓存、tail fixup。调用 transform 时，入参仍是
   * markdown 字符串；调用方（通常是 XMarkdownMini）才在 transform 内部执行
   * marked lexer，并交给平台 renderer。
   */
  transform: (markdown: string) => T[];
  /**
   * 可选的 tail 预处理。流式渲染时，每次 flush 只对 tail（未稳定段）调用一次，
   * 已 commit 的稳定段不会再被处理。典型用法：接 remend 补全未闭合的 markdown
   * 语法（**bold / `code` / [link]( 等），避免 AI 流式输出时闪烁。
   *
   * 注意：fixup 只影响传给 `transform` 的字符串，不会写回 renderedText，因此
   * `getRenderedText()` 与 `onUpdate` 回调中拿到的仍是用户原始内容。
   */
  fixup?: (tail: string) => string;
  onUpdate: (markdown: string) => void;
  onPatch: (nodes: T[]) => void;
  onComplete: () => void;
  semanticEnabled?: boolean;
  delimiters?: RegExp;
  maxChunkSize?: number;
  /** number = 恒定；number[] = 按已渲染块序号变速（随块加速），超出取末项 */
  chunkDelay?: number | number[];
  /** number = 恒定；number[] = 按已渲染块序号变速，超出取末项 */
  charDelay?: number | number[];
}

/**
 * 流式处理器：
 * - 增量合并 markdown 文本（前缀匹配则视作追加，否则 reset）
 * - 已稳定（前面已被空行收尾）的块只进入 transform 一次，缓存为 stableNodes
 * - 仅对未稳定的 tail（最后一段）每次重新走 fixup → transform
 * - chunkDelay/charDelay 全为 0 时跳过 setTimeout 链，单次 onPatch 即返回
 * - 否则走语义切块的"打字机"模式：按 delimiters / maxChunkSize 推进 renderedText
 */
export class StreamingProcessor<T = unknown> {
  private renderedText = '';
  private previousMarkdown = '';

  private stableNodes: T[] = [];
  private committedLen = 0;
  /** Whether the character at committedLen is inside a fenced code block (used for incremental scanning). */
  private committedInFence = false;
  private committedFenceChar = '';
  private committedFenceLen = 0;

  private pendingChunks: string[] = [];
  /** 已渲染块的累计序号，用于数组变速延迟（charDelay/chunkDelay 为数组时按此取值）。 */
  private chunkRenderIndex = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private currentHasNextChunk = false;
  private patchDelivered = true;
  private retryFlush = false;
  private flushing = false;
  private epoch = 0;
  private flushId = 0;
  private heldMatchStart = -1;
  private heldSliceBase = -1;
  private cachedFullText = '';
  private cachedFullFrom = -1;
  private cachedFullStart = -1;
  private cachedFullStr = '';

  private readonly config: {
    transform: (markdown: string) => T[];
    fixup: ((tail: string) => string) | undefined;
    onUpdate: (markdown: string) => void;
    onPatch: (nodes: T[]) => void;
    onComplete: () => void;
    semanticEnabled: boolean;
    delimiters: RegExp;
    maxChunkSize: number;
    chunkDelay: number | number[];
    charDelay: number | number[];
  };

  constructor(cfg: StreamingProcessorConfig<T>) {
    this.config = {
      transform: cfg.transform,
      fixup: cfg.fixup,
      onUpdate: cfg.onUpdate,
      onPatch: cfg.onPatch,
      onComplete: cfg.onComplete,
      semanticEnabled: cfg.semanticEnabled ?? true,
      delimiters: cfg.delimiters ?? DEFAULT_DELIMITERS,
      maxChunkSize: cfg.maxChunkSize ?? DEFAULT_MAX_CHUNK_SIZE,
      chunkDelay: cfg.chunkDelay ?? 0,
      charDelay: cfg.charDelay ?? 0,
    };
  }

  /** 保留最新全文。未输出的部分等到当前队列播完后再切分。 */
  handleContentUpdate(content: string): void {
    if (!content.startsWith(this.previousMarkdown)) this.reset();
    this.previousMarkdown = content;
  }

  reset(): void {
    this.epoch++;
    this.flushId = 0;
    this.renderedText = '';
    this.previousMarkdown = '';
    this.pendingChunks = [];
    this.patchDelivered = true;
    this.retryFlush = false;
    this.flushing = false;
    this.heldMatchStart = -1;
    this.heldSliceBase = -1;
    this.cachedFullText = '';
    this.cachedFullFrom = -1;
    this.cachedFullStart = -1;
    this.cachedFullStr = '';
    this.chunkRenderIndex = 0;
    this.stableNodes = [];
    this.committedLen = 0;
    this.committedInFence = false;
    this.committedFenceChar = '';
    this.committedFenceLen = 0;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  /**
   * 推进渲染。若 chunk/charDelay 都为 0，立即一次性 flush；否则进入打字机循环。
   */
  runRenderLoop(hasNextChunk: boolean): void {
    this.currentHasNextChunk = hasNextChunk;
    const { chunkDelay, charDelay } = this.config;

    if (this.flushing || !this.patchDelivered) this.retryFlush = true;

    // 正在播放的块已经确定边界。让原有计时器播完后再处理新内容，
    // 避免每次上游追加都把积压的块拼回 buffer 并重新切分。
    if (this.timer !== null) return;

    if (isZeroDelay(chunkDelay) && isZeroDelay(charDelay)) {
      // 非打字机模式：直接把 buffer 一次性渲染出去
      const epoch = this.epoch;
      this.renderedText = this.previousMarkdown;
      this.heldMatchStart = -1;
      this.heldSliceBase = -1;
      this.retryFlush = false;
      const id = this.flushId + 1;
      this.runFlush();
      if (epoch === this.epoch && this.flushId === id && !this.currentHasNextChunk) {
        this.config.onComplete();
      }
      return;
    }

    // 打字机模式：按语义/长度切块，依次推进
    this.splitIntoChunks();
    if (this.pendingChunks.length) this.retryFlush = false;
    if (this.pendingChunks.length || this.retryFlush || !hasNextChunk) this.scheduleNext(0);
  }

  /** 当前已输出给 UI 的完整 markdown 字符串 */
  getRenderedText(): string {
    return this.renderedText;
  }

  /** 是否还有待处理 chunks（外部可据此判断是否完成） */
  hasPendingChunks(): boolean {
    return this.renderedText.length < this.previousMarkdown.length;
  }

  // --- 内部 ---

  /** 按 delimiters + maxChunkSize 把未输出部分切成有界批次的 chunk 序列；hasNext=false 时 flush 末尾。 */
  private splitIntoChunks(): void {
    const { semanticEnabled, delimiters, maxChunkSize } = this.config;
    const hasNextChunk = this.currentHasNextChunk;
    // 网络切片可能只给出下一个码点的高代理项，先等低代理项到达；保留全文以维持 \b 与后行断言左上下文。
    const text = hasNextChunk ? this.previousMarkdown.replace(/[\uD800-\uDBFF]$/, '') : this.previousMarkdown;
    const limit = maxChunkSize >= 1 ? Math.floor(maxChunkSize) : DEFAULT_MAX_CHUNK_SIZE;
    const boundary = createGraphemeBoundary(text, this.renderedText.length);
    const { anchored, parts, hasLookbehind, unboundedLookbehind, lookbehindCaret, negativeCaret } =
      rewriteStartAnchors(delimiters.source, delimiters.flags);
    const cjkSentenceDelimiters = !delimiters.sticky && CJK_SENTENCE_DELIMITERS_RE.test(delimiters.source);
    const uMode = delimiters.unicode || Boolean((delimiters as { unicodeSets?: boolean }).unicodeSets);
    const mMode = delimiters.multiline;
    const maxCtx = Math.max(16, delimiters.source.length);
    const rescan = anchored || delimiters.sticky;
    const fullFlags =
      delimiters.sticky || delimiters.flags.includes('g') ? delimiters.flags : `${delimiters.flags}g`;
    const fullRe = new RegExp(delimiters.source, fullFlags);
    const stickyFlags = `${delimiters.flags.replace(/[gy]/g, '')}y`;
    let cachedCtxN = -1;
    let cachedCtxRe: RegExp | null = null;
    let ctxSupported = anchored;
    const getCtxRe = (n: number): RegExp | null => {
      if (!ctxSupported) return null;
      if (cachedCtxN === n) return cachedCtxRe;
      const quant = n === 1 ? '' : `{${n}}`;
      const anchor = mMode
        ? `(?:(?<=(?<![\\s\\S])[\\s\\S]${quant})|(?<=[\\s\\S]${quant}[\\r\\n\\u2028\\u2029]))`
        : `(?:(?<=(?<![\\s\\S])[\\s\\S]${quant}))`;
      try {
        cachedCtxRe = new RegExp(parts.join(anchor), lookbehindCaret ? fullFlags : stickyFlags);
        cachedCtxN = n;
        return cachedCtxRe;
      } catch {
        ctxSupported = false;
        cachedCtxRe = null;
        return null;
      }
    };
    let stickySliceRe: RegExp | null = null;
    let plainSliceRe: RegExp | null = null;

    const execFull = (from: number): { index: number; str: string } | null => {
      if (!delimiters.sticky && this.cachedFullText === text && this.cachedFullFrom <= from) {
        if (this.cachedFullStart < 0) return null;
        if (this.cachedFullStart >= from) {
          return { index: this.cachedFullStart, str: this.cachedFullStr };
        }
      }
      fullRe.lastIndex = from;
      const m = fullRe.exec(text);
      if (!delimiters.sticky) {
        this.cachedFullText = text;
        this.cachedFullFrom = from;
        this.cachedFullStart = m ? m.index : -1;
        this.cachedFullStr = m ? m[0] : '';
      }
      return m ? { index: m.index, str: m[0] } : null;
    };

    const getCtxWindow = (sliceBase: number): { off: number; n: number } => {
      if (!hasLookbehind) {
        const off =
          uMode &&
          sliceBase >= 2 &&
          (text.charCodeAt(sliceBase - 2) & 0xfc00) === 0xd800 &&
          (text.charCodeAt(sliceBase - 1) & 0xfc00) === 0xdc00
            ? 2
            : 1;
        return { off, n: 1 };
      }
      if (unboundedLookbehind) {
        if (!uMode) return { off: sliceBase, n: sliceBase };
        let n = 0;
        for (let i = 0; i < sliceBase; i++) {
          n++;
          if (
            i + 1 < sliceBase &&
            (text.charCodeAt(i) & 0xfc00) === 0xd800 &&
            (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00
          ) {
            i++;
          }
        }
        return { off: sliceBase, n };
      }
      if (!uMode) {
        let off = sliceBase < maxCtx ? sliceBase : maxCtx;
        if (
          off < sliceBase &&
          (text.charCodeAt(sliceBase - off) & 0xfc00) === 0xdc00 &&
          (text.charCodeAt(sliceBase - off - 1) & 0xfc00) === 0xd800
        ) {
          off++;
        }
        return { off, n: off };
      }
      let pos = sliceBase;
      let n = 0;
      while (pos > 0 && n < maxCtx) {
        pos--;
        if (
          pos > 0 &&
          (text.charCodeAt(pos) & 0xfc00) === 0xdc00 &&
          (text.charCodeAt(pos - 1) & 0xfc00) === 0xd800
        ) {
          pos--;
        }
        n++;
      }
      return { off: sliceBase - pos, n };
    };

    const findMatch = (from: number, sliceBase: number) => {
      if (lookbehindCaret && sliceBase > 0 && sliceBase < text.length) {
        const { off, n } = getCtxWindow(sliceBase);
        const ctxFullRe = getCtxRe(n);
        if (ctxFullRe) {
          ctxFullRe.lastIndex = off + (from > sliceBase ? from - sliceBase : 0);
          const mc = ctxFullRe.exec(text.slice(sliceBase - off));
          return mc ? { start: sliceBase - off + mc.index, str: mc[0], sliceBase } : null;
        }
        if (!plainSliceRe) plainSliceRe = new RegExp(delimiters.source, fullFlags);
        plainSliceRe.lastIndex = from > sliceBase ? from - sliceBase : 0;
        const mp = plainSliceRe.exec(text.slice(sliceBase));
        return mp ? { start: sliceBase + mp.index, str: mp[0], sliceBase } : null;
      }
      if (anchored && sliceBase > 0 && sliceBase < text.length && from <= sliceBase) {
        const { off, n } = getCtxWindow(sliceBase);
        const ctxStickyRe = getCtxRe(n);
        let ms: RegExpExecArray | null = null;
        if (ctxStickyRe) {
          ctxStickyRe.lastIndex = off;
          ms = ctxStickyRe.exec(text.slice(sliceBase - off));
        } else {
          if (!stickySliceRe) stickySliceRe = new RegExp(delimiters.source, stickyFlags);
          stickySliceRe.lastIndex = 0;
          ms = stickySliceRe.exec(text.slice(sliceBase));
        }
        if (ms) return { start: sliceBase, str: ms[0], sliceBase };
        if (delimiters.sticky) return null;
        if (ctxStickyRe || !hasLookbehind || negativeCaret) {
          const step =
            uMode &&
            sliceBase + 1 < text.length &&
            (text.charCodeAt(sliceBase) & 0xfc00) === 0xd800 &&
            (text.charCodeAt(sliceBase + 1) & 0xfc00) === 0xdc00
              ? 2
              : 1;
          from = sliceBase + step;
        }
      }
      if (from > text.length) return null;
      const mf = execFull(from);
      return mf ? { start: mf.index, str: mf.str, sliceBase: -1 } : null;
    };

    let scan = semanticEnabled;
    let start = this.renderedText.length;
    const batchStart = start;
    let mStart = -1;
    let mEnd = 0;
    let mLf = false;
    let mSliceBase = -1;

    if (scan && this.heldMatchStart >= 0 && this.heldMatchStart <= start && this.heldMatchStart < text.length) {
      const held = findMatch(this.heldMatchStart, this.heldSliceBase);
      if (held && held.start <= start) {
        const last = held.start + (held.str.length || 1) - 1;
        const candEnd = last >= start ? boundary(last, start) : start;
        if (candEnd > start) {
          mStart = held.start;
          mEnd = candEnd;
          mLf = held.str.endsWith('\n');
          mSliceBase = held.sliceBase;
        }
      }
      if (mStart < 0) {
        this.heldMatchStart = -1;
        this.heldSliceBase = -1;
      }
    } else if (this.heldMatchStart > start) {
      this.heldMatchStart = -1;
      this.heldSliceBase = -1;
    }

    while (
      start < text.length &&
      this.pendingChunks.length < MAX_QUEUED_CHUNKS &&
      (this.pendingChunks.length === 0 || start - batchStart < MAX_BATCH_CHARS)
    ) {
      if (scan && (mStart < 0 || start >= mEnd || rescan)) {
        const found = findMatch(start, start);
        if (found) {
          const candEnd = boundary(found.start + (found.str.length || 1) - 1, start);
          if (mStart < 0 || start >= mEnd || candEnd < mEnd) {
            mStart = found.start;
            mEnd = candEnd;
            mLf = found.str.endsWith('\n');
            mSliceBase = found.sliceBase;
          }
        } else if (mStart < 0 || start >= mEnd) {
          mStart = -1;
          if (!rescan) scan = false;
        }
      }

      let end = mStart >= 0 ? mEnd : text.length;
      const hold =
        hasNextChunk && end === text.length && mStart >= 0 && !cjkSentenceDelimiters && !mLf;
      if (hold || (mStart < 0 && (hasNextChunk || !semanticEnabled))) {
        if (hold) {
          this.heldMatchStart = mStart;
          this.heldSliceBase = mSliceBase;
        }
        end = start;
        let pre = start;
        for (let i = 0; i < limit && end < text.length; i++) {
          end = boundary(end, start);
          if (mStart >= 0 && end <= mStart) pre = end;
        }
        if (hasNextChunk && end === text.length) break;
        if (hold && pre > start) end = pre;
      } else {
        mStart = -1;
        this.heldMatchStart = -1;
        this.heldSliceBase = -1;
      }
      this.pendingChunks.push(text.slice(start, end));
      start = end;
    }
    this.pendingChunks.reverse();
  }

  private runFlush(): void {
    const epoch = this.epoch;
    const id = ++this.flushId;
    const prev = this.flushing;
    this.flushing = true;
    try {
      this.flushNodes(epoch, id);
      if (this.epoch === epoch && this.flushId === id) {
        this.patchDelivered = true;
        this.retryFlush = false;
      }
    } catch (err) {
      if (this.epoch === epoch && this.flushId === id) {
        this.patchDelivered = false;
      }
      throw err;
    } finally {
      if (this.epoch === epoch) {
        this.flushing = prev;
      }
    }
  }

  private scheduleNext(interChunkDelay = resolveDelay(this.config.chunkDelay, this.chunkRenderIndex)): void {
    this.timer = setTimeout(() => {
      const chunk = this.pendingChunks.pop();
      if (!chunk) {
        this.timer = null;
        if (this.hasPendingChunks()) {
          this.splitIntoChunks();
          if (this.pendingChunks.length) {
            this.retryFlush = false;
            this.scheduleNext(0);
            return;
          }
        }
        if (this.retryFlush) {
          this.retryFlush = false;
          this.scheduleNext();
          this.runFlush();
        } else if (!this.currentHasNextChunk && this.patchDelivered) {
          this.config.onComplete();
        }
        return;
      }

      const delay = resolveDelay(this.config.charDelay, this.chunkRenderIndex);
      // 只在逐字播放时切分当前块，不为整段输入分配字素数组。
      const chars = delay > 0 ? splitGraphemes(chunk) : [chunk];
      let index = 0;
      const step = (): void => {
        const emit = index < chars.length;
        if (emit) this.renderedText += chars[index++];

        // 先安排下一步。回调重置流时能直接取消它，抛错时也不会丢掉已收到的追加内容。
        if (emit && chars.length > 1) {
          this.timer = setTimeout(step, delay);
        } else {
          this.chunkRenderIndex++;
          this.scheduleNext();
        }
        if (emit) this.runFlush();
      };
      step();
    }, interChunkDelay);
  }

  /** 推进 commit 点：从上次 committedLen 开始增量扫描，找 fenced code 之外的最后一段「双换行」位置。 */
  private advanceCommit(epoch: number, id: number): boolean {
    const text = this.renderedText;
    if (this.committedLen >= text.length) return true;

    let inFence = this.committedInFence;
    let fenceChar = this.committedFenceChar;
    let fenceLen = this.committedFenceLen;
    let lineStart = this.committedLen;

    if (this.committedLen > 0) {
      let ls = this.committedLen;
      while (ls > 0 && text[ls - 1] !== '\n') ls--;
      lineStart = ls;
    }

    let lastSafe = -1;
    let lastSafeInFence = false;
    let lastSafeFenceChar = '';
    let lastSafeFenceLen = 0;
    let prevBlank = false;

    for (let i = lineStart; i <= text.length; i++) {
      if (i === text.length || text[i] === '\n') {
        const line = text.slice(lineStart, i);
        const fence = /^ {0,3}(`{3,}|~{3,})([^\n]*)$/.exec(line);
        if (fence) {
          const marker = fence[1];
          const rest = fence[2];
          if (!inFence) {
            if (marker[0] !== '`' || !rest.includes('`')) {
              inFence = true;
              fenceChar = marker[0];
              fenceLen = marker.length;
            }
          } else if (
            marker[0] === fenceChar &&
            marker.length >= fenceLen &&
            /^[ \t]*\r?$/.test(rest)
          ) {
            inFence = false;
            fenceChar = '';
            fenceLen = 0;
          }
        }
        // A partial whitespace-only line can become indentation in the next update.
        const isBlank = (i < text.length || i === lineStart) && line.trim() === '';
        if (!inFence && isBlank && prevBlank) {
          lastSafe = i === text.length ? i : i + 1;
          lastSafeInFence = inFence;
          lastSafeFenceChar = fenceChar;
          lastSafeFenceLen = fenceLen;
        }
        prevBlank = isBlank && !inFence;
        lineStart = i + 1;
      }
    }

    if (lastSafe > this.committedLen) {
      const segment = text.slice(this.committedLen, lastSafe);
      const nodes = this.config.transform(segment);
      if (this.epoch !== epoch || this.flushId !== id) return false;
      this.stableNodes.push(...nodes);
      this.committedLen = lastSafe;
      this.committedInFence = lastSafeInFence;
      this.committedFenceChar = lastSafeFenceChar;
      this.committedFenceLen = lastSafeFenceLen;
    }
    return true;
  }

  /** 重新解析 tail 部分，与 stableNodes 合并后 emit。 */
  private flushNodes(epoch: number, id: number): void {
    const { onUpdate, onPatch, transform, fixup } = this.config;
    onUpdate(this.renderedText);
    if (this.epoch !== epoch || this.flushId !== id) return;

    if (!this.advanceCommit(epoch, id)) return;
    const tail = this.renderedText.slice(this.committedLen);
    // fixup 只对 tail 字符串生效；committed 段已稳定无需再补
    let fixedTail = tail;
    if (tail && fixup) {
      fixedTail = fixup(tail);
      if (this.epoch !== epoch || this.flushId !== id) return;
    }
    let tailNodes: T[] = [];
    if (fixedTail) {
      tailNodes = transform(fixedTail);
      if (this.epoch !== epoch || this.flushId !== id) return;
    }

    onPatch(this.stableNodes.concat(tailNodes));
  }
}
