// Build-time ambient declarations for optional peerDependencies (`react`, `@tarojs/*`).
// Kept internal (never re-exported in public signatures) so consumers' own React 17/18/19
// and Taro 3/4 type packages never conflict with generated `.d.ts` files.
declare module 'react' {
  export function createElement(type: any, props?: any, ...children: any[]): any;
  export function useState<T>(
    initial: T | (() => T),
  ): [T, (next: T | ((prev: T) => T)) => void];
  export function useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useRef<T>(initial: T): { current: T };
  export function useCallback<T extends (...args: any[]) => any>(
    fn: T,
    deps: readonly unknown[],
  ): T;
  export function useMemo<T>(fn: () => T, deps: readonly unknown[]): T;
  export const Fragment: any;
}

declare module '@tarojs/components' {
  export const View: any;
  export const Text: any;
  export const Image: any;
  export const ScrollView: any;
  export const RichText: any;
}

declare module '@tarojs/taro' {
  const Taro: any;
  export default Taro;
}
