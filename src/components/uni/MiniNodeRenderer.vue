<template>
  <view>
    <block v-for="item in viewNodes" :key="item.key">
      <view
        v-if="item.kind === 'a' && item.segments && item.avoidNestedText"
        :class="item.cls"
        :style="item.sty"
        @click.stop="_tap(item.raw)"
      ><text
          v-for="seg in item.segments"
          :key="seg.key"
          :class="seg.cls"
          :style="seg.sty"
          :selectable="selectable"
        >{{ seg.val }}</text></view>

      <text
        v-else-if="item.kind === 'a' && item.segments"
        :class="item.cls"
        :style="item.sty"
        :selectable="selectable"
        @click.stop="_tap(item.raw)"
      ><text
          v-for="seg in item.segments"
          :key="seg.key"
          :class="seg.cls"
          :style="seg.sty"
        >{{ seg.val }}</text></text>

      <text
        v-else-if="item.kind === 'a'"
        :class="item.cls"
        :style="item.sty"
        :selectable="selectable"
        @click.stop="_tap(item.raw)"
      >{{ item.val }}</text>

      <view
        v-else-if="item.kind === 'text' && item.segments && item.avoidNestedText"
        :class="item.cls"
        :style="item.sty"
      ><text
          v-for="seg in item.segments"
          :key="seg.key"
          :class="seg.cls"
          :style="seg.sty"
          :selectable="selectable"
        >{{ seg.val }}</text></view>

      <text
        v-else-if="item.kind === 'text' && item.segments"
        :class="item.cls"
        :style="item.sty"
        :selectable="selectable"
      ><text
          v-for="seg in item.segments"
          :key="seg.key"
          :class="seg.cls"
          :style="seg.sty"
        >{{ seg.val }}</text></text>

      <text
        v-else-if="item.kind === 'text'"
        :class="item.cls"
        :style="item.sty"
        :selectable="selectable"
      >{{ item.val }}</text>

      <text v-else-if="item.kind === 'br'">{{ '\n' }}</text>

      <view v-else-if="item.kind === 'hr'" :class="item.cls" />

      <image
        v-else-if="item.kind === 'img'"
        :class="item.cls"
        :style="item.sty"
        :src="item.src"
        mode="widthFix"
        @click.stop="_tap(item.raw)"
      />

      <rich-text
        v-else-if="item.kind === 'katex' || item.kind === 'richtext'"
        :class="item.cls"
        :style="item.sty"
        :nodes="item.richNodes"
        :user-select="selectable"
      />

      <view v-else-if="item.kind === 'pre'" :class="item.cls">
        <view v-if="item.headerItems.length" class="md-codeblock-bar">
          <block v-for="h in item.headerItems" :key="h.key">
            <text v-if="h.kind === 'text'" :class="h.cls">{{ h.val }}</text>
            <image
              v-else-if="h.kind === 'copy'"
              :class="h.cls"
              :src="h.src"
              @click.stop="_copy(h.copy)"
            />
            <view v-else :class="h.cls" :style="h.sty">
              <MiniNodeRenderer
                v-if="h.children.length"
                :nodes="h.children"
                :selectable="selectable"
                :animation="false"
                :slot-components="slotComponents"
                :before-link-tap="beforeLinkTap"
                :before-copy="beforeCopy"
                @tap="_forwardTap"
                @link-tap="_forwardLinkTap"
                @copy="_forwardCopy"
                @slot-tap="_forwardSlotTap"
              />
            </view>
          </block>
        </view>
        <scroll-view scroll-x class="md-code-block">
          <rich-text v-if="item.useRichBody" :nodes="item.richNodes" :user-select="selectable" />
          <MiniNodeRenderer
            v-else-if="item.children.length"
            :nodes="item.children"
            :selectable="selectable"
            :animation="false"
            :slot-components="slotComponents"
            :before-link-tap="beforeLinkTap"
            :before-copy="beforeCopy"
            @tap="_forwardTap"
            @link-tap="_forwardLinkTap"
            @copy="_forwardCopy"
            @slot-tap="_forwardSlotTap"
          />
        </scroll-view>
      </view>

      <view v-else-if="item.kind === 'table'" :class="item.cls">
        <view v-if="item.headerItems.length" class="md-tableblock-bar">
          <block v-for="h in item.headerItems" :key="h.key">
            <text v-if="h.kind === 'text'" :class="h.cls">{{ h.val }}</text>
            <image
              v-else-if="h.kind === 'copy'"
              :class="h.cls"
              :src="h.src"
              @click.stop="_copy(h.copy)"
            />
            <view v-else :class="h.cls" :style="h.sty">
              <MiniNodeRenderer
                v-if="h.children.length"
                :nodes="h.children"
                :selectable="selectable"
                :animation="false"
                :slot-components="slotComponents"
                :before-link-tap="beforeLinkTap"
                :before-copy="beforeCopy"
                @tap="_forwardTap"
                @link-tap="_forwardLinkTap"
                @copy="_forwardCopy"
                @slot-tap="_forwardSlotTap"
              />
            </view>
          </block>
        </view>
        <view class="markdownx-table-content">
          <view :class="item.leftShadowCls" />
          <view :class="item.rightShadowCls" />
          <scroll-view
            scroll-x
            class="md-table-scroll"
            :data-table-key="item.tableKey"
            @scroll="_tableScroll(item.tableKey, $event)"
          >
            <view v-if="item.useRichBody" :data-table-key="item.tableKey">
              <rich-text :nodes="item.richNodes" :user-select="selectable" />
            </view>
            <view
              v-else
              :class="item.tableCls"
              :style="item.sty"
              :data-table-key="item.tableKey"
            >
              <view
                v-for="row in item.rows"
                :key="row.key"
                :class="row.cls"
                :style="row.sty"
              >
                <view
                  v-for="cell in row.cells"
                  :key="cell.key"
                  :class="cell.cls"
                  :style="cell.sty"
                >
                  <MiniNodeRenderer
                    v-if="cell.children.length"
                    :nodes="cell.children"
                    :selectable="selectable"
                    :animation="false"
                    :slot-components="slotComponents"
                    :before-link-tap="beforeLinkTap"
                    :before-copy="beforeCopy"
                    @tap="_forwardTap"
                    @link-tap="_forwardLinkTap"
                    @copy="_forwardCopy"
                    @slot-tap="_forwardSlotTap"
                  />
                </view>
              </view>
            </view>
          </scroll-view>
        </view>
      </view>

      <view v-else-if="item.kind === 'details'" :class="item.cls">
        <view
          class="md-details-summary"
          @click.stop="_toggleDetails(item.detailsKey, item.raw)"
        >
          <text :class="item.arrowCls">▶</text>
          <text class="md-details-summary-text">{{ item.summary }}</text>
        </view>
        <view v-if="item.open" class="md-details-body">
          <MiniNodeRenderer
            v-if="item.children.length"
            :nodes="item.children"
            :selectable="selectable"
            :animation="animation"
            :slot-components="slotComponents"
            :before-link-tap="beforeLinkTap"
            :before-copy="beforeCopy"
            @tap="_forwardTap"
            @link-tap="_forwardLinkTap"
            @copy="_forwardCopy"
            @slot-tap="_forwardSlotTap"
          />
        </view>
      </view>

      <view
        v-else-if="item.kind === 'inline' && item.avoidNestedText"
        :class="item.cls"
        :style="item.sty"
        @click.stop="_tap(item.raw)"
      >
        <text
          v-for="run in item.inlineRuns"
          :key="run.key"
          :class="run.cls"
          :selectable="selectable"
        >{{ run.val }}</text>
      </view>

      <text
        v-else-if="item.kind === 'inline'"
        :class="item.cls"
        :style="item.sty"
        :selectable="selectable"
        @click.stop="_tap(item.raw)"
      >
        <text
          v-for="run in item.inlineRuns"
          :key="run.key"
          :class="run.cls"
        >{{ run.val }}</text>
      </text>

      <text
        v-else-if="item.kind === 'slot-inline'"
        :class="item.cls"
        :style="item.sty"
        @click.stop="_slotTap(item.raw)"
      >{{ item.val }}</text>

      <view
        v-else-if="item.kind === 'listitem'"
        :class="item.cls"
        :style="item.sty"
        @click.stop="_tap(item.raw)"
      >
        <block v-for="part in item.listParts" :key="part.key">
          <text
            v-if="part.isText"
            :class="part.cls"
            :selectable="selectable"
          >{{ part.val }}</text>
          <view v-else :class="part.cls" :style="part.sty">
            <MiniNodeRenderer
              v-if="part.children.length"
              :nodes="part.children"
              :selectable="selectable"
              :animation="animation"
              :slot-components="slotComponents"
              :before-link-tap="beforeLinkTap"
              :before-copy="beforeCopy"
              @tap="_forwardTap"
              @link-tap="_forwardLinkTap"
              @copy="_forwardCopy"
              @slot-tap="_forwardSlotTap"
            />
          </view>
        </block>
      </view>

      <view
        v-else
        :class="item.cls"
        :style="item.sty"
        @click.stop="_tap(item.raw)"
      >
        <MiniNodeRenderer
          v-if="item.children.length"
          :nodes="item.children"
          :selectable="selectable"
          :animation="animation"
          :slot-components="slotComponents"
          :before-link-tap="beforeLinkTap"
          :before-copy="beforeCopy"
          @tap="_forwardTap"
          @link-tap="_forwardLinkTap"
          @copy="_forwardCopy"
          @slot-tap="_forwardSlotTap"
        />
      </view>
    </block>
  </view>
