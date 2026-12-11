import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { IconButton, Screen, T } from '../src/ui/kit';
import { strings } from '../src/ui/strings';
import { colors, space } from '../src/ui/theme';

export default function Licences() {
  const router = useRouter();
  const l = strings.licences;
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: space.screen, gap: space.lg }}>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <T v="title" accessibilityRole="header">
            {l.title}
          </T>
          <IconButton name="close" label={strings.catchSheet.close} onPress={() => router.back()} />
        </View>
        {l.items.map(([name, licence]) => (
          <View key={name} style={{ gap: 2 }}>
            <T v="bodyStrong">{name}</T>
            <T v="body" color={colors.textMuted}>
              {licence}
            </T>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
