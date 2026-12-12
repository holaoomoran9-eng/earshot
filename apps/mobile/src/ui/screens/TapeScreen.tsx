import { type ComponentRef, type Ref, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Encounter } from '../../db/encounters';
import { IconButton, PrimaryButton, T } from '../kit';
import { Cassette } from '../radio/Cassette';
import { clock } from '../radio/CatchHero';
import { strings } from '../strings';
import { buildTape, foldedRest, TAPE_ROWS_FOLDED, type TapeRow } from '../tapeState';
import { cassette, colors, fonts, space, tapeRow } from '../theme';

export interface TapeScreenProps {
  encounters: readonly Encounter[];
  now: number;
  /** Captured for "Share the tape cover". */
  cassetteRef?: Ref<ComponentRef<typeof View>>;
  sharing?: boolean;
  onShare(): void;
  onErase(): void;
}

const dateLine = (now: number) =>
  new Date(now)
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(',', '')
    .toUpperCase();

/**
 * Today's tape (design `screens/tape.html`; owner confirmed 2026-12-12): every catch of the day in
 * the order it was crossed, side A before noon and side B after. Local only: nothing is sent.
 */
export function TapeScreen({
  encounters,
  now,
  cassetteRef,
  sharing,
  onShare,
  onErase,
}: TapeScreenProps) {
  const t = strings.tape;
  const tape = buildTape(encounters, now);
  const [open, setOpen] = useState(false);
  const { width } = useWindowDimensions();
  const scale = Math.min(1.2, (width - 2 * space.screen) / cassette.width);
  const empty = tape.rows.length === 0;
  const shown = open ? tape.rows : tape.rows.slice(0, TAPE_ROWS_FOLDED);
  const rest = foldedRest(tape, shown.length);
  const restParts = [
    ...(rest.a > 0 ? [t.more('A', rest.a)] : []),
    ...(rest.b > 0 ? [t.more('B', rest.b)] : []),
    ...(tape.beforeNoon ? [t.sideBAtNoon] : []),
  ];
  const folded = rest.a + rest.b > 0;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
      <View style={s.head}>
        <T v="monoLabel" a11y={t.headerA11y} accessibilityRole="header">
          {t.header}
        </T>
        {empty ? null : <IconButton name="trash" label={t.erase} onPress={onErase} />}
      </View>

      <View
        style={s.cassette}
        accessible
        accessibilityLabel={
          empty ? t.blank : `${t.labelA11y(tape.side, tape.minutes)}. ${t.songs(tape.songsOnSide)}`
        }
      >
        <Cassette
          ref={cassetteRef}
          scale={scale}
          line={t.label(dateLine(now), tape.side, tape.minutes)}
          title={empty ? t.blank : t.songs(tape.songsOnSide)}
        />
      </View>

      <View style={s.intro}>
        <T v="title" style={{ fontFamily: fonts.display800 }} accessibilityRole="header">
          {t.title}
        </T>
        <T v="body" color={colors.textMuted}>
          {empty ? t.emptyBody : t.body}
        </T>
      </View>

      {empty ? null : (
        <View style={s.list}>
          {shown.map((row) => (
            <Row key={row.encounterRef} row={row} />
          ))}
          {restParts.length > 0 ? (
            <Pressable
              accessibilityRole={folded ? 'button' : 'text'}
              accessibilityLabel={folded ? `${restParts.join(', ')}. ${t.showAll}` : undefined}
              disabled={!folded}
              onPress={() => setOpen(true)}
              style={s.rest}
            >
              <Text style={[tapeRow.mono, { color: colors.textMuted }]}>
                {restParts.join(' · ')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}

      {empty ? null : (
        <View style={s.button}>
          <PrimaryButton label={t.share} onPress={onShare} disabled={sharing} />
        </View>
      )}
    </ScrollView>
  );
}

function Row({ row }: { row: TapeRow }) {
  const time = clock(row.seenAt);
  return (
    <View
      style={s.row}
      accessible
      accessibilityLabel={strings.tape.rowA11y(row.index, row.title, row.artist, time)}
    >
      <Text style={[tapeRow.mono, s.index]}>{row.index}</Text>
      <T v="body" numberOfLines={1} style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.display600 }}>{row.title}</Text>
        <Text style={{ color: colors.textMuted }}> · {row.artist}</Text>
      </T>
      <Text style={[tapeRow.mono, { color: colors.textMuted }]}>{time}</Text>
    </View>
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
  cassette: { paddingTop: space.md, alignItems: 'center' },
  intro: { paddingTop: space.xl, paddingHorizontal: space.screen, gap: space.sm },
  list: { paddingTop: 14, paddingHorizontal: space.screen },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    height: tapeRow.height,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  index: { width: tapeRow.indexWidth, color: colors.echo },
  rest: {
    justifyContent: 'center',
    minHeight: 44,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  button: { paddingTop: 10, paddingHorizontal: space.screen },
});
