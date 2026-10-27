import React, { useEffect, useState, useRef } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { RootNavigator } from './src/navigation/RootNavigator';
import { StatusBar } from 'expo-status-bar';
import { initDatabase } from './src/core/database/db';
import { NotificationService } from './src/core/services/NotificationService';
import { ThemeProvider } from './src/core/theme/ThemeContext';
import { AppDialogHost } from './src/components/AppDialog';

export const navigationRef = createNavigationContainerRef<any>();

export default function App() {
  const [isDbInitialized, setIsDbInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const responseListener = useRef<any>(null);

  useEffect(() => {
    const setup = async () => {
      try {
        await initDatabase();
        setIsDbInitialized(true);
        await NotificationService.setupLocalNotifications();
      } catch (e: any) {
        setError(e.message || 'Database initialization failed');
      }
    };

    setup();

    // Listener for when user taps on notification
    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data as { screen?: string } | undefined;
      if (data?.screen && navigationRef.isReady()) {
        navigationRef.navigate(data.screen, data);
      }
    });

    return () => {
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  if (error) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Text>Hata: {error}</Text>
      </View>
    );
  }

  if (!isDbInitialized) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#2196F3" />
        <Text style={{ marginTop: 10 }}>Mizan hazırlanıyor...</Text>
      </View>
    );
  }

  return (
    <ThemeProvider>
      <AppDialogHost>
        <NavigationContainer ref={navigationRef}>
          <StatusBar style="auto" />
          <RootNavigator />
        </NavigationContainer>
      </AppDialogHost>
    </ThemeProvider>
  );
}
