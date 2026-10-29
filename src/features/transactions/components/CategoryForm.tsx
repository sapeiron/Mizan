import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, ScrollView, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryService, SYSTEM_CATEGORY_IDS } from '../services/CategoryService';
import { CategoryWithStatus, TransactionType } from '../types';
import { CATEGORY_COLORS, CATEGORY_ICONS } from '../options';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors, readableTextOn } from '../../../core/theme/colors';
import { AppAlert } from '../../../components/AppDialog';

interface Props {
    visible: boolean;
    type: TransactionType;
    editing: CategoryWithStatus | null;
    onClose: () => void;
    onSaved: () => void;
}

/** Create/edit a category: name, icon and color; archive or restore. */
export function CategoryForm({ visible, type, editing, onClose, onSaved }: Props) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();

    const [name, setName] = useState('');
    const [icon, setIcon] = useState<string>(CATEGORY_ICONS[0]);
    const [color, setColor] = useState(CATEGORY_COLORS[0]);
    const [saving, setSaving] = useState(false);

    // Fill the form each time it opens
    useEffect(() => {
        if (!visible) return;
        setName(editing?.name ?? '');
        setIcon(editing?.icon ?? CATEGORY_ICONS[0]);
        setColor(editing?.color ?? CATEGORY_COLORS[0]);
    }, [visible, editing]);

    const handleSave = async () => {
        if (!name.trim()) {
            AppAlert.alert('Eksik bilgi', 'Lütfen kategoriye bir ad verin.', undefined, 'warning');
            return;
        }
        try {
            setSaving(true);
            const data = { name: name.trim(), icon, color };
            if (editing) await CategoryService.updateCategory(editing.id, data);
            else await CategoryService.addCategory(type, data);
            onSaved();
        } catch (error) {
            AppAlert.alert('Kaydedilemedi', 'Kategori kaydedilirken bir hata oluştu.', undefined, 'error');
            console.error(error);
        } finally {
            setSaving(false);
        }
    };

    const handleArchiveToggle = async () => {
        if (!editing) return;
        const archive = editing.is_archived === 0;
        const apply = async () => {
            try {
                await CategoryService.setArchived(editing.id, archive);
                onSaved();
            } catch (e) {
                AppAlert.alert('Hata', 'Kategori güncellenemedi.', undefined, 'error');
            }
        };
        if (!archive) {
            await apply();
            return;
        }
        AppAlert.alert(
            'Kategoriyi arşivle',
            `"${editing.name}" yeni kayıtlarda seçilemeyecek. Geçmiş kayıtlar ve raporlar etkilenmez; istediğiniz zaman geri alabilirsiniz.`,
            [
                { text: 'İptal', style: 'cancel' },
                { text: 'Arşivle', style: 'destructive', onPress: apply },
            ],
            'warning'
        );
    };

    const styles = createStyles(colors);
    const isSystem = editing !== null && SYSTEM_CATEGORY_IDS.includes(editing.id);

    return (
        <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
            <View style={[styles.container, { paddingTop: insets.top }]}>
                {/* Header */}
                <View style={styles.header}>
                    <Pressable onPress={onClose} style={styles.headerButton} accessibilityLabel="Kapat" hitSlop={4}>
                        <Ionicons name="close" size={24} color={colors.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>
                        {editing ? 'Kategoriyi Düzenle' : type === 'INCOME' ? 'Yeni Gelir Kategorisi' : 'Yeni Gider Kategorisi'}
                    </Text>
                    <View style={styles.headerButton} />
                </View>

                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    {/* Live preview */}
                    <View style={styles.preview}>
                        <View style={[styles.previewIcon, { backgroundColor: color + '26' }]}>
                            <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={28} color={color} />
                        </View>
                        <Text style={styles.previewName} numberOfLines={1}>{name.trim() || 'Kategori adı'}</Text>
                    </View>

                    <Text style={[styles.label, styles.firstLabel]}>Ad</Text>
                    <TextInput
                        style={styles.input}
                        value={name}
                        onChangeText={setName}
                        placeholder={type === 'INCOME' ? 'Örn: Kira Geliri' : 'Örn: Evcil Hayvan'}
                        placeholderTextColor={colors.textTertiary}
                        maxLength={24}
                    />

                    <Text style={styles.label}>Renk</Text>
                    <View style={styles.grid}>
                        {CATEGORY_COLORS.map(c => {
                            const selected = c === color;
                            return (
                                <View key={c} style={styles.colorCell}>
                                    <Pressable
                                        onPress={() => setColor(c)}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected }}
                                        accessibilityLabel={`Renk ${c}`}
                                        style={[styles.colorSwatch, { backgroundColor: c, borderColor: selected ? colors.text : 'transparent' }]}
                                    >
                                        {selected && <Ionicons name="checkmark" size={20} color={readableTextOn(c)} />}
                                    </Pressable>
                                </View>
                            );
                        })}
                    </View>

                    <Text style={styles.label}>Simge</Text>
                    <View style={styles.grid}>
                        {CATEGORY_ICONS.map(i => {
                            const selected = i === icon;
                            return (
                                <View key={i} style={styles.iconCell}>
                                    <Pressable
                                        onPress={() => setIcon(i)}
                                        android_ripple={{ color: colors.border }}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected }}
                                        accessibilityLabel={i}
                                        style={[
                                            styles.iconTile,
                                            {
                                                backgroundColor: selected ? color + '26' : colors.surface,
                                                borderColor: selected ? color : colors.border,
                                            },
                                        ]}
                                    >
                                        <Ionicons name={i} size={22} color={selected ? color : colors.textSecondary} />
                                    </Pressable>
                                </View>
                            );
                        })}
                    </View>

                    {editing && !isSystem && (
                        <Pressable style={styles.archiveButton} onPress={handleArchiveToggle} hitSlop={4}>
                            <Ionicons
                                name={editing.is_archived ? 'arrow-undo-outline' : 'archive-outline'}
                                size={16}
                                color={editing.is_archived ? colors.primary : colors.error}
                            />
                            <Text style={[styles.archiveText, { color: editing.is_archived ? colors.primary : colors.error }]}>
                                {editing.is_archived ? 'Arşivden Çıkar' : 'Kategoriyi Arşivle'}
                            </Text>
                        </Pressable>
                    )}
                    {isSystem && (
                        <Text style={styles.hint}>Borç ödemeleri bu kategoriyi kullandığı için arşivlenemez.</Text>
                    )}
                </ScrollView>

                {/* Footer */}
                <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
                    <Pressable style={styles.saveButton} onPress={handleSave} disabled={saving}>
                        {saving ? (
                            <ActivityIndicator color={colors.onPrimary} />
                        ) : (
                            <Text style={styles.saveButtonText}>{editing ? 'Güncelle' : 'Kaydet'}</Text>
                        )}
                    </Pressable>
                </View>
            </View>
        </Modal>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 8,
        paddingVertical: 4,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    headerButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
    content: { padding: 16, paddingBottom: 24 },
    preview: { alignItems: 'center', marginBottom: 20 },
    previewIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
    previewName: { marginTop: 8, fontSize: 16, fontWeight: '700', color: colors.text },
    label: { fontSize: 14, marginTop: 16, marginBottom: 6, color: colors.textSecondary },
    firstLabel: { marginTop: 0 },
    input: {
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        color: colors.text,
        borderRadius: 10,
        padding: 12,
        fontSize: 16,
    },
    hint: { fontSize: 12, color: colors.textTertiary, marginTop: 24, textAlign: 'center' },
    // Exact percentage cells with inner padding (see CategoryPicker)
    grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
    colorCell: { width: '16.666%', padding: 4, alignItems: 'center' },
    colorSwatch: {
        width: 44,
        height: 44,
        borderRadius: 22,
        borderWidth: 3,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconCell: { width: '16.666%', padding: 3 },
    iconTile: {
        height: 44,
        borderRadius: 10,
        borderWidth: 1.5,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    archiveButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginTop: 28,
        minHeight: 44,
    },
    archiveText: { fontWeight: '600', fontSize: 14 },
    footer: {
        paddingHorizontal: 16,
        paddingTop: 12,
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    saveButton: {
        minHeight: 50,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primary,
        overflow: 'hidden',
    },
    saveButtonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
});
