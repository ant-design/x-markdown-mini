/// <reference path="./ambient.d.ts" />
import * as React from 'react';
import { View, Text, Image, ScrollView, RichText } from '@tarojs/components';
import * as TaroNs from '@tarojs/taro';
import { XMarkdownMini } from '../../index.js';
import type {
  CodeHeaderRenderer,
  MarkedExtension,
  MiniNode,
  PlatformInput,
  StreamingConfig,
  StreamingFixup,
  TableHeaderRenderer,
  XMarkdownExtension,
} from '../../index.js';
import {
  createTextAnimationState,
  flattenInlineNodes,
  reconcileTextAnimation,
  resetTextAnimation,
  resolveLinkHref,
} from '../shared/flattenInline.js';
import { ensureKatexFontsPreferCdn } from '../shared/loadKatexFonts.js';
import {
  COPY_ICON_SRC,
  classOfNode,
  copyPayloadOfNode,
  copyTextWithFeedback,
  getTableShadowState,
  hasAnyTableNodes,
  hasKatexNodes,
  isAlipayFamilyHost,
  isBrNode,
  isCopyNode,
  isCustomSlotNode,
  isDetailsNode,
  isHrNode,
  isImgNode,
  isInlineNode,
  isKatexNode,
  isListItemNode,
  isMarkerNode,
  isPreNode,
  isRichInlineNode,
  isTableNode,
  isTextNode,
  leftShadowClass,
  measureTablesFromHost,
  resolveCrossPlatform,
  resolveDetailsOpen,
  rightShadowClass,
  segClassOfNode,
  srcOfNode,
  styleOfNode,
  summaryOfNode,
  toRichTextCodeNodes,
  toRichTextNodes,
  unwrapStandaloneSlotParagraph,
  valueOfNode,
  type CrossPlatformRenderMode,
  type TableShadowState,
} from '../shared/crossPlatform.js';

export type { CrossPlatformRenderMode };

export type TaroCustomComponent = (props: { node: MiniNode }) => any;

export type TaroCustomComponentsInput =
  | string[]
  | Record<string, TaroCustomComponent>;

export interface TaroMiniNodeRendererProps {
  /** Flattened MiniNode[] tree produced by `renderNodes` + `flattenInlineNodes`. */
  nodes: MiniNode[];
  /** Allow text selection inside rendered nodes (default `true`). */
  selectable?: boolean;
  /** Enable streaming block & character fade-in animations (default `false`). */
  animation?: boolean;
  /** Rendering mode: `'native'` (default) or `'richtext'` escape-hatch / static-list mode. */
  renderMode?: CrossPlatformRenderMode;
  /** Custom component tag map or whitelist. */
  components?: TaroCustomComponentsInput | null;
  /** Optional custom slot renderer when `components` is passed as `string[]`. */
  renderSlot?: (node: MiniNode) => any;
  /** Node tap callback. */
  onTap?: (event: any, node?: MiniNode) => void;
  /** Intercept link taps; return `false` to skip default clipboard copy + toast. */
  onLinkTap?: (href: string, node: MiniNode, event?: any) => boolean | void;
  /** Intercept code/table copy actions; return `false` to skip default clipboard copy + toast. */
  onCopy?: (text: string) => boolean | void;
}

