import React, { useEffect, useState } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, TextInput, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors, readableTextOn } from '../core/theme/colors';
import { useProfiles } from '../core/profile/ProfileContext';
import { AppAlert } from './AppDialog';

let openSwitcher: (() => void) | null = null;

/** Opens the profile list (ProfileSwitcherHost must be mounted). */
export const ProfileSwitcher = {
    open: () => openSwitcher?.(),
};

/** Stable color per profile position, from theme accents. */
const avatarColor = (index: number, colors: ThemeColors) =>
    [colors.primary, colors.receivable, colors.owe, colors.gold, colors.info, colors.income][index % 6];

/** Circle with the profile's initial. */
export function ProfileAvatar({ name, index, size = 32 }: { name: string; index: number; size?: number }) {
    const { colors } = useTheme();
    const bg = avatarColor(index, colors);
    return (
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: readableTextOn(bg), fontWeight: '700', fontSize: size * 0.45 }}>
                {name.trim().charAt(0).toLocaleUpperCase('tr-TR') || '?'}
            </Text>
        </View>
    );
}

/** Bottom sheet: switch, add, rename and delete profiles. Mount once inside ProfileProvider. */
export function ProfileSwitcherHost() {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const { profiles, active, switchTo, add, rename, remove } = useProfiles();
    const [visible, setVisible] = useState(false);
    const [newName, setNewName] = useState('');
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editName, setEditName] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        openSwitcher = () => {
            setNewName('');
            setEditingId(null);
            setVisible(true);
        };
        return () => {
            openSwitcher = null;
        };
    }, []);

    const close = () => setVisible(false);

    const run = async (action: () => Promise<void>, closeAfter: boolean) => {
        try {
            setBusy(true);
            await action();
            if (closeAfter) close();
        } catch (error: any) {
            AppAlert.alert('İşlem yapılamadı', error?.message || 'Profil güncellenemedi.', undefined, 'error');
        } finally {
            setBusy(false);
        }
    };

    const handleAdd = () => {
        const name = newName.trim();
        if (!name) return;
        run(() => add(name), true);
    };

    const handleRename = (id: string) => {
        const name = editName.trim();
        if (!name) return;
        run(async () => {
            await rename(id, name);
            setEditingId(null);
        }, false);
    };

    const handleDelete = (id: string, name: string) => {
        AppAlert.alert(
            'Profili sil',
            `"${name}" profili ve içindeki tüm hesaplar, işlemler, borçlar ve taksitler kalıcı olarak silinecek. Bu işlem geri alınamaz.`,
            [
                { text: 'İptal', style: 'cancel' },
                { text: 'Sil', style: 'destructive', onPress: () => run(() => remove(id), false) },
            ],
            'warning'
        );
    };

    const styles = createStyles(colors);

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
            <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Profilleri kapat" />
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
                <View style={styles.header}>
                    <Text style={styles.title}>Profiller</Text>
                    <Pressable onPress={close} style={styles.closeButton} accessibilityLabel="Kapat" hitSlop={4}>
                        <Ionicons name="close" size={22} color={colors.text} />
                    </Pressable>
                </View>
                <Text style={styles.subtitle}>
                    Her profilin hesapları, kartları, işlemleri ve borçları ayrıdır.
                </Text>

                {profiles.map((profile, index) => {
                    const isActive = profile.id === active.id;
                    const isEditing = editingId === profile.id;
                    return (
                        <View key={profile.id} style={[styles.row, isActive && { borderColor: colors.primary }]}>
                            <Pressable
                                style={styles.rowMain}
                                onPress={() => !isActive && !isEditing && run(() => switchTo(profile.id), true)}
                                disabled={busy || isEditing}
                                accessibilityRole="button"
                                accessibilityState={{ selected: isActive }}
                                accessibilityLabel={`${profile.name}${isActive ? ', kullanılıyor' : ''}`}
                            >
                                <ProfileAvatar name={isEditing ? editName || profile.name : profile.name} index={index} />
                                {isEditing ? (
                                    <TextInput
                                        style={styles.editInput}
                                        value={editName}
                                        onChangeText={setEditName}
                                        autoFocus
                                        maxLength={24}
                                        onSubmitEditing={() => handleRename(profile.id)}
                                        returnKeyType="done"
                                    />
                                ) : (
                                    <View style={styles.rowText}>
                                        <Text style={styles.name} numberOfLines={1}>{profile.name}</Text>
                                        {isActive && <Text style={styles.activeText}>Kullanılıyor</Text>}
                                    </View>
                                )}
                            </Pressable>
                            {isEditing ? (
                                <Pressable onPress={() => handleRename(profile.id)} style={styles.iconButton} accessibilityLabel="Adı kaydet">
                                    <Ionicons name="checkmark" size={22} color={colors.primary} />
                                </Pressable>
                            ) : (
                                <Pressable
                                    onPress={() => {
                                        setEditingId(profile.id);
                                        setEditName(profile.name);
                                    }}
                                    style={styles.iconButton}
                                    accessibilityLabel={`${profile.name} adını değiştir`}
                                >
                                    <Ionicons name="pencil" size={18} color={colors.textSecondary} />
                                </Pressable>
                            )}
                            {!isActive && !isEditing && (
                                <Pressable
                                    onPress={() => handleDelete(profile.id, profile.name)}
                                    style={styles.iconButton}
                                    accessibilityLabel={`${profile.name} profilini sil`}
                                >
                                    <Ionicons name="trash-outline" size={18} color={colors.error} />
                                </Pressable>
                            )}
                        </View>
                    );
                })}

                <View style={styles.addRow}>
                    <TextInput
                        style={styles.addInput}
                        value={newName}
                        onChangeText={setNewName}
                        placeholder="Yeni profil adı (ör. İkincil, İş)"
                        placeholderTextColor={colors.textTertiary}
                        maxLength={24}
                        onSubmitEditing={handleAdd}
                        returnKeyType="done"
                    />
                    <Pressable
                        onPress={handleAdd}
                        disabled={busy || !newName.trim()}
                        style={[styles.addButton, (!newName.trim() || busy) && styles.disabled]}
                        accessibilityLabel="Profil ekle"
                    >
                        {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Ionicons name="add" size={24} color={colors.onPrimary} />}
                    </Pressable>
                </View>
            </View>
        </Modal>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: colors.overlay },
    sheet: {
        backgroundColor: colors.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 16,
        paddingTop: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
    title: { fontSize: 18, fontWeight: '700', color: colors.text },
    closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
    subtitle: { fontSize: 13, color: colors.textSecondary, marginBottom: 12 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: colors.border,
        borderRadius: 14,
        paddingLeft: 12,
        marginBottom: 8,
        minHeight: 60,
    },
    rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
    rowText: { flex: 1 },
    name: { fontSize: 16, fontWeight: '600', color: colors.text },
    activeText: { fontSize: 12, color: colors.primary, marginTop: 2, fontWeight: '600' },
    editInput: {
        flex: 1,
        fontSize: 16,
        color: colors.text,
        borderBottomWidth: 1,
        borderBottomColor: colors.primary,
        paddingVertical: 6,
    },
    iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    addRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
    addInput: {
        flex: 1,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceMuted,
        color: colors.text,
        borderRadius: 10,
        paddingHorizontal: 12,
        minHeight: 48,
        fontSize: 15,
    },
    addButton: {
        width: 48,
        borderRadius: 10,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    disabled: { opacity: 0.4 },
});
