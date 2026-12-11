import { Pressable, StyleSheet, View } from 'react-native';
import { T } from '../kit';
import { strings } from '../strings';
import { colors, radius, size } from '../theme';

/** ON AIR (stops at once), PAUSED (resumes) or OFF AIR. */
export function AirPill({ air, onPress }: { air: 'on' | 'off' | 'paused'; onPress?(): void }) {
  const on = air === 'on';
  const color = on ? colors.signal : colors.textMuted;
  const label = on ? strings.air.on : air === 'paused' ? strings.air.paused : strings.air.off;
  const a11y = on
    ? strings.air.onA11y
    : air === 'paused'
      ? strings.air.pausedA11y
      : strings.air.offA11y;
  const body = (
    <>
      <View
        style={[
          s.dot,
          on
            ? { backgroundColor: colors.signal }
            : {
                borderWidth: 1.5,
                borderColor: air === 'paused' ? colors.signal : colors.textMuted,
              },
        ]}
      />
      <T v="monoLabel" color={air === 'paused' ? colors.text : color}>
        {label}
      </T>
    </>
  );
  const style = [s.pill, { borderColor: on ? colors.signal : colors.lineStrong }];
  if (!onPress || air === 'off')
    return (
      <View style={style} accessible accessibilityLabel={a11y}>
        {body}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => [...style, pressed && { opacity: 0.7 }]}
    >
      {body}
    </Pressable>
  );
}

const s = StyleSheet.create({
  pill: {
    height: size.pillHeight,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: { width: 9, height: 9, borderRadius: radius.round },
});
