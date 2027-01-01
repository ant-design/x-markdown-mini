import { alipayRenderer } from './alipay/index.js';
import { wechatRenderer } from './wechat/index.js';
import type { BuiltinPlatform, Platform, PlatformInput, PlatformRenderer } from './types.js';

/**
 * 平台类型、运行时识别与 renderer 注册。
 *
 * 内置支付宝系（alipay / dingtalk）与类微信系（wechat / douyin / kuaishou / baidu / qq / xhs），
 * 未识别时回退到 alipay（保持存量编程式 API 兼容）。
 * 第三方平台可通过 registerPlatformRenderer() 注册，然后显式传 platform。
 *
 * 注意：
 * 1. 检测使用 `typeof X` 而非读取 `globalThis[X]`，因为旧版支付宝基础库没有 `globalThis`；
 *    `typeof` 对未声明的标识符不会抛 ReferenceError。
 * 2. 具体宿主必须排在通用兼容别名之前（`dd` 先于 `my`；`tt/ks/swan/qq/xhs` 先于 `wx`），
 *    避免容器注入兼容对象导致误判。
 */

declare const dd: unknown;
declare const my: unknown;
declare const tt: unknown;
declare const ks: unknown;
declare const swan: unknown;
declare const qq: unknown;
declare const xhs: unknown;
declare const wx: unknown;

interface Detector {
  /** 运行时全局变量名，仅用于日志 */
  name: string;
  /** 读取运行时全局对象；未定义时返回 undefined（不抛错） */
  read: () => unknown;
  platform: BuiltinPlatform;
}

const DETECTORS: ReadonlyArray<Detector> = [
  {
    name: 'dd',
    read: () => (typeof dd !== 'undefined' ? dd : undefined),
    platform: 'dingtalk',
  },
  {
    name: 'my',
    read: () => (typeof my !== 'undefined' ? my : undefined),
    platform: 'alipay',
  },
  {
    name: 'tt',
    read: () => (typeof tt !== 'undefined' ? tt : undefined),
    platform: 'douyin',
  },
  {
    name: 'ks',
    read: () => (typeof ks !== 'undefined' ? ks : undefined),
    platform: 'kuaishou',
  },
  {
    name: 'swan',
    read: () => (typeof swan !== 'undefined' ? swan : undefined),
    platform: 'baidu',
  },
  {
    name: 'qq',
    read: () => (typeof qq !== 'undefined' ? qq : undefined),
    platform: 'qq',
  },
  {
    name: 'xhs',
    read: () => (typeof xhs !== 'undefined' ? xhs : undefined),
    platform: 'xhs',
  },
  {
    name: 'wx',
    read: () => (typeof wx !== 'undefined' ? wx : undefined),
    platform: 'wechat',
  },
];

const DEFAULT_PLATFORM: BuiltinPlatform = 'alipay';

function aliasRenderer(base: PlatformRenderer, name: BuiltinPlatform): PlatformRenderer {
  return {
    name,
    capabilities: base.capabilities,
    renderTokens: base.renderTokens,
  };
}

export const dingtalkRenderer: PlatformRenderer = aliasRenderer(alipayRenderer, 'dingtalk');
export const douyinRenderer: PlatformRenderer = aliasRenderer(wechatRenderer, 'douyin');
export const kuaishouRenderer: PlatformRenderer = aliasRenderer(wechatRenderer, 'kuaishou');
export const baiduRenderer: PlatformRenderer = aliasRenderer(wechatRenderer, 'baidu');
export const qqRenderer: PlatformRenderer = aliasRenderer(wechatRenderer, 'qq');
export const xhsRenderer: PlatformRenderer = aliasRenderer(wechatRenderer, 'xhs');

const RENDERERS: Record<string, PlatformRenderer> = {
  alipay: alipayRenderer,
  dingtalk: dingtalkRenderer,
  wechat: wechatRenderer,
  douyin: douyinRenderer,
  kuaishou: kuaishouRenderer,
  baidu: baiduRenderer,
  qq: qqRenderer,
  xhs: xhsRenderer,
};

function isRuntimeObject(obj: unknown): boolean {
  return obj !== null && (typeof obj === 'object' || typeof obj === 'function');
}

export function detectMiniProgramPlatform(): BuiltinPlatform | null {
  for (const { read, platform } of DETECTORS) {
    let obj: unknown;
    try {
      obj = read();
    } catch {
      continue;
    }
    if (isRuntimeObject(obj)) {
      return platform;
    }
  }
  return null;
}

function detectPlatformRuntime(): BuiltinPlatform {
  return detectMiniProgramPlatform() ?? DEFAULT_PLATFORM;
}

export function resolvePlatform(platform?: PlatformInput): Platform {
  if (!platform || platform === 'auto') return detectPlatformRuntime();
  return platform;
}

export function getPlatformRenderer(platform: Platform): PlatformRenderer {
  const renderer = RENDERERS[platform];
  if (!renderer) {
    throw new Error(`Unknown platform renderer: ${platform}`);
  }
  return renderer;
}

export function registerPlatformRenderer(renderer: PlatformRenderer): void {
  RENDERERS[renderer.name] = renderer;
}

export { alipayRenderer } from './alipay/index.js';
export { tokensToAlipay, tokensToAlipayNodes } from './alipay/tokensToAlipay.js';
export { tokensToWechat, tokensToWechatNodes } from './wechat/tokensToWechat.js';
export { wechatRenderer } from './wechat/index.js';
export type {
  Platform,
  PlatformCapabilities,
  BuiltinPlatform,
  PlatformInput,
  PlatformRenderer,
} from './types.js';
