import * as Sharing from 'expo-sharing';
import { type ComponentRef, useRef, useState } from 'react';
import { Alert, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { eraseToday } from '../../src/sharing';
import { useApp } from '../../src/state/appStore';
import { refreshApp } from '../../src/state/refresh';
import { Screen } from '../../src/ui/kit';
import { TapeScreen } from '../../src/ui/screens/TapeScreen';
import { strings } from '../../src/ui/strings';

const t = strings.tape;

/**
 * Today's tape. "Share the tape cover" captures the cassette as a PNG in the app's cache and opens
 * the system share sheet (owner, 2026-12-12): no photo-library permission. The user can save the
 * image from the sheet.
 */
export default function Tape() {
  const app = useApp();
  const cassette = useRef<ComponentRef<typeof View>>(null);
  const [sharing, setSharing] = useState(false);

  const share = async () => {
    setSharing(true);
    try {
      const uri = await captureRef(cassette, { format: 'png', result: 'tmpfile', quality: 1 });
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: t.shareTitle,
      });
    } catch {
      Alert.alert(t.shareTitle, t.shareFailed);
    } finally {
      setSharing(false);
    }
  };

  const erase = () =>
    Alert.alert(t.erase, t.eraseConfirm, [
      { text: t.eraseCancel, style: 'cancel' },
      {
        text: t.eraseYes,
        style: 'destructive',
        onPress: async () => {
          await eraseToday();
          await refreshApp();
        },
      },
    ]);

  return (
    <Screen bottom={false}>
      <TapeScreen
        encounters={app.encounters}
        now={app.now}
        cassetteRef={cassette}
        sharing={sharing}
        onShare={() => void share()}
        onErase={erase}
      />
    </Screen>
  );
}
