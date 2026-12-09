/**
 * How track text becomes shareable (SPEC §7, catalogue modes). M1 ships passthrough only;
 * the MusicBrainz implementation arrives in M5 behind the same interface.
 */
export type MatchStatus = 'pending' | 'matched' | 'unmatched' | 'passthrough';

export interface CatalogDecision {
  matchStatus: MatchStatus;
  catalogTrackId: string | null;
  reason?: 'not_in_catalogue' | 'catalogue_busy';
}

export interface Catalog {
  readonly mode: 'passthrough' | 'musicbrainz';
  classify(normKey: string): Promise<CatalogDecision>;
}

export class PassthroughCatalog implements Catalog {
  readonly mode = 'passthrough' as const;
  async classify(): Promise<CatalogDecision> {
    return { matchStatus: 'passthrough', catalogTrackId: null };
  }
}

export function shareStatus(matchStatus: MatchStatus): 'shared' | 'pending' | 'not_shared' {
  switch (matchStatus) {
    case 'passthrough':
    case 'matched':
      return 'shared';
    case 'pending':
      return 'pending';
    case 'unmatched':
      return 'not_shared';
  }
}
