import type { ReactionKind } from '@earshot/protocol';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { Encounter } from '../../db/encounters';
import type { HomeState } from '../homeState';
import { IconButton, PrimaryButton, Segments, T } from '../kit';
import { AirPill } from '../radio/AirPill';
import { BroadcastStrip } from '../radio/BroadcastStrip';
import { CatchHero } from '../radio/CatchHero';
import { Dial, startOfDay } from '../radio/Dial';
import { EchoBar } from '../radio/EchoBar';
import { GoOnAirButton } from '../radio/GoOnAirButton';
import { Icon } from '../kit';
import { strings } from '../strings';
import { colors, size, space } from '../theme';
import { type NoticeActions, Notices } from './Notices';
import { SHARING_DURATIONS_HOURS } from '@earshot/protocol';

export interface DialScreenProps {
  platform: 'android' | 'ios';
  home: HomeState;
  encounters: Encounter[];
  reachedToday: number;
  /** Server ms when sharing ends; null = no limit. */
  sharingUntil: number | null;
  serverOffsetMs: number;
  now: number;
  defaultHours: number | null;
  busy: boolean;
  noticeActions: NoticeActions;
  onGoOnAir(hours: number | null): void;
  onStop(): void;
  onPause(): void;
  onResume(): void;
  onSettings(): void;
  onOpenCatch(ref: string): void;
  onReact(ref: string, kind: ReactionKind): void;
}

/** Home: the dial while on air (or paused), radio silence while off. */
export function DialScreen(p: DialScreenProps) {
  return p.home.air === 'off' ? <Silence {...p} /> : <OnAir {...p} />;
}

function TopRow(p: DialScreenProps) {
  const a = strings.air;
  let left: string | null = null;
  if (p.home.air !== 'off') {
    if (p.sharingUntil === null) left = a.noLimit;
    else {
      const ms = Math.max(0, p.sharingUntil - (p.now + p.serverOffsetMs));
      const mins = Math.ceil(ms / 60_000);
      left = a.timeLeft(Math.floor(mins / 60), mins % 60);
    }
  }
  return (
    <View style={s.top}>
      <AirPill
        air={p.home.air}
        onPress={p.home.air === 'on' ? p.onStop : p.home.air === 'paused' ? p.onResume : undefined}
      />
      {left ? (
        <T v="monoLabel" color={colors.textMuted} style={s.left} a11y={left.toLowerCase()}>
          {left}
        </T>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {p.home.air === 'on' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={a.pauseA11y}
          onPress={p.onPause}
          style={s.pause}
        >
          <T v="monoSmall" color={colors.textMuted}>
            {a.pause}
          </T>
        </Pressable>
      ) : null}
      <IconButton name="settings" label={a.settings} onPress={p.onSettings} />
    </View>
  );
}

function broadcastLine(p: DialScreenProps): { line: string; muted: boolean; note: string | null } {
  const b = p.home.broadcast;
  const d = strings.dial;
  switch (b.kind) {
    case 'sharing':
      return {
        line: `${b.title} · ${b.artist}`,
        muted: false,
        note: b.pausedPlayer ? d.playerPaused : null,
      };
    case 'about_to_share':
      return { line: `${b.title} · ${b.artist}`, muted: true, note: d.aboutToShare };
    case 'not_shared':
      return { line: d.notShared, muted: true, note: d.notSharedReason(b.reason) };
    case 'nothing_playing':
      return {
        line: d.waiting,
        muted: true,
        note: b.iphoneAppleMusicOnly ? d.iphoneAppleMusic : null,
      };
    case 'paused':
      return { line: d.sessionPaused, muted: true, note: null };
    default:
      return { line: d.waiting, muted: true, note: null };
  }
}

function OnAir(p: DialScreenProps) {
  const today = p.encounters.filter((e) => e.seenAt >= startOfDay(p.now));
  const latest = today.reduce<Encounter | null>(
    (a, e) => (!a || e.seenAt > a.seenAt ? e : a),
    null,
  );
  const [selected, setSelected] = useState<string | null>(latest?.encounterRef ?? null);
  // Follow the newest catch when it arrives, unless the user picked one that still exists.
  useEffect(() => {
    if (!today.some((e) => e.encounterRef === selected)) setSelected(latest?.encounterRef ?? null);
  }, [latest?.encounterRef]);
  const sel = today.find((e) => e.encounterRef === selected) ?? latest;
  const b = broadcastLine(p);
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: space.lg }}>
      <TopRow {...p} />
      <Notices notices={p.home.notices} platform={p.platform} actions={p.noticeActions} />
      <View style={{ marginTop: space.md, marginHorizontal: space.screen, gap: space.sm }}>
        <BroadcastStrip line={b.line} muted={b.muted} reached={p.reachedToday} />
        {b.note ? (
          <T v="caption" color={colors.textMuted} accessibilityLiveRegion="polite">
            {b.note}
          </T>
        ) : null}
      </View>
      <CatchHero catchItem={sel} now={p.now} />
      <View style={{ marginTop: 14 }}>
        <Dial
          on
          catches={today}
          selected={sel?.encounterRef ?? null}
          onSelect={setSelected}
          now={p.now}
        />
      </View>
      <EchoBar
        sent={sel?.reactionSent ?? null}
        disabled={!sel || p.busy}
        onSend={(kind) => sel && p.onReact(sel.encounterRef, kind)}
      />
      <View style={{ paddingTop: space.md, paddingHorizontal: space.screen }}>
        <PrimaryButton
          label={strings.dial.openIn}
          disabled={!sel}
          onPress={() => sel && p.onOpenCatch(sel.encounterRef)}
        />
      </View>
    </ScrollView>
  );
}

