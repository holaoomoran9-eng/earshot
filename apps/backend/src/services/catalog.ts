/**
 * How track text becomes shareable (SPEC §7, catalogue modes). `passthrough` uses the cleaned
 * client text; `musicbrainz` (`MusicBrainzCatalog` in `musicbrainzCatalog.ts`) shows only
 * catalogue text to other users.
 */
export type MatchStatus = 'pending' | 'matched' | 'unmatched' | 'passthrough';

export type NotSharedReason = 'not_in_catalogue' | 'catalogue_busy';

export interface CatalogDecision {
  matchStatus: MatchStatus;
  catalogTrackId: string | null;
  reason?: NotSharedReason;
}

/** What a lookup needs: the key, and the cleaned client text to search with. */
export interface CatalogRequest {
  normKey: string;
  artist: string;
  title: string;
}

export interface Catalog {
  readonly mode: 'passthrough' | 'musicbrainz';
  classify(request: CatalogRequest): Promise<CatalogDecision>;
  /** Starts background work, if any. Called once when the server is ready. */
  start?(): Promise<void>;
  /** Stops background work. Called when the server closes. */
  stop?(): void;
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