export interface TaroMarkdownProps {
  /** Markdown text (full document or cumulative streaming text). */
  content: string;
  /** Target platform override; defaults to `'auto'` (auto-detects `dd/my/tt/ks/swan/qq/xhs/wx`). */
  platform?: PlatformInput;
  /** Streaming configuration (`false` | `true` | `StreamingConfig`). */
  streaming?: false | true | StreamingConfig;
  /** Tail auto-completion strategy during streaming (default `'remend'`). */
  streamingFixup?: StreamingFixup;
  /** Allow text selection (default `true`). */
  selectable?: boolean;
  /** GFM tables, strikethrough, task lists (default `true`). */
  gfm?: boolean;
  /** Convert soft line breaks `\n` into `<br>` (default `false`). */
  breaks?: boolean;
  /** CJK-friendly emphasis parsing (default `true`). */
  cjkFriendly?: boolean;
  /** Root container class name. */
  className?: string;
  /** Root container inline style. */
  style?: string | Record<string, string | number>;
  /** On-demand extensions (e.g. `[Latex(), CodeHighlight()]`) — zero bundle cost when omitted. */
  extensions?: (XMarkdownExtension | MarkedExtension)[] | null;
  /** Custom component tag map (`{ 'my-card': MyCard }`) or tag whitelist (`['my-card']`). */
  components?: TaroCustomComponentsInput | null;
  /** Optional custom slot renderer when `components` is passed as `string[]`. */
  renderSlot?: (node: MiniNode) => any;
  /** Code-block header bar config (`true` | `false` | custom renderer). */
  codeBlock?: { header?: boolean | CodeHeaderRenderer };
  /** Table header bar config (`true` | `false` | custom renderer). */
  table?: { header?: boolean | TableHeaderRenderer };
  /**
   * Rendering mode:
   * - `'native'` (default): full interactive `<View>/<Text>/<ScrollView>` tree with per-char animation & slots.
   * - `'richtext'`: escape hatch & historical-message accelerator using styled `<RichText>` node arrays.
   */
  renderMode?: CrossPlatformRenderMode;
  onRenderStart?: () => void;
  onRenderProgress?: (payload: { markdown: string }) => void;
  onRenderComplete?: () => void;
  onTap?: (event: any, node?: MiniNode) => void;
  /** Intercept link taps; return `false` to skip default clipboard copy + toast. */
  onLinkTap?: (href: string, node: MiniNode, event?: any) => boolean | void;
  /** Intercept code/table copy actions; return `false` to skip default clipboard copy + toast. */
  onCopy?: (text: string) => boolean | void;
}

function getTaroApi(): any {
  const ns = TaroNs as any;
  return (ns && ns.default) || ns || null;
}

function extractSlotConfig(input: TaroCustomComponentsInput | null | undefined): {
  tags: string[];
  map: Record<string, TaroCustomComponent>;
} {
  if (!input) return { tags: [], map: {} };
  if (Array.isArray(input)) {
    return { tags: input.slice(), map: {} };
  }
  const keys = Object.keys(input);
  return { tags: keys, map: input };
}

const h = React.createElement;
let nextTaroInstanceId = 0;

