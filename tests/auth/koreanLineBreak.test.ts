import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keepKoreanWords } from '../../apps/mobile/src/components/ui/koreanLineBreak';

test('한글 단어 안에서만 줄바꿈을 막고 띄어쓰기와 다른 글자는 유지한다', () => {
  const joiner = '\u2060';
  assert.equal(keepKoreanWords('여행 계획'), `여${joiner}행 계${joiner}획`);
  assert.equal(keepKoreanWords('DAY 1 일정'), `DAY 1 일${joiner}정`);
  assert.equal(keepKoreanWords('Osaka 3'), 'Osaka 3');
  assert.equal(keepKoreanWords('가'), '가');
  assert.equal(
    keepKoreanWords('여행 계획').replaceAll(joiner, ''),
    '여행 계획',
  );
});
