import type { MarkedExtension } from 'marked';
import markedCjkFriendly from 'marked-cjk-friendly';

type Tokenize = (...args: unknown[]) => unknown;

/**
 * CJK-friendly emphasis.
 *
 * CommonMark only lets `**` / `*` / `~~` close when the side facing the outer
 * text is whitespace or punctuation, so `` **`code`**后文 `` and
 * `**[链接](url)**后文` stay literal — and while streaming they flicker between
 * bold (tail ends right after `**`) and `**` (the next CJK character arrives).
 * marked-cjk-friendly treats CJK characters like punctuation for that check;
 * ASCII-only input is lexed exactly as before.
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
        return tokenize.apply(this, args);
      } catch (_error) {
        return false;
      }
    };
  }
  return { tokenizer: safeTokenizer } as MarkedExtension;
}
