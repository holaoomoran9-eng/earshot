import type { ReactionKind } from '@earshot/protocol';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, T } from '../kit';
import { strings } from '../strings';
import { colors, echoKinds, radius, size, space } from '../theme';

/** Five fixed echoes; one per catch. The sent one stays filled. */
export function EchoBar({
  sent,
  disabled,
  onSend,
}: {
  sent: ReactionKind | null;
  disabled: boolean;
  onSend(kind: ReactionKind): void;
}) {
  return (
    <View style={s.wrap}>
      <View style={s.head}>
        <T v="monoLabel" color={colors.textMuted} style={{ fontSize: 12 }} a11y="Send an echo">
          {strings.dial.sendAnEcho}
        </T>
        <T v="monoLabel" color={colors.echo} style={{ fontSize: 12 }} a11y="One tap, no words">
          {sent ? strings.dial.echoSent : strings.dial.echoHint}
        </T>
      </View>
      <View style={s.row}>
        {echoKinds.map(({ kind, label }) => {
          const isSent = sent === kind;
          const fg = isSent ? colors.onEcho : colors.text;
          return (
            <Pressable
              key={kind}
              accessibilityRole="button"
              accessibilityLabel={strings.dial.echoA11y(label, isSent)}
              accessibilityState={{ disabled: disabled || sent !== null, selected: isSent }}
              disabled={disabled || sent !== null}
              onPress={() => onSend(kind)}
              style={[
                s.button,
                isSent
                  ? { backgroundColor: colors.echo, borderColor: colors.echo }
                  : { backgroundColor: colors.panel, borderColor: colors.line },
                (disabled || (sent !== null && !isSent)) && { opacity: 0.5 },
              ]}
            >
              <Icon name={kind} color={fg} />
              <T v="monoSmall" color={fg} style={{ textTransform: 'none', letterSpacing: 0 }}>
                {label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingTop: 14, paddingHorizontal: space.screen, gap: 10 },
  head: { flexDirection: 'row', justifyContent: 'space-between' },
  row: { flexDirection: 'row', gap: space.sm },
  button: {
    flex: 1,
    height: size.echoButtonHeight,
    borderRadius: radius.button,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});