export function MiniNodeRenderer(props: TaroMiniNodeRendererProps): any {
  const nodes = props.nodes || [];
  const selectable = props.selectable !== false;
  const animation = !!props.animation;
  const renderMode: CrossPlatformRenderMode = props.renderMode === 'richtext' ? 'richtext' : 'native';
  const avoidNestedText = isAlipayFamilyHost();

  const tablePrefixRef = React.useRef<string>('');
  if (!tablePrefixRef.current) {
    nextTaroInstanceId += 1;
    tablePrefixRef.current = 't' + nextTaroInstanceId + '-';
  }
  const tableKeyPrefix = tablePrefixRef.current;

  const slotConfig = React.useMemo(() => extractSlotConfig(props.components), [props.components]);
  const [detailsOpen, setDetailsOpen] = React.useState<Record<string, boolean>>({});
  const [tableShadows, setTableShadows] = React.useState<Record<string, TableShadowState>>({});

  const viewportWidthsRef = React.useRef<Record<string, number>>({});
  const contentWidthsRef = React.useRef<Record<string, number>>({});
  const measureTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (measureTimerRef.current !== null) {
        clearTimeout(measureTimerRef.current);
        measureTimerRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (hasKatexNodes(nodes)) {
      ensureKatexFontsPreferCdn();
    }
    if (measureTimerRef.current !== null) {
      clearTimeout(measureTimerRef.current);
      measureTimerRef.current = null;
    }
    if (!hasAnyTableNodes(nodes)) return;
    measureTimerRef.current = setTimeout(() => {
      measureTimerRef.current = null;
      if (!mountedRef.current) return;
      measureTablesFromHost(
        (geo) => {
          if (!mountedRef.current) return;
          viewportWidthsRef.current = geo.viewportWidths;
          contentWidthsRef.current = geo.contentWidths;
          setTableShadows(geo.shadows);
        },
        { fallbackApi: getTaroApi(), keyPrefix: tableKeyPrefix },
      );
    }, 160);
  }, [nodes, tableKeyPrefix]);

  const handleCopy = (e: any, payload: string): void => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    copyTextWithFeedback(payload, {
      successTitle: '已复制',
      fallbackApi: getTaroApi(),
      onCopy: props.onCopy,
    });
  };

  const handleNodeTap = (e: any, node: MiniNode): void => {
    // Stop propagation unconditionally to match native WeChat/Alipay catch:tap / catchTap
    // so tapping a nested child fires onTap once rather than bubbling through ancestors.
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    const href = resolveLinkHref(node);
    if (href) {
      const intercepted =
        typeof props.onLinkTap === 'function' ? props.onLinkTap(href, node, e) : undefined;
      if (intercepted !== false) {
        copyTextWithFeedback(href, {
          successTitle: '链接已复制',
          fallbackApi: getTaroApi(),
        });
      }
    }
    if (typeof props.onTap === 'function') {
      props.onTap(e, node);
    }
  };

  const handleToggleDetails = (e: any, pathKey: string, node: MiniNode): void => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    setDetailsOpen((prev) => {
      const current = resolveDetailsOpen(prev, pathKey, node);
      const next: Record<string, boolean> = Object.assign({}, prev);
      next[pathKey] = !current;
      return next;
    });
  };

  const handleTableScroll = (tableKey: string, e: any): void => {
    const detail = (e && e.detail) || {};
    const viewportWidth = viewportWidthsRef.current[tableKey] || 0;
    const scrollLeft = Number(detail.scrollLeft) || 0;
    const eventScrollWidth = Number(detail.scrollWidth) || 0;
    const scrollWidth = eventScrollWidth || contentWidthsRef.current[tableKey] || viewportWidth;
    if (eventScrollWidth) contentWidthsRef.current[tableKey] = eventScrollWidth;
    const nextState = getTableShadowState(scrollLeft, scrollWidth, viewportWidth);
    setTableShadows((prev) => {
      const cur = prev[tableKey];
      if (cur && cur.left === nextState.left && cur.right === nextState.right) return prev;
      const next: Record<string, TableShadowState> = Object.assign({}, prev);
      next[tableKey] = nextState;
      return next;
    });
  };

  const renderHeaderBar = (
    headerNodes: MiniNode[] | undefined,
    barClass: string,
    pathPrefix: string,
  ): any => {
    if (!headerNodes || headerNodes.length === 0) return null;
    return h(
      View,
      { className: barClass },
      headerNodes.map((item, hi) => {
        const key = item.k !== undefined ? item.k : hi;
        if (isTextNode(item.name)) {
          return h(Text, { key, className: classOfNode(item) }, valueOfNode(item));
        }
        if (isCopyNode(item.name)) {
          const payload = copyPayloadOfNode(item);
          return h(Image, {
            key,
            className: classOfNode(item) || 'md-copy-icon',
            src: COPY_ICON_SRC,
            onClick: (e: any) => handleCopy(e, payload),
          });
        }
        return h(
          View,
          { key, className: classOfNode(item), style: styleOfNode(item) || undefined },
          item.children ? renderNativeList(item.children, pathPrefix + '-h' + hi, false) : null,
        );
      }),
    );
  };

  const renderCustomSlot = (node: MiniNode, key: string | number): any => {
    const CustomComp = slotConfig.map[node.name];
    if (CustomComp) {
      return h(CustomComp, { key, node });
    }
    if (typeof props.renderSlot === 'function') {
      return h(React.Fragment, { key }, props.renderSlot(node));
    }
    return null;
  };

  const renderCodeCard = (
    node: MiniNode,
    key: string | number,
    pathKey: string,
    useRichBody: boolean,
  ): any => {
    return h(
      View,
      {
        key,
        className: 'md-codeblock' + (node.animate ? ' md-animate-block' : ''),
      },
      renderHeaderBar(node.header, 'md-codeblock-bar', pathKey),
      h(
        ScrollView,
        { scrollX: true, className: 'md-code-block' },
        useRichBody
          ? h(RichText, {
              nodes: toRichTextCodeNodes(node.children),
              userSelect: selectable,
            })
          : node.children
            ? renderNativeList(node.children, pathKey, false)
            : null,
      ),
    );
  };

  const renderTableCard = (
    node: MiniNode,
    key: string | number,
    rawKey: string,
    useRichBody: boolean,
  ): any => {
    const tableKey = tableKeyPrefix + rawKey;
    const leftCls = leftShadowClass(tableShadows, tableKey);
    const rightCls = rightShadowClass(tableShadows, tableKey);
    return h(
      View,
      {
        key,
        className: 'md-tableblock' + (node.animate ? ' md-animate-block' : ''),
      },
      renderHeaderBar(node.header, 'md-tableblock-bar', 'tbl-' + tableKey),
      h(
        View,
        { className: 'markdownx-table-content' },
        h(View, {
          className:
            'markdownx-edge-shadow markdownx-edge-shadow-left' + (leftCls ? ' ' + leftCls : ''),
        }),
        h(View, {
          className:
            'markdownx-edge-shadow markdownx-edge-shadow-right' + (rightCls ? ' ' + rightCls : ''),
        }),
        h(
          ScrollView,
          {
            scrollX: true,
            className: 'md-table-scroll',
            'data-table-key': tableKey,
            onScroll: (e: any) => handleTableScroll(tableKey, e),
          },
          useRichBody
            ? h(
                View,
                { 'data-table-key': tableKey },
                h(RichText, {
                  nodes: toRichTextNodes([node], { styled: true }),
                  userSelect: selectable,
                }),
              )
            : h(
                View,
                {
                  className: classOfNode(node),
                  style: styleOfNode(node) || undefined,
                  'data-table-key': tableKey,
                },
                (node.children || []).map((row, ri) =>
                  h(
                    View,
                    {
                      key: row.k !== undefined ? row.k : ri,
                      className: classOfNode(row),
                      style: styleOfNode(row) || undefined,
                    },
                    (row.children || []).map((cell, ci) =>
                      h(
                        View,
                        {
                          key: cell.k !== undefined ? cell.k : ci,
                          className: classOfNode(cell),
                          style: styleOfNode(cell) || undefined,
                        },
                        cell.children
                          ? renderNativeList(
                              cell.children,
                              'tbl-' + rawKey + '-' + ri + '-' + ci,
                              false,
                            )
                          : null,
                      ),
                    ),
                  ),
                ),
              ),
        ),
      ),
    );
  };

  const renderNativeNode = (
    node: MiniNode,
    index: number,
    pathPrefix: string,
    animEnabled: boolean,
  ): any => {
    const key = node.k !== undefined ? node.k : index;
    const pathKey = pathPrefix ? pathPrefix + '-' + index : String(index);

    if (node.name === 'a') {
      if (animEnabled && node.animationSegments) {
        const outerType = avoidNestedText ? View : Text;
        const outerCls = avoidNestedText
          ? 'md-anim-text ' + classOfNode(node)
          : classOfNode(node);
        return h(
          outerType,
          {
            key,
            className: outerCls,
            style: styleOfNode(node) || undefined,
            selectable: avoidNestedText ? undefined : selectable,
            onClick: (e: any) => handleNodeTap(e, node),
          },
          node.animationSegments.map((seg) =>
            h(
              Text,
              {
                key: seg.k,
                className: segClassOfNode(node) + (seg.animate ? ' md-anim-char' : ''),
                style: seg.style || undefined,
                selectable: avoidNestedText ? selectable : undefined,
              },
              seg.value,
            ),
          ),
        );
      }
      return h(
        Text,
        {
          key,
          className: classOfNode(node),
          style: styleOfNode(node) || undefined,
          selectable,
          onClick: (e: any) => handleNodeTap(e, node),
        },
        valueOfNode(node),
      );
    }

    if (isTextNode(node.name)) {
      if (animEnabled && node.animationSegments && !isMarkerNode(node)) {
        const outerType = avoidNestedText ? View : Text;
        const outerCls = avoidNestedText
          ? 'md-anim-text ' + classOfNode(node)
          : classOfNode(node);
        return h(
          outerType,
          {
            key,
            className: outerCls,
            style: styleOfNode(node) || undefined,
            selectable: avoidNestedText ? undefined : selectable,
          },
          node.animationSegments.map((seg) =>
            h(
              Text,
              {
                key: seg.k,
                className: segClassOfNode(node) + (seg.animate ? ' md-anim-char' : ''),
                style: seg.style || undefined,
                selectable: avoidNestedText ? selectable : undefined,
              },
              seg.value,
            ),
          ),
        );
      }
      return h(
        Text,
        {
          key,
          className: classOfNode(node),
          style: styleOfNode(node) || undefined,
          selectable,
        },
        valueOfNode(node),
      );
    }

    if (isBrNode(node.name)) {
      return h(Text, { key }, '\n');
    }

    if (isHrNode(node.name)) {
      return h(View, { key, className: classOfNode(node) });
    }

    if (isImgNode(node.name)) {
      return h(Image, {
        key,
        className: classOfNode(node),
        style: styleOfNode(node) || undefined,
        src: srcOfNode(node),
        mode: 'widthFix',
        onClick: (e: any) => handleNodeTap(e, node),
      });
    }

    if (isKatexNode(node)) {
      return h(RichText, {
        key,
        className: classOfNode(node),
        style: styleOfNode(node) || undefined,
        nodes: toRichTextNodes(node.children),
        userSelect: selectable,
      });
    }

    if (isPreNode(node.name)) {
      return renderCodeCard(node, key, pathKey, false);
    }

    if (isTableNode(node.name)) {
      return renderTableCard(node, key, pathKey, false);
    }

    if (isDetailsNode(node.name)) {
      const open = resolveDetailsOpen(detailsOpen, pathKey, node);
      return h(
        View,
        { key, className: classOfNode(node) },
        h(
          View,
          {
            className: 'md-details-summary',
            onClick: (e: any) => handleToggleDetails(e, pathKey, node),
          },
          h(
            Text,
            { className: 'md-details-arrow' + (open ? ' md-details-arrow--open' : '') },
            '▶',
          ),
          h(Text, { className: 'md-details-summary-text' }, summaryOfNode(node)),
        ),
        open
          ? h(
              View,
              { className: 'md-details-body' },
              node.children ? renderNativeList(node.children, pathKey, animEnabled) : null,
            )
          : null,
      );
    }

    if (isInlineNode(node.name) && !isRichInlineNode(node)) {
      const outerType = avoidNestedText ? View : Text;
      const outerCls = avoidNestedText
        ? 'md-anim-text ' + classOfNode(node)
        : classOfNode(node);
      return h(
        outerType,
        {
          key,
          className: outerCls,
          style: styleOfNode(node) || undefined,
          selectable: avoidNestedText ? undefined : selectable,
          onClick: (e: any) => handleNodeTap(e, node),
        },
        (node.children || []).map((c, ci) =>
          h(
            Text,
            {
              key: c.k !== undefined ? c.k : ci,
              className: classOfNode(c),
              selectable: avoidNestedText ? selectable : undefined,
            },
            valueOfNode(c),
          ),
        ),
      );
    }

    if (isCustomSlotNode(node.name, slotConfig.tags)) {
      return renderCustomSlot(node, key);
    }

    if (isListItemNode(node)) {
      return h(
        View,
        {
          key,
          className: classOfNode(node),
          style: styleOfNode(node) || undefined,
          onClick: (e: any) => handleNodeTap(e, node),
        },
        (node.children || []).map((li, lii) => {
          const liKey = li.k !== undefined ? li.k : lii;
          if (isTextNode(li.name)) {
            return h(
              Text,
              {
                key: liKey,
                className: classOfNode(li),
                selectable,
              },
              valueOfNode(li),
            );
          }
          return h(
            View,
            {
              key: liKey,
              className: classOfNode(li),
              style: styleOfNode(li) || undefined,
            },
            li.children ? renderNativeList(li.children, pathKey + '-' + lii, animEnabled) : null,
          );
        }),
      );
    }

    return h(
      View,
      {
        key,
        className: classOfNode(node),
        style: styleOfNode(node) || undefined,
        onClick: (e: any) => handleNodeTap(e, node),
      },
      node.children ? renderNativeList(node.children, pathKey, animEnabled) : null,
    );
  };

  function renderNativeList(list: MiniNode[], pathPrefix: string, animEnabled: boolean): any[] {
    return list.map((n, idx) => renderNativeNode(n, idx, pathPrefix, animEnabled));
  }

  // Safeguard #2: `renderMode="richtext"` batches regular blocks into styled `<RichText>` node
  // arrays while keeping code-block copy bars, horizontal table scroll wrappers, and custom slots.
  if (renderMode === 'richtext') {
    const elements: any[] = [];
    let batch: MiniNode[] = [];
    let batchStart = 0;

    const flushBatch = (): void => {
      if (batch.length === 0) return;
      elements.push(
        h(RichText, {
          key: 'rt-' + batchStart,
          nodes: toRichTextNodes(batch, { styled: true }),
          userSelect: selectable,
        }),
      );
      batch = [];
    };

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const key = node.k !== undefined ? node.k : i;
      const slotNode = isCustomSlotNode(node.name, slotConfig.tags)
        ? node
        : unwrapStandaloneSlotParagraph(node, slotConfig.tags);
      if (slotNode) {
        flushBatch();
        elements.push(renderCustomSlot(slotNode, key));
      } else if (isPreNode(node.name)) {
        flushBatch();
        elements.push(renderCodeCard(node, key, String(i), true));
      } else if (isTableNode(node.name)) {
        flushBatch();
        elements.push(renderTableCard(node, key, String(i), true));
      } else {
        if (batch.length === 0) batchStart = i;
        batch.push(node);
      }
    }
    flushBatch();
    return h(React.Fragment, null, elements);
  }

  return h(React.Fragment, null, renderNativeList(nodes, '', animation));
}

