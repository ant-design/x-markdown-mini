import type {
  CodeHeaderRenderer,
  MarkedExtension,
  MiniNode,
  Platform,
  PlatformInput,
  StreamingConfig,
  StreamingFixup,
  TableHeaderRenderer,
  XMarkdownExtension,
} from '../index.js';

export type CrossPlatformRenderMode = 'native' | 'richtext';

export interface RichTextElementNode {
  type?: 'node';
  name: string;
  attrs?: Record<string, string>;
  children?: RichTextNode[];
}

export interface RichTextTextNode {
  type: 'text';
  text: string;
}

export type RichTextNode = RichTextElementNode | RichTextTextNode;

export type UniTopEntry =
  | { type: 'nodes'; key: string; nodes: MiniNode[] }
  | { type: 'slot'; key: string; node: MiniNode };

export interface UniMarkdownProps {
  content?: string;
  platform?: PlatformInput;
  streaming?: false | true | StreamingConfig;
  streamingFixup?: StreamingFixup;
  selectable?: boolean;
  gfm?: boolean;
  breaks?: boolean;
  cjkFriendly?: boolean;
  className?: string;
  customStyle?: string | Record<string, string | number>;
  extensions?: (XMarkdownExtension | MarkedExtension)[] | null;
  components?: string[] | null;
  codeBlock?: { header?: boolean | CodeHeaderRenderer } | null;
  table?: { header?: boolean | TableHeaderRenderer } | null;
  renderMode?: CrossPlatformRenderMode;
  /** Synchronous link-tap interceptor; return `false` to skip default clipboard copy + toast. */
  beforeLinkTap?: ((href: string, node: MiniNode) => boolean | void) | null;
  /** Synchronous copy interceptor; return `false` to skip default clipboard copy + toast. */
  beforeCopy?: ((text: string) => boolean | void) | null;
}

export interface UniMiniNodeRendererProps {
  nodes?: MiniNode[];
  selectable?: boolean;
  animation?: boolean;
  renderMode?: CrossPlatformRenderMode;
  slotComponents?: string[];
  beforeLinkTap?: ((href: string, node: MiniNode) => boolean | void) | null;
  beforeCopy?: ((text: string) => boolean | void) | null;
}

export declare const Markdown: any;
export declare const MiniNodeRenderer: any;

export declare function resolveCrossPlatform(platform?: PlatformInput): Platform;
export declare function toRichTextNodes(
  nodes: MiniNode[] | undefined,
  options?: { styled?: boolean },
): RichTextNode[];
export declare function toRichTextCodeNodes(children: MiniNode[] | undefined): RichTextNode[];
export declare function splitUniTopEntries(
  nodes: MiniNode[] | undefined,
  slotComponents?: string[] | null,
): UniTopEntry[];
export declare function prepareUniViewNodes(
  nodes: MiniNode[] | undefined,
  opts?: Record<string, unknown>,
): any[];

export default Markdown;
