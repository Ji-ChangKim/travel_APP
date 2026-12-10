import copy from '../../../../../docs/02. 디자인/00. 공통규격/mvp-screen-copy.json';
import { getLanguage } from '@/features/localization/localeState';

const localCopy = {
  ko: { addSchedule: '일정 추가' },
  en: { addSchedule: 'Add to itinerary' },
  ja: { addSchedule: '日程に追加' },
} as const;

type LocalCopyKey = keyof typeof localCopy.ko;
export type PlannerCopyKey = keyof typeof copy.ko | LocalCopyKey;

export function tp(key: PlannerCopyKey, n?: string | number): string {
  const language = getLanguage();
  const extra = localCopy[language];
  const text =
    key in extra
      ? extra[key as LocalCopyKey]
      : copy[language][key as keyof typeof copy.ko];
  return text.replaceAll('{n}', String(n ?? ''));
}
