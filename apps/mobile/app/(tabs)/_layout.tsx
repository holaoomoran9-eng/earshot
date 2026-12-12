import { Tabs } from 'expo-router';
import { TabBar } from '../../src/ui/radio/TabBar';
import { colors } from '../../src/ui/theme';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={() => <TabBar />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.ink } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="echoes" />
      <Tabs.Screen name="tape" />
    </Tabs>
  );
}
