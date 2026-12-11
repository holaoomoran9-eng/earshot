import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { actions } from '../src/state/actions';
import { useApp } from '../src/state/appStore';
import { Screen } from '../src/ui/kit';
import { InSyncScreen } from '../src/ui/screens/InSyncScreen';
import { colors } from '../src/ui/theme';

export default function InSync() {
  const { ref } = useLocalSearchParams<{ ref: string }>();
  const router = useRouter();
  const item = useApp((s) => s.encounters.find((e) => e.encounterRef === ref));
  const [busy, setBusy] = useState(false);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!item) return null;
  return (
    <Screen bg={colors.echo}>
      <InSyncScreen
        catchItem={item}
        busy={busy}
        onClose={close}
        onSendSame={async () => {
          setBusy(true);
          await actions.react(item.encounterRef, 'same');
          setBusy(false);
          close();
        }}
      />
    </Screen>
  );
}
