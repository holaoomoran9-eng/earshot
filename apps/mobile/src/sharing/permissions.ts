import { PermissionsAndroid, Platform } from 'react-native';

export type PermissionResult = 'granted' | 'denied' | 'blocked';

/**
 * Asks for what sharing needs. Android: Nearby devices (scan, advertise, connect) and
 * notifications. iPhone: the Bluetooth prompt appears when the radio starts. No location ever.
 */
export async function requestBluetoothPermissions(): Promise<PermissionResult> {
  if (Platform.OS !== 'android') return 'granted';
  const P = PermissionsAndroid.PERMISSIONS;
  const res = await PermissionsAndroid.requestMultiple([
    P.BLUETOOTH_SCAN,
    P.BLUETOOTH_ADVERTISE,
    P.BLUETOOTH_CONNECT,
    P.POST_NOTIFICATIONS,
  ]);
  const needed = [P.BLUETOOTH_SCAN, P.BLUETOOTH_ADVERTISE, P.BLUETOOTH_CONNECT].map((p) => res[p]);
  if (needed.every((r) => r === PermissionsAndroid.RESULTS.GRANTED)) return 'granted';
  return needed.some((r) => r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN)
    ? 'blocked'
    : 'denied';
}
