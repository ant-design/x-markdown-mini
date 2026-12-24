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

interface GraphemeSegmenter {
  segment(input: string): Iterable<{ segment: string }>;
}
let cachedSegmenter: GraphemeSegmenter | null | undefined;

/**
 * 按 grapheme cluster 切分（emoji、组合字符不被劈开）。优先 Intl.Segmenter，
 * 不可用时回退 Array.from（已按 code point 迭代，至少不劈 surrogate pair）。
 */
function splitGraphemes(text: string): string[] {
  if (cachedSegmenter === undefined) {
    try {
      const Seg = (Intl as { Segmenter?: new () => GraphemeSegmenter }).Segmenter;
      cachedSegmenter = Seg ? new Seg() : null;
    } catch {
      cachedSegmenter = null;
    }
  }
  return cachedSegmenter
    ? Array.from(cachedSegmenter.segment(text), (s) => s.segment)
    : Array.from(text);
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

  private pendingChunks: string[][] = [];
  // 已切分但尚未成块的尾部。下次追加只需重新判断最后一个字素。
  private tailChars: string[] = [];
  private tailLength = 0;
  /** 已渲染块的累计序号，用于数组变速延迟（charDelay/chunkDelay 为数组时按此取值）。 */
  private chunkRenderIndex = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private currentHasNextChunk = false;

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
    this.chunkRenderIndex = 0;
    this.tailChars = [];
    this.tailLength = 0;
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
    let remaining = this.previousMarkdown.slice(this.renderedText.length);
    if (hasNextChunk) remaining = remaining.replace(/[\uD800-\uDBFF]$/, '');
    const chars = this.tailChars;
    if (remaining.length > this.tailLength) {
      const last = chars.pop() || '';
      for (const part of splitGraphemes(remaining.slice(this.tailLength - last.length))) {
        chars.push(part);
      }
    }
    const limit = maxChunkSize >= 1 ? Math.floor(maxChunkSize) : DEFAULT_MAX_CHUNK_SIZE;
    // 独立的正则避免修改调用者的 lastIndex。
    const delimiter = new RegExp(delimiters);
    let scan = semanticEnabled;
    let start = 0;
    while (start < chars.length) {
      delimiter.lastIndex = 0;
      const match = scan && delimiter.exec(remaining);
      let end = start;
      if (match) {
        // 正则使用 UTF-16 偏移。将切点移到字素末尾，零宽匹配也至少前进一个字素。
        let units = match.index + (match[0].length || 1);
        while (units > 0 && end < chars.length) units -= chars[end++].length;
      } else {
        // 默认分隔符只匹配单个字符，未命中时无需重扫后缀。自定义正则可能依赖起点。
        if (delimiters === DEFAULT_DELIMITERS) scan = false;
        end = semanticEnabled && !hasNextChunk ? chars.length : Math.min(start + limit, chars.length);
      }
      // 默认句末和换行直接输出。自定义匹配（包括标点）可能仍有组合字符。
      if (hasNextChunk && end === chars.length) {
        if (!match || (delimiters !== DEFAULT_DELIMITERS && !match[0].endsWith('\n'))) break;
      }
      const chunk = chars.slice(start, end);
      this.pendingChunks.push(chunk);
      remaining = remaining.slice(chunk.join('').length);
      start = end;
    }

    // 倒序存储，播完一块即可释放它，无需移动队列中的其余块。
    this.pendingChunks.reverse();
    this.tailChars = start ? chars.slice(start) : chars;
    this.tailLength = remaining.length;
  }

  private scheduleNext(interChunkDelay = resolveDelay(this.config.chunkDelay, this.chunkRenderIndex)): void {
    this.timer = setTimeout(() => {
      const queue = this.pendingChunks;
      const chars = queue.pop();
      if (!chars) {
        this.timer = null;
        if (this.hasPendingChunks()) {
          this.runRenderLoop(this.currentHasNextChunk);
        } else if (!this.currentHasNextChunk) {
          this.config.onComplete();
        }
        return;
      }

      const delay = resolveDelay(this.config.charDelay, this.chunkRenderIndex);
      let index = 0;
      const step = (): void => {
        if (index < chars.length) {
          this.renderedText += delay > 0 ? chars[index++] : chars.join('');
          // 回调可以重置或替换当前流。旧计时器不能推进新队列。
          try {
            this.flushNodes();
          } catch (error) {
            if (queue === this.pendingChunks) this.reset();
            throw error;
          }
          if (queue !== this.pendingChunks) return;
          if (delay > 0 && chars.length > 1) {
            this.timer = setTimeout(step, delay);
            return;
          }
        }
        this.chunkRenderIndex++;
        this.scheduleNext();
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
