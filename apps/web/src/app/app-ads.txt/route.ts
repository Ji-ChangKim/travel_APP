export const dynamic = 'force-dynamic';

const publisherIdPattern = /^pub-\d{16}$/;
const googleCertificationAuthorityId = 'f08c47fec0942fa0';

// 운영 AdMob 게시자 ID가 설정된 경우에만 표준 IAB app-ads.txt 레코드를 공개한다.
export function GET(): Response {
  const publisherId = process.env.ADMOB_PUBLISHER_ID?.trim();
  if (!publisherId || !publisherIdPattern.test(publisherId)) {
    return new Response('# app-ads.txt not configured\n', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }
  return new Response(
    `google.com, ${publisherId}, DIRECT, ${googleCertificationAuthorityId}\n`,
    {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    },
  );
}
