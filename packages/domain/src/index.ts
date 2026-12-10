// 발자취 기기 콘텐츠 모델을 공개한다.
export type {
  TrailFlight,
  TrailPlan,
  TrailReceipt,
  TrailJourney,
} from './trail';

// 여행 진행 상태를 구분한다.
export type TripStatus =
  | 'DRAFT' // 작성 중
  | 'PLANNED' // 여행 예정
  | 'IN_PROGRESS' // 여행 중
  | 'COMPLETED' // 여행 완료 (발자국 전환 대상)
  | 'ARCHIVED'; // 보관됨

// 장소의 유형 및 성격을 구분한다.
export type PlaceCategory =
  | 'stay' // 숙소
  | 'food' // 식당
  | 'cafe' // 카페
  | 'sightseeing' // 관광지/명소
  | 'activity' // 액티비티/체험
  | 'etc'; // 기타

// 여행 동행자의 접근 및 편집 권한을 정의한다.
export type MemberRole = 'owner' | 'editor' | 'viewer';

// 방문 인증 수단을 구분한다.
export type VerificationMethod = 'gps' | 'manual' | 'receipt';

// 사용자 접속 OS 플랫폼을 구분한다.
export type OsPlatform = 'android' | 'ios' | 'web';

// 사용자 인증 제공자 유형을 구분한다.
export type AuthProvider =
  'google' | 'kakao' | 'naver' | 'apple' | 'facebook' | 'email' | 'guest';

// 사용자 기본 프로필 정보를 정의한다.
export interface Profile {
  id: string;
  nickname: string;
  nicknameConfigured?: boolean;
  nicknameNextChangeAt?: string | null;
  nicknameChangeAllowed?: boolean;
  canEditProfile?: boolean;
  avatarUrl?: string | null;
  bio?: string | null;
  travelStyles?: string[];
  phone?: string | null;
  osPlatform?: OsPlatform;
  authProvider?: AuthProvider;
  linkedId?: string;
  linkedAt?: string;
  gender?: 'female' | 'male' | 'unspecified' | null;
  birthDate?: string | null;
  onboardingCompleted?: boolean;
  avatarType?: 'default' | 'avatar' | 'photo';
  avatarId?: string | null;
  photoFileRef?: string | null;
  completedAt?: string | null;
  revision?: number;
  lastSignInAt?: string;
  createdAt: string;
  updatedAt: string;
}

// 본인 프로필 수정과 온보딩 완료 요청에서 허용하는 필드를 정의한다.
export interface ProfileUpdate {
  nickname?: string;
  bio?: string | null;
  travelStyles?: string[];
  gender?: NonNullable<Profile['gender']>;
  birthDate?: string | null;
  onboardingCompleted?: true;
}

// 장소 마스터 정보를 정의한다.
export interface Place {
  id: string;
  name: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  category: PlaceCategory;
  phone?: string | null;
  createdAt: string;
}

// 여행 마스터 정보(국가, 도시, 기간, 상태 등)를 정의한다.
export interface Trip {
  id: string;
  userId: string;
  title: string;
  country: string;
  city: string;
  startDate: string;
  endDate: string;
  status: TripStatus;
  coverColor: string;
  inviteCode?: string; // 6~8자리 초대 코드
  createdAt: string;
  updatedAt: string;
}

// 여행의 동행 멤버 정보를 정의한다.
export interface TripMember {
  id: string;
  tripId: string;
  userId: string;
  role: MemberRole;
  joinedAt: string;
}

// 특정 일차의 날짜 정보를 정의한다.
export interface TripDay {
  id: string;
  tripId: string;
  dayNumber: number;
  tripDate: string;
  createdAt: string;
}

// 일정의 성격을 구분한다 (장소, 이동, 숙소, 예약, 할일, 메모).
export type ScheduleType =
  'PLACE' | 'TRANSPORT' | 'STAY' | 'RESERVATION' | 'TODO' | 'MEMO';

