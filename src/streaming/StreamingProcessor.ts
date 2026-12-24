const DEFAULT_DELIMITERS = /[。？！……；：——，、\n]/;
const DEFAULT_MAX_CHUNK_SIZE = 80;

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

interface GraphemeSegments extends Iterable<{ segment: string }> {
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

/** 整块播放时按 UTF-16 偏移切字符串，只在需要切开文本时定位字素。 */
function graphemeEnd(text: string) {
  let segments: GraphemeSegments | undefined;
  // 相邻 ASCII 和基本汉字之间（CRLF 除外）已有明确边界，其他组合交给分词器。
  const simple = (code: number) => code < 128 || (code >= 0x4e00 && code <= 0x9fff);
  return (index: number): number => {
    if (index >= text.length - 1) return text.length;
    const a = text.charCodeAt(index);
    const b = text.charCodeAt(index + 1);
    if (simple(a) && simple(b) && !(a === 13 && b === 10)) return index + 1;
    const segmenter = getSegmenter();
    if (!segmenter) return index + ((text.codePointAt(index) ?? 0) > 0xffff ? 2 : 1);
    segments ??= segmenter.segment(text);
    const part = segments.containing(index)!;
    return part.index + part.segment.length;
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
    this.renderedText = '';
    this.previousMarkdown = '';
    this.pendingChunks = [];
    this.patchDelivered = true;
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

    // 正在播放的块已经确定边界。让原有计时器播完后再处理新内容，
    // 避免每次上游追加都把积压的块拼回 buffer 并重新切分。
    if (this.timer !== null) return;

    if (isZeroDelay(chunkDelay) && isZeroDelay(charDelay)) {
      // 非打字机模式：直接把 buffer 一次性渲染出去
      this.renderedText = this.previousMarkdown;
      this.flushNodes();
      if (!hasNextChunk) {
        this.config.onComplete();
      }
      return;
    }

    // 打字机模式：按语义/长度切块，依次推进
    this.splitIntoChunks();
    if (this.pendingChunks.length || !hasNextChunk) this.scheduleNext(0);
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

  /** 按 delimiters + maxChunkSize 把未输出部分切成 chunk 序列；hasNext=false 时 flush 末尾。 */
  private splitIntoChunks(): void {
    const { semanticEnabled, delimiters, maxChunkSize } = this.config;
    const hasNextChunk = this.currentHasNextChunk;
    // 网络切片可能只给出下一个码点的高代理项，先等低代理项到达。
    let text = this.previousMarkdown.slice(this.renderedText.length);
    if (hasNextChunk) text = text.replace(/[\uD800-\uDBFF]$/, '');
    const limit = maxChunkSize >= 1 ? Math.floor(maxChunkSize) : DEFAULT_MAX_CHUNK_SIZE;
    const boundary = graphemeEnd(text);
    const delimiter = new RegExp(delimiters);
    let scan = semanticEnabled;
    let start = 0;
    while (start < text.length) {
      delimiter.lastIndex = 0;
      const match = scan && delimiter.exec(text.slice(start));
      // 正则使用 UTF-16 偏移。零宽匹配也至少前进一个字素。
      let end = match ? boundary(start + match.index + (match[0].length || 1) - 1) : text.length;
      if (!match && delimiters === DEFAULT_DELIMITERS) scan = false;

      // 自定义分隔符可能再接组合符。先按上限输出完整前缀，只保留未确认的尾部。
      const hold =
        hasNextChunk && end === text.length && match && delimiters !== DEFAULT_DELIMITERS && !match[0].endsWith('\n');
      if (hold || (!match && (hasNextChunk || !semanticEnabled))) {
        end = start;
        for (let i = 0; i < limit && end < text.length; i++) end = boundary(end);
        if (hasNextChunk && end === text.length) break;
      }
      this.pendingChunks.push(text.slice(start, end));
      start = end;
    }
    this.pendingChunks.reverse();
  }

  private scheduleNext(interChunkDelay = resolveDelay(this.config.chunkDelay, this.chunkRenderIndex)): void {
    this.timer = setTimeout(() => {
      const chunk = this.pendingChunks.pop();
      if (!chunk) {
        this.timer = null;
        if (this.hasPendingChunks()) {
          this.runRenderLoop(this.currentHasNextChunk);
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
        if (emit) {
          // 若最终回调抛错，已排期的计时器不能把未送达的 patch 当作完成。
          this.patchDelivered = false;
          this.flushNodes();
          this.patchDelivered = true;
        }
      };
      step();
    }, interChunkDelay);
  }

  /** 推进 commit 点：从上次 committedLen 开始增量扫描，找 fenced code 之外的最后一段「双换行」位置。 */
  private advanceCommit(): void {
    const text = this.renderedText;
    if (this.committedLen >= text.length) return;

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
        const isBlank = line.trim() === '';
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
      this.stableNodes.push(...nodes);
      this.committedLen = lastSafe;
      this.committedInFence = lastSafeInFence;
      this.committedFenceChar = lastSafeFenceChar;
      this.committedFenceLen = lastSafeFenceLen;
    }
  }

  /** 重新解析 tail 部分，与 stableNodes 合并后 emit。 */
  private flushNodes(): void {
    const { onUpdate, onPatch, transform, fixup } = this.config;
    const queue = this.pendingChunks;
    onUpdate(this.renderedText);
    if (queue !== this.pendingChunks) return;

    this.advanceCommit();
    const tail = this.renderedText.slice(this.committedLen);
    // fixup 只对 tail 字符串生效；committed 段已稳定无需再补
    const fixedTail = tail && fixup ? fixup(tail) : tail;
    const tailNodes = fixedTail ? transform(fixedTail) : [];

    onPatch(this.stableNodes.concat(tailNodes));
  }
}
