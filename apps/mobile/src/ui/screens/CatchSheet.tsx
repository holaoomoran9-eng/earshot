import type { ReportReason } from '@earshot/protocol';
import { REPORT_REASONS } from '@earshot/protocol';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { Encounter } from '../../db/encounters';
import { OPEN_IN_APPS, type OpenInApp } from '../../social/openIn';
import { Cover, IconButton, Label, T } from '../kit';
import { strings } from '../strings';
import { colors, radius, size, space } from '../theme';

/**
 * Encounter actions (SPEC §9): open in a music app or copy, hide, block, report.
 * Not designed yet: a plain sheet built from the tokens (flagged in HUMAN_TODO).
 */
export function CatchSheet({
  item,
  copied,
  onOpen,
  onCopy,
  onHide,
  onBlock,
  onReport,
  onClose,
}: {
  item: Encounter;
  copied: boolean;
  onOpen(app: OpenInApp): void;
  onCopy(): void;
  onHide(): void;
  onBlock(): void;
  onReport(reason: ReportReason): void;
  onClose(): void;
}) {
  const c = strings.catchSheet;
  return (
    <ScrollView contentContainerStyle={s.page}>
      <View style={s.head}>
        <Cover url={item.track.artworkUrl} s={56} r={radius.coverSmall} />
        <View style={{ flex: 1 }}>
          <T v="subtitle" numberOfLines={2} accessibilityRole="header">
            {item.track.title}
          </T>
          <T v="body" color={colors.textMuted} numberOfLines={1}>
            {item.track.artist}
          </T>
        </View>
        <IconButton name="close" label={c.close} onPress={onClose} />
      </View>
      <Label>{c.openIn}</Label>
      {OPEN_IN_APPS.map((app) => (
        <Row key={app} label={c.apps[app]} onPress={() => onOpen(app)} />
      ))}
      <Row label={copied ? c.copied : c.copy} onPress={onCopy} />
      <Label>{c.more}</Label>
      <Row label={c.hide} onPress={onHide} />
      <Row label={c.block} onPress={onBlock} danger />
      <Label>{c.report}</Label>
      {REPORT_REASONS.map((r) => (
        <Row key={r} label={c.reasons[r]} onPress={() => onReport(r)} danger />
      ))}
    </ScrollView>
  );
}

function Row({ label, onPress, danger }: { label: string; onPress(): void; danger?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
    >
      <T v="bodyStrong" color={danger ? colors.signal : colors.text}>
        {label}
      </T>
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { padding: space.screen, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  row: {
    minHeight: size.buttonHeight,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    backgroundColor: colors.panel,
    borderRadius: radius.button,
  },
});
