'use strict';

// Note: `.vue` SFC components (`Markdown.vue`, `MiniNodeRenderer.vue`) are consumed
// through Vite/Webpack ESM (`@ant-design/x-markdown-mini/uni` or `/uni/Markdown.vue`).
// This CommonJS entry exposes the pure Node/CJS view-model helpers for SSR & testing.
var crossPlatform = require('../shared/crossPlatform.js');

exports.prepareUniViewNodes = crossPlatform.prepareUniViewNodes;
exports.resolveCrossPlatform = crossPlatform.resolveCrossPlatform;
exports.splitUniTopEntries = crossPlatform.splitUniTopEntries;
exports.toRichTextCodeNodes = crossPlatform.toRichTextCodeNodes;
exports.toRichTextNodes = crossPlatform.toRichTextNodes;
