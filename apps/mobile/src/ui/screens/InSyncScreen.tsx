import { StyleSheet, View } from 'react-native';
import type { Encounter } from '../../db/encounters';
import { Cover, IconButton, PrimaryButton, T, TextButton } from '../kit';
import { clock } from '../radio/CatchHero';
import { strings } from '../strings';
import { colors, radius, space } from '../theme';

/** In sync: someone nearby plays the same track right now (design; confirmed 2026-12-09). */
export function InSyncScreen({
  catchItem,
  busy,
  onSendSame,
  onClose,
}: {
  catchItem: Encounter;
  busy: boolean;
  onSendSame(): void;
  onClose(): void;
}) {
  const x = strings.inSync;
  return (
    <View style={{ flex: 1 }}>
      <View style={s.top}>
        <View style={s.pill}>
          <View style={s.dot} />
          <T v="monoLabel" color={colors.ink}>
            {x.pill(clock(catchItem.seenAt))}
          </T>
        </View>
        <IconButton
          name="close"
          label={x.close}
          onPress={onClose}
          bg={colors.ink}
          color={colors.echo}
        />
      </View>
      <View
        style={s.circles}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* Multiply of ink over signal is ink: drawing the ink circle last gives the same overlap. */}
        <View style={[s.circle, { left: 164, backgroundColor: colors.signal }]} />
        <View style={[s.circle, { left: 36, backgroundColor: colors.ink }]} />
        <T v="monoLabel" color={colors.echo} style={{ position: 'absolute', left: 62, top: 86 }}>
          {x.you}
        </T>
        <T v="monoLabel" color={colors.ink} style={{ position: 'absolute', left: 258, top: 86 }}>
          {x.someone}
        </T>
      </View>
      <View style={{ paddingTop: space.xl, paddingHorizontal: space.screen, gap: space.md }}>
        <T v="hero" color={colors.ink} accessibilityRole="header" a11y={x.titleA11y}>
          {x.title}
        </T>
        <T v="bodyLarge" color={colors.ink}>
          {x.body}
        </T>
      </View>
      <View style={s.track}>
        <Cover url={catchItem.track.artworkUrl} s={48} r={radius.coverSmall} />
        <View style={{ flex: 1, gap: 2 }}>
          <T v="subtitle" color={colors.ink} style={{ fontSize: 20 }} numberOfLines={1}>
            {catchItem.track.title}
          </T>
          <T v="body" color={colors.ink} numberOfLines={1}>
            {catchItem.track.artist}
          </T>
        </View>
      </View>
      <View style={s.bottom}>
        <PrimaryButton
          label={x.send}
          icon="same"
          large
          inverted
          disabled={busy || catchItem.reactionSent !== null}
          onPress={onSendSame}
        />
        <TextButton label={x.keepWalking} onPress={onClose} color={colors.ink} />
        <T
          v="monoLabel"
          color={colors.ink}
          style={{ fontSize: 12, textAlign: 'center', textTransform: 'none' }}
        >
          {x.note}
        </T>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: space.lg,
    paddingHorizontal: space.screen,
  },
  pill: {
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.ink,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: { width: 9, height: 9, borderRadius: radius.round, backgroundColor: colors.signal },
  circles: { height: 196, marginTop: space.xl, width: 390, alignSelf: 'center' },
  circle: { position: 'absolute', top: 0, width: 190, height: 190, borderRadius: radius.round },
  track: {
    marginTop: space.xl,
    marginHorizontal: space.screen,
    padding: space.md,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radius.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  bottom: {
    marginTop: 'auto',
    paddingHorizontal: space.screen,
    paddingBottom: space.xxxl,
    gap: space.md,
  },
});
