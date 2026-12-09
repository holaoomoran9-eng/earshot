import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { ApiClient } from './client';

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
}

export async function forgetSecret(): Promise<void> {
  await SecureStore.deleteItemAsync(SECRET_KEY);
}
