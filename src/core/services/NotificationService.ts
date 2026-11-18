import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import { DEFAULT_PROFILE, ProfileStore } from '../profile/profiles';

// Configure how notifications behave when the app is in foreground
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

/**
 * Tags a reminder with the profile it belongs to (tapping it switches
 * there) and, once there are several profiles, names the profile in the title.
 */
const profileContent = (title: string, data: Record<string, any>) => {
    const { profiles } = ProfileStore.get();
    const profile = ProfileStore.active();
    return {
        title: profiles.length > 1 ? `${title} · ${profile.name}` : title,
        data: { ...data, profileId: profile.id },
    };
};

export const NotificationService = {
    /**
     * Configures local notifications and creates the necessary channels.
     * We do NOT request a push token since this is an offline-first app.
     */
    setupLocalNotifications: async () => {
        if (Platform.OS === 'android') {
            await Notifications.setNotificationChannelAsync('default', {
                name: 'default',
                importance: Notifications.AndroidImportance.MAX,
                vibrationPattern: [0, 250, 250, 250],
                lightColor: '#FF231F7C',
            });
        }

        if (Device.isDevice) {
            try {
                const { status: existingStatus } = await Notifications.getPermissionsAsync();
                let finalStatus = existingStatus;

                if (existingStatus !== 'granted') {
                    const { status } = await Notifications.requestPermissionsAsync();
                    finalStatus = status;
                }

                if (finalStatus !== 'granted') {
                    console.log('Notification permissions not granted');
                }
            } catch (error) {
                // Ignore specific Expo Go errors related to remote notifications if they occur during permission request
                console.log('Error requesting notification permissions:', error);
            }
        }
    },

    /**
     * Schedules a local notification.
     * @param title Title of the notification
     * @param body Body text
     * @param date Date object for when to trigger
     * @param data Optional data payload for redirection
     */
    scheduleNotification: async (
        title: string,
        body: string,
        date: Date,
        data: Record<string, any> = {}
    ): Promise<string> => {
        // A past date would fire immediately; callers must validate first
        if (date.getTime() <= Date.now()) {
            throw new Error('Hatırlatma zamanı geçmişte olamaz.');
        }

        const id = await Notifications.scheduleNotificationAsync({
            content: {
                ...profileContent(title, data),
                body,
                sound: true,
            },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
        });
        return id;
    },

    /**
     * One-off "payment due" reminder of an expense or debt. Single source of
     * the texts (TD-10): forms and backup import all use it.
     */
    schedulePaymentReminder: (name: string, date: Date, data: Record<string, any>): Promise<string> =>
        NotificationService.scheduleNotification(
            'Ödeme Hatırlatması',
            `${name} için ödeme zamanı yaklaşıyor.`,
            date,
            data
        ),

    /**
     * Schedules a notification repeating every month on `day` (1-31) at
     * hour:minute. Months shorter than `day` may be skipped by the OS.
     */
    scheduleMonthly: async (
        title: string,
        body: string,
        day: number,
        hour: number,
        minute: number,
        data: Record<string, any> = {}
    ): Promise<string> => {
        return Notifications.scheduleNotificationAsync({
            content: { ...profileContent(title, data), body, sound: true },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day, hour, minute },
        });
    },

    /**
     * Cancels a scheduled notification by ID.
     */
    cancelNotification: async (notificationId: string) => {
        if (!notificationId) return;
        try {
            await Notifications.cancelScheduledNotificationAsync(notificationId);
            console.log(`Notification ${notificationId} cancelled.`);
        } catch (error) {
            console.warn(`Failed to cancel notification ${notificationId}`, error);
        }
    },

    /**
     * Cancels the scheduled notifications of one profile (default: the
     * active one). Other profiles' reminders must keep firing. Reminders
     * from before profiles existed have no profileId: they belong to the
     * first profile.
     */
    cancelProfile: async (profileId: string = ProfileStore.get().activeId) => {
        try {
            const scheduled = await Notifications.getAllScheduledNotificationsAsync();
            for (const n of scheduled) {
                const owner = (n.content.data as { profileId?: string } | null)?.profileId ?? DEFAULT_PROFILE.id;
                if (owner === profileId) {
                    await Notifications.cancelScheduledNotificationAsync(n.identifier);
                }
            }
        } catch (error) {
            console.warn('Failed to cancel profile notifications', error);
        }
    },
};
