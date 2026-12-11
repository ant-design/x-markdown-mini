import type { MarkedExtension } from 'marked';
import markedCjkFriendly from 'marked-cjk-friendly';

type Token = { type?: unknown; raw?: unknown };
type Tokenize = (this: TokenizerThis, src: string, maskedSrc: string, prevChar?: string) => unknown;
type TokenizerThis = { lexer: { inlineTokens: (text: string) => unknown } };

// marked-cjk-friendly 0.1.3's CJK set, merged into whole blocks to keep the bundle small. The
// merge only adds unassigned or CJK-specific code points, and the extension's token is only
// taken when it disagrees with marked, which these extra code points cannot cause by themselves.
const CJK =
  /[\u1100-\u11ff\u20a9\u2329\u232a\u2630-\u2637\u268a-\u268f\u2e80-\ua4cf\ua960-\ua97f\uac00-\ud7ff\uf900-\ufaff\ufe10-\ufe6f\uff01-\uffee\u{16fe0}-\u{1b2ff}\u{1d300}-\u{1d37f}\u{1f1ae}\u{1f200}-\u{1f265}\u{1f7da}\u{20000}-\u{3fffd}]/u;

const isHigh = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff;

/** The code point ending at `end`, looking past a variation selector like the extension does. */
function codePointBefore(text: string, end: number): number | undefined {
  let i = end - 1;
  const code = text.charCodeAt(i);
  if (code >= 0xfe00 && code <= 0xfe0f) i -= 1;
  else if (text.charCodeAt(i - 1) === 0xdb40 && code >= 0xdd00 && code <= 0xddef) i -= 2;
  if (i < 0) return undefined;
  if (isLow(text.charCodeAt(i)) && isHigh(text.charCodeAt(i - 1))) return text.codePointAt(i - 1);
  return text.charCodeAt(i);
}

function isCjk(codePoint: number | undefined): boolean {
  return codePoint !== undefined && CJK.test(String.fromCodePoint(codePoint));
}

/** Whether a CJK character sits next to one of the token's delimiter runs. */
function touchesCjk(raw: string, src: string, maskedSrc: string, prevChar: string): boolean {
  const openMatch = /^[*_~]+/.exec(raw);
  const closeMatch = /[*_~]+$/.exec(raw);
  const open = openMatch ? openMatch[0].length : 0;
  const close = closeMatch ? closeMatch[0].length : 0;
  // marked passes `prevChar` as one UTF-16 unit; recover the whole code point from `maskedSrc`.
  const start = maskedSrc.length - src.length;
  return [
    start > 0 ? codePointBefore(maskedSrc, start) : prevChar.codePointAt(0),
    raw.codePointAt(open),
    codePointBefore(raw, raw.length - close),
    src.codePointAt(raw.length),
  ].some(isCjk);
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
 * - different match: the extension wins only when a CJK character touches
 *   a delimiter run, and only then are its children parsed.
 * Text without CJK is therefore identical to marked by construction (the
 * extension's own `del` disagrees with GFM on inputs such as `~.~*` and
 * `~*~é`), options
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
        if (!touchesCjk(mine.raw, src, maskedSrc, prevChar)) return false;
        return tokenize.call(this, src, maskedSrc, prevChar);
      } catch (_error) {
        return false;
      }
    };
  }
  return { tokenizer: safeTokenizer } as unknown as MarkedExtension;
}
