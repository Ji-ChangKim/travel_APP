import type { ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DiscoveryDestination } from '@wherego/domain';
import Text from '@/components/ui/AppText';
import PhotoScrim from '@/components/ui/PhotoScrim';
import { colors } from '@/constants/theme';
import { t } from '@/features/localization/translate';
import { cityGuides, cityPhotoCredit } from '../../community/model/cityGuides';
import { homeStageStyles as s } from '../styles/homeStageStyles';

// 여행 도시 사진 위에 지금 할 일을 보여 주고, 행동 카드를 사진에 겹쳐 놓는다.
export default function HomeStage({
  photoKey,
  headline,
  caption,
  onOpenGuide,
  children,
}: {
  photoKey: DiscoveryDestination['key'];
  headline: string;
  caption?: string;
  onOpenGuide?: () => void;
  children: ReactNode;
}) {
  const credit = cityPhotoCredit(photoKey);
  return (
    <View style={s.stage} testID="home-stage">
      <View style={s.photo}>
        <Image
          accessible={false}
          source={cityGuides[photoKey].photo}
          style={s.photoFill}
          resizeMode="cover"
        />
        <PhotoScrim id="home-stage-scrim" />
        <Text style={s.credit} numberOfLines={1}>
          {t('사진:')} {credit.author} · {credit.license}
        </Text>
        <View style={s.copy}>
          <Text accessibilityRole="header" style={s.headline}>
            {headline}
          </Text>
          {caption || onOpenGuide ? (
            <View style={s.captionRow}>
              <Text style={s.caption}>{caption}</Text>
              {onOpenGuide ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={t('도시 가이드')}
                  onPress={onOpenGuide}
                  style={s.guideLink}
                >
                  <Text style={s.guideLinkText}>{t('도시 가이드')}</Text>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={colors.textLight}
                  />
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
      <View style={s.card}>{children}</View>
    </View>
  );
}
