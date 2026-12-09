import { ANDROID_MUSIC_APPS } from '@earshot/protocol';
import { MemoryStore } from '../../sharing/testing/fakes';
import { ALL_MUSIC_PACKAGES, AllowedApps } from '../allowedApps';

// The config plugin is plain JavaScript; it must list the same packages in <queries>.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../../../plugins/withEarshotAndroidManifest') as {
  MUSIC_PACKAGES: string[];
};

function setup() {
  const pushed: string[][] = [];
  const apps = new AllowedApps(new MemoryStore(), { setAllowedApps: (p) => pushed.push(p) });
  return { apps, pushed };
}

describe('allowed music apps (Android)', () => {
  it('defaults to every app on the allowlist', async () => {
    const { apps } = setup();
    expect(await apps.get()).toEqual(ANDROID_MUSIC_APPS.map((a) => a.package));
  });

  it('switching an app off is saved and pushed to native code', async () => {
    const { apps, pushed } = setup();
    const after = await apps.toggle('com.spotify.music', false);
    expect(after).not.toContain('com.spotify.music');
    expect(pushed.at(-1)).toEqual(after);
    await apps.toggle('com.spotify.music', true);
    expect(await apps.get()).toContain('com.spotify.music');
  });

  it('never accepts a package that is not on the allowlist', async () => {
    const { apps, pushed } = setup();
    await apps.set(['com.android.chrome', 'com.google.android.youtube', 'deezer.android.app']);
    expect(await apps.get()).toEqual(['deezer.android.app']);
    expect(pushed.at(-1)).toEqual(['deezer.android.app']);
  });

  it('the manifest <queries> block lists exactly the allowlist', () => {
    expect([...plugin.MUSIC_PACKAGES].sort()).toEqual([...ALL_MUSIC_PACKAGES].sort());
  });
});
