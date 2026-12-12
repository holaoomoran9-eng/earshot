import { type ComponentRef, forwardRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { cassette as c, colors } from '../theme';

/**
 * The cassette on Today's tape (DESIGN.md `Cassette`): a label with a `signal` stripe, a mono line
 * and a title; a window with two `echo` reels; two screws; the bottom lip. Drawn at the design size
 * and scaled by `scale`. Decorative: the screen gives its content to screen readers separately.
 * The ref is the view captured for "Share the tape cover".
 */
export const Cassette = forwardRef<
  ComponentRef<typeof View>,
  { line: string; title: string; scale?: number }
>(function Cassette({ line, title, scale = 1 }, ref) {
  const k = (n: number) => n * scale;
  const { label, window: w, reel, slot, screw, lip } = c;
  return (
    <View
      ref={ref}
      collapsable={false}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[s.shell, { width: k(c.width), height: k(c.height), borderRadius: k(c.radius) }]}
    >
      <View
        style={[
          s.label,
          {
            left: k(label.inset),
            top: k(label.inset),
            right: k(label.inset),
            height: k(label.height),
            borderRadius: k(label.radius),
          },
        ]}
      >
        <View style={{ height: k(label.stripe), backgroundColor: colors.signal }} />
        <Text
          numberOfLines={1}
          style={[
            s.ink,
            scaled(c.labelLine, scale),
            { paddingTop: k(label.lineTop), paddingHorizontal: k(label.padX) },
          ]}
        >
          {line}
        </Text>
        <Text
          numberOfLines={2}
          style={[
            s.ink,
            scaled(c.labelTitle, scale),
            { paddingTop: k(label.titleTop), paddingHorizontal: k(label.padX) },
          ]}
        >
          {title}
        </Text>
      </View>
      <View
        style={[
          s.window,
          {
            left: k(w.left),
            top: k(w.top),
            width: k(w.width),
            height: k(w.height),
            borderRadius: k(w.height / 2),
          },
        ]}
      >
        <View
          style={[s.reel, reelBox(scale, reel.thin), { left: k(reel.inset), top: k(reel.inset) }]}
        />
        <View
          style={[s.reel, reelBox(scale, reel.thick), { right: k(reel.inset), top: k(reel.inset) }]}
        />
        <View
          style={[
            s.slot,
            {
              left: k(slot.inset),
              right: k(slot.inset),
              top: k(slot.top),
              height: k(slot.height),
              borderRadius: k(slot.radius),
            },
          ]}
        />
      </View>
      {(['left', 'right'] as const).map((side) => (
        <View
          key={side}
          style={[
            s.screw,
            {
              [side]: k(screw.inset),
              bottom: k(screw.bottom),
              width: k(screw.size),
              height: k(screw.size),
              borderRadius: k(screw.size / 2),
            },
          ]}
        />
      ))}
      <View
        style={[
          s.lip,
          {
            left: k(lip.inset),
            right: k(lip.inset),
            height: k(lip.height),
            borderTopLeftRadius: k(lip.radius),
            borderTopRightRadius: k(lip.radius),
          },
        ]}
      />
    </View>
  );
});

function scaled<T extends { fontSize: number; lineHeight: number; letterSpacing: number }>(
  t: T,
  k: number,
): T {
  return {
    ...t,
    fontSize: t.fontSize * k,
    lineHeight: t.lineHeight * k,
    letterSpacing: t.letterSpacing * k,
  };
}

const reelBox = (k: number, border: number) => ({
  width: c.reel.size * k,
  height: c.reel.size * k,
  borderRadius: (c.reel.size * k) / 2,
  borderWidth: border * k,
});

const s = StyleSheet.create({
  shell: { backgroundColor: colors.tapeShell, overflow: 'hidden' },
  label: { position: 'absolute', backgroundColor: colors.tapeLabel, overflow: 'hidden' },
  ink: { color: colors.ink },
  window: { position: 'absolute', backgroundColor: colors.ink },
  reel: { position: 'absolute', borderColor: colors.echo },
  slot: { position: 'absolute', backgroundColor: colors.line },
  screw: { position: 'absolute', backgroundColor: colors.tapeScrew },
  lip: { position: 'absolute', bottom: 0, backgroundColor: colors.tapeShellDark },
});
