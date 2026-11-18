import React, { useEffect, useRef, ReactNode } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { NavigationContainer, createNavigationContainerRef, DefaultTheme, DarkTheme } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { RootNavigator } from './src/navigation/RootNavigator';
import { StatusBar } from 'expo-status-bar';
import { NotificationService } from './src/core/services/NotificationService';
import { ThemeProvider, useTheme } from './src/core/theme/ThemeContext';
import { AppDialogHost } from './src/components/AppDialog';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CalculatorHost } from './src/components/Calculator';
import { ProfileProvider, useProfiles } from './src/core/profile/ProfileContext';
import { ProfileSwitcherHost } from './src/components/ProfileSwitcher';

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

/** Everything that needs the active profile's database. */
function AppContent() {
  const { ready, error, active, switchTo } = useProfiles();
  const responseListener = useRef<any>(null);
  // Tab to open once navigation is ready (notification tapped while app was closed/loading)
  const pendingScreen = useRef<string | null>(null);
  // Profile a tapped reminder belongs to, switched to once the app is ready
  const pendingProfile = useRef<string | null>(null);
  const activeId = useRef(active.id);
  activeId.current = active.id;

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
    const data = response.notification.request.content.data as { screen?: string; profileId?: string } | undefined;
    if (data?.profileId && data.profileId !== activeId.current) {
      // Open the reminder's profile first; navigation remounts, then the screen opens
      pendingProfile.current = data.profileId;
      pendingScreen.current = data.screen ?? null;
    } else if (data?.screen) {
      openScreen(data.screen);
    }
    // Otherwise the same response would be replayed on every cold start
    Notifications.clearLastNotificationResponse();
  };

  const handleNavigationReady = () => {
    if (pendingScreen.current && !pendingProfile.current) {
      const screen = pendingScreen.current;
      pendingScreen.current = null;
      openScreen(screen);
    }
  };

  useEffect(() => {
    if (!ready || !pendingProfile.current) return;
    const id = pendingProfile.current;
    pendingProfile.current = null;
    switchTo(id)
      .then(() => {
        // Already on that profile (or navigation was ready first): open the screen now
        if (pendingScreen.current && navigationRef.isReady()) {
          const screen = pendingScreen.current;
          pendingScreen.current = null;
          openScreen(screen);
        }
      })
      .catch(e => console.warn('Failed to open reminder profile', e));
  }, [ready]);

  useEffect(() => {
    NotificationService.setupLocalNotifications();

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

  if (error) return <StatusScreen text={`Hata: ${error}`} />;
  if (!ready) return <StatusScreen text="Mizan hazırlanıyor..." loading />;

  return (
    // Keyed by profile: switching remounts every screen on the new database
    <ThemedNavigation key={active.id} onReady={handleNavigationReady}>
      <RootNavigator />
    </ThemedNavigation>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <SafeAreaProvider>
        <AppDialogHost>
          <ProfileProvider>
            <AppContent />
            <CalculatorHost />
            <ProfileSwitcherHost />
          </ProfileProvider>
        </AppDialogHost>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}
