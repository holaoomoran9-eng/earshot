import { SHARING_DURATIONS_HOURS } from '@earshot/protocol';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { HISTORY_DAYS, type AppSettings, type HistoryDays } from '../../settings/settings';
import { IconButton, Label, Segments, T } from '../kit';
import { strings } from '../strings';
import { colors, radius, size, space } from '../theme';

const st = strings.settings;

/** Settings (SPEC §9). Not designed yet: plain, from the tokens. */
export function SettingsView({
  platform,
  value,
  privacyUrl,
  onChange,
  onMusicApps,
  onClearHistory,
  onDeleteData,
  onPrivacy,
  onLicences,
  onDiagnostics,
  onClose,
}: {
  platform: 'android' | 'ios';
  value: AppSettings;
  privacyUrl: string | null;
  onChange(patch: Partial<AppSettings>): void;
  onMusicApps(): void;
  onClearHistory(): void;
  onDeleteData(): void;
  onPrivacy(): void;
  onLicences(): void;
  onDiagnostics?: () => void;
  onClose(): void;
}) {
  return (
    <ScrollView contentContainerStyle={s.page}>
      <View style={s.head}>
        <T v="title" accessibilityRole="header">
          {st.title}
        </T>
        <IconButton name="close" label={strings.catchSheet.close} onPress={onClose} />
      </View>
      {platform === 'android' ? (
        <Section>
          <Row label={st.musicApps} help={st.musicAppsHelp} onPress={onMusicApps} />
        </Section>
      ) : null}
      <Section title={st.autoOff}>
        <Segments<number | null>
          label={st.autoOff}
          value={value.autoOffHours}
          onChange={(autoOffHours) => onChange({ autoOffHours })}
          options={SHARING_DURATIONS_HOURS.map((h) => ({
            key: h,
            label: strings.silence.duration(h),
            a11y: strings.silence.durationA11y(h),
          }))}
        />
      </Section>
      <Section title={st.history}>
        <Segments<HistoryDays>
          label={st.history}
          value={value.historyDays}
          onChange={(historyDays) => onChange({ historyDays })}
          options={HISTORY_DAYS.map((d) => ({ key: d, label: st.historyDays(d) }))}
        />
      </Section>
      <Section>
        <View style={s.switchRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="bodyStrong">{st.receive}</T>
            <T v="caption" color={colors.textMuted}>
              {st.receiveHelp}
            </T>
          </View>
          <Switch
            accessibilityLabel={st.receive}
            value={value.receiveReactions}
            onValueChange={(receiveReactions) => onChange({ receiveReactions })}
            trackColor={{ true: colors.echo, false: colors.line }}
            thumbColor={colors.text}
          />
        </View>
      </Section>
      <Section>
        <Row label={st.clear} onPress={onClearHistory} danger />
        <Row label={st.delete} onPress={onDeleteData} danger />
      </Section>
      <Section>
        <Row
          label={st.privacy}
          help={privacyUrl ? undefined : st.privacyMissing}
          onPress={onPrivacy}
          disabled={!privacyUrl}
        />
        <Row label={st.licences} onPress={onLicences} />
        {onDiagnostics ? <Row label={st.diagnostics} onPress={onDiagnostics} /> : null}
      </Section>
    </ScrollView>
  );
}

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      {title ? <Label>{title.toUpperCase()}</Label> : null}
      {children}
    </View>
  );
}

function Row({
  label,
  help,
  onPress,
  danger,
  disabled,
}: {
  label: string;
  help?: string;
  onPress(): void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={help}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.row, (pressed || disabled) && { opacity: 0.6 }]}
    >
      <T v="bodyStrong" color={danger ? colors.signal : colors.text}>
        {label}
      </T>
      {help ? (
        <T v="caption" color={colors.textMuted}>
          {help}
        </T>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { padding: space.screen, gap: space.xxl },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: {
    minHeight: size.buttonHeight,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    backgroundColor: colors.panel,
    borderRadius: radius.button,
    gap: 2,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: size.buttonHeight,
    paddingHorizontal: space.lg,
    backgroundColor: colors.panel,
    borderRadius: radius.button,
  },
});
