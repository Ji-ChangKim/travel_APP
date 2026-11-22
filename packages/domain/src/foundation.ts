import type { TripStatus } from './index';

// M1 서버 계약을 기존 모바일 메모리 객체와 분리해 단계적으로 이행한다.
export const SUPPORTED_CURRENCIES = [
  'KRW',
  'JPY',
  'USD',
  'TWD',
  'VND',
  'THB',
  'CNY',
  'SGD',
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const DECIMAL_CURRENCIES = ['USD', 'THB', 'CNY', 'SGD'] as const;

export function isDecimalCurrency(currency: string): boolean {
  return (DECIMAL_CURRENCIES as readonly string[]).includes(currency);
}

// API 금액은 정밀도를 보존하는 십진 문자열을 사용한다.
export type DecimalAmount = string;

// 사용자가 확인해 입력한 항공편 정보만 보관한다.
export interface FlightDetails {
  number: string;
  departure: string;
  arrival: string;
  departureTerminal?: string;
  arrivalTerminal?: string;
  arrivalTime?: string;
  arrivalDate?: string;
  durationMinutes?: number;
  baggageKg?: number;
  cabin?: string;
  aircraftType?: string;
  aircraftRegistration?: string;
}

// 서버 여행 생성의 입력 필드를 정의한다.
export interface PersistedTripInput {
  // 날짜 미정은 빈 날짜와 명시적 일수를 함께 저장하며 임의 달력 날짜를 만들지 않는다.
  dateMode?: 'fixed' | 'undated';
  dayCount?: number;
  destinations?: import('./planning').TripDestination[];
  title?: string;
  country: string;
  city: string;
  startDate: string;
  endDate: string;
  timezone: string;
  defaultCurrency?: SupportedCurrency;
  coverColor?: string;
  // 사용자 확인 항공편이며 운항 조회 또는 예약 인증 결과가 아니다.
  flight?: FlightDetails & { time: string };
  flights?: (FlightDetails & {
    time: string;
    date: string;
    role: 'outbound' | 'inbound' | 'additional';
  })[];
}

// 서버가 확정한 여행과 집계 버전을 정의한다.
export interface PersistedTrip extends PersistedTripInput {
  id: string;
  title: string;
  ownerId: string;
  version: number;
  defaultCurrency: SupportedCurrency;
  coverColor: string;
  status: TripStatus;
}

// 멱등 저장 결과의 서버 메타데이터를 정의한다.
export interface MutationResult<T> {
  data: T;
  replayed: boolean;
}

// 공개 오류 계약에 내부 SQL과 인증 정보를 포함하지 않는다.
export interface FoundationApiError {
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
}
