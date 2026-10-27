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
const ThemedNavigation = ({ children }: { children: ReactNode }) => {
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
    <NavigationContainer ref={navigationRef} theme={navTheme}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      {children}
    </NavigationContainer>
  );
};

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

  return (
    <ThemeProvider>
      {error ? (
        <StatusScreen text={`Hata: ${error}`} />
      ) : !isDbInitialized ? (
        <StatusScreen text="Mizan hazırlanıyor..." loading />
      ) : (
        <AppDialogHost>
          <ThemedNavigation>
            <RootNavigator />
          </ThemedNavigation>
        </AppDialogHost>
      )}
    </ThemeProvider>
  );
}
