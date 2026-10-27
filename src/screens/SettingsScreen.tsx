import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { AppAlert } from '../components/AppDialog';
import { clearAllData } from '../core/database/db';
import { BackupService } from '../core/services/BackupService';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../core/theme/ThemeContext';

export default function SettingsScreen() {
    const navigation = useNavigation<any>();
    const [loading, setLoading] = useState(false);
    const { themeMode, setThemeMode } = useTheme();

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
                                {
                                    text: 'Tamam',
                                    onPress: () => {
                                        // Navigate to Dashboard to refresh state
                                        navigation.reset({
                                            index: 0,
                                            routes: [{ name: 'Dashboard' }],
                                        });
                                    }
                                }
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

    return (
        <View style={styles.container}>
            {/* Theme Selection Section */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Görünüm</Text>

                <View style={styles.card}>
                    <Text style={styles.infoText}>
                        Uygulamanın tema rengini seçin
                    </Text>

                    <View style={styles.themeOptions}>
                        <TouchableOpacity
                            style={[
                                styles.themeButton,
                                themeMode === 'light' && styles.themeButtonActive
                            ]}
                            onPress={() => setThemeMode('light')}
                        >
                            <Text style={[
                                styles.themeButtonText,
                                themeMode === 'light' && styles.themeButtonTextActive
                            ]}>
                                ☀️ Açık
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                styles.themeButton,
                                themeMode === 'dark' && styles.themeButtonActive
                            ]}
                            onPress={() => setThemeMode('dark')}
                        >
                            <Text style={[
                                styles.themeButtonText,
                                themeMode === 'dark' && styles.themeButtonTextActive
                            ]}>
                                🌙 Koyu
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                styles.themeButton,
                                themeMode === 'system' && styles.themeButtonActive
                            ]}
                            onPress={() => setThemeMode('system')}
                        >
                            <Text style={[
                                styles.themeButtonText,
                                themeMode === 'system' && styles.themeButtonTextActive
                            ]}>
                                📱 Sistem
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Veri Yönetimi</Text>

                <View style={styles.card}>
                    <Text style={styles.infoText}>
                        Verilerinizi yedeklemek için dışa aktarabilirsiniz. Dosya .json formatında kaydedilecektir.
                    </Text>

                    <TouchableOpacity
                        style={styles.exportButton}
                        onPress={async () => {
                            try {
                                setLoading(true);
                                await BackupService.exportData();
                            } catch (error) {
                                AppAlert.alert('Hata', 'Dışa aktarma başarısız oldu.', undefined, 'error');
                            } finally {
                                setLoading(false);
                            }
                        }}
                        disabled={loading}
                    >
                        <Text style={styles.exportButtonText}>Verileri Dışa Aktar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.exportButton, { marginTop: 12, backgroundColor: '#4CAF50' }]}
                        onPress={() => {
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
                                                await BackupService.importData();
                                                AppAlert.alert('Başarılı', 'Veriler başarıyla geri yüklendi.', [
                                                    {
                                                        text: 'Tamam',
                                                        onPress: () => {
                                                            navigation.reset({
                                                                index: 0,
                                                                routes: [{ name: 'Dashboard' }],
                                                            });
                                                        }
                                                    }
                                                ], 'success');
                                            } catch (error: any) {
                                                if (error?.message) {
                                                    AppAlert.alert('Hata', error.message, undefined, 'error');
                                                } else {
                                                    AppAlert.alert('Hata', 'İçe aktarma başarısız oldu.', undefined, 'error');
                                                }
                                            } finally {
                                                setLoading(false);
                                            }
                                        }
                                    }
                                ],
                                'warning'
                            );
                        }}
                        disabled={loading}
                    >
                        <Text style={styles.exportButtonText}>Verileri İçe Aktar</Text>
                    </TouchableOpacity>
                </View>

                <View style={[styles.card, { marginTop: 20 }]}>
                    <Text style={styles.warningText}>
                        Bu işlem uygulamadaki tüm girdiğiniz verileri silecek ve uygulamayı ilk haline döndürecektir.
                    </Text>

                    <TouchableOpacity
                        style={styles.deleteButton}
                        onPress={handleReset}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#fff" />
                        ) : (
                            <Text style={styles.deleteButtonText}>Tüm Verileri Sil</Text>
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

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
        padding: 20,
    },
    section: {
        marginTop: 20,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#333',
        marginBottom: 10,
        marginLeft: 4,
    },
    card: {
        backgroundColor: 'white',
        borderRadius: 12,
        padding: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },

    infoText: {
        fontSize: 14,
        color: '#666',
        marginBottom: 20,
        lineHeight: 20,
    },
    exportButton: {
        backgroundColor: '#2196F3', // Blue
        padding: 16,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    exportButtonText: {
        color: 'white',
        fontWeight: 'bold',
        fontSize: 16,
    },
    warningText: {
        fontSize: 14,
        color: '#666',
        marginBottom: 20,
        lineHeight: 20,
    },
    deleteButton: {
        backgroundColor: '#D32F2F', // Red color for danger
        padding: 16,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    deleteButtonText: {
        color: 'white',
        fontWeight: 'bold',
        fontSize: 16,
    },
    footer: {
        position: 'absolute',
        bottom: 30,
        left: 0,
        right: 0,
        alignItems: 'center',
    },
    version: {
        color: '#aaa',
        fontSize: 12,
    },
    themeOptions: {
        flexDirection: 'row',
        gap: 10,
    },
    themeButton: {
        flex: 1,
        padding: 14,
        borderRadius: 8,
        alignItems: 'center',
        backgroundColor: '#f0f0f0',
        borderWidth: 2,
        borderColor: 'transparent',
    },
    themeButtonActive: {
        backgroundColor: '#E3F2FD',
        borderColor: '#2196F3',
    },
    themeButtonText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#666',
    },
    themeButtonTextActive: {
        color: '#2196F3',
    },
});
