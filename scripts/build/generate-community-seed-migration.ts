// 커뮤니티 초기 공개 글(24개)을 앱·서버 코드의 대체 데이터가 아니라 실제 D1 행으로 넣는 마이그레이션을 만든다.
// 실행: npx tsx scripts/build/generate-community-seed-migration.ts
import { writeFileSync } from 'node:fs';
import {
  COMMUNITY_SEED_POSTS,
  communityPostSchema,
  newTrip,
  workspaceSnapshotSchema,
} from '../../packages/validation/src/index';
import { repositoryPath } from '../shared/repository-paths.cjs';

const authorName = '하루기록팀';
const output = repositoryPath(
  'apps/api/migrations/0017_community_seed_posts.sql',
);

// 같은 시드에서 언제나 같은 SQL이 나오도록 ID를 글 ID에서 파생한다.
function derivedId(postId: string, prefix: string, index = 0): string {
  const tail = postId.slice(-12);
  return `00000000-0000-4000-8000-${prefix}${tail.slice(prefix.length + 2)}${String(index).padStart(2, '0')}`;
}

function sql(value: string | number): string {
  return typeof value === 'number'
    ? String(value)
    : `'${value.replaceAll("'", "''")}'`;
}

const users = new Map<string, number>();
const statements: string[] = [];
for (const post of COMMUNITY_SEED_POSTS) {
  communityPostSchema.parse(post);
  const publishedAt = Date.parse(post.publishedAt);
  if (!Number.isFinite(publishedAt))
    throw new Error(`게시 시각이 올바르지 않습니다: ${post.id}`);
  users.set(
    post.authorId,
    Math.min(users.get(post.authorId) ?? publishedAt, publishedAt),
  );
  const tripId = derivedId(post.id, 'b0');
  let sequence = 0;
  const snapshot = newTrip(
    {
      title: post.title,
      country: post.snapshot.country,
      city: post.snapshot.city,
      startDate: post.snapshot.startDate,
      endDate: post.snapshot.endDate,
      timezone: post.snapshot.destinations?.[0]?.timezone || 'Asia/Seoul',
    },
    post.authorId,
    authorName,
    tripId,
    () => derivedId(post.id, 'e0', ++sequence),
  );
  // 공개 글과 연결된 운영팀 여행이며, 일정 원본은 공개 스냅샷에 들어 있다.
  const trip = workspaceSnapshotSchema.parse({
    ...snapshot,
    trip: {
      ...snapshot.trip,
      status: post.kind === 'plan' ? 'PLANNED' : 'COMPLETED',
    },
    postId: post.id,
  });
  statements.push(
    `INSERT OR IGNORE INTO trips(id,owner_id,version,snapshot,last_key) VALUES(${sql(tripId)},${sql(post.authorId)},1,${sql(JSON.stringify(trip))},${sql(`seed:${post.id}`)});`,
    `INSERT OR IGNORE INTO posts(id,trip_id,author_id,published_at,snapshot) VALUES(${sql(post.id)},${sql(tripId)},${sql(post.authorId)},${publishedAt},${sql(JSON.stringify(post))});`,
  );
}

const userStatements = [...users].map(([id, createdAt]) => {
  // 로그인 수단이 없는 운영팀 작성자 계정이다. 주소는 예약 도메인(.invalid)이라 실제로 전달되지 않는다.
  return `INSERT OR IGNORE INTO user(id,name,email,emailVerified,image,createdAt,updatedAt,isAnonymous) VALUES(${sql(id)},${sql(authorName)},${sql(`community-seed-${id}@tripprint.invalid`)},0,NULL,${createdAt},${createdAt},0);`;
});

writeFileSync(
  output,
  [
    '-- 커뮤니티 초기 공개 글을 실제 D1 행으로 저장한다. 앱·서버는 더 이상 코드 안의 시드를 대체 데이터로 쓰지 않는다.',
    '-- scripts/build/generate-community-seed-migration.ts가 packages/validation/src/communitySeeds.ts에서 생성한다. 직접 고치지 않는다.',
    ...userStatements,
    ...statements,
    '',
  ].join('\n'),
);
console.log(
  `작성자 ${users.size}명·여행 ${COMMUNITY_SEED_POSTS.length}개·공개 글 ${COMMUNITY_SEED_POSTS.length}개 → ${output}`,
);
