/**
 * The only place that imports the native modules. Everything else receives them as interfaces
 * so it can be tested with fakes (SPEC §11).
 */
import EarshotNowPlaying from '../modules/earshot-now-playing/src/EarshotNowPlayingModule';
import EarshotRadio from '../modules/earshot-radio/src/EarshotRadioModule';

export interface Pingable {
  ping(): string;
}

export const radio: Pingable = EarshotRadio;
export const nowPlaying: Pingable = EarshotNowPlaying;
