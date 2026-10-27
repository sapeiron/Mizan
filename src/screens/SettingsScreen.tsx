import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { AppAlert } from '../components/AppDialog';
import { SegmentedControl, SegmentOption } from '../components/SegmentedControl';
import { clearAllData } from '../core/database/db';
import { BackupService } from '../core/services/BackupService';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors } from '../core/theme/colors';

const THEME_OPTIONS: SegmentOption<'light' | 'dark' | 'system'>[] = [
    { label: 'Açık', value: 'light' },
    { label: 'Koyu', value: 'dark' },
    { label: 'Sistem', value: 'system' },
];

export default function SettingsScreen() {
    const navigation = useNavigation<any>();
    const [loading, setLoading] = useState(false);
    const { themeMode, setThemeMode, colors } = useTheme();

    const goToDashboard = () => {
        navigation.reset({
            index: 0,
            routes: [{ name: 'Dashboard' }],
        });
    };

    const handleReset = () => {
        AppAlert.alert(
            'Tüm veriler silinecek',
            'Bu işlem geri alınamaz. İşlemler, borçlar ve kategoriler dahil her şey silinecek. Emin misiniz?',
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

    const handleExport = async () => {
        try {
            setLoading(true);
            await BackupService.exportData();
        } catch (error) {
            AppAlert.alert('Hata', 'Dışa aktarma başarısız oldu.', undefined, 'error');
        } finally {
            setLoading(false);
        }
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
                            AppAlert.alert('Hata', error?.message || 'İçe aktarma başarısız oldu.', undefined, 'error');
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
        <View style={styles.container}>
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
                <Text style={styles.sectionTitle}>Veri Yönetimi</Text>

                <View style={styles.card}>
                    <Text style={styles.infoText}>
                        Verilerinizi yedeklemek için dışa aktarabilirsiniz. Dosya .json formatında kaydedilecektir.
                    </Text>

                    <TouchableOpacity style={styles.primaryButton} onPress={handleExport} disabled={loading}>
                        <Text style={styles.primaryButtonText}>Verileri Dışa Aktar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.secondaryButton} onPress={handleImport} disabled={loading}>
                        <Text style={styles.secondaryButtonText}>Verileri İçe Aktar</Text>
                    </TouchableOpacity>
                </View>

                <View style={[styles.card, { marginTop: 20 }]}>
                    <Text style={styles.infoText}>
                        Bu işlem uygulamadaki tüm girdiğiniz verileri silecek ve uygulamayı ilk haline döndürecektir.
                    </Text>

                    <TouchableOpacity
                        style={styles.deleteButton}
                        onPress={handleReset}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color={colors.onPrimary} />
                        ) : (
                            <Text style={styles.primaryButtonText}>Tüm Verileri Sil</Text>
                        )}
                    </TouchableOpacity>
                </View>
            </View>

            <View style={styles.footer}>
                <Text style={styles.version}>Mizan v1.0.0</Text>
            </View>
        </View>
    );
};

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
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
    deleteButton: {
        backgroundColor: colors.error,
        minHeight: 48,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    footer: {
        position: 'absolute',
        bottom: 30,
        left: 0,
        right: 0,
        alignItems: 'center',
    },
    version: {
        color: colors.textTertiary,
        fontSize: 12,
    },
});
