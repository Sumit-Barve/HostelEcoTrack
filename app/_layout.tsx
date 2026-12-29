import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useStore } from '@/store/useStore';
import { Colors } from '@/lib/theme';

export default function RootLayout() {
  const { ready, user, loadStoredAuth, loading, error, fetchGlobalData, isMockMode } = useStore();
  useEffect(() => {
    void loadStoredAuth();
  }, [loadStoredAuth]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.background }}>
      <StatusBar style="light" />
      {error && (
        <Pressable
          accessibilityRole="button"
          style={{ paddingTop: 48, paddingHorizontal: 18, paddingBottom: 8 }}
          onPress={() => (user ? fetchGlobalData() : loadStoredAuth())}
        >
          <Text style={{ color: Colors.danger }}>
            {error} {user || isMockMode ? 'Tap to retry.' : ''}
          </Text>
        </Pressable>
      )}
      {loading && (
        <ActivityIndicator accessibilityLabel="Refreshing server records" color={Colors.primary} />
      )}
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.background } }}
      >
        <Stack.Protected guard={!ready}>
          <Stack.Screen name="index" />
        </Stack.Protected>
        <Stack.Protected guard={ready && !user}>
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
        </Stack.Protected>
        <Stack.Protected guard={ready && user?.role === 'Hosteller'}>
          <Stack.Screen name="(hosteller)" />
        </Stack.Protected>
        <Stack.Protected guard={ready && user?.role === 'Warden'}>
          <Stack.Screen name="(warden)" />
        </Stack.Protected>
        <Stack.Protected guard={ready && user?.role === 'MessAdmin'}>
          <Stack.Screen name="(messadmin)" />
        </Stack.Protected>
        <Stack.Protected guard={ready && user?.role === 'StaffLeader'}>
          <Stack.Screen name="(staffleader)" />
        </Stack.Protected>
        <Stack.Protected guard={ready && user?.role === 'NonHosteller'}>
          <Stack.Screen name="(nonhosteller)" />
        </Stack.Protected>
      </Stack>
    </GestureHandlerRootView>
  );
}
