import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { sqliteStore } from '../db/kv';
import { ApiClient } from './client';

/** Marks, in SQLite, that the secret in the Keychain belongs to this install. */
const REGISTERED_KEY = 'device.registered';

const SECRET_KEY = 'earshot.deviceSecret';

export const apiBaseUrl: string =
  (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl ??
  'http://localhost:8080';

/** The device secret lives in the Keychain / Keystore only (SPEC §8). */
export const getSecret = () => SecureStore.getItemAsync(SECRET_KEY);

export const api = new ApiClient({ baseUrl: apiBaseUrl, getSecret });

/**
 * Registers this install once. M2: called from Diagnostics; M4 moves it behind onboarding's age
 * confirmation.
 */
export async function ensureRegistered(): Promise<void> {
  if (await getSecret()) return;
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const res = await api.register(platform, Constants.expoConfig?.version ?? '0.0.0');
  await SecureStore.setItemAsync(SECRET_KEY, res.secret);
  await sqliteStore.set(REGISTERED_KEY, true);
}

/**
 * The iOS Keychain survives an uninstall, SQLite does not. A secret without the SQLite marker is
 * left over from an earlier install: forget it so a reinstall starts as a new, unlinked device.
 */
export async function forgetOrphanSecret(): Promise<void> {
  if ((await getSecret()) && !(await sqliteStore.get<boolean>(REGISTERED_KEY)))
    await forgetSecret();
}

export async function forgetSecret(): Promise<void> {
  await SecureStore.deleteItemAsync(SECRET_KEY);
}
