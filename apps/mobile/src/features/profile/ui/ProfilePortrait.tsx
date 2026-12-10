import {
  Image,
  Pressable,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  numberToken,
  transitRadius,
  transitSpace,
  useTransitTheme,
} from '@/constants/transitTheme';
import { tp } from '@/features/localization/plannerCopy';
import { PlannerText } from '@/features/travel-planner/ui/PlannerUi';

// 프로필 생성·편집이 함께 쓰는 사진 영역. 사진이 없으면 앱 심볼을 기본 이미지로 보여 준다.
// 사진 변경은 Google 회원만 가능하므로 editable이 아니면 누를 수 없는 그림만 둔다.
export default function ProfilePortrait({
  photo,
  editable,
  disabled,
  onPress,
}: {
  photo: ImageSourcePropType | undefined;
  editable: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { color } = useTransitTheme();
  const image = (
    <View style={[s.portrait, { backgroundColor: color.selected }]}>
      <Image
        accessible={false}
        source={
          photo ??
          require('../../../../assets/brand/tripprint-v1/tripprint-app-icon-source.png')
        }
        style={photo ? s.photo : s.defaultPhoto}
      />
    </View>
  );
  if (!editable) return <View style={s.group}>{image}</View>;
  return (
    <View style={s.group}>
      <Pressable
        testID="profile-photo"
        accessibilityRole="button"
        accessibilityLabel={tp('profilePhotoHint')}
        disabled={disabled}
        onPress={onPress}
      >
        {image}
        <View
          accessible={false}
          style={[
            s.plus,
            { backgroundColor: color.primary, borderColor: color.canvas },
          ]}
        >
          <Ionicons
            name="add"
            size={numberToken('primitive.dimension.icon')}
            color={color.onPrimary}
          />
        </View>
      </Pressable>
      <PlannerText role="support" muted align="center">
        {tp('profilePhotoHint')}
      </PlannerText>
    </View>
  );
}

const portraitSize = transitSpace[16] + transitSpace[8];
const s = StyleSheet.create({
  group: { alignItems: 'center', gap: transitSpace[3] },
  portrait: {
    width: portraitSize,
    height: portraitSize,
    borderRadius: transitRadius.sheet,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: { width: '100%', height: '100%' },
  defaultPhoto: { width: '76%', aspectRatio: 337 / 216, resizeMode: 'contain' },
  plus: {
    position: 'absolute',
    right: -transitSpace[1],
    bottom: -transitSpace[1],
    width: numberToken('primitive.dimension.touch') - transitSpace[4],
    height: numberToken('primitive.dimension.touch') - transitSpace[4],
    borderRadius: transitRadius.pill,
    borderWidth: transitSpace[1] / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
