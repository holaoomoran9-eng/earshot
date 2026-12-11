import { Pressable, StyleSheet } from 'react-native';
import { T } from '../kit';
import { strings } from '../strings';
import { colors, fonts, radius, size } from '../theme';

export function GoOnAirButton({ onPress, disabled }: { onPress(): void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.silence.goOnAirA11y}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.85 },
      ]}
    >
      {strings.silence.goOnAir.map((l) => (
        <T
          key={l}
          v="monoLabel"
          color={colors.onSignal}
          style={{ fontSize: 15, fontFamily: fonts.mono500 }}
        >
          {l}
        </T>
      ))}
    </Pressable>
  );
}

const s = StyleSheet.create({
  button: {
    width: size.goOnAirButton,
    height: size.goOnAirButton,
    borderRadius: radius.round,
    backgroundColor: colors.signal,
    borderWidth: 8,
    borderColor: colors.signalHalo,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});