function Silence(p: DialScreenProps) {
  const [hours, setHours] = useState<number | null>(p.defaultHours);
  const si = strings.silence;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
      <TopRow {...p} />
      <View style={{ marginTop: space.lg }}>
        <Dial on={false} catches={[]} selected={null} onSelect={() => undefined} now={p.now} />
      </View>
      <Notices notices={p.home.notices} platform={p.platform} actions={p.noticeActions} />
      <View style={{ paddingTop: space.xxxl, paddingHorizontal: space.screen, gap: space.md }}>
        <T v="hero" accessibilityRole="header" a11y={si.titleA11y}>
          {si.title}
        </T>
        <T v="bodyLarge" color={colors.textMuted}>
          {si.body}
        </T>
      </View>
      <View style={{ paddingTop: space.xxl, paddingHorizontal: space.screen, gap: 10 }}>
        <T v="monoLabel" color={colors.textMuted} style={{ fontSize: 12 }} a11y="Go on air for">
          {si.goFor}
        </T>
        <Segments<number | null>
          label={si.goFor.toLowerCase()}
          value={hours}
          onChange={setHours}
          options={SHARING_DURATIONS_HOURS.map((h) => ({
            key: h,
            label: si.duration(h),
            a11y: si.durationA11y(h),
          }))}
        />
      </View>
      <View style={s.goRow}>
        <GoOnAirButton onPress={() => p.onGoOnAir(hours)} disabled={p.busy} />
        <View style={{ flex: 1, gap: 6 }}>
          <T v="subtitle" style={{ fontSize: 18, lineHeight: 22 }}>
            {si.stopsAfter(hours)}
          </T>
          <T v="body" color={colors.textMuted} style={{ fontSize: 14 }}>
            {si.cutAnyMoment}
          </T>
        </View>
      </View>
      <View style={{ paddingTop: space.xxl, paddingHorizontal: space.screen, gap: space.md }}>
        <Fact icon="music" text={si.fact1} />
        <Fact icon="rotate" text={si.fact2} />
      </View>
    </ScrollView>
  );
}

function Fact({ icon, text }: { icon: 'music' | 'rotate'; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Icon name={icon} color={colors.echo} />
      <T v="body" style={{ flex: 1 }}>
        {text}
      </T>
    </View>
  );
}

const s = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingTop: space.lg,
    paddingHorizontal: space.screen,
  },
  left: { flex: 1, textAlign: 'center', textTransform: 'none' },
  pause: { minHeight: size.touchTarget, justifyContent: 'center', paddingHorizontal: space.sm },
  goRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xl,
    paddingTop: space.xxl,
    paddingHorizontal: space.screen,
  },
});
