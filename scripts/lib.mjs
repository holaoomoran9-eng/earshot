import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const ROOT = new URL('..', import.meta.url).pathname;
export const MOBILE = join(ROOT, 'apps', 'mobile');

export function run(cmd, args, opts = {}) {
  console.log(`\n$ ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (r.status !== 0) {
    console.error(`\n✗ ${cmd} ${args.join(' ')} failed (exit ${r.status})`);
    process.exit(r.status ?? 1);
  }
}

/** Android tooling: use ANDROID_HOME/JAVA_HOME when set, else the usual macOS locations. */
export function androidEnv() {
  const env = { ...process.env };
  if (!env.ANDROID_HOME) {
    const def = join(homedir(), 'Library', 'Android', 'sdk');
    if (existsSync(def)) env.ANDROID_HOME = def;
  }
  if (!env.JAVA_HOME) {
    const brew = '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home';
    if (existsSync(brew)) env.JAVA_HOME = brew;
  }
  if (!env.ANDROID_HOME || !env.JAVA_HOME) {
    console.error('✗ ANDROID_HOME and JAVA_HOME are required for the Android checks (SPEC §2).');
    process.exit(1);
  }
  return env;
}
