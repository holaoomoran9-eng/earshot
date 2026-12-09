import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { strings } from '../src/ui/strings';

export default function Home() {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: strings.home.title }} />
      <Text accessibilityRole="text">{strings.home.placeholder}</Text>
      {__DEV__ ? (
        <Link href="/diagnostics" accessibilityLabel={strings.diagnostics.title}>
          {strings.diagnostics.title}
        </Link>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
});
