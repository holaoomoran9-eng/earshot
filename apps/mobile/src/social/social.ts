import type { ReactionKind, ReportReason } from '@earshot/protocol';
import type { EncounterStore } from '../db/encounters';
import type { SocialApi } from './ports';

export class AlreadyReactedError extends Error {
  constructor() {
    super('already_reacted');
  }
}

/** Encounter actions (SPEC §9): react, hide, block, report. */
export class Social {
  constructor(
    private readonly api: SocialApi,
    private readonly encounters: EncounterStore,
  ) {}

  /** One reaction per encounter (SPEC §10 rule 11); remembered locally once the backend accepts. */
  async react(encounterRef: string, kind: ReactionKind): Promise<void> {
    const e = await this.encounters.get(encounterRef);
    if (e?.reactionSent) throw new AlreadyReactedError();
    await this.api.react(encounterRef, kind);
    await this.encounters.setReaction(encounterRef, kind);
  }

  /** Local only: the item leaves the feed. */
  hide(encounterRef: string): Promise<void> {
    return this.encounters.hide(encounterRef);
  }

  /** Blocks the person behind the encounter, and hides it. Never revealed to them. */
  async block(encounterRef: string): Promise<void> {
    await this.api.block(encounterRef);
    await this.encounters.hide(encounterRef);
  }

  async report(encounterRef: string, reason: ReportReason): Promise<void> {
    await this.api.report(encounterRef, reason);
    await this.encounters.hide(encounterRef);
  }
}
