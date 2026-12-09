/**
 * The now-playing state machine of SPEC §6. Pure TypeScript: no React, no native module, no
 * timers. tick() feeds it the current reading and the time, runs the commands it returns, and
 * hands back each result.
 *
 * States (derived from the fields below):
 *   Idle       nothing published, no candidate
 *   Candidate  `candidate` set: a shareable track is playing, waiting PUBLISH_AFTER
 *   Published  `published` set and not paused: advertising
 *   Paused     `published.pausedAt` set: still advertising for PAUSE_GRACE, then the play ends
 * A candidate and a paused play can exist together: when the track changes, the old play stays
 * live until the new one is published or the grace timer ends.
 */
import {
  cleanTrackText,
  MAX_TRACK_DURATION_MS,
  MIN_TRACK_DURATION_MS,
  PAUSE_GRACE_MS,
  PLAY_REFRESH_MS,
  PUBLISH_AFTER_MS,
  PUBLISH_RETRY_BACKOFF_MS,
  PUBLISH_RETRY_STEADY_MS,
  TRACK_TEXT_MAX,
  type NowPlayingRequest,
  type NowPlayingResponse,
} from '@earshot/protocol';

/** What the native module reports (SPEC §6 "Module interface"). */
export interface NowPlayingReading {
  title: string | null;
  artist: string | null;
  album: string | null;
  /** null or ≤ 0 when the player does not say. */
  durationMs: number | null;
  positionMs: number | null;
  isPlaying: boolean;
  /** Android: the player marks the item as an advertisement. */
  isAdvertisement: boolean;
  /** Android package name of the player; null on iPhone. Never leaves the phone. */
  source: string | null;
}

export type TrackRequest = NowPlayingRequest;

export interface MachineState {
  candidate: { track: TrackRequest; since: number } | null;
  published: {
    track: TrackRequest;
    /** `pending` while the backend's catalogue lookup runs; re-sent until it settles. */
    status: 'shared' | 'pending';
    /** Device ms of the last successful PUT. */
    refreshedAt: number;
    /** Device ms when the published track stopped playing; null while it plays. */
    pausedAt: number | null;
  } | null;
  /** The backend refused this track; it is not sent again while it keeps playing. */
  notShared: { track: TrackRequest; reason: string } | null;
  /** Backoff after a failed PUT, for one track. */
  retry: { key: string; attempt: number; nextAt: number } | null;
}

export const IDLE: MachineState = {
  candidate: null,
  published: null,
  notShared: null,
  retry: null,
};

export type Phase = 'idle' | 'candidate' | 'published' | 'paused';

export function phase(s: MachineState): Phase {
  if (s.published && s.published.pausedAt === null) return 'published';
  if (s.candidate) return 'candidate';
  if (s.published) return 'paused';
  return 'idle';
}

/** Advertise while a play is published, including the pause grace (SPEC §5). */
export function shouldAdvertise(s: MachineState): boolean {
  return s.published !== null;
}

export type Command = { kind: 'put'; track: TrackRequest; refresh: boolean } | { kind: 'delete' };

export function trackKey(t: { title: string; artist: string }): string {
  return `${t.title}\u0000${t.artist}`;
}

/** Why a reading is not shareable, or the cleaned request when it is (SPEC §6). */
export function shareable(
  r: NowPlayingReading | null,
  allowedSources: readonly string[] | null,
): TrackRequest | null {
  if (!r || !r.isPlaying || r.isAdvertisement) return null;
  if (allowedSources !== null && (r.source === null || !allowedSources.includes(r.source)))
    return null;
  const title = clip(cleanTrackText(r.title ?? ''));
  const artist = clip(cleanTrackText(r.artist ?? ''));
  if (!title || !artist) return null;
  const known = r.durationMs !== null && r.durationMs > 0;
  if (known && (r.durationMs! < MIN_TRACK_DURATION_MS || r.durationMs! > MAX_TRACK_DURATION_MS))
    return null;
  const album = clip(cleanTrackText(r.album ?? ''));
  return {
    title,
    artist,
    ...(album ? { album } : {}),
    ...(known ? { durationMs: Math.round(r.durationMs!) } : {}),
  };
}

/** Players sometimes send very long strings; the API accepts 200 characters. */
function clip(s: string): string {
  return [...s].slice(0, TRACK_TEXT_MAX).join('').trim();
}

/**
 * Advances the machine for one reading. Returns the new state and the API calls to make, in
 * order. The caller reports each outcome through `applyPut` / `applyDelete`.
 */
