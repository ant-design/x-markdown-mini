<template>
  <view :class="rootClass" :style="customStyle">
    <MiniNodeRenderer
      v-if="!hasCustomComponents"
      :nodes="nodes"
      :selectable="selectable"
      :animation="isAnimated"
      :render-mode="renderMode"
      :slot-components="slotList"
      :before-link-tap="beforeLinkTap"
      :before-copy="beforeCopy"
      @tap="_onTap"
      @link-tap="_onLinkTap"
      @copy="_onCopy"
      @slot-tap="_onSlotTap"
    />
    <block v-else>
      <block v-for="entry in topEntries" :key="entry.key">
        <slot v-if="entry.type === 'slot'" name="custom" :node="entry.node" />
        <MiniNodeRenderer
          v-else
          :nodes="entry.nodes"
          :selectable="selectable"
          :animation="isAnimated"
          :render-mode="renderMode"
          :slot-components="slotList"
          :before-link-tap="beforeLinkTap"
          :before-copy="beforeCopy"
          @tap="_onTap"
          @link-tap="_onLinkTap"
          @copy="_onCopy"
          @slot-tap="_onSlotTap"
        />
      </block>
    </block>
  </view>
</template>

<script>
import { XMarkdownMini } from '../index.mjs';
import {
  createTextAnimationState,
  flattenInlineNodes,
  reconcileTextAnimation,
  resetTextAnimation,
} from '../shared/flattenInline.mjs';
import { resolveCrossPlatform, splitUniTopEntries } from '../shared/crossPlatform.mjs';
import MiniNodeRenderer from './MiniNodeRenderer.vue';

function sameStringList(a, b) {
  var x = a || [];
  var y = b || [];
  if (x.length !== y.length) return false;
  for (var i = 0; i < x.length; i++) {
    if (x[i] !== y[i]) return false;
  }
  return true;
}

export default {
  name: 'XMarkdown',
  components: {
    MiniNodeRenderer: MiniNodeRenderer,
  },
  props: {
    content: {
      type: String,
      default: '',
    },
    platform: {
      type: String,
      default: 'auto',
    },
    streaming: {
      type: [Boolean, Object],
      default: false,
    },
    streamingFixup: {
      type: [String, Boolean, Function],
      default: 'remend',
    },
    selectable: {
      type: Boolean,
      default: true,
    },
    gfm: {
      type: Boolean,
      default: true,
    },
    breaks: {
      type: Boolean,
      default: false,
    },
    cjkFriendly: {
      type: Boolean,
      default: true,
    },
    className: {
      type: String,
      default: '',
    },
    customStyle: {
      type: [String, Object],
      default: '',
    },
    extensions: {
      type: Array,
      default: null,
    },
    components: {
      type: Array,
      default: null,
    },
    codeBlock: {
      type: Object,
      default: null,
    },
    table: {
      type: Object,
      default: null,
    },
    renderMode: {
      type: String,
      default: 'native',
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
  emits: [
    'render-start',
    'render-progress',
    'render-complete',
    'tap',
    'link-tap',
    'copy',
    'slot-tap',
  ],
  data: function () {
    return {
      nodes: [],
      isAnimated: false,
    };
  },
  computed: {
    rootClass: function () {
      return this.className ? 'md-root ' + this.className : 'md-root';
    },
    slotList: function () {
      return Array.isArray(this.components) ? this.components : [];
    },
    hasCustomComponents: function () {
      return this.slotList.length > 0;
    },
    topEntries: function () {
      return splitUniTopEntries(this.nodes, this.slotList);
    },
  },
  watch: {
    components: {
      deep: true,
      handler: function (next) {
        if (!sameStringList(next, this._prevSlots)) {
          this._buildInstance();
          this._renderContent();
        }
      },
    },
    codeBlock: {
      deep: true,
      handler: function () {
        this._buildInstance();
        this._renderContent();
      },
    },
    table: {
      deep: true,
      handler: function () {
        this._buildInstance();
        this._renderContent();
      },
    },
    cjkFriendly: function () {
      this._buildInstance();
      this._renderContent();
    },
    streamingFixup: function () {
      this._buildInstance();
      this._renderContent();
    },
    content: function () {
      this._renderContent();
    },
    platform: function () {
      this._renderContent();
    },
    streaming: {
      deep: true,
      handler: function () {
        this._renderContent();
      },
    },
    selectable: function () {
      this._renderContent();
    },
    gfm: function () {
      this._renderContent();
    },
    breaks: function () {
      this._renderContent();
    },
    extensions: function () {
      this._renderContent();
    },
    renderMode: function () {
      this._renderContent();
    },
  },
  created: function () {
    this._animState = createTextAnimationState();
    this._md = null;
    this._prevSlots = [];
    this._buildInstance();
    this._renderContent();
  },
  beforeUnmount: function () {
    if (this._md) {
      this._md.reset();
      this._md = null;
    }
    if (this._animState) {
      resetTextAnimation(this._animState);
    }
  },
  methods: {
    _buildInstance: function () {
      if (this._md) {
        this._md.reset();
      }
      if (this._animState) {
        resetTextAnimation(this._animState);
      } else {
        this._animState = createTextAnimationState();
      }
      this._prevSlots = this.slotList.slice();
      this._md = new XMarkdownMini({
        escapeText: false,
        components: this._prevSlots,
        streamingFixup: this.streamingFixup,
        cjkFriendly: this.cjkFriendly,
        codeBlock: this.codeBlock || undefined,
        table: this.table || undefined,
      });
    },
    _renderContent: function () {
      if (!this._md) this._buildInstance();
      var self = this;
      var streamCfg = this.streaming;
      var anim =
        this.renderMode !== 'richtext' &&
        (streamCfg === true ||
          (!!streamCfg && typeof streamCfg === 'object' && streamCfg.enableAnimation !== false));
      var isFinalChunk =
        typeof streamCfg === 'object' && streamCfg !== null && !streamCfg.hasNextChunk;

      this.isAnimated = anim;

      this._md.renderNodes({
        content: this.content || '',
        platform: resolveCrossPlatform(this.platform),
        streaming: streamCfg,
        selectable: this.selectable,
        gfm: this.gfm,
        breaks: this.breaks,
        extensions: this.extensions || undefined,
        onRenderStart: function () {
          self.$emit('render-start');
        },
        onRenderProgress: function (payload) {
          self.$emit('render-progress', payload);
        },
        onRenderComplete: function () {
          self.$emit('render-complete');
        },
        onPatch: function (nextNodes) {
          var flat = flattenInlineNodes(nextNodes);
          if (!anim) {
            resetTextAnimation(self._animState);
            self.nodes = flat;
            return;
          }
          self.nodes = reconcileTextAnimation(
            flat,
            self._animState,
            Date.now(),
            isFinalChunk,
          );
        },
      });
    },
    _onTap: function (payload) {
      this.$emit('tap', payload);
    },
    _onLinkTap: function (payload) {
      this.$emit('link-tap', payload);
    },
    _onCopy: function (payload) {
      this.$emit('copy', payload);
    },
    _onSlotTap: function (payload) {
      this.$emit('slot-tap', payload);
    },
  },
};
</script>
