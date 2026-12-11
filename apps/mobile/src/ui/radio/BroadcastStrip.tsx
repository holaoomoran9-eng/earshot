import { StyleSheet, View } from 'react-native';
import { Card, Cover, T } from '../kit';
import { strings } from '../strings';
import { colors, radius, space } from '../theme';

/** What this phone is broadcasting, and today's reach in echo. */
export function BroadcastStrip({
  line,
  muted,
  reached,
}: {
  /** "Title · Artist", or a status line. */
  line: string;
  muted?: boolean;
  reached: number;
}) {
  return (
    <Card style={s.card}>
      <Cover s={44} r={radius.coverSmall} />
      <View style={s.mid}>
        <T v="monoSmall" color={colors.textMuted} a11y="You are broadcasting">
          {strings.dial.broadcasting}
        </T>
        <T
          v="bodyStrong"
          color={muted ? colors.textMuted : colors.text}
          style={{ fontSize: 16 }}
          numberOfLines={1}
        >
          {line}
        </T>
      </View>
      <View style={s.right} accessible accessibilityLabel={strings.dial.reachedA11y(reached)}>
        <T v="monoFigure" color={colors.echo}>
          {String(reached)}
        </T>
        <T
          v="monoSmall"
          color={colors.textMuted}
          style={{ textTransform: 'none', letterSpacing: 0 }}
        >
          {strings.dial.reached}
        </T>
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  mid: { flex: 1, minWidth: 0, gap: 2 },
  right: { alignItems: 'flex-end' },
});
