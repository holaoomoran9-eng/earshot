/** "Open in" search links (SPEC §9). The query is "artist title". */
export const OPEN_IN_APPS = ['spotify', 'youtubeMusic', 'appleMusic', 'deezer'] as const;
export type OpenInApp = (typeof OPEN_IN_APPS)[number];

export function searchQuery(t: { title: string; artist: string }): string {
  return `${t.artist} ${t.title}`.replace(/\s+/g, ' ').trim();
}

export function openInLink(app: OpenInApp, t: { title: string; artist: string }): string {
  const q = encodeURIComponent(searchQuery(t));
  switch (app) {
    case 'spotify':
      return `https://open.spotify.com/search/${q}`;
    case 'youtubeMusic':
      return `https://music.youtube.com/search?q=${q}`;
    case 'appleMusic':
      return `https://music.apple.com/search?term=${q}`;
    case 'deezer':
      return `https://www.deezer.com/search/${q}`;
  }
}
