import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Encounter } from '../../db/encounters';
import { Cover, T } from '../kit';
import { strings } from '../strings';
import { colors, dial, radius, size, space } from '../theme';
import { clock } from './CatchHero';

const MIN = 60_000;
const PAD = space.screen;

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Tick positions (minutes from `from`) of one class, skipping those a larger class draws. */
function ticks(minutes: number, every: number, skipEvery: number | null): number[] {
  const out: number[] = [];
  for (let m = 0; m <= minutes; m += every)
    if (skipEvery === null || m % skipEvery !== 0) out.push(m);
  return out;
}

function tickPath(ms: number[], ppm: number, h: number, w: number): string {
  return ms.map((m) => `M${PAD + m * ppm + w / 2} 0V${h}`).join('');
}

/**
 * The nearby feed drawn as a band of time (design: Dial). Shows the last two hours and scrolls
 * back through the day. One marker per catch; the selected one carries the needle.
 */
export function Dial({
  on,
  catches,
  selected,
  onSelect,
  now,
}: {
  on: boolean;
  /** Today's catches, any order. */
  catches: Encounter[];
  selected: string | null;
  onSelect(ref: string): void;
  now: number;
}) {
  const [width, setWidth] = useState(390);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const ppm = (width - 2 * PAD) / dial.minutesShown;

  const from = startOfDay(now);
  const span = Math.max(
    dial.minutesShown,
    Math.ceil((now - from) / MIN / dial.majorTickEveryMin) * dial.majorTickEveryMin,
  );
  const contentWidth = span * ppm + 2 * PAD;
  const x = (t: number) => PAD + ((t - from) / MIN) * ppm;

  const paths = useMemo(
    () => ({
      minor: tickPath(
        ticks(span, dial.minorTickEveryMin, dial.midTickEveryMin),
        ppm,
        dial.tickHeights.minor,
        dial.tickWidths.minor,
      ),
      mid: tickPath(
        ticks(span, dial.midTickEveryMin, dial.majorTickEveryMin),
        ppm,
        dial.tickHeights.mid,
        dial.tickWidths.mid,
      ),
      major: tickPath(
        ticks(span, dial.majorTickEveryMin, null),
        ppm,
        dial.tickHeights.major,
        dial.tickWidths.major,
      ),
    }),
    [span, ppm],
  );

  if (!on)
    return (
      <View
        style={[s.band, { height: 56 }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={strings.dial.offSignal.toLowerCase()}
      >
        <Svg width={width} height={dial.tickHeights.minor} style={StyleSheet.absoluteFill}>
          <Path
            d={tickPath(
              ticks(dial.minutesShown, dial.minorTickEveryMin, null),
              ppm,
              dial.tickHeights.minor,
              1,
            )}
            stroke={colors.tickOff}
            strokeWidth={1}
          />
        </Svg>
        <View style={s.flatLine} />
        <T v="monoSmall" color={colors.textMuted} style={s.offLabel}>
          {strings.dial.offSignal}
        </T>
      </View>
    );

  const today = catches.filter((c) => c.seenAt >= from).sort((a, b) => a.seenAt - b.seenAt);
  const sel = today.find((c) => c.encounterRef === selected) ?? null;
  const labels = ticks(span, dial.majorTickEveryMin, null);

  return (
    <View
      style={[s.band, { height: size.dialHeight }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        <View style={{ width: contentWidth, height: size.dialHeight - 2 }}>
          <Svg width={contentWidth} height={dial.tickHeights.major} style={StyleSheet.absoluteFill}>
            <Path d={paths.minor} stroke={colors.lineStrong} strokeWidth={dial.tickWidths.minor} />
            <Path d={paths.mid} stroke={colors.textMuted} strokeWidth={dial.tickWidths.mid} />
            <Path d={paths.major} stroke={colors.text} strokeWidth={dial.tickWidths.major} />
          </Svg>
          {sel ? <View style={[s.needle, { left: x(sel.seenAt) - dial.needleWidth / 2 }]} /> : null}
          {labels.map((m) => (
            <T
              key={m}
              v="monoSmall"
              color={colors.textMuted}
              style={[s.label, { left: PAD + m * ppm - 22 }]}
              accessibilityElementsHidden
              importantForAccessibility="no"
            >
              {clock(from + m * MIN)}
            </T>
          ))}
          {today.map((c) => {
            const isSel = c.encounterRef === selected;
            return (
              <Pressable
                key={c.encounterRef}
                accessibilityRole="button"
                accessibilityLabel={strings.dial.marker(
                  c.track.title,
                  c.track.artist,
                  clock(c.seenAt),
                )}
                accessibilityState={{ selected: isSel }}
                onPress={() => onSelect(c.encounterRef)}
                style={[s.marker, { left: x(c.seenAt) - size.touchTarget / 2 }]}
              >
                <View style={[s.ring, { borderColor: isSel ? colors.signal : 'transparent' }]}>
                  <Cover url={c.track.artworkUrl} s={dial.markerSize} r={radius.chip} />
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  band: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.band,
  },
  flatLine: {
    position: 'absolute',
    left: PAD,
    right: PAD,
    top: 30,
    height: 1,
    backgroundColor: colors.tickOff,
  },
  offLabel: { position: 'absolute', left: 0, right: 0, top: 34, textAlign: 'center' },
  needle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: dial.needleWidth,
    backgroundColor: colors.signal,
  },
  label: { position: 'absolute', top: 78, width: 44, textAlign: 'center', letterSpacing: 0 },
  marker: {
    position: 'absolute',
    top: 26,
    width: size.touchTarget,
    height: size.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { borderWidth: 2, borderRadius: radius.chip + 4, padding: 2 },
});
