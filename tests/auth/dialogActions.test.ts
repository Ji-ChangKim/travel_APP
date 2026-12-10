import test from 'node:test';
import assert from 'node:assert/strict';
import { orderedActions } from '../../apps/mobile/src/components/ui/dialogActions';

const noop = () => undefined;

test('확인 대화상자는 주요·위험 행동을 먼저, 취소·보조를 뒤에 둔다', () => {
  const ordered = orderedActions([
    { label: '취소', onPress: noop },
    { label: '게스트로 시작하기', onPress: noop, variant: 'primary' },
  ]);
  assert.deepEqual(
    ordered.map((item) => item.label),
    ['게스트로 시작하기', '취소'],
  );
});

test('같은 무리 안에서는 화면이 준 순서를 지킨다', () => {
  const ordered = orderedActions([
    { label: '취소', onPress: noop },
    { label: '삭제', onPress: noop, variant: 'destructive' },
    { label: '나중에', onPress: noop, variant: 'quiet' },
    { label: '저장', onPress: noop, variant: 'primary' },
  ]);
  assert.deepEqual(
    ordered.map((item) => item.label),
    ['삭제', '저장', '취소', '나중에'],
  );
});
