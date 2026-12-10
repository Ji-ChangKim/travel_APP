import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Profile } from '@wherego/domain';
import { profileUpdateState } from '../../apps/mobile/src/features/auth/model/model';

const accountA = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const accountB = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';

function profile(id = accountA): Profile {
  return {
    id,
    nickname: '수정한 여행자',
    avatarUrl: null,
    authProvider: 'email',
    osPlatform: 'web',
    createdAt: '2026-10-14',
    updatedAt: '2026-10-14',
  };
}

test('프로필 상태 갱신은 현재 계정의 변경만 반영한다', () => {
  assert.equal(
    profileUpdateState(profile(accountB), profile(accountA)).currentUser?.id,
    accountB,
  );
  assert.equal(profileUpdateState(null, profile(accountA)).currentUser, null);
  assert.equal(
    profileUpdateState(profile(accountA), { nickname: '같은 계정' }).currentUser
      ?.nickname,
    '같은 계정',
  );
});
