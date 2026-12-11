import type { ReactionKind, ReportReason } from '@earshot/protocol';

/** The backend calls behind the encounter actions and "Delete my data". */
export interface SocialApi {
  react(encounterRef: string, kind: ReactionKind): Promise<void>;
  block(encounterRef: string): Promise<void>;
  report(encounterRef: string, reason: ReportReason): Promise<void>;
  deleteDevice(): Promise<void>;
}
