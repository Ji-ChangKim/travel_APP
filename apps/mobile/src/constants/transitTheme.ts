import { useSyncExternalStore } from 'react';
import { Platform, useColorScheme } from 'react-native';
import source from '../../../../docs/02. 디자인/00. 공통규격/design-tokens.json';

function resolve(path: string, visited = new Set<string>()): unknown {
  if (visited.has(path)) throw new Error(`Circular design token: ${path}`);
  visited.add(path);
  const value = path
    .split('.')
    .reduce<unknown>(
      (node, key) =>
        node && typeof node === 'object' && key in node
          ? (node as Record<string, unknown>)[key]
          : undefined,
      source,
    );
  return typeof value === 'string' && /^\{.+\}$/.test(value)
    ? resolve(value.slice(1, -1), visited)
    : value;
}

export function numberToken(path: string): number {
  const value = resolve(path);
  if (typeof value !== 'number')
    throw new Error(`Invalid numeric token: ${path}`);
  return value;
}

export function colorToken(path: string): string {
  const value = resolve(path);
  if (typeof value !== 'string' || !/^#[0-9a-f]{6,8}$/i.test(value))
    throw new Error(`Invalid color token: ${path}`);
  return value;
}

function palette(mode: 'light' | 'dark') {
  const color = (path: string) => colorToken(`semantic.${mode}.color.${path}`);
  return {
    canvas: color('surface.canvas'),
    surface: color('surface.default'),
    raised: color('surface.raised'),
    inverse: color('inverse.surface'),
    onInverse: color('inverse.foreground'),
    muted: color('surface.muted'),
    text: color('text.primary'),
    secondary: color('text.secondary'),
    link: color('text.link'),
    border: color('border.subtle'),
    control: color('border.control'),
    focus: color('border.focus'),
    primary: color('action.primary'),
    onPrimary: color('action.onPrimary'),
    pressed: color('action.primaryPressed'),
    disabled: color('action.disabled'),
    onDisabled: color('action.onDisabled'),
    selected: color('selection.surface'),
    onSelected: color('selection.foreground'),
    danger: color('action.danger'),
    onDanger: color('action.onDanger'),
    warning: color('status.warning.foreground'),
    warningSurface: color('status.warning.surface'),
    info: color('status.info.foreground'),
    infoSurface: color('status.info.surface'),
    success: color('status.success.foreground'),
    successSurface: color('status.success.surface'),
    errorSurface: color('status.error.surface'),
    scrim: color('scrim.color'),
    scrimOpacity: numberToken(`semantic.${mode}.color.scrim.opacity`),
    shadow: color('shadow'),
  };
}

export const transitColors = { light: palette('light'), dark: palette('dark') };
export const transitType = source.typography;
export const transitSpace = source.primitive.space;
export const transitRadius = source.primitive.radius;
export const transitRevision = source.revision;
export type TransitPalette = ReturnType<typeof palette>;

function webColorMode(): 'light' | 'dark' {
  return Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function subscribeWebColorMode(onChange: () => void) {
  if (Platform.OS !== 'web' || typeof window === 'undefined')
    return () => undefined;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

const serverColorMode = () => 'light' as const;

export function useTransitTheme() {
  const nativeMode = useColorScheme();
  // 정적 HTML과 첫 hydration 값을 맞춘 뒤 테마를 갱신해 밝은 배경·어두운 아이콘 혼합을 막는다.
  const webMode = useSyncExternalStore(
    subscribeWebColorMode,
    webColorMode,
    serverColorMode,
  );
  const mode: 'dark' | 'light' =
    Platform.OS === 'web' ? webMode : nativeMode === 'dark' ? 'dark' : 'light';
  return { mode, color: transitColors[mode] };
}
