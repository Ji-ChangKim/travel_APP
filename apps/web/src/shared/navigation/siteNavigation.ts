export const siteNavigation = [
  { href: '#journey', label: '여행의 흐름' },
  { href: '#records', label: '기록 방식' },
] as const;

export const siteLegalNavigation = [
  { href: '/terms', label: '이용약관' },
  { href: '/privacy', label: '개인정보 처리방침' },
  { href: '/account-deletion', label: '계정 삭제 안내' },
] as const;

export const siteRoutes = {
  landing: '/',
  home: '/home',
  terms: '/terms',
  privacy: '/privacy',
  accountDeletion: '/account-deletion',
} as const;
