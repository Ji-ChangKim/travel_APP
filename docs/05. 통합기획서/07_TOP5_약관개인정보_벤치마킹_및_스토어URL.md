# 07. 여행 앱 상위 TOP 5 이용약관·개인정보 처리방침 벤치마킹 및 Google Play 스토어 등록 URL 명세서

- **문서 버전**: `v2026-12-11` (약관·개인정보 정책 버전 `2026-12-11`, 탈퇴 서버 정책 `account-delete-v1`)
- **조사 확인일**: `2026-12-11`
- **적용 대상**: 모바일 앱(`apps/mobile`), 공개 웹사이트(`apps/web`), 백엔드 공개 법률 엔드포인트(`apps/api`), 단일 도메인 원본(`packages/domain/src/legalPolicies.ts`)

---

## 1. 여행 애플리케이션 상위 TOP 5 공식 약관·개인정보 처리방침 조사

여행 계획·방문 기록·가이드 카테고리 국내외 상위 5개 서비스의 공식 이용약관 및 개인정보 처리방침 구조와 필수 고지 항목을 대조했다.

| 순번  | 서비스명 (운영사)                               | 지원 플랫폼         | 공식 약관 · 개인정보 처리방침 URL (확인일: 2026-12-11)                                                                                                                             | 핵심 구조 및 TripPrint 채택 기준                                                                                                                                                           |
| :---- | :---------------------------------------------- | :------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **트리플 (Triple)**<br/>(인터파크트리플 / NOL)  | Android · iOS · Web | • 안내·고객센터: https://triple.idiom.co.kr<br/>• 서비스 도메인: https://triple.guide                                                                                              | 기본 회원 최소 수집(계정 식별자·이메일)과 예약·결제 추가 수집을 명확히 분리하고, 공유 일정의 이용자 권리와 외부 지도·장소 정보의 참고 성격을 구분                                          |
| **2** | **마이리얼트립**<br/>(MyRealTrip)               | Android · iOS · Web | • 공식 웹(하단 정책): https://www.myrealtrip.com                                                                                                                                   | 개인정보 보호법 제30조 표준 목차(처리 목적·수집 항목·국외 이전·파기 절차·권익침해 구제기관)와 **광고 식별자(ADID/IDFA) OS별 맞춤형 광고 거부 경로**를 구체적으로 명시                      |
| **3** | **트립닷컴**<br/>(Trip.com)                     | Android · iOS · Web | • 이용약관: https://kr.trip.com/contents/service-guideline/terms-conditions-ko-KR.html<br/>• 개인정보 처리방침: https://pages.trip.com/service-guideline/privacy-policy-ko-kr.html | 한국어·영어·일본어 다국어 문서 제공, 글로벌 클라우드 인프라 국외 이전 수탁사 명시, 이용자 직접 입력 정보와 자동 처리 항목의 명확한 분리                                                    |
| **4** | **클룩**<br/>(Klook)                            | Android · iOS · Web | • 이용약관: https://www.klook.com/ko/conditions/<br/>• 개인정보 처리방침: https://www.klook.com/ko/policy/                                                                         | 이용자 작성 콘텐츠(일정·사진·기록)의 저작권 귀속(이용자 본인 소유)과 공유 시 공개 범위 제한, 서비스 악용·자동화 부하 금지 조항 체계화                                                      |
| **5** | **원더로그**<br/>(Wanderlog · Travelchime Inc.) | Android · iOS · Web | • 이용약관: https://wanderlog.com/terms<br/>• 개인정보 처리방침: https://wanderlog.com/privacy                                                                                     | 직접 결제 대행이 없는 **순수 여행 일정·영수증 기록 앱** 표준 모델로, Google OAuth 최소 권한(`openid, email`), 영수증 기록 보호, **인앱 셀프 계정·데이터 영구 삭제 절차**를 직관적으로 안내 |

---

## 2. TripPrint 약관·개인정보 처리방침(`v2026-12-11`) 반영 사항

OTA(예약·결제 대행) 전용 수집 항목인 **여권번호·주민등록번호·신용카드 번호·전화번호·생년월일·실시간 백그라운드 GPS 추적은 수집하지 않음을 명시**하여 Google Play 스토어 '데이터 보안(Data Safety)' 신고 내역과 100% 일치시켰다.

1. **단일 원본(SSOT) 다국어 내장 (`packages/domain/src/legalPolicies.ts`)**:
   - 한국어(`ko`), 영어(`en`), 일본어(`ja`) 3개 언어로 **서비스 이용약관(제1조~제9조)**, **개인정보 처리방침(제1조~제10조)**, **계정 및 데이터 삭제 안내**를 통합 관리한다.
