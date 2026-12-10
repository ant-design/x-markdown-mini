import type { MarkedExtension } from 'marked';
import markedCjkFriendly from 'marked-cjk-friendly';

type Token = { type?: unknown; raw?: unknown };
type Tokenize = (this: TokenizerThis, src: string, maskedSrc: string, prevChar?: string) => unknown;
type TokenizerThis = { lexer: { inlineTokens: (text: string) => unknown } };

const NON_ASCII = /[\u0080-\uFFFF]/;

/** Whether a non-ASCII character sits next to one of the token's delimiter runs. */
function touchesNonAscii(raw: string, src: string, prevChar: string): boolean {
  const openMatch = /^[*_~]+/.exec(raw);
  const closeMatch = /[*_~]+$/.exec(raw);
  const open = openMatch ? openMatch[0].length : 0;
  const close = closeMatch ? closeMatch[0].length : 0;
  return [
    prevChar,
    raw.slice(open, open + 2),
    raw.slice(Math.max(open, raw.length - close - 2), raw.length - close),
    src.slice(raw.length, raw.length + 2),
  ].some((chars) => NON_ASCII.test(chars));
}

/**
 * CJK-friendly emphasis.
 *
 * CommonMark only lets `**` / `*` / `~~` close when the side facing the outer
 * text is whitespace or punctuation, so `` **`code`**后文 `` and
 * `**[链接](url)**后文` stay literal — and while streaming they flicker between
 * bold (tail ends right after `**`) and `**` (the next CJK character arrives).
 * marked-cjk-friendly treats CJK characters like punctuation for that check.
 *
 * Each call first runs the extension and marked's built-in tokenizer with
 * child parsing stubbed out, so only the delimiter decision is compared:
 * - same match (or no match): marked's own tokenizer handles it;
 * - different match: the extension wins only when a non-ASCII character
 *   touches a delimiter run, and only then are its children parsed.
 * ASCII-only input is therefore identical to marked by construction (the
 * extension's own `del` disagrees with GFM on inputs such as `~.~*`), options
 * such as `pedantic` keep working, and no subtree is ever parsed twice.
 *
 * Failures degrade to marked's own behaviour instead of breaking the render:
 * if the factory throws, no override is registered; if a tokenizer throws, it
 * returns `false`, which makes marked fall back to its built-in tokenizer.
 */
export function createCjkFriendlyExtension(): MarkedExtension | undefined {
  let tokenizer: Record<string, Tokenize> | undefined;
  try {
    tokenizer = markedCjkFriendly().tokenizer as Record<string, Tokenize> | undefined;
  } catch (_error) {
    return undefined;
  }
  if (!tokenizer) return undefined;

  const safeTokenizer: Record<string, Tokenize> = {};
  for (const name of Object.keys(tokenizer)) {
    const tokenize = tokenizer[name];
    safeTokenizer[name] = function (src, maskedSrc, prevChar = '') {
      try {
        const builtin = (Object.getPrototypeOf(this) as Record<string, Tokenize | undefined>)[name];
        const lexer = this.lexer;
        let mine: Token | undefined;
        let base: Token | undefined;
        this.lexer = Object.create(lexer, { inlineTokens: { value: () => [] } });
        try {
          mine = tokenize.call(this, src, maskedSrc, prevChar) as Token | undefined;
          base = builtin ? (builtin.call(this, src, maskedSrc, prevChar) as Token | undefined) : undefined;
        } finally {
          this.lexer = lexer;
        }
        if (!mine || typeof mine.raw !== 'string') return false;
        if (base && base.type === mine.type && base.raw === mine.raw) return false;
        if (!touchesNonAscii(mine.raw, src, prevChar)) return false;
        return tokenize.call(this, src, maskedSrc, prevChar);
      } catch (_error) {
        return false;
      }
    };
  }
  return { tokenizer: safeTokenizer } as unknown as MarkedExtension;
}
