import { StyleSheet } from 'react-native';
import { colors, designTokens } from '@/constants/theme';

const { status } = designTokens.color;

// 메뉴 아이콘은 정해진 상태 색만 쓴다.
export const homeMenuTones = {
  coral: { surface: colors.selectedSurface, icon: colors.actionPressed },
  info: { surface: status.infoSurface, icon: status.info },
  success: { surface: status.successSurface, icon: status.success },
  warning: { surface: status.warningSurface, icon: status.warning },
} as const;

// 홈 첫 화면의 사진, 겹친 카드, 메뉴, 도시, 추천 코스를 구성한다.
export const homeStageStyles = StyleSheet.create({
  stage: { marginHorizontal: -20, marginTop: -12 },
  photo: {
    minHeight: 280,
    justifyContent: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 72,
    backgroundColor: colors.text,
    overflow: 'hidden',
  },
  // 앱에 포함한 사진은 원본 크기가 기본값이라 표시 크기를 직접 지정한다.
  photoFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  credit: {
    position: 'absolute',
    top: 8,
    right: 12,
    maxWidth: '70%',
    color: colors.textLight,
    fontSize: 13,
    lineHeight: 18,
  },
  copy: { gap: 8 },
  headline: {
    color: colors.textLight,
    fontSize: 28,
    lineHeight: 38,
    fontWeight: '700',
  },
  captionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  caption: {
    flexShrink: 1,
    color: colors.textLight,
    fontSize: 14,
    lineHeight: 22,
  },
  guideLink: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  guideLinkText: {
    color: colors.textLight,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  card: {
    marginTop: -48,
    marginHorizontal: 20,
    borderRadius: designTokens.radius.card,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    boxShadow: '0px 8px 24px rgba(32,50,71,0.14)',
    elevation: 4,
  },
  startCard: { padding: 16, gap: 12 },
  field: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fieldDivider: { height: 1, backgroundColor: colors.border },
  fieldCopy: { flex: 1, minWidth: 0 },
  fieldLabel: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  fieldValue: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '700',
  },
  loading: { padding: 16 },
  menu: { flexDirection: 'row', marginHorizontal: -4 },
  menuItem: {
    width: '25%',
    minHeight: 88,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 8,
  },
  menuIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  section: { gap: 12 },
  sectionTitle: {
    color: colors.text,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
  },
  cityGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
    rowGap: 16,
  },
  cityItem: { width: '25%', paddingHorizontal: 4, gap: 8 },
  cityPhoto: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  cityName: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  courseRow: { gap: 12, paddingRight: 20 },
  courseCard: {
    width: 256,
    borderRadius: designTokens.radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  coursePhoto: {
    width: '100%',
    height: 136,
    backgroundColor: colors.surfaceMuted,
  },
  courseBody: { padding: 12, gap: 4 },
  courseTag: { color: colors.secondary, fontSize: 13, lineHeight: 18 },
  courseTitle: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '700',
  },
  courseSource: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  courseAction: { paddingHorizontal: 4, paddingBottom: 4 },
});
