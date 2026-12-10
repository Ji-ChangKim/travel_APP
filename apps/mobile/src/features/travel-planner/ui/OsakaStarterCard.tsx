import { useLocale } from '@/features/localization/localeState';
import { PlannerButton, PlannerCard, PlannerText } from './PlannerUi';
import { osakaStarterNames } from '../model/osakaStarter';

const copy = {
  ko: { title: '도톤보리부터 골목 산책', add: 'DAY 1에 두 장소 담기' },
  ja: { title: '道頓堀から路地散策', add: 'DAY 1 に2か所を追加' },
  en: {
    title: 'Dotonbori and its side streets',
    add: 'Add both places to Day 1',
  },
};

export default function OsakaStarterCard({ onAdd }: { onAdd: () => void }) {
  const language = useLocale();
  const text = copy[language];
  return (
    <PlannerCard>
      <PlannerText role="item">{text.title}</PlannerText>
      <PlannerText role="support">
        {osakaStarterNames(language).join(' → ')}
      </PlannerText>
      <PlannerButton
        label={text.add}
        icon="add-outline"
        primary
        onPress={onAdd}
      />
    </PlannerCard>
  );
}
