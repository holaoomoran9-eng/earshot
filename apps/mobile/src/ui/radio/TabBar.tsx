import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, T } from '../kit';
import { strings } from '../strings';
import { colors, size } from '../theme';

const TABS = {
  index: { icon: 'tabDial', label: strings.tabs.dial, a11y: strings.tabs.dialA11y },
  echoes: { icon: 'tabEchoes', label: strings.tabs.echoes, a11y: strings.tabs.echoesA11y },
} as const;

/** The subset of the navigator's tab bar props this bar uses. */
export interface TabBarProps {
  state: { index: number; routes: { key: string; name: string }[] };
  navigation: { navigate(name: string): void };
}

/** Two tabs (Dial, Echoes): the design's Tape tab is not built (owner, 2026-12-09). */
export function TabBar({ state, navigation }: TabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[s.bar, { paddingBottom: insets.bottom, height: size.tabBarHeight + insets.bottom }]}
    >
      {state.routes.map((r, i) => {
        const tab = TABS[r.name as keyof typeof TABS];
        if (!tab) return null;
        const active = state.index === i;
        const c = active ? colors.text : colors.textMuted;
        return (
          <Pressable
            key={r.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.a11y}
            accessibilityState={{ selected: active }}
            onPress={() => navigation.navigate(r.name)}
            style={s.tab}
          >
            <Icon name={tab.icon} color={c} />
            <T v="monoSmall" color={c}>
              {tab.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.ink,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: size.touchTarget,
  },
});
