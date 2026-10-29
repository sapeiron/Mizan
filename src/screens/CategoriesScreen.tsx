import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { CategoryService } from '../features/transactions/services/CategoryService';
import { CategoryForm } from '../features/transactions/components/CategoryForm';
import { CategoryWithStatus, TransactionType } from '../features/transactions/types';
import { SegmentedControl, SegmentOption } from '../components/SegmentedControl';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors } from '../core/theme/colors';

const TYPE_OPTIONS: SegmentOption<TransactionType>[] = [
    { label: 'Gider', value: 'EXPENSE' },
    { label: 'Gelir', value: 'INCOME' },
];

/** Settings > Kategoriler: add, edit, archive and restore categories. */
export default function CategoriesScreen() {
    const { colors } = useTheme();
    const [type, setType] = useState<TransactionType>('EXPENSE');
    const [categories, setCategories] = useState<CategoryWithStatus[]>([]);
    const [formVisible, setFormVisible] = useState(false);
    const [editing, setEditing] = useState<CategoryWithStatus | null>(null);

    // Re-runs on focus and when the type changes
    const load = async () => {
        try {
            setCategories(await CategoryService.getAllCategories(type));
        } catch (error) {
            console.error('Failed to load categories', error);
        }
    };

    useFocusEffect(
        useCallback(() => {
            load();
        }, [type])
    );

    const openForm = (category: CategoryWithStatus | null) => {
        setEditing(category);
        setFormVisible(true);
    };

    const styles = createStyles(colors);
    const active = categories.filter(c => c.is_archived === 0);
    const archived = categories.filter(c => c.is_archived !== 0);

    const renderRow = (category: CategoryWithStatus, index: number) => {
        const tint = category.color ?? colors.primary;
        return (
            <Pressable
                key={category.id}
                onPress={() => openForm(category)}
                android_ripple={{ color: colors.surfaceMuted }}
                style={({ pressed }) => [
                    styles.row,
                    index > 0 && styles.rowDivider,
                    pressed && Platform.OS === 'ios' && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityHint="Düzenlemek için dokunun"
            >
                <View style={[styles.icon, { backgroundColor: tint + '26' }, category.is_archived ? styles.dimmed : null]}>
                    <Ionicons name={(category.icon ?? 'pricetag') as keyof typeof Ionicons.glyphMap} size={18} color={tint} />
                </View>
                <Text style={[styles.name, category.is_archived ? styles.archivedName : null]} numberOfLines={1}>
                    {category.name}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </Pressable>
        );
    };

    return (
        <View style={styles.container}>
            <ScrollView contentContainerStyle={styles.content}>
                <SegmentedControl options={TYPE_OPTIONS} value={type} onChange={setType} />

                <Pressable
                    onPress={() => openForm(null)}
                    android_ripple={{ color: colors.surfaceMuted }}
                    style={({ pressed }) => [styles.addButton, pressed && Platform.OS === 'ios' && styles.pressed]}
                    accessibilityRole="button"
                >
                    <Ionicons name="add-circle" size={20} color={colors.primary} />
                    <Text style={styles.addText}>Yeni {type === 'INCOME' ? 'gelir' : 'gider'} kategorisi</Text>
                </Pressable>

                <View style={styles.card}>{active.map(renderRow)}</View>

                {archived.length > 0 && (
                    <>
                        <Text style={styles.sectionTitle}>Arşivlenenler</Text>
                        <Text style={styles.sectionHint}>Yeni kayıtlarda görünmez. Geri almak için dokunun.</Text>
                        <View style={styles.card}>{archived.map(renderRow)}</View>
                    </>
                )}
            </ScrollView>

            <CategoryForm
                visible={formVisible}
                type={type}
                editing={editing}
                onClose={() => setFormVisible(false)}
                onSaved={() => {
                    setFormVisible(false);
                    load();
                }}
            />
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, paddingBottom: 40 },
    addButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minHeight: 48,
        marginTop: 16,
        marginBottom: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: colors.primary,
        overflow: 'hidden',
    },
    addText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 56,
        paddingHorizontal: 14,
        gap: 12,
    },
    rowDivider: { borderTopWidth: 1, borderTopColor: colors.divider },
    pressed: { opacity: 0.7 },
    icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
    dimmed: { opacity: 0.5 },
    name: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
    archivedName: { color: colors.textSecondary },
    sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 24, marginLeft: 4 },
    sectionHint: { fontSize: 12, color: colors.textTertiary, marginTop: 2, marginBottom: 10, marginLeft: 4 },
});
