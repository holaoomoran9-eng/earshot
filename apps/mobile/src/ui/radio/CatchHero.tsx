import { StyleSheet, View } from 'react-native';
import type { Encounter } from '../../db/encounters';
import { Cover, T } from '../kit';
import { strings } from '../strings';
import { colors, size, space } from '../theme';

export const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

/** The selected catch: time, big cover, title and artist. Never a distance or signal strength. */
export function CatchHero({ catchItem, now }: { catchItem: Encounter | null; now: number }) {
  if (!catchItem)
    return (
      <View style={s.wrap}>
        <Cover s={size.heroCover} />
        <View style={s.text}>
          <T v="title" style={s.center}>
            {strings.dial.noCatchTitle}
          </T>
          <T v="bodyLarge" color={colors.textMuted} style={s.center}>
            {strings.dial.noCatchBody}
          </T>
        </View>
      </View>
    );
  const minutes = Math.max(0, Math.floor((now - catchItem.seenAt) / 60_000));
  const line = strings.dial.caughtAt(clock(catchItem.seenAt), strings.dial.ago(minutes));
  return (
    <View style={s.wrap}>
      <T v="monoLabel" color={colors.textMuted} style={{ fontSize: 12 }} a11y={line.toLowerCase()}>
        {line}
      </T>
      <Cover url={catchItem.track.artworkUrl} s={size.heroCover} />
      <View style={s.text}>
        <T v="title" style={s.center} accessibilityRole="header" numberOfLines={2}>
          {catchItem.track.title}
        </T>
        <T v="bodyLarge" color={colors.textMuted} style={s.center} numberOfLines={1}>
          {catchItem.track.artist}
        </T>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md, paddingTop: 18, paddingHorizontal: space.screen },
  text: { gap: space.xs, alignItems: 'center' },
  center: { textAlign: 'center' },
});