export function Markdown(props: TaroMarkdownProps): any {
  const selectable = props.selectable !== false;
  const renderMode: CrossPlatformRenderMode = props.renderMode === 'richtext' ? 'richtext' : 'native';
  const streamConfig = props.streaming === undefined ? false : props.streaming;
  const animation =
    renderMode !== 'richtext' &&
    (streamConfig === true ||
      (!!streamConfig &&
        typeof streamConfig === 'object' &&
        streamConfig.enableAnimation !== false));

  const slotTags = React.useMemo(() => extractSlotConfig(props.components).tags, [props.components]);
  const slotTagsKey = slotTags.join('\u0000');
  const codeHeader = props.codeBlock && props.codeBlock.header;
  const tableHeader = props.table && props.table.header;

  // Track non-primitive header option identity so toggling `header: true <-> false <-> fn`
  // reliably triggers an instance rebuild inside the effect.
  const headerRevRef = React.useRef<{ code: unknown; table: unknown; rev: number }>({
    code: codeHeader,
    table: tableHeader,
    rev: 0,
  });
  if (
    !Object.is(headerRevRef.current.code, codeHeader) ||
    !Object.is(headerRevRef.current.table, tableHeader)
  ) {
    headerRevRef.current = {
      code: codeHeader,
      table: tableHeader,
      rev: headerRevRef.current.rev + 1,
    };
  }

  const currentInstanceKey =
    slotTagsKey +
    '|' +
    String(props.cjkFriendly) +
    '|' +
    String(props.streamingFixup) +
    '|' +
    String(headerRevRef.current.rev);

  const [nodes, setNodes] = React.useState<MiniNode[]>([]);
  const mdRef = React.useRef<XMarkdownMini | null>(null);
  const instanceKeyRef = React.useRef<string>('');
  const animStateRef = React.useRef(createTextAnimationState());

  React.useEffect(() => {
    return () => {
      if (mdRef.current) {
        mdRef.current.reset();
        mdRef.current = null;
      }
      resetTextAnimation(animStateRef.current);
    };
  }, []);

  React.useEffect(() => {
    // Lazily instantiate/rebuild inside useEffect so React 18 <StrictMode> double-invoke
    // (mount -> cleanup -> remount without re-running render body) cleanly recreates `mdRef`.
    if (!mdRef.current || instanceKeyRef.current !== currentInstanceKey) {
      if (mdRef.current) mdRef.current.reset();
      resetTextAnimation(animStateRef.current);
      mdRef.current = new XMarkdownMini({
        escapeText: false,
        components: slotTags,
        streamingFixup: props.streamingFixup,
        cjkFriendly: props.cjkFriendly,
        codeBlock: props.codeBlock,
        table: props.table,
      });
      instanceKeyRef.current = currentInstanceKey;
    }

    const md = mdRef.current;
    const resolvedPlatform = resolveCrossPlatform(props.platform);
    const isFinalStreamChunk =
      typeof streamConfig === 'object' && streamConfig !== null && !streamConfig.hasNextChunk;

    md.renderNodes({
      content: props.content || '',
      platform: resolvedPlatform,
      streaming: streamConfig,
      selectable,
      gfm: props.gfm,
      breaks: props.breaks,
      extensions: props.extensions || undefined,
      onRenderStart: props.onRenderStart,
      onRenderProgress: props.onRenderProgress,
      onRenderComplete: props.onRenderComplete,
      onPatch: (nextNodes: MiniNode[]) => {
        const flat = flattenInlineNodes(nextNodes);
        if (!animation) {
          resetTextAnimation(animStateRef.current);
          setNodes(flat);
          return;
        }
        setNodes(
          reconcileTextAnimation(flat, animStateRef.current, Date.now(), isFinalStreamChunk),
        );
      },
    });
  }, [
    props.content,
    props.platform,
    streamConfig,
    selectable,
    props.gfm,
    props.breaks,
    props.extensions,
    animation,
    currentInstanceKey,
  ]);

  const rootClass = props.className ? 'md-root ' + props.className : 'md-root';

  return h(
    View,
    { className: rootClass, style: props.style },
    h(MiniNodeRenderer, {
      nodes,
      selectable,
      animation,
      renderMode,
      components: props.components,
      renderSlot: props.renderSlot,
      onTap: props.onTap,
      onLinkTap: props.onLinkTap,
      onCopy: props.onCopy,
    }),
  );
}

export default Markdown;
