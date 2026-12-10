export const LEGAL_POLICY_VERSION = '2026-12-11';
export const LEGAL_EFFECTIVE_DATE = '2026-12-11';

export type LegalDocumentKind = 'terms' | 'privacy' | 'account-deletion';
export type LegalLocale = 'ko' | 'en' | 'ja';

export interface LegalArticle {
  id: string;
  title: string;
  body: string;
}

export interface LegalDocumentContent {
  kind: LegalDocumentKind;
  locale: LegalLocale;
  version: string;
  effectiveDate: string;
  title: string;
  subtitle: string;
  effectiveLabel: string;
  offlineBadge: string;
  summaryTitle: string;
  summaryBullets: readonly string[];
  articles: readonly LegalArticle[];
}

const LEGAL_DOCUMENTS: Record<
  LegalLocale,
  Record<
    LegalDocumentKind,
    Omit<LegalDocumentContent, 'kind' | 'locale' | 'version' | 'effectiveDate'>
  >
> = {
  ko: {
    terms: {
      title: '서비스 이용약관',
      subtitle: 'TripPrint 여행 계획 · 방문 기록 · 일정 공유 서비스 이용 기준',
      effectiveLabel: '시행일 2026. 12. 11',
      offlineBadge: '앱 내장 원문 · 오프라인 열람',
      summaryTitle: '한눈에 보는 이용약관 핵심',
      summaryBullets: [
        '로그인 없이 게스트로 만든 여행은 현재 기기 내부에만 저장되며, 계정 연동 후 원하는 여행만 골라 클라우드로 가져올 수 있어요.',
        '장소·이동 시간·영수증 품목은 참고 데이터를 바탕으로 사용자가 직접 확인하고 저장한 값만 일정에 반영돼요.',
        '일정을 공유하면 DAY별 장소 목록의 읽기 전용 사본만 공개되며, 비공개 메모와 영수증 원본 사진은 자동 공개되지 않아요.',
        '언제든지 앱 안의 [마이 → 계정 삭제]에서 별도 유예 기간 없이 직접 계정을 해지하고 개인 데이터를 파기할 수 있어요.',
      ],
      articles: [
        {
          id: 'terms-1',
          title: '제1조 (목적 및 적용 범위)',
          body: '이 약관은 TripPrint(이하 "서비스")가 모바일 애플리케이션 및 웹사이트를 통해 제공하는 여행지 탐색, DAY별 대중교통·도보 여행 일정 계획, 영수증·방문 기록 정리 및 일정 공유 서비스의 이용 조건과 운영 주체 및 이용자 간의 권리·의무·책임 사항을 규정합니다.',
        },
        {
          id: 'terms-2',
          title: '제2조 (용어의 정의)',
          body: '1. "게스트"란 회원 계정을 연동하지 않고 현재 사용하는 기기 내부 저장소(SQLite 등)에 여행 일정을 저장하여 서비스를 이용하는 자를 말합니다.\n2. "회원"이란 Google 등 서비스가 지원하는 인증 수단으로 계정을 연동하고 이 약관에 동의하여 클라우드 동기화·공유·동행 기능을 이용하는 자를 말합니다.\n3. "여행 기록"이란 이용자가 직접 작성하거나 확인하여 저장한 여행 제목, 도시, 기간, DAY별 장소, 이동 정보, 경비, 체크리스트 및 영수증·사진 자료를 말합니다.\n4. "공개 사본"이란 회원이 자신의 여행 일정을 다른 사람에게 보여주기 위해 명시적으로 발행한 읽기 전용 일정 스냅샷을 말합니다.',
        },
        {
          id: 'terms-3',
          title: '제3조 (게스트 이용 및 계정 연동·이전)',
          body: '1. 이용자는 계정 연동 없이 게스트 모드로 여행 만들기와 일정 편집을 이용할 수 있습니다. 단, 게스트 기록은 해당 기기에만 보관되므로 앱 삭제, 브라우저 저장소 초기화, 기기 분실·변경 시 복구할 수 없습니다.\n2. 게스트 이용자가 Google 계정 등으로 로그인하면 [마이 → 기기 여행 가져오기] 메뉴에서 현재 기기에 남아 있는 여행 중 원하는 항목만 직접 선택하여 회원 계정 클라우드로 이전할 수 있습니다. 서비스는 이용자의 선택 없이 기기 기록을 임의로 서버에 병합하지 않습니다.',
        },
        {
          id: 'terms-4',
          title: '제4조 (장소·이동 정보 및 영수증 기록의 성격)',
          body: '1. 서비스는 상품 예약·발권이나 결제 대행을 수행하는 여행사(OTA)가 아니며, 여행 계획 수립과 방문 기록 정리를 돕는 도구입니다.\n2. 외부 지도(Google Maps·Places), 항공편 현황 및 공개 도시 가이드에서 불러온 장소·좌표·소요시간 정보는 계획 수립을 위한 참고 자료이며, 현지 교통편의 실제 운행·영업 여부·요금을 보증하지 않습니다.\n3. 영수증 이미지 인식(OCR) 결과는 초안으로만 제시되며, 이용자가 상호·결제일·통화·총액·품목을 직접 확인하여 저장할 때 반영됩니다. 실제 방문 기록은 원래 세운 계획 일정을 자동으로 덮어쓰지 않고 구분하여 보관합니다.',
        },
        {
          id: 'terms-5',
          title: '제5조 (이용자 콘텐츠의 권리와 일정 공유)',
          body: '1. 이용자가 서비스 내에 작성한 여행 일정, 메모, 업로드한 사진 및 영수증 기록의 저작권은 작성한 이용자 본인에게 귀속됩니다.\n2. 회원이 공유 기능을 통해 공개 사본 링크를 생성하는 경우, 선택한 여행의 제목과 DAY별 장소·주소 목록이 읽기 전용으로 공개됩니다. 열람자는 해당 사본을 읽을 수만 있으며 원본 여행을 수정하거나 비공개 영수증 원본에 접근할 수 없습니다.\n3. 동행 초대 코드를 통해 참여자로 합류한 공동 여행의 경우, 소유자와 편집 권한을 부여받은 참여자가 함께 일정을 편집할 수 있습니다.',
        },
        {
          id: 'terms-6',
          title: '제6조 (이용자의 의무 및 금지 행위)',
          body: '이용자는 다음 행위를 해서는 안 됩니다.\n1. 타인의 계정·인증 정보를 도용하거나 비정상적인 자동화 요청으로 서버 및 외부 지도·항공 조회 API에 과도한 부하를 주는 행위\n2. 타인의 개인정보, 저작권·초상권을 침해하는 사진, 불법·음란·유해 게시물을 공유 사본으로 공개하는 행위\n3. 서비스의 보안 경계, 인증 검증 또는 접근 통제를 우회·교란하는 행위\n위반 시 서비스는 관련 공개 사본의 노출을 제한하거나 계정 이용을 정지할 수 있습니다.',
        },
        {
          id: 'terms-7',
          title: '제7조 (광고 게재 및 외부 서비스 연결)',
          body: '1. 서비스는 무료 기능 운영을 위해 홈·여행 목록·도시 가이드 등 탐색 영역에 배너 광고(Google AdMob 등)를 게재할 수 있습니다. 일정 편집·기록 작성·인증·계정 삭제 화면에서는 작업 집중을 방해하는 광고를 노출하지 않습니다.\n2. 외부 지도 앱 열기나 광고 클릭을 통해 제3자 서비스로 이동한 경우 해당 제3자의 이용약관과 개인정보 처리방침이 적용됩니다.',
        },
        {
          id: 'terms-8',
          title: '제8조 (이용계약 해지 및 계정 삭제)',
          body: '1. 회원은 언제든지 앱 내 [마이 → 계정 삭제] 화면에서 직접 이용계약을 해지(탈퇴)할 수 있습니다.\n2. 다른 참여자가 함께 있는 공동 여행의 소유자인 경우, 동행자의 기록이 임의로 소실되지 않도록 기존 참여자에게 소유권을 먼저 이전한 뒤 즉시 탈퇴를 확정할 수 있습니다.\n3. 탈퇴 신청이 확정되면 별도의 복구 유예 기간 없이 모든 로그인 세션이 즉시 종료되고 개인정보 처리방침에 따라 계정과 개인 여행 데이터가 파기됩니다.',
        },
        {
          id: 'terms-9',
          title: '제9조 (책임 제한 및 준거법)',
          body: '1. 서비스는 천재지변, 외부 클라우드·지도·통신 사업자의 장애, 이용자의 기기 분실(게스트 모드 포함) 또는 이용자가 확인하지 않은 현지 일정 변경으로 발생한 손해에 대해 고의 또는 중대한 과실이 없는 한 책임을 지지 않습니다.\n2. 이 약관과 서비스 이용에 관한 분쟁은 대한민국 법령을 준거법으로 하며, 민사소송법에 따른 관할 법원에서 해결합니다.',
        },
      ],
    },
    privacy: {
      title: '개인정보 처리방침',
      subtitle:
        '개인정보 보호법 제30조 및 Google Play 데이터 보안 기준 준수 안내',
      effectiveLabel: '시행일 2026. 12. 11',
      offlineBadge: '앱 내장 원문 · 오프라인 열람',
      summaryTitle: '한눈에 보는 개인정보 보호 요약',
      summaryBullets: [
        '최소 수집 원칙: Google 계정 연동 시 고유 식별값(sub)과 이메일만 받으며, 여권번호·주민등록번호·결제카드·연락처·Gmail 본문은 수집하지 않아요.',
        '분리 보관: 게스트 일정은 기기 내부(SQLite)에만 남고, 로그인 회원의 여행과 사진만 암호화 통신(HTTPS)으로 클라우드(Cloudflare D1·R2)에 보관돼요.',
        '광고 및 비식별 통계: 배너 광고(Google AdMob)에 기기 광고 식별자(ADID/IDFA)가 쓰일 수 있으며, 핵심 이용 통계(KPI)는 이메일·회원 ID 없이 익명으로만 집계돼요.',
        '즉시 셀프 파기: [마이 → 계정 삭제]에서 본인 확인 후 삭제를 확정하면 유예 기간 없이 세션이 폐기되고 계정과 개인 여행·영수증 원본이 영구 삭제돼요.',
      ],
      articles: [
        {
          id: 'privacy-1',
          title: '제1조 (개인정보의 처리 목적 및 최소 수집 원칙)',
          body: 'TripPrint(이하 "서비스")는 다음 목적에 필요한 최소한의 개인정보만 처리하며, 목적 외의 용도로 이용하지 않습니다.\n1. 회원 식별 및 계정 연동: Google OAuth 기반 로그인 유지, 기기 변경 시 본인 여행 복원, 부정 이용 방지\n2. 여행 계획 및 방문 기록 보관: 회원이 작성한 여행 일정·경비·체크리스트·영수증 인식 결과 및 사진의 클라우드 동기화와 공동 여행 참여 관리\n3. 고객 지원 및 비식별 품질 개선: 오류 확인, 개인을 식별할 수 없는 익명 서비스 지표(KPI) 집계 및 무료 서비스 유지를 위한 배너 광고 제공\n※ 서비스는 항공·숙소 결제를 대행하지 않으므로 주민등록번호, 여권번호, 신용카드 번호, 계좌번호, 전화번호, 생년월일, 성별 및 백그라운드 실시간 GPS 위치 추적 정보를 수집하지 않습니다.',
        },
        {
          id: 'privacy-2',
          title: '제2조 (처리하는 개인정보 항목 및 수집 방법)',
          body: '1. Google 등 소셜 계정 연동 시 (필수)\n• 수집 항목: 공급자별 계정 고유 식별자(Google OpenID sub 등), 이메일 주소(비공개 본인 계정 안내용)\n• 비보관 항목: Google 공급자 액세스 토큰·권한 범위(scope)·만료 시각은 로그인 검증 시에만 일시 사용하고 서버 DB에 저장하지 않습니다.\n2. 프로필 및 여행·영수증 기능 이용 시 (이용자 직접 입력·업로드)\n• 표시 이름(기본값 "여행자" 또는 설정한 닉네임), 프로필 사진(선택 업로드 시)\n• 여행 제목, 국가·도시, 여행 기간, DAY별 장소·주소·좌표·메모, 경비 내역, 업로드한 영수증·여행 사진 및 확인된 영수증 품목\n3. 서비스 이용 과정에서 자동 처리되는 항목\n• 광고 노출 영역 이용 시: 모바일 광고 식별자(Android ADID, iOS IDFA)\n• 비식별 품질 지표(Zero-PII KPI): 회원 ID·이메일·IP를 제거한 익명 세션 키, 화면 이벤트명, 앱 플랫폼·표시 언어\n• 보안 보호: 인증 공격 방어를 위한 1분 단위 요청 제한(Rate Limit) 처리에 접속 IP가 일시 참조될 수 있으나, 회원 프로필이나 이용 통계로 저장하지 않고 시간별 정리에서 즉시 삭제합니다.',
        },
        {
          id: 'privacy-3',
          title: '제3조 (기기 내 저장과 클라우드 서버 보관의 구분)',
          body: '1. 게스트 모드(비로그인): 작성한 모든 여행 일정은 이용자 기기 내부 저장소(Android·iOS SQLite, 웹 브라우저 IndexedDB)에만 보관되며 서버로 전송되지 않습니다.\n2. 로그인 회원 모드: 계정 및 여행 스냅샷 데이터는 Cloudflare D1 데이터베이스에, 회원이 업로드한 프로필·영수증·여행 사진은 외부 공개 접속이 차단된 비공개 Cloudflare R2 스토리지에 TLS(HTTPS) 암호화 통신으로 저장됩니다.\n3. 약관 동의 버전 및 시각 기록은 기기 내 보안 저장소(Expo SecureStore / 웹 localStorage)에 계정별로 보관되어 약관 개정 시 재동의 여부를 판별합니다.',
        },
        {
          id: 'privacy-4',
          title: '제4조 (개인정보의 처리 위탁 및 국외 이전)',
          body: '서비스는 이용자의 개인정보를 제3자에게 판매하거나 임의 제공하지 않습니다. 다만 안정적인 글로벌 클라우드 운영, 인증, 지도 검색 및 광고 제공을 위해 아래와 같이 인프라 처리를 위탁(국외 이전 포함)합니다.\n1. Cloudflare, Inc. (미국 및 글로벌 엣지 네트워크)\n• 이전 항목: 회원 식별 정보, 암호화된 세션, 저장된 여행 스냅샷 및 업로드 이미지 파일\n• 이전 목적·방법: API 서버 구동, D1 데이터베이스·R2 스토리지 보관 및 네트워크 전송 시 TLS 암호화 이전 (회원 탈퇴 또는 위탁 종료 시까지)\n2. Google LLC (미국)\n• 이전 항목: Google 로그인 시 OAuth 인증 식별값, 장소 검색·지도 표시 요청어, 배너 광고 노출 시 기기 광고 식별자(ADID/IDFA)\n• 이전 목적·방법: Google 계정 인증(OAuth 2.0), Google Maps/Places 지도·장소 정보 제공, Google AdMob 배너 광고 송출 (각 API 호출 시 암호화 전송)',
        },
        {
          id: 'privacy-5',
          title: '제5조 (보유·이용 기간 및 계정 삭제·파기 절차)',
          body: '이용자의 개인정보는 회원 탈퇴(계정 삭제) 시까지 보유·이용하며, 목적 달성 시 재생할 수 없는 전자적 방법으로 영구 파기합니다.\n1. 앱 내 직접 삭제 절차 (정책 버전: account-delete-v1)\n• 이용자는 앱 내 [마이(/my) → 계정 삭제(/account)]에서 삭제 대상을 미리 확인하고, 최근 10분 이내 본인 인증을 거쳐 즉시 삭제를 신청할 수 있습니다.\n• 다른 참여자가 있는 본인 소유 공동 여행이 있을 경우, 동행자의 기록 보호를 위해 기존 참여자에게 소유권을 먼저 이전한 뒤 삭제를 확정합니다.\n2. 즉시 차단 및 영구 파기 범위\n• 삭제 확정 즉시 모든 기기의 로그인 세션이 폐기되고 초대 링크와 비공개 이미지 접근이 차단됩니다(별도의 90일 복구 유예 기간을 두지 않음).\n• 서버의 시간별 자동 정리 작업(Cron)이 R2 스토리지의 본인 업로드 원본(프로필·영수증·사진)을 먼저 삭제한 뒤, D1 DB의 본인 단독 소유 여행·일정·경비·영수증·공개 사본·계정 연결 정보를 원자적으로 영구 삭제합니다.\n• 백업 복원 시 삭제된 계정이 되살아나지 않도록 이메일·이름·여행 내용을 제외한 내부 UUID 삭제 차단 표식만 비공개로 관리합니다.\n• 기기 내부에 게스트로 저장한 로컬 데이터는 서버가 원격 삭제할 수 없으므로 앱 삭제 또는 기기 저장소 초기화를 통해 직접 제거하실 수 있습니다.',
        },
        {
          id: 'privacy-6',
          title: '제6조 (광고 식별자 활용 및 맞춤형 광고 거부 방법)',
          body: '서비스는 무료 운영을 위해 탐색·목록 화면 하단에 Google AdMob 배너 광고를 표시하며, 이 과정에서 개인을 직접 식별하지 않는 기기 광고 식별자(ADID/IDFA)가 사용될 수 있습니다. 이용자는 언제든 기기 설정에서 맞춤형 광고 수신을 거부하거나 식별자를 재설정할 수 있습니다.\n• Android: [설정 → Google → 모든 서비스 → 광고 → 광고 ID 삭제] 또는 광고 개인 최적화 해제\n• iOS: [설정 → 개인정보 보호 및 보안 → 추적 → 앱이 추적을 요청하도록 허용] 해제',
        },
        {
          id: 'privacy-7',
          title: '제7조 (만 14세 미만 아동의 개인정보 보호)',
          body: '서비스는 법정대리인의 동의 확인이 필요한 만 14세 미만 아동의 회원가입을 받지 않으며, 만 14세 미만 아동의 개인정보가 수집된 사실을 인지하는 경우 지체 없이 해당 계정과 관련 정보를 파기합니다.',
        },
        {
          id: 'privacy-8',
          title: '제8조 (개인정보의 안전성 확보 조치)',
          body: '서비스는 개인정보의 분실·유출·위조·변조를 막기 위해 다음 기술적·관리적 조치를 시행합니다.\n1. 전 구간 HTTPS(TLS) 암호화 전송 및 서명된 세션 토큰 검증\n2. Google OAuth 액세스 토큰 서버 미보관 및 기존 비밀번호 단방향 암호화(해시) 관리\n3. 업로드 사진·영수증 파일의 비공개 버킷(Private R2) 격리 보관 및 소유자·참여자 권한 검증 후 열람 허용\n4. 표준 웹 보안 헤더(X-Content-Type-Options, X-Frame-Options, Permissions-Policy, Cache-Control: no-store) 기본 적용',
        },
        {
          id: 'privacy-9',
          title: '제9조 (정보주체의 권리 행사·문의처 및 권익침해 구제방법)',
          body: '1. 이용자는 언제든지 앱 내 [마이] 탭에서 프로필 조회·수정, 기기 여행 선택 가져오기, 로그아웃 및 [계정 삭제]를 직접 실행하여 열람·정정·삭제·처리정지 권리를 행사할 수 있습니다.\n2. 개인정보 보호 관련 문의 및 앱 삭제 후 데이터 파기 요청 창구\n• 운영 주체: TripPrint 서비스 운영팀 (개인정보 보호 담당 부서)\n• 문의 방법: 앱 내 [마이 → 도움말·문의] 또는 공식 웹 고객지원 안내 채널\n3. 기타 개인정보 침해에 대한 신고나 상담이 필요한 경우 아래 기관에 문의하실 수 있습니다.\n• 개인정보침해신고센터 (한국인터넷진흥원): (국번없이) 118 / privacy.kisa.or.kr\n• 개인정보분쟁조정위원회: (국번없이) 1833-6972 / www.kopico.go.kr\n• 대검찰청 사이버수사과: (국번없이) 1301 / www.spo.go.kr\n• 경찰청 사이버범죄신고시스템: (국번없이) 182 / ecrm.police.go.kr',
        },
        {
          id: 'privacy-10',
          title: '제10조 (개인정보 처리방침의 변경 및 고지)',
          body: '이 개인정보 처리방침은 2026년 12월 11일부터 적용됩니다(문서 버전: 2026-12-11). 수집 항목, 이용 목적, 위탁·국외 이전 등 중요한 내용이 추가·삭제·수정되는 경우 시행 최소 7일 전(이용자 권리에 중대한 변경이 있는 경우 30일 전)부터 앱 내 공지 및 약관 재동의 화면을 통해 안내합니다.',
        },
      ],
    },
    'account-deletion': {
      title: '계정 및 데이터 삭제 안내',
      subtitle:
        'TripPrint 회원 탈퇴 및 클라우드·기기 데이터 영구 파기 절차 (Google Play 데이터 보안 기준)',
      effectiveLabel: '시행일 2026. 12. 11',
      offlineBadge: '즉시 셀프 삭제 지원 (account-delete-v1)',
      summaryTitle: 'TripPrint 계정 삭제 핵심 안내',
      summaryBullets: [
        '앱 안의 [마이 → 계정 삭제] 메뉴에서 고객센터 대기나 90일 복구 유예 없이 본인이 직접 즉시 탈퇴를 신청할 수 있어요.',
        '삭제 확정 즉시 모든 기기 세션이 로그아웃되며, 서버 자동 정리 작업이 계정·개인 소유 여행·영수증·사진 원본을 영구 파기해요.',
        '다른 동행자가 참여 중인 본인 소유 여행이 있다면 동행자의 기록 보호를 위해 참여자에게 소유권을 넘긴 뒤 바로 탈퇴할 수 있어요.',
      ],
      articles: [
        {
          id: 'del-1',
          title: '1. 앱에서 직접 계정 삭제하는 방법',
          body: '1단계: TripPrint 앱 하단 탭에서 [마이(/my)]로 이동합니다.\n2단계: 계정 관리 영역의 [계정 삭제(/account)]를 누릅니다.\n3단계: 화면에 표시되는 내 계정 이메일과 함께 삭제될 개인 소유 여행 개수를 확인합니다. (다른 참여자가 있는 공동 여행의 소유자인 경우, 화면에서 동행자를 선택해 [소유권 이전하기]를 먼저 완료합니다.)\n4단계: 최근 로그인 확인 후 [계정 삭제] 확인 버튼을 누르면 즉시 삭제가 접수되고 모든 세션이 종료됩니다.',
        },
        {
          id: 'del-2',
          title: '2. 영구 삭제되는 데이터 항목',
          body: '• 계정 식별 정보: 내부 회원 ID, Google 등 소셜 계정 연결 키(sub), 비공개 이메일 주소, 로그인 세션 토큰\n• 프로필 및 미디어: 프로필 닉네임·사진(Cloudflare R2 원본 포함)\n• 개인 여행 기록: 본인만 참여하는 모든 여행, DAY별 일정, 장소 메모, 경비, 체크리스트, 영수증 이미지·품목 및 본인이 발행한 공개 공유 사본\n• 공동 여행 내 본인 업로드: 다른 사람이 소유한 공유 여행에 본인이 직접 업로드한 영수증·사진 원본 및 연결 비용',
        },
        {
          id: 'del-3',
          title: '3. 유지되거나 기기에서 별도 삭제가 필요한 항목',
          body: '• 다른 회원이 소유한 공동 여행의 공통 일정표: 함께 계획한 다른 참여자의 이용을 위해 해당 여행 자체는 유지되며, 탈퇴 회원의 참여 권한과 구성원 표시만 제거됩니다.\n• 비식별 일별 통계: 이메일·회원 ID가 처음부터 포함되지 않은 익명 집계 수치는 개인을 식별할 수 없어 파기 대상 개인정보에 해당하지 않습니다.\n• 기기 내부 게스트 저장본: 로그인 없이 기기에만 저장한 게스트 여행은 서버에 존재하지 않으므로 스마트폰에서 TripPrint 앱 데이터를 삭제하거나 앱을 제거하면 함께 삭제됩니다.',
        },
      ],
    },
  },
  en: {
    terms: {
      title: 'Terms of Service',
      subtitle:
        'Rules for using TripPrint itinerary planning, visit records, and sharing',
      effectiveLabel: 'Effective Dec 11, 2026',
      offlineBadge: 'Built-in copy · Offline ready',
      summaryTitle: 'Terms of Service at a glance',
      summaryBullets: [
        'Guest trips stay solely on your current device; after linking an account, you choose which local trips to import to the cloud.',
        'Places, transit durations, and receipt items are saved only after you review and confirm them.',
        'Shared links expose a read-only day-by-day place snapshot without private notes or raw receipt images.',
        'You can delete your account anytime in [My → Delete account] with no waiting period.',
      ],
      articles: [
        {
          id: 'terms-1',
          title: 'Article 1 (Purpose & Scope)',
          body: 'These Terms govern your access to and use of TripPrint mobile applications and web pages for destination discovery, day-by-day public transit & walking itinerary planning, receipt-based visit logging, and read-only trip sharing.',
        },
        {
          id: 'terms-2',
          title: 'Article 2 (Guest Mode & Account Linking)',
          body: '1. Guest trips are stored exclusively in local device storage (SQLite / IndexedDB) and cannot be recovered if you uninstall the app or lose your device.\n2. After signing in with Google or another enabled provider, you may selectively import local guest trips via [My → Import device trips]. Local trips are never merged automatically without your selection.',
        },
        {
          id: 'terms-3',
          title: 'Article 3 (Reference Data & Receipt Verification)',
          body: 'TripPrint is an itinerary and record tool, not a booking agency (OTA). External map data (Google Maps/Places), flight lookups, and city guides are for planning reference and do not guarantee real-time operations. OCR receipt drafts require your explicit confirmation before saving and do not overwrite your original planned itinerary.',
        },
        {
          id: 'terms-4',
          title: 'Article 4 (User Content & Shared Trips)',
          body: 'You retain copyright ownership of the itineraries, notes, and photos you create. When you publish a share link, only a read-only snapshot of the trip title and day-by-day places is visible to viewers.',
        },
        {
          id: 'terms-5',
          title: 'Article 5 (Banner Ads & Account Termination)',
          body: 'Non-intrusive banner ads (Google AdMob) may appear on browse and list screens, never inside active editing or account deletion flows. You may terminate your account anytime via [My → Delete account (/account)].',
        },
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      subtitle:
        'Data collection, cloud storage, AdMob identifiers, and self-service deletion',
      effectiveLabel: 'Effective Dec 11, 2026',
      offlineBadge: 'Built-in copy · Offline ready',
      summaryTitle: 'Privacy Policy at a glance',
      summaryBullets: [
        'Minimal collection: Google Sign-In requests only your account ID (sub) and email—never passport numbers, payment cards, contacts, or Gmail messages.',
        'Separated storage: Guest trips remain on-device (SQLite), while member trips and uploaded photos are stored over HTTPS in Cloudflare D1 & private R2.',
        'Ads & zero-PII analytics: Banner ads (Google AdMob) may use your device advertising ID (ADID/IDFA); product KPI events contain zero personal identifiers.',
        'Immediate self-deletion: Confirming deletion in [My → Delete account] revokes all sessions immediately and permanently purges your account and personal trips.',
      ],
      articles: [
        {
          id: 'privacy-1',
          title: '1. Data We Collect & What We Never Collect',
          body: '• Account Linking (Google OAuth): OpenID subject identifier (sub) and email address. Provider access tokens are verified transiently and not stored in our account table.\n• User-Created Content: Display nickname, optional profile photo, trip plans, places, expenses, checklists, and uploaded receipt/trip photos.\n• Automatic Technical Data: Device Advertising ID (ADID/IDFA) for AdMob banners on non-editing screens, and anonymous zero-PII KPI events (no user ID, email, or IP). Short-lived IP counters (1-minute window) are used solely for anti-abuse rate limiting and purged hourly.\n• Never Collected: Passport numbers, government IDs, credit card numbers, phone numbers, birth dates, or continuous background GPS tracking.',
        },
        {
          id: 'privacy-2',
          title: '2. On-Device vs. Cloud Storage & Subprocessors',
          body: '• Guest Mode: Stored locally on your device only.\n• Member Mode: Stored over TLS (HTTPS) in Cloudflare D1 (structured trip snapshots) and private Cloudflare R2 buckets (profile and receipt images).\n• Subprocessors: Cloudflare, Inc. (global cloud hosting, D1, R2) and Google LLC (Google OAuth 2.0, Google Maps/Places API, Google AdMob). We never sell personal data.',
        },
        {
          id: 'privacy-3',
          title: '3. Advertising ID (AdMob) Opt-Out Controls',
          body: 'You can reset or limit personalized advertising anytime in your OS settings:\n• Android: Settings → Google → Ads → Delete advertising ID / Opt out of Ads Personalization\n• iOS: Settings → Privacy & Security → Tracking → Disable Allow Apps to Request to Track',
        },
        {
          id: 'privacy-4',
          title: '4. Data Retention & Account Deletion (account-delete-v1)',
          body: 'Personal data is retained until you delete your account. In [My → Delete account (/account)], after transferring ownership of any multi-member trips you own and confirming recent sign-in, all sessions and private file URLs are revoked immediately. Hourly server cleanup permanently deletes your R2 media files, personal trips, public shares, and D1 user record.',
        },
        {
          id: 'privacy-5',
          title: '5. Children, Security & Contact',
          body: 'TripPrint is not directed to children under 14. All traffic uses HTTPS encryption, signed session tokens, and strict private R2 access controls. For privacy inquiries, use [My → Help & contact] in the app. Policy version: 2026-12-11.',
        },
      ],
    },
    'account-deletion': {
      title: 'Account & Data Deletion Guide',
      subtitle:
        'How to permanently delete your TripPrint account and cloud data',
      effectiveLabel: 'Effective Dec 11, 2026',
      offlineBadge: 'Self-service deletion (account-delete-v1)',
      summaryTitle: 'Account deletion summary',
      summaryBullets: [
        'Delete directly inside the app via [My → Delete account] with no 90-day hold.',
        'All sessions are revoked immediately, and personal trips, receipt images, and account records are permanently erased.',
      ],
      articles: [
        {
          id: 'del-1',
          title: '1. Steps to Delete Your Account',
          body: 'Open TripPrint → Tap [My (/my)] → Tap [Delete account (/account)] → Transfer ownership if you own a shared multi-member trip → Confirm deletion. All active sessions are terminated immediately.',
        },
        {
          id: 'del-2',
          title: '2. Data Deleted vs. Local Device Data',
          body: 'Your account ID, email, OAuth link, profile photo, personal trips, expenses, receipt images, and public shares are permanently purged from Cloudflare D1 and R2. Guest trips saved only on your device can be removed by clearing app storage or uninstalling the app.',
        },
      ],
    },
  },
  ja: {
    terms: {
      title: 'サービス利用規約',
      subtitle: 'TripPrint 旅程作成・訪問記録・共有サービスの利用条件',
      effectiveLabel: '施行日 2026. 12. 11',
      offlineBadge: 'アプリ内蔵本文 · オフライン閲覧可',
      summaryTitle: 'ひと目でわかる利用規約のポイント',
      summaryBullets: [
        'ゲストで作成した旅行はこの端末内にのみ保存され、アカウント連携後に選んだ旅行だけをクラウドへ移行できます。',
        '場所・移動時間・レシート明細は、ご自身で確認して保存した内容のみ日程に反映されます。',
        '共有リンクでは日別の場所リストの閲覧専用コピーのみ公開され、非公開メモやレシート原本画像は公開されません。',
        'アプリ内の［マイ → アカウント削除］から猶予期間なしでいつでも退会・データ削除を行えます。',
      ],
      articles: [
        {
          id: 'terms-1',
          title: '第1条（目的および適用範囲）',
          body: '本規約は、TripPrintが提供する旅行先探索、日別の公共交通・徒歩旅程作成、レシート・訪問記録管理、および日程共有サービスの利用条件を定めます。',
        },
        {
          id: 'terms-2',
          title: '第2条（ゲスト利用とアカウント連携・移行）',
          body: '1. ゲストモードの記録は端末内（SQLite / IndexedDB）にのみ保存され、アプリ削除や端末紛失時には復元できません。\n2. Google連携後、［マイ → 端末の旅行を取り込む］から選択した旅行のみクラウドへ引き継ぐことができます。',
        },
        {
          id: 'terms-3',
          title: '第3条（地図・移動情報およびレシート記録）',
          body: '本サービスは予約・決済を代行する旅行代理店ではありません。Google Maps等の外部情報は参考資料であり実際の運行や営業を保証しません。レシートOCR結果は利用者が確認・保存した時点で反映され、元の計画を自動上書きしません。',
        },
        {
          id: 'terms-4',
          title: '第4条（コンテンツの権利・広告・退会）',
          body: '作成した旅程や写真の著作権は利用者に帰属します。編集画面を除く一覧・案内画面にバナー広告（Google AdMob）を表示する場合があります。退会は［マイ → アカウント削除］からいつでも実行できます。',
        },
      ],
    },
    privacy: {
      title: 'プライバシーポリシー',
      subtitle:
        '取得項目・クラウド保管・AdMob広告ID・アカウント削除手続きのご案内',
      effectiveLabel: '施行日 2026. 12. 11',
      offlineBadge: 'アプリ内蔵本文 · オフライン閲覧可',
      summaryTitle: 'ひと目でわかる個人情報保護のポイント',
      summaryBullets: [
        '最小取得の原則：Google連携では識別子(sub)とメールアドレスのみ取得し、パスポート番号・カード番号・連絡先・Gmail本文は取得しません。',
        '分離保管：ゲスト記録は端末内(SQLite)、会員の旅程と画像はHTTPS暗号化通信によりCloudflare D1・非公開R2に保管されます。',
        '広告と非識別統計：バナー広告(Google AdMob)に広告ID(ADID/IDFA)が使われる場合があり、利用統計(KPI)は個人識別子なしで集計されます。',
        '即時セルフ削除：［マイ → アカウント削除］で確定すると即座にセッションが破棄され、アカウントと個人旅行データが完全削除されます。',
      ],
      articles: [
        {
          id: 'privacy-1',
          title: '1. 取得する情報と取得しない情報',
          body: '• Google連携時：OpenID識別子(sub)およびメールアドレス（アクセストークンは検証のみに使用しDB保存しません）。\n• 利用者入力情報：ニックネーム、プロフィール画像（任意）、旅程・場所・費用・アップロードしたレシート/旅行写真。\n• 自動処理項目：バナー広告用の端末広告ID(ADID/IDFA)、会員ID・メール・IPを含まない匿名KPIイベント。\n• 取得しない情報：パスポート番号、クレジットカード番号、電話番号、生年月日、バックグラウンドGPS追跡。',
        },
        {
          id: 'privacy-2',
          title: '2. 保管場所および外部委託（国外移転）',
          body: 'ゲスト記録は端末内にのみ保存されます。会員データはCloudflare, Inc.（米国・グローバルエッジ：D1データベースおよび非公開R2ストレージ）にTLS暗号化通信で保管し、認証・地図検索・広告配信にGoogle LLC（OAuth 2.0、Maps/Places、AdMob）を利用します。',
        },
        {
          id: 'privacy-3',
          title: '3. 広告ID（AdMob）のオプトアウト方法',
          body: '端末の設定からいつでもパーソナライズド広告を無効化できます。\n• Android：設定 → Google → 広告 → 広告IDを削除 または 広告のカスタマイズをオフ\n• iOS：設定 → プライバシーとセキュリティ → トラッキング → アプリからのトラッキング要求を許可をオフ',
        },
        {
          id: 'privacy-4',
          title: '4. 保有期間およびアカウント削除（account-delete-v1）',
          body: '［マイ → アカウント削除(/account)］にて共同旅行の所有権移転（該当する場合）と本人確認後に削除を確定すると、全セッションが即時失効し、サーバーの定期クリーンアップによりR2原本画像とD1上の個人旅行・アカウント情報が完全に破棄されます。施行日・バージョン：2026-12-11。',
        },
      ],
    },
    'account-deletion': {
      title: 'アカウントおよびデータ削除のご案内',
      subtitle: 'TripPrint 退会およびクラウドデータの完全削除手順',
      effectiveLabel: '施行日 2026. 12. 11',
      offlineBadge: 'アプリ内即時削除対応 (account-delete-v1)',
      summaryTitle: 'アカウント削除のポイント',
      summaryBullets: [
        'アプリ内の［マイ → アカウント削除］から猶予期間なしで即時削除を申請できます。',
        '確定後ただちに全セッションが終了し、アカウント情報・個人旅行・レシート画像が完全破棄されます。',
      ],
      articles: [
        {
          id: 'del-1',
          title: '1. アプリ内での削除手順と破棄範囲',
          body: '［マイ(/my)］→［アカウント削除(/account)］を開き、共同旅行がある場合は所有権を同行者へ移したうえで削除を確定してください。Google連携情報、メール、プロフィール画像、個人所有の旅行・レシート画像・公開リンクはCloudflare D1/R2から完全に削除されます。',
        },
      ],
    },
  },
};

export function normalizeLegalDocumentKind(
  raw?: string | null,
): LegalDocumentKind {
  if (raw === 'privacy') return 'privacy';
  if (raw === 'account-deletion') return 'account-deletion';
  return 'terms';
}

export function normalizeLegalLocale(raw?: string | null): LegalLocale {
  if (raw === 'en') return 'en';
  if (raw === 'ja') return 'ja';
  return 'ko';
}

export function getLegalDocument(
  kind: LegalDocumentKind,
  locale: LegalLocale = 'ko',
): LegalDocumentContent {
  const safeLocale = normalizeLegalLocale(locale);
  const safeKind = normalizeLegalDocumentKind(kind);
  const doc = LEGAL_DOCUMENTS[safeLocale][safeKind];
  return {
    kind: safeKind,
    locale: safeLocale,
    version: LEGAL_POLICY_VERSION,
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    ...doc,
  };
}
