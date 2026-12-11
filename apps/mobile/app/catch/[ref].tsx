import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking } from 'react-native';
import { openInLink, searchQuery } from '../../src/social/openIn';
import { actions } from '../../src/state/actions';
import { useApp } from '../../src/state/appStore';
import { Screen } from '../../src/ui/kit';
import { CatchSheet } from '../../src/ui/screens/CatchSheet';
import { strings } from '../../src/ui/strings';

export default function CatchActions() {
  const { ref } = useLocalSearchParams<{ ref: string }>();
  const router = useRouter();
  const item = useApp((s) => s.encounters.find((e) => e.encounterRef === ref));
  const [copied, setCopied] = useState(false);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!item) return null;
  const c = strings.catchSheet;
  return (
    <Screen>
      <CatchSheet
        item={item}
        copied={copied}
        onClose={close}
        onOpen={(app) => void Linking.openURL(openInLink(app, item.track))}
        onCopy={async () => {
          await Clipboard.setStringAsync(searchQuery(item.track));
          setCopied(true);
        }}
        onHide={async () => {
          await actions.hide(item.encounterRef);
          close();
        }}
        onBlock={() =>
          Alert.alert(c.block, c.blockConfirm, [
            { text: c.cancel, style: 'cancel' },
            {
              text: c.blockYes,
              style: 'destructive',
              onPress: async () => {
                if (await actions.block(item.encounterRef)) close();
              },
            },
          ])
        }
        onReport={async (reason) => {
          if (await actions.report(item.encounterRef, reason)) {
            Alert.alert(strings.appName, c.reported);
            close();
          }
        }}
      />
    </Screen>
  );
}
