import type { MarkedExtension } from 'marked';
import markedCjkFriendly from 'marked-cjk-friendly';

type Tokenize = (...args: unknown[]) => unknown;

// Han, kana, Hangul, Bopomofo, CJK symbols / punctuation and fullwidth forms, plus astral Han.
const CJK_CHAR =
  /[\u1100-\u11FF\u2E80-\u2FDF\u3000-\u303F\u3040-\u30FF\u3100-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uA960-\uA97F\uAC00-\uD7FF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]|[\uD840-\uD87F][\uDC00-\uDFFF]/;

/**
 * Whether a CJK character sits next to one of the token's delimiter runs, i.e.
 * whether the CJK-friendly flanking rules can decide differently at all.
 */
function touchesCjk(raw: string, src: string, prevChar: string): boolean {
  const openMatch = /^[*_~]+/.exec(raw);
  const closeMatch = /[*_~]+$/.exec(raw);
  const open = openMatch ? openMatch[0].length : 0;
  const close = closeMatch ? closeMatch[0].length : 0;
  return [
    prevChar.slice(-2),
    raw.slice(open, open + 2),
    raw.slice(Math.max(open, raw.length - close - 2), raw.length - close),
    src.slice(raw.length, raw.length + 2),
  ].some((chars) => CJK_CHAR.test(chars));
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
 * Its token is only used when a CJK character touches a delimiter run; for
 * everything else marked's own tokenizer decides. That keeps ASCII-only input
 * identical by construction — the extension's own `del` disagrees with GFM on
 * inputs such as `~.~*` — and leaves options such as `pedantic` untouched.
 *
 * Its tokenizers mirror marked internals, so every failure degrades to marked's
 * own behaviour instead of breaking the render: if the factory throws, no
 * override is registered; if a tokenizer throws, it returns `false`, which
 * makes marked fall back to its built-in tokenizer.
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
    safeTokenizer[name] = function (this: unknown, ...args: unknown[]) {
      try {
        const token = tokenize.apply(this, args) as { raw?: unknown } | undefined;
        const src = String(args[0]);
        const prevChar = typeof args[2] === 'string' ? args[2] : '';
        return token && typeof token.raw === 'string' && touchesCjk(token.raw, src, prevChar)
          ? token
          : false;
      } catch (_error) {
        return false;
      }
    };
  }
  return { tokenizer: safeTokenizer } as MarkedExtension;
}
