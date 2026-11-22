import copy from '../../../../../docs/02. 디자인/00. 공통규격/mvp-screen-copy.json';
import { getLanguage } from '@/features/localization/localeState';

export type PlannerCopyKey = keyof typeof copy.ko;

export function tp(key: PlannerCopyKey, n?: string | number): string {
  return copy[getLanguage()][key].replaceAll('{n}', String(n ?? ''));
}