// 갈 예정인 장소의 세부 일정을 정의한다.
export interface ItineraryItem {
  id: string;
  tripDayId: string;
  placeId: string;
  type?: ScheduleType;
  title?: string;
  timeSlot?: string | null;
  sortOrder: number;
  estimatedCost?: number | null;
  actualCost?: number | null;
  memo?: string | null;
  transitInfo?: string | null; // 이동 수단 및 소요시간 안내
  isCompleted?: boolean; // 체크인/방문 완료 여부
  imageUrl?: string | null; // 장소 사진 URL
  createdAt: string;
  place?: Place;
}

// 여행 경비(예상/실제) 및 지출 내역을 정의한다.
export interface Expense {
  id: string;
  tripId: string;
  tripDayId?: string | null;
  scheduleId?: string | null;
  title: string;
  amount: number;
  currency: string;
  category: 'food' | 'transport' | 'stay' | 'activity' | 'shopping' | 'etc';
  isActual: boolean; // false: 예상 비용, true: 실제 지출
  paidByUserId?: string | null;
  createdAt: string;
}

// 여행 준비물 및 체크리스트 항목을 정의한다.
export interface ChecklistItem {
  id: string;
  tripId: string;
  title: string;
  isCompleted: boolean;
  assignedUserId?: string | null;
  createdAt: string;
}

// 실제로 방문한 장소(체크인/발자국)를 정의한다.
export interface Visit {
  id: string;
  tripId: string;
  placeId: string;
  userId: string;
  visitedAt: string;
  latitude?: number | null;
  longitude?: number | null;
  verification: VerificationMethod;
  isVerified: boolean;
  createdAt: string;
  place?: Place;
}

// 방문 장소에 남긴 후기 및 별점 리뷰를 정의한다.
export interface Review {
  id: string;
  visitId: string;
  userId: string;
  rating: number;
  content: string;
  createdAt: string;
  updatedAt: string;
}

// 영수증 OCR 분석 및 결제 내역을 정의한다.
export interface Receipt {
  id: string;
  visitId?: string | null;
  userId: string;
  merchantName?: string | null;
  transactionDate?: string | null;
  totalAmount?: number | null;
  ocrRawText?: string | null;
  createdAt: string;
}

// 여행 공유를 위한 읽기 전용 링크 정보를 정의한다.
export interface ShareLink {
  id: string;
  tripId: string;
  token: string;
  expiresAt?: string | null;
  permissions: 'read_only';
  createdAt: string;
}

// 서버 저장 기반 계약을 공개한다.
export {
  SUPPORTED_CURRENCIES,
  DECIMAL_CURRENCIES,
  isDecimalCurrency,
  type DecimalAmount,
  type FoundationApiError,
  type MutationResult,
  type PersistedTrip,
  type PersistedTripInput,
  type FlightDetails,
  type SupportedCurrency,
} from './foundation';
export type {
  WorkspaceSchedule,
  WorkspaceDay,
  DayConditions,
  SchedulePlanContent,
  WorkspaceMedia,
  WorkspaceExpense,
  WorkspaceReceipt,
  WorkspaceSnapshot,
  CommunityPost,
  ReceiptDraft,
  ReceiptItem,
  ReceiptCategory,
} from './workspace';
export {
  discoveryDestinations,
  type DiscoveryDestination,
} from './destinations';
export {
  tripLifecycle,
  tripToday,
  validTripDates,
  type TripLifecycle,
  type TripTiming,
} from './tripLifecycle';
export * from './planning';
export {
  LEGAL_EFFECTIVE_DATE,
  LEGAL_POLICY_VERSION,
  getLegalDocument,
  normalizeLegalDocumentKind,
  normalizeLegalLocale,
  type LegalArticle,
  type LegalDocumentContent,
  type LegalDocumentKind,
  type LegalLocale,
} from './legalPolicies';