</template>

<script>
import { resolveLinkHref } from '../shared/flattenInline.mjs';
import { ensureKatexFontsPreferCdn } from '../shared/loadKatexFonts.mjs';
import {
  copyTextWithFeedback,
  getTableShadowState,
  hasDirectTableNodes,
  hasKatexNodes,
  measureTablesFromHost,
  prepareUniViewNodes,
  resolveDetailsOpen,
} from '../shared/crossPlatform.mjs';

var nextUniRendererUid = 0;

function getUniApi() {
  return typeof uni !== 'undefined' ? uni : null;
}

export default {
  name: 'MiniNodeRenderer',
  props: {
    nodes: {
      type: Array,
      default: function () {
        return [];
      },
    },
    selectable: {
      type: Boolean,
      default: true,
    },
    animation: {
      type: Boolean,
      default: false,
    },
    renderMode: {
      type: String,
      default: 'native',
    },
    slotComponents: {
      type: Array,
      default: function () {
        return [];
      },
    },
    beforeLinkTap: {
      type: Function,
      default: null,
    },
    beforeCopy: {
      type: Function,
      default: null,
    },
  },
  emits: ['tap', 'link-tap', 'copy', 'slot-tap'],
  data: function () {
    return {
      detailsOpen: {},
      tableShadows: {},
    };
  },
  computed: {
    viewNodes: function () {
      return prepareUniViewNodes(this.nodes, {
        animation: this.animation,
        renderMode: this.renderMode,
        slotComponents: this.slotComponents,
        detailsOpen: this.detailsOpen,
        tableShadows: this.tableShadows,
        tableKeyPrefix: this._tableKeyPrefix || '',
      });
    },
  },
  watch: {
    nodes: {
      handler: function (nextNodes) {
        if (hasKatexNodes(nextNodes)) {
          ensureKatexFontsPreferCdn();
        }
        this._scheduleTableMeasure();
      },
    },
  },
  created: function () {
    nextUniRendererUid += 1;
    this._tableKeyPrefix = 'u' + nextUniRendererUid + '-';
    this._mounted = false;
    this._viewportWidths = {};
    this._contentWidths = {};
    this._measureTimer = null;
  },
  mounted: function () {
    this._mounted = true;
    if (hasKatexNodes(this.nodes)) {
      ensureKatexFontsPreferCdn();
    }
    this._scheduleTableMeasure();
  },
  beforeUnmount: function () {
    this._mounted = false;
    if (this._measureTimer !== null && this._measureTimer !== undefined) {
      clearTimeout(this._measureTimer);
      this._measureTimer = null;
    }
  },
  methods: {
    _scheduleTableMeasure: function () {
      if (!this._mounted) return;
      if (this._measureTimer !== null && this._measureTimer !== undefined) {
        clearTimeout(this._measureTimer);
        this._measureTimer = null;
      }
      if (!hasDirectTableNodes(this.nodes)) return;
      var self = this;
      var prefix = this._tableKeyPrefix;
      this._measureTimer = setTimeout(function () {
        self._measureTimer = null;
        if (!self._mounted) return;
        measureTablesFromHost(
          function (geo) {
            if (!self._mounted) return;
            self._viewportWidths = geo.viewportWidths;
            self._contentWidths = geo.contentWidths;
            self.tableShadows = geo.shadows;
          },
          { scope: self, fallbackApi: getUniApi(), keyPrefix: prefix },
        );
      }, 160);
    },
    _tableScroll: function (tableKey, e) {
      var detail = (e && e.detail) || {};
      var vw = (this._viewportWidths && this._viewportWidths[tableKey]) || 0;
      var scrollLeft = Number(detail.scrollLeft) || 0;
      var eventScrollWidth = Number(detail.scrollWidth) || 0;
      var cw = (this._contentWidths && this._contentWidths[tableKey]) || 0;
      var scrollWidth = eventScrollWidth || cw || vw;
      if (eventScrollWidth && this._contentWidths) {
        this._contentWidths[tableKey] = eventScrollWidth;
      }
      var nextState = getTableShadowState(scrollLeft, scrollWidth, vw);
      var cur = this.tableShadows && this.tableShadows[tableKey];
      if (cur && cur.left === nextState.left && cur.right === nextState.right) return;
      var next = Object.assign({}, this.tableShadows);
      next[tableKey] = nextState;
      this.tableShadows = next;
    },
    _toggleDetails: function (detailsKey, node) {
      var cur = resolveDetailsOpen(this.detailsOpen, detailsKey, node);
      var next = Object.assign({}, this.detailsOpen);
      next[detailsKey] = !cur;
      this.detailsOpen = next;
    },
    _copy: function (payload) {
      var self = this;
      copyTextWithFeedback(payload, {
        successTitle: '已复制',
        fallbackApi: getUniApi(),
        onCopy: function (text) {
          self.$emit('copy', text);
          if (typeof self.beforeCopy === 'function') {
            return self.beforeCopy(text);
          }
        },
      });
    },
    _tap: function (node) {
      var href = resolveLinkHref(node);
      if (href) {
        this.$emit('link-tap', { href: href, node: node });
        var intercepted =
          typeof this.beforeLinkTap === 'function' ? this.beforeLinkTap(href, node) : undefined;
        if (intercepted !== false) {
          copyTextWithFeedback(href, {
            successTitle: '链接已复制',
            fallbackApi: getUniApi(),
          });
        }
      }
      this.$emit('tap', { node: node });
    },
    _slotTap: function (node) {
      this.$emit('slot-tap', { node: node });
      this.$emit('tap', { node: node });
    },
    _forwardTap: function (payload) {
      this.$emit('tap', payload);
    },
    _forwardLinkTap: function (payload) {
      this.$emit('link-tap', payload);
    },
    _forwardCopy: function (payload) {
      this.$emit('copy', payload);
    },
    _forwardSlotTap: function (payload) {
      this.$emit('slot-tap', payload);
    },
  },
};
</script>
