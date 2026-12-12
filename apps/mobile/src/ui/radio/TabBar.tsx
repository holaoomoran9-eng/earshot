import { usePathname, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, T } from '../kit';
import { strings } from '../strings';
import { colors, size } from '../theme';

const TABS = [
  { href: '/', icon: 'tabDial', label: strings.tabs.dial, a11y: strings.tabs.dialA11y },
  { href: '/echoes', icon: 'tabEchoes', label: strings.tabs.echoes, a11y: strings.tabs.echoesA11y },
  { href: '/tape', icon: 'tabTape', label: strings.tabs.tape, a11y: strings.tabs.tapeA11y },
] as const;

/**
 * Three tabs (Dial, Echoes, Tape; Tape confirmed by the owner 2026-12-12). Uses Expo Router
 * directly rather than the navigator's tab bar props, whose shape differs between versions.
 */
export function TabBar() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const path = usePathname();
  return (
    <View
      style={[s.bar, { paddingBottom: insets.bottom, height: size.tabBarHeight + insets.bottom }]}
    >
      {TABS.map((tab) => {
        const active = tab.href === '/' ? path === '/' : path.startsWith(tab.href);
        const c = active ? colors.text : colors.textMuted;
        return (
          <Pressable
            key={tab.href}
            accessibilityRole="tab"
            accessibilityLabel={tab.a11y}
            accessibilityState={{ selected: active }}
            onPress={() => router.navigate(tab.href)}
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
