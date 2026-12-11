import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Card, Cover, Icon, PrimaryButton, T, TextButton } from '../kit';
import { strings } from '../strings';
import { colors, fonts, radius, space } from '../theme';

const o = strings.onboarding;

/** Brand and step counter on top, content, actions at the bottom. */
export function OnboardingFrame({
  step,
  children,
  actions,
}: {
  step: number;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <View style={{ flex: 1 }}>
      <View style={s.head}>
        <View style={s.brand}>
          <View style={s.brandDot} />
          <T v="subtitle" style={s.brandText}>
            {o.brand}
          </T>
        </View>
        <T v="monoLabel" color={colors.textMuted} a11y={o.stepA11y(step)}>
          {o.step(step)}
        </T>
      </View>
      <ScrollView contentContainerStyle={s.body}>{children}</ScrollView>
      <View style={s.actions}>{actions}</View>
    </View>
  );
}

/** Step 1, designed: what strangers get and never get, and the honest limit (SPEC §10). */
export function Welcome({ onYes, onNo }: { onYes(): void; onNo(): void }) {
  const w = o.welcome;
  return (
    <OnboardingFrame
      step={1}
      actions={
        <>
          <PrimaryButton label={w.yes} onPress={onYes} large />
          <TextButton label={w.no} onPress={onNo} />
          <T
            v="monoLabel"
            color={colors.textMuted}
            style={s.footer}
            a11y="No account, no location, no chat"
          >
            {w.footer}
          </T>
        </>
      }
    >
      <T v="onboardingTitle" accessibilityRole="header">
        {`${w.title[0]}\n${w.title[1]}\n`}
        <T v="onboardingTitle" color={colors.echo}>
          {w.never}
        </T>
      </T>
      <View style={s.compare}>
        <Card style={s.get}>
          <T v="monoSmall" color={colors.echo}>
            {w.theyGet}
          </T>
          <Cover s={72} r={8} />
          <View style={{ gap: 2 }}>
            <T v="bodyStrong" style={{ fontSize: 17 }}>
              {w.sampleTitle}
            </T>
            <T v="caption" color={colors.textMuted} style={{ fontSize: 14 }}>
              {w.sampleArtist}
            </T>
          </View>
          <T v="monoSmall" color={colors.textMuted}>
            {w.sampleCaught}
          </T>
        </Card>
        <View style={s.never}>
          <T v="monoSmall" color={colors.signal}>
            {w.theyNever}
          </T>
          {[w.never1, w.never2, w.never3, w.never4, w.never5].map((x) => (
            <T key={x} v="body" color={colors.textMuted} style={s.struck}>
              {x}
            </T>
          ))}
        </View>
      </View>
      <View style={s.honest}>
        <Icon name="info" color={colors.echo} />
        <T v="body" style={{ flex: 1 }}>
          {w.honest}
        </T>
      </View>
    </OnboardingFrame>
  );
}

const s = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingTop: space.lg,
    paddingHorizontal: space.screen,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  brandDot: { width: 10, height: 10, borderRadius: radius.round, backgroundColor: colors.signal },
  brandText: { fontFamily: fonts.display800, letterSpacing: -0.4 },
  body: { padding: space.screen, paddingTop: space.xxl, gap: space.lg },
  actions: { paddingHorizontal: space.screen, paddingBottom: space.xxl, gap: space.sm },
  footer: { fontSize: 12, textAlign: 'center' },
  compare: { flexDirection: 'row', gap: space.md },
  get: { flex: 1, gap: 10, padding: 14 },
  never: {
    flex: 1,
    gap: 10,
    padding: 14,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.lineStrong,
  },
  struck: { textDecorationLine: 'line-through' },
  honest: {
    flexDirection: 'row',
    gap: space.md,
    padding: 14,
    borderWidth: 1.5,
    borderColor: colors.echo,
    borderRadius: radius.card,
  },
});
