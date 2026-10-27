import React, { useEffect, useState, useRef, ReactNode } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { NavigationContainer, createNavigationContainerRef, DefaultTheme, DarkTheme } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { RootNavigator } from './src/navigation/RootNavigator';
import { StatusBar } from 'expo-status-bar';
import { initDatabase } from './src/core/database/db';
import { NotificationService } from './src/core/services/NotificationService';
import { ThemeProvider, useTheme } from './src/core/theme/ThemeContext';
import { AppDialogHost } from './src/components/AppDialog';

export const navigationRef = createNavigationContainerRef<any>();

/** Full-screen loading / error message that follows the app theme. */
const StatusScreen = ({ text, loading }: { text: string; loading?: boolean }) => {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
      {loading && <ActivityIndicator size="large" color={colors.primary} />}
      <Text style={{ marginTop: 10, color: colors.text }}>{text}</Text>
    </View>
  );
};

/** NavigationContainer + StatusBar wired to the app theme. */
const ThemedNavigation = ({ children, onReady }: { children: ReactNode; onReady: () => void }) => {
  const { theme, colors } = useTheme();
  const base = theme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
    },
  };

  return (
    <NavigationContainer ref={navigationRef} theme={navTheme} onReady={onReady}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      {children}
    </NavigationContainer>
  );
};

export default function App() {
  const [isDbInitialized, setIsDbInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const responseListener = useRef<any>(null);
  // Tab to open once navigation is ready (notification tapped while app was closed/loading)
  const pendingScreen = useRef<string | null>(null);

  const openScreen = (screen: string) => {
    if (navigationRef.isReady()) {
      // Tabs are nested under the "Root" stack screen; React Navigation 7
      // does not navigate into child navigators by bare screen name.
      navigationRef.navigate('Root', { screen });
    } else {
      pendingScreen.current = screen;
    }
  };

  const handleNotificationResponse = (response: Notifications.NotificationResponse) => {
    const data = response.notification.request.content.data as { screen?: string } | undefined;
    if (data?.screen) {
      openScreen(data.screen);
    }
    // Otherwise the same response would be replayed on every cold start
    Notifications.clearLastNotificationResponse();
  };

  const handleNavigationReady = () => {
    if (pendingScreen.current) {
      const screen = pendingScreen.current;
      pendingScreen.current = null;
      openScreen(screen);
    }
  };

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

    // App opened by tapping a notification (cold start)
    const launchResponse = Notifications.getLastNotificationResponse();
    if (launchResponse) {
      handleNotificationResponse(launchResponse);
    }

    // Listener for when user taps on notification while the app is running
    responseListener.current = Notifications.addNotificationResponseReceivedListener(handleNotificationResponse);

    return () => {
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  return (
    <ThemeProvider>
      {error ? (
        <StatusScreen text={`Hata: ${error}`} />
      ) : !isDbInitialized ? (
        <StatusScreen text="Mizan hazırlanıyor..." loading />
      ) : (
        <AppDialogHost>
          <ThemedNavigation onReady={handleNavigationReady}>
            <RootNavigator />
          </ThemedNavigation>
        </AppDialogHost>
      )}
    </ThemeProvider>
  );
}
