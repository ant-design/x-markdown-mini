---
title: Changelog
---

# Changelog

User-facing API, build-output, and behavior changes are tracked here. Migration notes stay under the affected version so upgrades can be checked version by version.

> The site's `/changelog` timeline is generated from this file (`docs-site/scripts/build-changelog.mjs` parses the `## version` / `` `date` `` / `- **type**: …` structure). Add a new block at the top when releasing; `npm run changelog` helps assemble entries from merged PRs. Types are **Breaking** / **Added** / **Fixed** / **Improved**.

## 1.2.4

`2026-12-29`

- **Fixed**: task list items (`- [x]` / `- [ ]` and ordered task lists) lost their checkbox state when rendered on WeChat and Alipay mini-programs (#46). Unordered task items now render an accessible visual checkbox aligned with the bullet column (replacing the bullet dot), ordered task items keep their ordinal marker followed by an inline visual checkbox, custom `checkbox` extension overrides are invoked once without duplication, and streaming animations keep checkboxes atomic without splitting.
- **Fixed**: streaming updates could strip leading indentation on fenced code block lines across chunk boundaries (#45). Code lines now preserve leading spaces consistently between incremental updates.

## 1.2.3

`2026-12-25`

- **Fixed**: streaming typewriter mode could split surrogate pairs, emoji (skin-tone modifiers, ZWJ sequences, regional-indicator flags), combining marks, and `\r\n` across network packet or `maxChunkSize` chunk boundaries, briefly rendering garbled or split characters (#42). Chunk boundaries now stay aligned to full grapheme clusters while holding unconfirmed trailing continuations and flushing complete CJK sentence terminators and newlines immediately; active playback queues also continue smoothly across upstream appends without cancelling and re-segmenting, with callback error recovery and re-entrant `reset()` isolation.

## 1.2.2

`2026-12-24`

- **Fixed**: `cjkFriendly` previously treated any non-ASCII BMP character (`U+0080–U+FFFF`) as CJK-adjacent, causing delimiters next to accented Latin, Cyrillic, emoji, and other non-CJK text (such as `café**(x)**`, `😀**(code)**`, and `~*~é`) to diverge from CommonMark / GFM (#33). Adjacency now checks the exact CJK code-point ranges from `marked-cjk-friendly@0.1.3` (including variation selectors) scoped to the matching delimiter marker, so input without CJK parses identically to `marked`, while split adjacent runs and mixed nested emphasis (such as `**Note:***注意*`, `**“请*注意!*然后继续”**`, and `~~old **中文 version**~~new`) close as expected.

## 1.2.1

`2026-12-14`

- **Fixed**: with the Latex plugin on Alipay, superscripts nested inside a fraction or another superscript (such as `\frac{a^2+b^2}{2}` and `e^{-x^2}`) floated above the baseline (#35). `style.acss` emulated KaTeX's child selectors with descendant selectors, which also matched nested vlists and broke their table layout; the rules now apply only to the direct children the plugin marks. Fractions inside aligned array columns no longer pick up the column alignment either, on both platforms.
- **Fixed**: with the Latex plugin, the radical sign √, stretchy arrows, `\vec`, `\widehat` and other symbols KaTeX draws as SVG were missing on Alipay and WeChat (#35). Mini programs have no svg element, so these symbols became empty nodes; they are now drawn as background images. Background images can't inherit the text color, so a new `svgColor` option sets their color (default `#000`; `\color{}` in the formula wins). Pass a light color for dark mode.

## 1.2.0

`2026-12-10`

- **Added**: emphasis next to Chinese, Japanese or Korean text now renders by default (#30). CommonMark only lets `**` / `*` / `~~` close when the outer side is whitespace or punctuation, so `**“引号”**后文` and `前文**（括号）**后文` stayed literal and flickered while streaming. [marked-cjk-friendly](https://github.com/tats-u/markdown-cjk-friendly) is now built in and treats CJK characters like punctuation for that check; ASCII-only input parses exactly as before. A new `cjkFriendly` option (pass `false`) turns the extension off and restores marked's default emphasis rules. If the extension throws, marked's own rules are used. The main bundle grows by about 11 KB (about 2.5 KB gzip).
- **Fixed**: per-call extensions passed to `renderTokens` / `render` leaked past the end of the call (or of the stream, when streaming), so later parses lost the inner emphasis of nested markup such as `**outer *inner***` (#30). Per-call extensions now run on a separate marked instance, and the shared defaults are restored exactly once the call (or stream) ends.

## 1.1.3

`2026-12-03`

- **Fixed**: while streaming, fenced code blocks were detected in a way that did not follow CommonMark, so a block could be split into several nodes mid-content (#26). A longer fence was closed early by an inner shorter fence (a ``` block inside a ```` block); a fence line with trailing info text (such as ```js) inside a block was treated as a closing fence; and an inline code span (such as ```inline```) was treated as an opening fence. The opening fence length is now tracked and the CommonMark §4.5 closing rules are applied — a closing fence must use the same character, be at least as long, and have only spaces or tabs after it, and a backtick fence with a backtick in its info string is not an opening fence. Fence lines with CRLF line endings are recognized again.
- **Fixed**: with the Latex plugin, an unmatched `$` in the text (such as a price `$5`) hid every inline formula after it (#27). `inlineStart` only checked the first `$` / `\(` and gave up if it was not a valid opening; it now keeps scanning to the next candidate delimiter until a valid inline-math start is found. Works for both LF and CRLF.

## 1.1.2

`2026-12-02`

- **Fixed**: `htmlToMiniNodes` decoded HTML entities in text twice (#24). Text that was already escaped, such as `&amp;lt;div&amp;gt;` (the literal text `&lt;div&gt;`), turned into a real `<div>`, so a code block containing `&lt;div&gt;` showed `<div>`. A numeric entity outside the Unicode range (e.g. `&#99999999;`) made rendering throw a `RangeError`. Entities are now decoded in a single pass, and out-of-range numeric entities are kept as literal text. Correctly escaped entities decode exactly as before.

## 1.1.1

`2026-10-25`

- **Fixed**: the `Latex` plugin did not recognize compact block math (#19). `$$x^2+y^2=z^2$$` on its own line rendered as inline math, and `$$` written directly against `\begin{…}` / `\end{…}` (e.g. `$$\begin{cases} … \end{cases}$$`) was left as raw text and broke tokenization of the inline formula that followed. Both forms now render as display math, including when the delimiters arrive split across streaming chunks. `$$…$$` inside a sentence (`Energy is $$E=mc^2$$ in text.`, `a$$x$$`) stays inline, and two formulas on one line (`$$a$$ and $$b$$`) or in separate paragraphs are no longer merged into a single block (#20).

## 1.1.0

`2026-08-31`

- **Added**: built-in `<details>` support. `<details><summary>…</summary>…</details>` previously rendered as raw text — marked's html tokenizer splits the region at blank lines into several unrelated tokens, so the opening and closing tags leaked around otherwise-rendered content. A built-in block tokenizer now captures the whole region: `<summary>` becomes a plain-text title (tags stripped), the body is lexed as regular block markdown (including blank-line-separated paragraphs and lists), and `<details open>` starts expanded. The bundled `MiniNodeRenderer` (WeChat / Alipay) renders it as a collapsible section — tapping the summary row toggles it, collapsed by default. **Behavior change:** `parse()` / `render()` now emit a new `details` token type and this markdown no longer takes the raw `html` text path; an extension registered as `name: 'details'` still overrides the built-in entirely.
- **Fixed**: per-call extensions passed to `render(props)` / `renderNodes(props)` leaked into later calls. `applyPerCallExtensions` snapshotted `marked.defaults` with a shallow spread, but marked's `use()` mutates the existing `defaults.extensions` container and the `renderer` / `tokenizer` instances **in place**, so the snapshot aliased the very objects it was meant to restore. This previously only triggered when the instance already had `extensions` configured (container already present). All three are now cloned preserving their prototypes.
- **Improved**: the built-in `<details>` tokenizer adds roughly 1.3 KB raw (~0.4 KB gzip) to the main library; `check-bundle` size budgets were raised to match.

## 1.0.2

`2026-07-07`

- **Fixed**: KaTeX formulas fell back to the system font on the Alipay real device. On device `my.loadFontFace` only accepts an https network font whose domain is on the download allowlist; package-local ttf paths and base64 data URIs work only in the simulator (they appeared to work in this repo's own examples only because the examples sync the fonts to the project root). KaTeX fonts now load from a whitelisted CDN (`mdn.alipayobjects.com`, 20 ttf). **Consumers must add the font CDN domain to their mini-program download allowlist.** WeChat keeps its resolvable local `miniprogram_npm` ttf (first) + shared CDN (fallback).
- **Fixed**: whole-page flicker while streaming formulas. `MiniNodeRenderer` re-registered a font-ready callback on every chunk, and the callback fired synchronously once fonts were cached, unmounting/remounting the entire render tree each chunk. Each component instance now reflows at most once, and only when there is a formula, fonts aren't ready yet, and streaming is not in progress.
- **Fixed**: ordered-list markers (e.g. `1.`) wrapped across lines while streaming. The per-character entrance animation split the marker into separate `<text>` boxes, so `1` and `.` broke onto different lines inside the 28rpx-wide marker column. Markers now render as a single `<text>`, matching WeChat.
- **Fixed**: bundlers that honor `package.json#exports` (e.g. Minifish 2.0) couldn't resolve and failed to load the `<markdown>` component. Added `./es/Markdown/index` and `./es/MiniNodeRenderer/index` no-extension subpath export maps (Node's `*` glob does not auto-append extensions).
- **Improved**: removed the inlined base64 font data module (`katex-font-data.js`) and the Alipay-root ttf; the font loader is now shipped once per package root (`shared/loadKatexFonts.js`) instead of inlined into every component wrapper. Smaller package.

## 1.0.1

`2026-07-05`

- **Added**: extensions can override built-in element rendering. When an extension's `name` matches a built-in token type (e.g. `table`, `code`), its `miniRenderer` fully takes over that token's rendering. Previously only `code` supported this; now `table` can be overridden too. Providing only a `miniRenderer` (no `tokenizer`) keeps marked's built-in parsing; returning `null` falls back to the built-in rendering.
- **Fixed**: `\[ … \]` display math was not recognized when it immediately followed a text line (no blank separator). `blockKatex` had no `start`, so the line was absorbed into the paragraph and its `\[`/`\]` degraded to escape tokens; a block `start` now interrupts the paragraph and recognizes the display math.
- **Fixed**: the whole bundle blanked on iOS < 15.4 / older base libraries. The bundled `marked` lexer calls `Array.prototype.at` (`.at(-1)`), which those engines lack, throwing `x.at is not a function` — `tsup` only lowers syntax (not built-in methods) and `es-check` (syntax-only) couldn't catch it. Ships a guarded, non-enumerable `Array/String#at` polyfill loaded before any lexer code, plus a `check-bundle` gate against other un-polyfilled runtime methods.
- **Fixed**: inline code `code` showed spurious gaps mid-word while streaming. The per-character / per-segment entrance animation splits the inline-code text into several leaf `<text>` nodes, and each leaf carried the `md-inline-code` pill's padding, margin and background — so the pills tiled with visible gaps (worst on Alipay, which splits per character).
  - The pill box (background / padding / radius) now paints only on the outer container; the split character leaves use a font-only `md-inline-code-txt` class instead (Alipay `<text>` does not inherit font-family, so the monospace font must stay on the leaf). Fixed on both WeChat and Alipay.

## 1.0.0

`2026-07-03`

- **Breaking**: `XMarkdownMiniOptions` collapsed. `lexerOptions` / top-level `extensions` / `plugins` are gone, replaced by a single `options: { gfm?, breaks?, extensions? }` bag. The `Plugin` type is removed.
  - Migration: `{ extensions: [...] }` → `{ options: { extensions: [...] } }`; `{ plugins: [Latex(), CodeHighlight()] }` → `{ options: { extensions: [Latex(), CodeHighlight()] } }`; `{ lexerOptions: { gfm } }` → `{ options: { gfm } }`.
- **Breaking**: the bundled `<markdown />` component renames its `plugins` prop to `extensions`.
- **Added**: `MarkedConfig` exported, describing the constructor's marked-side configuration bag.
- **Added**: bundle marked's lexer into the build. Full ESM bundle around 103 KB / ~25 KB gzip.
- **Added**: streaming incremental parsing — committed blocks are cached as `stableNodes`, only the tail is re-lexed.
- **Added**: WeChat / Alipay `PlatformRenderer`, exposing platform capabilities and the token-to-node entry point.
- **Added**: `XMarkdownExtension` interface — colocates the tokenizer and its `miniRenderer` on a single object. `tokenRenderers` is retained as a fallback.
- **Fixed**: animation-class merge bug — with `animation` enabled, block-level nodes no longer drop their semantic class.
- **Improved**: when `chunkDelay = charDelay = 0`, skip the setTimeout chain and push synchronously.
- **Improved**: emit semantic `<strong>` / `<em>` instead of `<b>` / `<i>`.
