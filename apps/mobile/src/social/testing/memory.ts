import type { InboxReaction, ReactionKind, Track } from '@earshot/protocol';
import type { Encounter, EncounterStore } from '../../db/encounters';
import type { InboxItem, InboxStore } from '../../db/inbox';
import { MemoryStore } from '../../sharing/testing/fakes';
import type { SocialApi } from '../ports';

export class MemoryEncounters implements EncounterStore {
  rows = new Map<string, Encounter>();
  async add(e: { encounterRef: string; track: Track; seenAt: number }) {
    if (!this.rows.has(e.encounterRef))
      this.rows.set(e.encounterRef, { ...e, reactionSent: null, hidden: false });
  }
  async list(limit = 200) {
    return [...this.rows.values()]
      .filter((e) => !e.hidden)
      .sort((a, b) => b.seenAt - a.seenAt)
      .slice(0, limit);
  }
  async get(ref: string) {
    return this.rows.get(ref) ?? null;
  }
  async setReaction(ref: string, kind: ReactionKind) {
    const e = this.rows.get(ref);
    if (e) this.rows.set(ref, { ...e, reactionSent: kind });
  }
  async hide(ref: string) {
    const e = this.rows.get(ref);
    if (e) this.rows.set(ref, { ...e, hidden: true });
  }
  async deleteBefore(before: number) {
    let n = 0;
    for (const [k, e] of this.rows) if (e.seenAt < before && this.rows.delete(k)) n++;
    return n;
  }
  async deleteSince(from: number) {
    let n = 0;
    for (const [k, e] of this.rows) if (e.seenAt >= from && this.rows.delete(k)) n++;
    return n;
  }
  async clear() {
    this.rows.clear();
  }
}

export class MemoryInbox implements InboxStore {
  rows = new Map<string, InboxItem>();
  async add(rs: InboxReaction[]) {
    for (const r of rs)
      if (!this.rows.has(r.id))
        this.rows.set(r.id, {
          id: r.id,
          kind: r.kind,
          title: r.track.title,
          artist: r.track.artist,
          at: Date.parse(r.at),
          read: false,
        });
  }
  async list() {
    return [...this.rows.values()].sort((a, b) => b.at - a.at);
  }
  async markAllRead() {
    for (const [k, v] of this.rows) this.rows.set(k, { ...v, read: true });
  }
  async deleteBefore(before: number) {
    let n = 0;
    for (const [k, v] of this.rows) if (v.at < before && this.rows.delete(k)) n++;
    return n;
  }
  async clear() {
    this.rows.clear();
  }
}

export class ClearableStore extends MemoryStore {
  async clear() {
    this.data.clear();
  }
}

export class FakeSocialApi implements SocialApi {
  calls: { name: string; args: unknown[] }[] = [];
  fail = false;
  private async call(name: string, ...args: unknown[]) {
    this.calls.push({ name, args });
    if (this.fail) throw new Error('Network request failed');
  }
  react = (ref: string, kind: string) => this.call('react', ref, kind);
  block = (ref: string) => this.call('block', ref);
  report = (ref: string, reason: string) => this.call('report', ref, reason);
  deleteDevice = () => this.call('deleteDevice');
}
