import { readFileSync } from 'node:fs';
import repositoryPaths from './repository-paths.cjs';

const { repositoryPath } = repositoryPaths;
export const transitTokenPath = repositoryPath(
  'docs/02. 디자인/00. 공통규격/design-tokens.json',
);

export function resolveTokenTree(definition) {
  function resolve(value, trail = []) {
    if (Array.isArray(value)) return value.map((item) => resolve(item, trail));
    if (value !== null && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, resolve(item, trail)]),
      );
    }
    if (typeof value !== 'string') return value;
    const reference = value.match(/^\{([a-zA-Z0-9.]+)\}$/)?.[1];
    if (!reference) return value;
    if (trail.includes(reference)) {
      throw new Error(`순환 토큰 참조: ${[...trail, reference].join(' → ')}`);
    }
    const target = reference
      .split('.')
      .reduce((item, key) => item?.[key], definition);
    if (target === undefined) throw new Error(`누락 토큰 참조: ${reference}`);
    return resolve(target, [...trail, reference]);
  }
  return resolve(definition);
}

export function loadTransitDesignTokens() {
  const definition = JSON.parse(readFileSync(transitTokenPath, 'utf8'));
  return { definition, resolved: resolveTokenTree(definition) };
}

function relativeLuminance(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`6자리 색상 필요: ${hex}`);
  const weights = [0.2126, 0.7152, 0.0722];
  return hex
    .slice(1)
    .match(/../g)
    .reduce((sum, channel, index) => {
      const value = parseInt(channel, 16) / 255;
      const linear =
        value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      return sum + linear * weights[index];
    }, 0);
}

export function contrastRatio(foreground, background) {
  const values = [relativeLuminance(foreground), relativeLuminance(background)];
  return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
}

export function flattenTokens(value, prefix = '') {
  return Object.entries(value).flatMap(([key, item]) => {
    const name = prefix ? `${prefix}.${key}` : key;
    return item !== null && typeof item === 'object' && !Array.isArray(item)
      ? flattenTokens(item, name)
      : [[name, item]];
  });
}
