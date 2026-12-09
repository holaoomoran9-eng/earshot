import type { ReactionKind } from '@earshot/protocol';
import { StyleSheet, View } from 'react-native';
import type { WeekDay } from '../../social/reach';
import { Icon, T } from '../kit';
import { strings } from '../strings';
import { colors, radius, space, type } from '../theme';
import { clock } from './CatchHero';

/** Today's reach over three ring outlines. */
export function ReachFigure({ count, sent }: { count: number; sent: number }) {
  const e = strings.echoes;
  return (
    <View style={s.figure}>
      <View
        style={[
          s.ring,
          { left: -40, top: -22, width: 270, height: 270, borderColor: colors.ringQuiet },
        ]}
      />
      <View
        style={[s.ring, { left: -10, top: 8, width: 210, height: 210, borderColor: colors.line }]}
      />
      <View
        style={[
          s.ring,
          { left: 20, top: 38, width: 150, height: 150, borderColor: colors.fillQuiet },
        ]}
      />
      <T v="keyFigure" color={colors.echo} style={s.number} accessibilityElementsHidden>
        {String(count)}
      </T>
      <T v="body" color={colors.textMuted} style={s.side}>
        {count > 0 ? (sent > 0 ? e.side(sent) : e.sideNone) : ''}
      </T>
      <T
        v="subtitle"
        style={s.caption}
        accessibilityRole="header"
        a11y={count > 0 ? `${count} ${e.caught(count)}` : e.nobody}
      >
        {count > 0 ? e.caught(count) : e.nobody}
      </T>
    </View>
  );
}

/** Seven columns, Monday to Sunday: past days quiet, today in echo, future days a stub. */
export function WeekBars({ days }: { days: WeekDay[] }) {
  const max = Math.max(1, ...days.map((d) => d.count ?? 0));
  return (
    <View style={{ gap: 10 }}>
      <View style={s.bars}>
        {days.map((d) => (
          <View
            key={d.key}
            accessible
            accessibilityLabel={strings.echoes.dayA11y(
              strings.echoes.weekdayNames[d.weekday]!,
              d.count,
            )}
            style={[
              s.bar,
              d.future
                ? s.stub
                : {
                    height: Math.max(8, Math.round((64 * (d.count ?? 0)) / max)),
                    backgroundColor: d.today ? colors.echo : colors.fillQuiet,
                  },
            ]}
          />
        ))}
      </View>
      <View style={s.days}>
        {days.map((d) => (
          <T
            key={d.key}
            v="monoSmall"
            color={d.today ? colors.echo : colors.textMuted}
            style={s.day}
            importantForAccessibility="no"
            accessibilityElementsHidden
          >
            {`${strings.echoes.weekdays[d.weekday]}${d.count === null ? '' : ` ${d.count}`}`}
          </T>
        ))}
      </View>
    </View>
  );
}

export function EchoRow({
  kind,
  title,
  artist,
  at,
}: {
  kind: ReactionKind;
  title: string;
  artist: string;
  at: number;
}) {
  return (
    <View
      style={s.row}
      accessible
      accessibilityLabel={`${strings.echoes.row[kind]}, ${title} by ${artist}, ${clock(at)}`}
    >
      <View style={s.badge}>
        <Icon name={kind} color={colors.echo} s={20} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v="bodyStrong" numberOfLines={1}>
          {strings.echoes.row[kind]}
        </T>
        <T v="caption" color={colors.textMuted} numberOfLines={1}>
          {`${title} · ${artist}`}
        </T>
      </View>
      <T v="monoSmall" color={colors.textMuted} style={{ fontSize: 12, letterSpacing: 0 }}>
        {clock(at)}
      </T>
    </View>
  );
}

const s = StyleSheet.create({
  figure: { height: 236, overflow: 'hidden' },
  ring: { position: 'absolute', borderRadius: radius.round, borderWidth: 1.5 },
  number: { position: 'absolute', left: space.screen, top: 36 },
  side: {
    position: 'absolute',
    right: space.screen,
    top: 52,
    width: 130,
    textAlign: 'right',
    fontSize: 14,
  },
  caption: {
    position: 'absolute',
    left: space.screen,
    right: space.screen,
    top: 176,
    lineHeight: type.subtitle.lineHeight,
  },
  bars: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end', height: 64 },
  bar: { flex: 1, borderRadius: radius.coverSmall },
  stub: { height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: colors.line },
  days: { flexDirection: 'row', gap: space.sm },
  day: { flex: 1, textAlign: 'center', letterSpacing: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  badge: {
    width: 40,
    height: 40,
    borderRadius: radius.round,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
