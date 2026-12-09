import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { inbox } from '../../src/sharing';
import { useApp } from '../../src/state/appStore';
import { Screen } from '../../src/ui/kit';
import { EchoesScreen } from '../../src/ui/screens/EchoesScreen';

/** Echoes (SPEC §9 Activity). */
export default function Echoes() {
  const app = useApp();
  useFocusEffect(
    useCallback(() => {
      void inbox.markAllRead();
    }, []),
  );
  const today = app.week.find((d) => d.today)?.count ?? 0;
  return (
    <Screen bottom={false}>
      <EchoesScreen
        reachedToday={app.session.active ? app.session.reachedToday : today}
        week={app.week}
        items={app.inbox}
        receiveReactions={app.settings.receiveReactions}
        now={app.now}
      />
    </Screen>
  );
}
