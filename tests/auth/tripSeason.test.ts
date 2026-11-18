import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  seasonForTrip,
  seasonMonths,
} from '../../apps/mobile/src/features/workspace/home/model/tripSeason';

test('도시 가이드 시기 문구를 달 목록으로 읽는다', () => {
  assert.deepEqual(seasonMonths('10~11월'), [10, 11]);
  assert.deepEqual(seasonMonths('12~2월'), [12, 1, 2]);
  assert.deepEqual(seasonMonths('3월 말~4월'), [3, 4]);
  assert.deepEqual(seasonMonths('4월'), [4]);
  assert.deepEqual(seasonMonths('1~12월').length, 12);
  assert.deepEqual(seasonMonths('여행하는 달'), []);
});

test('여행 출발 달과 맞는 시기만 고르고, 없으면 다른 계절을 내놓지 않는다', () => {
  const osaka = [
    { months: '3월 말~4월' },
    { months: '10~11월' },
    { months: '12~2월' },
  ];
  assert.equal(seasonForTrip(osaka, '2026-11-21')?.months, '10~11월');
  assert.equal(seasonForTrip(osaka, '2027-01-05')?.months, '12~2월');
  assert.equal(seasonForTrip(osaka, '2026-07-10'), undefined);
  assert.equal(seasonForTrip(osaka, null), undefined);
});
