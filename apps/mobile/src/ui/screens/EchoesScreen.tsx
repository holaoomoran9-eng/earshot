import { ScrollView, StyleSheet, View } from 'react-native';
import type { InboxItem } from '../../db/inbox';
import type { WeekDay } from '../../social/reach';
import { startOfDay } from '../radio/Dial';
import { EchoRow, ReachFigure, WeekBars } from '../radio/Echoes';
import { Label, Notice, T } from '../kit';
import { strings } from '../strings';
import { colors, space } from '../theme';

/** Echoes: who your music reached (SPEC §9 Activity). Today's reach, the week, echoes received. */
export function EchoesScreen({
  reachedToday,
  week,
  items,
  receiveReactions,
  now,
}: {
  reachedToday: number;
  week: WeekDay[];
  items: InboxItem[];
  receiveReactions: boolean;
  now: number;
}) {
  const e = strings.echoes;
  const sentToday = items.filter((i) => i.at >= startOfDay(now)).length;
  const date = new Date(now)
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(',', '')
    .toUpperCase();
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
      <View style={s.head}>
        <T v="monoLabel" a11y={e.headerA11y} accessibilityRole="header">
          {e.header}
        </T>
        <T v="monoLabel" color={colors.textMuted} a11y={date.toLowerCase()}>
          {date}
        </T>
      </View>
      <ReachFigure count={reachedToday} sent={receiveReactions ? sentToday : 0} />
      <View style={{ paddingTop: space.sm, paddingHorizontal: space.screen, gap: 10 }}>
        <Label>{e.thisWeek}</Label>
        <WeekBars days={week} />
      </View>
      <View style={{ paddingTop: space.xl, paddingHorizontal: space.screen, gap: 6 }}>
        <Label>{e.cameBack}</Label>
        {!receiveReactions ? (
          <View style={{ paddingTop: space.sm }}>
            <Notice text={e.off} tone="echo" />
          </View>
        ) : items.length === 0 ? (
          <T v="body" color={colors.textMuted} style={{ paddingTop: space.sm }}>
            {e.none}
          </T>
        ) : (
          items.map((i) => (
            <EchoRow key={i.id} kind={i.kind} title={i.title} artist={i.artist} at={i.at} />
          ))
        )}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
    paddingTop: space.lg,
    paddingHorizontal: space.screen,
  },
});
