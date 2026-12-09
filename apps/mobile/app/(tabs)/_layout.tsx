import { Tabs } from 'expo-router';
import { TabBar, type TabBarProps } from '../../src/ui/radio/TabBar';
import { colors } from '../../src/ui/theme';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...(props as unknown as TabBarProps)} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.ink } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="echoes" />
    </Tabs>
  );
}