export function step(
  state: MachineState,
  reading: NowPlayingReading | null,
  now: number,
  allowedSources: readonly string[] | null,
): { state: MachineState; commands: Command[] } {
  const track = shareable(reading, allowedSources);
  const key = track ? trackKey(track) : null;
  const s: MachineState = { ...state };
  const commands: Command[] = [];

  // A refusal is remembered only while that track keeps playing.
  if (s.notShared && trackKey(s.notShared.track) !== key) s.notShared = null;
  // A backoff belongs to one track.
  if (s.retry && s.retry.key !== key) s.retry = null;

  // The published play: playing again, or paused.
  if (s.published) {
    if (key === trackKey(s.published.track)) {
      s.published = { ...s.published, pausedAt: null };
    } else if (s.published.pausedAt === null) {
      s.published = { ...s.published, pausedAt: now };
    }
  }

  // The candidate: a shareable track that is not the published one and not refused.
  if (!track || !key) {
    s.candidate = null;
  } else if (
    (s.published && s.published.pausedAt === null) ||
    (s.notShared && trackKey(s.notShared.track) === key)
  ) {
    s.candidate = null;
  } else if (!s.candidate || trackKey(s.candidate.track) !== key) {
    s.candidate = { track, since: now };
  }

  const backingOff = s.retry !== null && now < s.retry.nextAt;

  // Paused → Idle when the grace timer ends: the play ends on the server too.
  if (s.published?.pausedAt != null && now - s.published.pausedAt >= PAUSE_GRACE_MS) {
    s.published = null;
    commands.push({ kind: 'delete' });
  }

  // Candidate → Published after 10 s of continuous play; on a wake, a position ≥ 10 s counts.
  if (s.candidate && !backingOff) {
    const playedFor = Math.max(now - s.candidate.since, reading?.positionMs ?? 0);
    if (playedFor >= PUBLISH_AFTER_MS)
      commands.push({ kind: 'put', track: s.candidate.track, refresh: false });
  }

  // Published: refresh every 10 minutes; a pending answer is re-sent until it settles.
  if (s.published && s.published.pausedAt === null && !backingOff) {
    const every = s.published.status === 'pending' ? PUBLISH_RETRY_STEADY_MS : PLAY_REFRESH_MS;
    if (now - s.published.refreshedAt >= every)
      commands.push({ kind: 'put', track: s.published.track, refresh: true });
  }

  return { state: s, commands };
}

/** Applies the backend's answer to a PUT, or a failure (`null`). */
export function applyPut(
  state: MachineState,
  cmd: Extract<Command, { kind: 'put' }>,
  res: NowPlayingResponse | null,
  now: number,
): MachineState {
  const key = trackKey(cmd.track);
  if (res === null) {
    // Retry with backoff (2, 4, 8 s, then every 30 s) while the track is still playing.
    const attempt = state.retry?.key === key ? state.retry.attempt + 1 : 1;
    const delay = PUBLISH_RETRY_BACKOFF_MS[attempt - 1] ?? PUBLISH_RETRY_STEADY_MS;
    return { ...state, retry: { key, attempt, nextAt: now + delay } };
  }
  const candidate =
    state.candidate && trackKey(state.candidate.track) === key ? null : state.candidate;
  if (res.status === 'not_shared') {
    // The backend ended the previous play when it received this one.
    return {
      candidate,
      published: null,
      notShared: { track: cmd.track, reason: res.reason ?? 'not_shared' },
      retry: null,
    };
  }
  return {
    candidate,
    published: { track: cmd.track, status: res.status, refreshedAt: now, pausedAt: null },
    notShared: null,
    retry: null,
  };
}

/**
 * Device time at which the machine next needs a tick, or null. The 30-second timer covers most
 * deadlines; hosts use this to tick earlier (the 10-second publish delay, the 2-second backoff).
 */
export function nextDueAt(s: MachineState): number | null {
  const due: number[] = [];
  if (s.candidate) due.push(s.candidate.since + PUBLISH_AFTER_MS);
  if (s.published?.pausedAt != null) due.push(s.published.pausedAt + PAUSE_GRACE_MS);
  if (s.published && s.published.pausedAt === null)
    due.push(
      s.published.refreshedAt +
        (s.published.status === 'pending' ? PUBLISH_RETRY_STEADY_MS : PLAY_REFRESH_MS),
    );
  if (s.retry) due.push(s.retry.nextAt);
  return due.length ? Math.min(...due) : null;
}