2. **모바일 앱 오프라인 100% 즉시 열람 (`apps/mobile` · `/planner/policy`)**:
   - 시작·로그인 화면에서 불필요한 7개 요소(우측 상단 둘러보기, 간편하게 시작하기, 이메일 로그인, 다른 방법, 회원가입, 도움말·문의, 언어 선택)를 모두 제거하고(초기 언어는 OS 기기 언어를 자동 적용하며 마이 탭 설정에서 변경) 하단 직행 링크를 `이용약관 | 개인정보 처리방침` 2개로 단순화했다.
   - 네트워크가 없거나 외부 환경변수가 비어 있어도 앱 내부에서 상단 2탭 전환(`이용약관` / `개인정보 처리방침`), 한눈에 보는 핵심 요약 카드, 조문별 아코디언 전문(`전체 펼치기/접기` 지원)이 즉시 열린다.
3. **실제 서버 정책과 100% 일치하는 고지**:
   - **수집·보관**: 게스트 모드는 기기 내 SQLite/IndexedDB에만 보관되며, 로그인 회원만 Cloudflare D1(일정 스냅샷)과 비공개 Cloudflare R2(프로필·영수증 이미지)에 HTTPS 암호화 보관된다. Google OAuth 액세스 토큰은 검증 후 DB에 남기지 않는다.
   - **광고 및 통계**: 비편집 화면 하단 배너 광고(Google AdMob)의 ADID/IDFA 활용 및 Android·iOS 거부 방법, 개인 식별자가 전혀 없는 Zero-PII KPI(`product_kpi_events`) 집계를 구분해 안내한다.
   - **계정 삭제(`account-delete-v1`)**: 90일 복구 유예 없이 앱 내 `[마이 → 계정 삭제(/account)]`에서 공동 여행 소유권 이전(해당 시) 후 즉시 전 세션 폐기 및 R2 원본·D1 개인 여행·계정 영구 파기 절차를 명시한다.

---

## 3. Google Play Console 등록용 URL 주소 일람

Google Play Console의 **스토어 등록정보(개인정보 처리방침)** 및 **앱 콘텐츠 > 데이터 보안(계정 삭제 안내 URL)**에 등록할 공개 HTTPS 주소는 아래와 같다. JavaScript를 실행하지 않는 Google 자동 검수 크롤러도 본문 전체를 즉시 읽을 수 있도록 **정적 HTML 응답 엔드포인트**를 기본 등록 주소로 사용한다.

### A. 현재 프로젝트 연결 도메인 (스테이징 · 내부 테스트 트랙 기준)

| 등록 항목 (Google Play Console 위치)                                       | 등록할 공개 HTTPS URL                                                                                                                                                 | 구현 라우트                                  |
| :------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------- |
| **개인정보 처리방침 URL**<br/>(정책 → 앱 콘텐츠 → 개인정보처리방침)        | `https://tripprint-api-staging.gametps.workers.dev/public/legal/privacy`                                                                                              | `apps/api/src/features/legal/legalRoutes.ts` |
| **서비스 이용약관 URL**<br/>(앱 외부 열기 및 고객 안내용)                  | `https://tripprint-api-staging.gametps.workers.dev/public/legal/terms`                                                                                                | `apps/api/src/features/legal/legalRoutes.ts` |
| **계정 및 데이터 삭제 안내 URL**<br/>(앱 콘텐츠 → 데이터 보안 → 계정 삭제) | `https://tripprint-api-staging.gametps.workers.dev/public/legal/account-deletion`                                                                                     | `apps/api/src/features/legal/legalRoutes.ts` |
| **웹 앱 인앱 뷰어 URL (보조)**<br/>(Cloudflare Pages 웹 배포본)            | • 개인정보: `https://tripprint-staging.pages.dev/planner/policy?document=privacy`<br/>• 이용약관: `https://tripprint-staging.pages.dev/planner/policy?document=terms` | `apps/mobile/src/app/planner/policy.tsx`     |

> 다국어 쿼리 지원: Worker 공개 URL 뒤에 `?lang=ko`(기본값), `?lang=en`, `?lang=ja`를 붙이면 각 언어별 정적 HTML 전문이 반환된다.

### B. 독립 웹사이트(`apps/web`) 정식 도메인 연결 시 URL 경로

독립 Next.js 랜딩 웹사이트(`apps/web`)를 운영 도메인(예: `https://<운영웹도메인>`)에 배포할 때는 아래 정적 SSR 경로가 그대로 동작한다(`robots: index, follow` 적용 완료).

- **개인정보 처리방침**: `https://<운영웹도메인>/privacy` ([apps/web/src/app/privacy/page.tsx](../../apps/web/src/app/privacy/page.tsx))
- **서비스 이용약관**: `https://<운영웹도메인>/terms` ([apps/web/src/app/terms/page.tsx](../../apps/web/src/app/terms/page.tsx))
- **계정 및 데이터 삭제 안내**: `https://<운영웹도메인>/account-deletion` ([apps/web/src/app/account-deletion/page.tsx](../../apps/web/src/app/account-deletion/page.tsx))
