import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, ScrollView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useProfiles } from '../core/profile/ProfileContext';
import { ProfileAvatar, ProfileSwitcher } from '../components/ProfileSwitcher';
import { AppAlert } from '../components/AppDialog';
import { SegmentedControl, SegmentOption } from '../components/SegmentedControl';
import { clearAllData } from '../core/database/db';
import { BackupService } from '../core/services/BackupService';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors, readableTextOn } from '../core/theme/colors';

const THEME_OPTIONS: SegmentOption<'light' | 'dark' | 'system'>[] = [
    { label: 'Açık', value: 'light' },
    { label: 'Koyu', value: 'dark' },
    { label: 'Sistem', value: 'system' },
];

export default function SettingsScreen() {
    const navigation = useNavigation<any>();
    const [loading, setLoading] = useState(false);
    const { themeMode, setThemeMode, colors } = useTheme();
    const { profiles, active } = useProfiles();

    const goToDashboard = () => {
        navigation.reset({
            index: 0,
            routes: [{ name: 'Dashboard' }],
        });
    };

    const handleReset = () => {
        AppAlert.alert(
            'Tüm veriler silinecek',
            `Bu işlem geri alınamaz. "${active.name}" profilindeki işlemler, hesaplar, borçlar ve kategoriler dahil her şey silinecek. Diğer profiller etkilenmez. Emin misiniz?`,
            [
                {
                    text: 'İptal',
                    style: 'cancel'
                },
                {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            await clearAllData();
                            AppAlert.alert('Başarılı', 'Tüm veriler başarıyla silindi.', [
                                // Navigate to Dashboard to refresh state
                                { text: 'Tamam', onPress: goToDashboard }
                            ], 'success');
                        } catch (error) {
                            AppAlert.alert('Hata', 'Veriler silinirken bir hata oluştu.', undefined, 'error');
                            console.error(error);
                        } finally {
                            setLoading(false);
                        }
                    }
                }
            ],
            'warning'
        );
    };

    const runExport = async (target: 'share' | 'device') => {
        try {
            setLoading(true);
            const saved = await BackupService.exportData(target);
            if (saved && target === 'device') {
                AppAlert.alert('Yedek kaydedildi', 'Dosya seçtiğiniz klasöre kaydedildi. İçe aktarırken oradan seçebilirsiniz.', undefined, 'success');
            }
        } catch (error) {
            AppAlert.alert('Dışa aktarılamadı', 'Yedek dosyası oluşturulurken bir hata oluştu.', undefined, 'error');
        } finally {
            setLoading(false);
        }
    };

    // Android: saving to a folder keeps the file pickable for a later import
    const handleExport = () => {
        if (Platform.OS !== 'android') {
            runExport('share');
            return;
        }
        AppAlert.alert(
            'Yedeği nereye aktaralım?',
            'Cihaza kaydederseniz bir klasör seçin (ör. İndirilenler içinde "Mizan" klasörü). Paylaş ile WhatsApp, Drive vb. uygulamalara gönderebilirsiniz.',
            [
                { text: 'Cihaza Kaydet', onPress: () => runExport('device') },
                { text: 'Paylaş', onPress: () => runExport('share') },
                { text: 'İptal', style: 'cancel' },
            ]
        );
    };

    const handleImport = () => {
        AppAlert.alert(
            'Veriler Değiştirilecek',
            'Mevcut tüm veriler silinip yedekten geri yüklenecek. Devam edilsin mi?',
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Devam Et',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            const imported = await BackupService.importData();
                            if (!imported) return; // User cancelled file selection
                            AppAlert.alert('Başarılı', 'Veriler başarıyla geri yüklendi.', [
                                { text: 'Tamam', onPress: goToDashboard }
                            ], 'success');
                        } catch (error: any) {
                            AppAlert.alert('İçe aktarılamadı', error?.message || 'İçe aktarma başarısız oldu.', undefined, 'error');
                        } finally {
                            setLoading(false);
                        }
                    }
                }
            ],
            'warning'
        );
    };

    const styles = createStyles(colors);

    return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
            {/* Theme Selection Section */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Görünüm</Text>

                <View style={styles.card}>
                    <Text style={styles.infoText}>
                        Uygulamanın tema rengini seçin
                    </Text>
                    <SegmentedControl options={THEME_OPTIONS} value={themeMode} onChange={setThemeMode} />
                </View>
            </View>

            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Profil</Text>

                <Pressable
                    onPress={() => ProfileSwitcher.open()}
                    android_ripple={{ color: colors.surfaceMuted }}
                    style={({ pressed }) => [styles.card, styles.linkRow, pressed && Platform.OS === 'ios' && styles.pressed]}
                    accessibilityRole="button"
                >
                    <ProfileAvatar name={active.name} index={profiles.findIndex(p => p.id === active.id)} size={32} />
                    <View style={styles.linkTextBlock}>
                        <Text style={styles.linkText}>{active.name}</Text>
                        <Text style={styles.linkHint}>Profil değiştir, ekle veya yönet</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                </Pressable>
            </View>

            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Kategoriler</Text>

                <Pressable
                    onPress={() => navigation.navigate('Categories')}
                    android_ripple={{ color: colors.surfaceMuted }}
                    style={({ pressed }) => [styles.card, styles.linkRow, pressed && Platform.OS === 'ios' && styles.pressed]}
                    accessibilityRole="button"
                >
                    <Ionicons name="pricetags" size={20} color={colors.primary} />
                    <Text style={styles.linkText}>Gelir ve gider kategorilerini düzenle</Text>
                    <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                </Pressable>
            </View>

            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Veri Yönetimi</Text>

                <View style={styles.card}>
                    <Text style={styles.infoText}>
                        Verilerinizi yedeklemek için dışa aktarabilirsiniz. Dosya .json formatında kaydedilecektir.
                    </Text>

                    <Pressable style={({ pressed }) => [styles.primaryButton, pressed && Platform.OS === 'ios' && styles.pressed]}
                        android_ripple={{ color: colors.border }} onPress={handleExport} disabled={loading}>
                        <Text style={styles.primaryButtonText}>Verileri Dışa Aktar</Text>
                    </Pressable>

                    <Pressable style={({ pressed }) => [styles.secondaryButton, pressed && Platform.OS === 'ios' && styles.pressed]}
                        android_ripple={{ color: colors.border }} onPress={handleImport} disabled={loading}>
                        <Text style={styles.secondaryButtonText}>Verileri İçe Aktar</Text>
                    </Pressable>
                </View>

                <View style={[styles.card, { marginTop: 20 }]}>
                    <Text style={styles.infoText}>
                        Bu işlem bu profildeki tüm verileri silecek ve profili ilk haline döndürecektir.
                    </Text>

                    <Pressable
                        style={({ pressed }) => [styles.deleteButton, pressed && Platform.OS === 'ios' && styles.pressed]}
                        android_ripple={{ color: colors.border }}
                        onPress={handleReset}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color={readableTextOn(colors.error)} />
                        ) : (
                            <Text style={[styles.primaryButtonText, { color: readableTextOn(colors.error) }]}>Tüm Verileri Sil</Text>
                        )}
                    </Pressable>
                </View>
            </View>

            <View style={styles.footer}>
                <Text style={styles.version}>Mizan v{Constants.expoConfig?.version ?? '1.0.0'}</Text>
            </View>
        </ScrollView>
    );
};

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    scroll: {
        flex: 1,
        backgroundColor: colors.background,
    },
    container: {
        flexGrow: 1,
        padding: 20,
    },
    section: {
        marginTop: 20,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.text,
        marginBottom: 10,
        marginLeft: 4,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
    },
    infoText: {
        fontSize: 14,
        color: colors.textSecondary,
        marginBottom: 16,
        lineHeight: 20,
    },
    primaryButton: {
        overflow: 'hidden',
        backgroundColor: colors.primary,
        minHeight: 48,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryButtonText: {
        color: colors.onPrimary,
        fontWeight: 'bold',
        fontSize: 16,
    },
    secondaryButton: {
        overflow: 'hidden',
        marginTop: 12,
        backgroundColor: colors.surfaceMuted,
        borderWidth: 1,
        borderColor: colors.border,
        minHeight: 48,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    secondaryButtonText: {
        color: colors.text,
        fontWeight: 'bold',
        fontSize: 16,
    },
    pressed: {
        opacity: 0.7,
    },
    linkRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 16,
        overflow: 'hidden',
    },
    linkTextBlock: {
        flex: 1,
    },
    linkHint: {
        fontSize: 12,
        color: colors.textTertiary,
        marginTop: 2,
    },
    linkText: {
        flex: 1,
        fontSize: 15,
        fontWeight: '600',
        color: colors.text,
    },
    deleteButton: {
        overflow: 'hidden',
        backgroundColor: colors.error,
        minHeight: 48,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    // In the flow (pushed to the bottom), not absolute: it overlapped the
    // delete button once the content grew taller than the screen allowed
    footer: {
        marginTop: 'auto',
        paddingTop: 24,
        paddingBottom: 8,
        alignItems: 'center',
    },
    version: {
        color: colors.textTertiary,
        fontSize: 12,
    },
});
